import { GoogleGenAI } from "@google/genai";
import { GenerationSettings } from '@/types';
import { authFetch } from "../authHttpClient";
import { resolveApiBaseUrl } from '@/shared/api/config';
import { resolveAssistantProviderRouting } from '@/shared/settings/assistantProvider';
import { TEXT_MODELS_FALLBACK, getGeminiModelCandidates } from "./geminiModelService";
import { cleanErrorMessage } from "./geminiAudioUtils";

const resolveMediaBackendBaseUrl = (baseUrl?: string): string => {
  return resolveApiBaseUrl(baseUrl || '/api/v1');
};

const resolveGeminiApiKey = (settings: Pick<GenerationSettings, 'geminiApiKey'>): string => {
  return String(settings.geminiApiKey || '').trim();
};

const parseRuntimeErrorDetail = (payload: any, status: number, statusText: string): string => {
  // Re-import needed helpers from the shared internal logic
  const collapseRuntimeErrorWhitespace = (value: string): string => {
    return String(value || '').replace(/\s+/g, ' ').trim();
  };
  const MAX_RUNTIME_ERROR_DETAIL_CHARS = 220;
  const RUNTIME_QUOTA_MESSAGE = 'Usage limit exceeded. Please check your API keys in settings.';
  const truncateRuntimeErrorDetail = (value: string): string => {
    const normalized = collapseRuntimeErrorWhitespace(value);
    if (!normalized) return '';
    if (normalized.length <= MAX_RUNTIME_ERROR_DETAIL_CHARS) return normalized;
    return `${normalized.slice(0, MAX_RUNTIME_ERROR_DETAIL_CHARS - 3).trimEnd()}...`;
  };
  const isRuntimeQuotaLikeError = (value: string): boolean => {
    const lower = collapseRuntimeErrorWhitespace(value).toLowerCase();
    if (!lower) return false;
    return (
      lower.includes('429') ||
      lower.includes('quota exceeded') ||
      lower.includes('insufficient_quota') ||
      lower.includes('resource_exhausted') ||
      lower.includes('resource exhausted') ||
      lower.includes('rate limit') ||
      lower.includes('quota') ||
      lower.includes('too many requests')
    );
  };
  const formatRetryDelayHint = (retryAfterMs?: number): string => {
    const ms = Number(retryAfterMs || 0);
    if (!Number.isFinite(ms) || ms <= 0) return '';
    const seconds = Math.max(1, Math.ceil(ms / 1000));
    return ` Retry after about ${seconds}s.`;
  };
  const quotaRuntimeMessage = (retryAfterMs?: number): string => {
    return `${RUNTIME_QUOTA_MESSAGE}${formatRetryDelayHint(retryAfterMs)}`.trim();
  };
  const normalizeRuntimeUserMessage = (value: string, retryAfterMs?: number): string => {
    const normalized = collapseRuntimeErrorWhitespace(value);
    if (!normalized) return '';
    if (isRuntimeQuotaLikeError(normalized)) {
      return quotaRuntimeMessage(retryAfterMs);
    }
    return truncateRuntimeErrorDetail(normalized);
  };
  const mapGeminiRuntimeErrorCode = (
    errorCode: string,
    summary: string,
    retryAfterMs?: number
  ): string | null => {
    const code = String(errorCode || '').trim().toUpperCase();
    const retryHint = formatRetryDelayHint(retryAfterMs);
    if (!code) return null;
    if (code === 'GEMINI_API_KEY_MISSING') {
      return 'Gemini runtime key pool is empty. Configure GEMINI_API_KEYS_FILE (recommended), GEMINI_API_KEYS, or GEMINI_API_KEY.';
    }
    if (code === 'GEMINI_RUNTIME_SDK_UNAVAILABLE') {
      return 'Gemini runtime dependencies are unavailable. Install runtime requirements and restart services.';
    }
    if (code === 'GEMINI_ALL_KEYS_AUTH_FAILED') {
      return 'All Gemini API keys were rejected by upstream auth. Replace invalid keys and retry.';
    }
    if (code === 'GEMINI_ALL_KEYS_RATE_LIMITED') {
      return quotaRuntimeMessage(retryAfterMs);
    }
    if (code === 'GEMINI_KEY_POOL_TIMEOUT') {
      return `Gemini key pool timed out while waiting for an available key.${retryHint}`.trim();
    }
    if (code === 'GEMINI_UPSTREAM_MODEL_FAILED') {
      const normalizedSummary = normalizeRuntimeUserMessage(summary, retryAfterMs);
      return normalizedSummary || 'Gemini upstream model call failed. Retry or switch model/runtime.';
    }
    return null;
  };
  const parseMaybeJsonObject = (value: unknown): Record<string, any> | null => {
    if (!value) return null;
    if (typeof value === 'object' && !Array.isArray(value)) return value as Record<string, any>;
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (!(trimmed.startsWith('{') || trimmed.startsWith('['))) return null;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, any>;
      }
    } catch {
      return null;
    }
    return null;
  };

  const nestedDetail = parseMaybeJsonObject(payload?.detail);
  const detailObj =
    (payload?.detail && typeof payload.detail === 'object' ? payload.detail : null) ||
    nestedDetail;
  const errorCode = String(detailObj?.errorCode || payload?.errorCode || nestedDetail?.errorCode || '').trim();
  const summary = String(
    detailObj?.summary ||
    payload?.summary ||
    detailObj?.error ||
    payload?.error ||
    nestedDetail?.summary ||
    nestedDetail?.error ||
    ''
  ).trim();
  const retryAfterMsRaw = Number(detailObj?.retryAfterMs ?? payload?.retryAfterMs ?? 0);
  const retryAfterMs = Number.isFinite(retryAfterMsRaw) ? retryAfterMsRaw : 0;
  if (errorCode) {
    const mapped = mapGeminiRuntimeErrorCode(errorCode, summary, retryAfterMs);
    const normalizedMapped = normalizeRuntimeUserMessage(mapped || '', retryAfterMs);
    if (normalizedMapped) return normalizedMapped;
    if (mapped && mapped.trim()) return truncateRuntimeErrorDetail(mapped.trim());
  }
  const candidates: string[] = [];
  if (typeof payload?.detail === 'string' && payload.detail.trim()) candidates.push(payload.detail);
  if (typeof payload?.error === 'string' && payload.error.trim()) candidates.push(payload.error);
  if (nestedDetail) {
    const nestedSummary = String(nestedDetail?.summary || nestedDetail?.error || '').trim();
    if (nestedSummary) candidates.push(nestedSummary);
  }
  if (payload?.detail && typeof payload.detail === 'object' && summary) candidates.push(summary);
  if (summary) candidates.push(summary);
  for (const candidate of candidates) {
    const normalized = normalizeRuntimeUserMessage(candidate, retryAfterMs);
    if (normalized) return normalized;
  }
  return truncateRuntimeErrorDetail(`${status} ${statusText}`);
};

// --- UNIFIED AI GENERATION WITH FALLBACK ---
interface GenerationOptions {
  systemPrompt?: string;
  jsonMode?: boolean;
  retries?: number;
  model?: string;
}

// Core function to handle Model Fallback
export async function callGeminiWithFallback(
  userContent: any,
  apiKey: string,
  options: GenerationOptions = {}
): Promise<string> {
  if (!apiKey) throw new Error("Gemini API Key is missing.");
  const ai = new GoogleGenAI({ apiKey: apiKey });
  
  const config: any = {
    temperature: 0.7,
  };
  
  if (options.systemPrompt) {
    config.systemInstruction = options.systemPrompt;
  }
  
  if (options.jsonMode) {
    config.responseMimeType = "application/json";
  }
  
  // Wrap contents properly
  const contents = typeof userContent === 'string'
    ? [{ parts: [{ text: userContent }] }]
    : [{ parts: userContent }];
  
  // Models to try in order (static + dynamic discovery from ListModels).
  const modelsToTry = await getGeminiModelCandidates(
    ai,
    apiKey,
    'text',
    TEXT_MODELS_FALLBACK,
    options.model
  );
  let lastError: any = null;
  
  for (const model of modelsToTry) {
    try {
      const response = await ai.models.generateContent({
        model: model,
        contents: contents,
        config: config
      });
      const text = String(response.text || '').trim();
      if (!text) {
        throw new Error(`Gemini model "${model}" returned empty text.`);
      }
      return text;
    } catch (error: any) {
      // kept for prod error visibility
      console.warn(`[Gemini] ${model} failed.`, error);
      lastError = error;
      if (error.message?.includes("API key")) throw error;
    }
  }
  
  throw new Error(cleanErrorMessage(lastError || new Error("All Gemini models failed.")));
}

async function callGeminiRuntimeText(
  systemPrompt: string,
  userPrompt: string,
  settings: Pick<GenerationSettings, 'geminiApiKey'>,
  jsonMode: boolean = false
): Promise<string> {
  const baseUrl = resolveMediaBackendBaseUrl();
  const response = await authFetch(`${baseUrl}/ai/generate-text`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemPrompt,
      userPrompt,
      jsonMode,
      // Optional user key can still be passed to runtime endpoint.
      apiKey: resolveGeminiApiKey(settings),
      temperature: 0.7,
    }),
  }, { requireAuth: true });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = parseRuntimeErrorDetail(payload, response.status, response.statusText);
    throw new Error(`Gemini runtime text request failed: ${detail}`);
  }

  const text = String(payload?.text || '').trim();
  if (!text) {
    throw new Error('Gemini runtime returned empty text.');
  }
  return text;
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

// --- PERPLEXITY SERVICE ---
const PERPLEXITY_REQUEST_TIMEOUT_MS = 65000;

async function callPerplexityChat(messages: ChatMessage[], apiKey: string): Promise<string> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), PERPLEXITY_REQUEST_TIMEOUT_MS);
  const options = {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: "sonar-pro",
      messages: messages,
      temperature: 0.7
    }),
    signal: controller.signal,
  };

  try {
    const response = await fetch('https://api.perplexity.ai/chat/completions', options);
    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Perplexity API Error: ${response.status} - ${err}`);
    }

    const data = await response.json();
    const content = String(data?.choices?.[0]?.message?.content || '').trim();
    if (!content) {
      throw new Error('Perplexity returned an empty response.');
    }
    return content;
  } catch (error: any) {
    if (error?.name === 'AbortError') {
      throw new Error(`Perplexity request timed out after ${Math.round(PERPLEXITY_REQUEST_TIMEOUT_MS / 1000)}s.`);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

// --- UNIFIED GENERATION DISPATCHER ---
export interface AssistantTextDispatchPlan {
  controlsEnabled: boolean;
  provider: GenerationSettings['helperProvider'];
  usePerplexity: boolean;
  useRuntimeGemini: boolean;
  useUserGeminiKey: boolean;
}

export const resolveAssistantTextDispatchPlan = (settings: GenerationSettings): AssistantTextDispatchPlan => {
  const routing = resolveAssistantProviderRouting(settings);
  const provider = routing.provider;

  if (provider === 'PERPLEXITY') {
    return {
      controlsEnabled: routing.controlsEnabled,
      provider,
      usePerplexity: true,
      useRuntimeGemini: false,
      useUserGeminiKey: false,
    };
  }

  // Local helper mode currently shares Gemini runtime/user-key paths.
  const useUserGeminiKey = routing.controlsEnabled && Boolean(settings.preferUserGeminiKey);
  return {
    controlsEnabled: routing.controlsEnabled,
    provider,
    usePerplexity: false,
    useRuntimeGemini: !useUserGeminiKey,
    useUserGeminiKey,
  };
};

export interface DirectorPromptProfile {
  modeId: 'default' | 'expressive_emotion' | 'auto' | 'auto_expressive_emotion';
  modeLabel: string;
  requestedTone: 'neutral' | 'dramatic';
  temperature: number;
  userPromptLead: string;
  extraInstructions: string[];
}

export const resolveDirectorPromptProfile = (options?: {
  expressiveEmotion?: boolean;
  autoRewrite?: boolean;
}): DirectorPromptProfile => {
  const expressiveEmotion = Boolean(options?.expressiveEmotion);
  const autoRewrite = Boolean(options?.autoRewrite);

  if (autoRewrite && expressiveEmotion) {
    return {
      modeId: 'auto_expressive_emotion',
      modeLabel: 'Auto + Expressive Emotion',
      requestedTone: 'dramatic',
      temperature: 0.28,
      userPromptLead: 'Auto-rewrite the following text into a performance-ready dramatic audio script using the [Speaker|emotion|pace|cue]: format EXACTLY and ONLY.',
      extraInstructions: [
        'AUTO REWRITE MODE: tighten pacing, clarify speaker intent, and preserve plot fidelity.',
        'EXPRESSIVE EMOTION MODE: intensify emotional delivery while staying true to the source.',
      ],
    };
  }

    if (autoRewrite) {
    return {
      modeId: 'auto',
      modeLabel: 'Auto',
      requestedTone: 'neutral',
      temperature: 0.24,
      userPromptLead: 'Auto-rewrite the following text into a clean audio script using the [Speaker|emotion|pace|cue]: format EXACTLY and ONLY.',
      extraInstructions: [
        'AUTO REWRITE MODE: improve readability, pacing, and audio performance without changing intent.',
      ],
    };
  }

  if (expressiveEmotion) {
    return {
      modeId: 'expressive_emotion',
      modeLabel: 'Expressive Emotion',
      requestedTone: 'dramatic',
      temperature: 0.25,
      userPromptLead: 'Direct the following text with heightened performance emotion using the [Speaker|emotion|pace|cue]: format EXACTLY and ONLY.',
      extraInstructions: [
        'EXPRESSIVE EMOTION MODE: make the emotional beats vivid while preserving attribution.',
      ],
    };
  }

  return {
    modeId: 'default',
    modeLabel: 'AI Director',
    requestedTone: 'neutral',
    temperature: 0.2,
    userPromptLead: 'Direct the following text into a clean audio script using the [Speaker|emotion|pace|cue]: format EXACTLY and ONLY.',
    extraInstructions: [
      'DEFAULT MODE: preserve narrative sequence, speaker attribution, and clean studio readability.',
    ],
  };
};

const createAbortError = (): Error => {
  if (typeof DOMException === 'function') {
    return new DOMException('Aborted', 'AbortError');
  }
  const error = new Error('Aborted');
  error.name = 'AbortError';
  return error;
};

export const runSegmentedBatchRunner = async <T>({
  segments,
  batchSize,
  runSerially,
  signal,
  processSegment,
}: {
  segments: T[];
  batchSize: number;
  runSerially: boolean;
  signal?: AbortSignal;
  processSegment: (segment: T) => Promise<void>;
}): Promise<void> => {
  const assertNotAborted = () => {
    if (signal?.aborted) throw createAbortError();
  };

  const safeBatchSize = Math.max(1, Number(batchSize) || 1);
  assertNotAborted();

  if (runSerially) {
    for (const segment of segments) {
      assertNotAborted();
      await processSegment(segment);
      assertNotAborted();
    }
    return;
  }

  for (let index = 0; index < segments.length; index += safeBatchSize) {
    assertNotAborted();
    const batch = segments.slice(index, index + safeBatchSize);
    await Promise.all(batch.map(async (segment) => {
      assertNotAborted();
      await processSegment(segment);
      assertNotAborted();
    }));
  }
};

export const generateText = async (
  systemPrompt: string,
  userPrompt: string,
  settings: GenerationSettings,
  jsonMode: boolean = false
): Promise<string> => {
  const dispatchPlan = resolveAssistantTextDispatchPlan(settings);
  
  try {
    if (dispatchPlan.usePerplexity) {
      const perplexityKey = String(settings.perplexityApiKey || '').trim();
      if (!perplexityKey) {
        throw new Error("Perplexity provider selected but API key is missing.");
      }
      const messages: ChatMessage[] = [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ];
      return await callPerplexityChat(messages, perplexityKey);
    }
    
    // Gemini path: runtime/server key pool by default, with optional personal key override.
    const forceUserKey = dispatchPlan.useUserGeminiKey;
    const geminiKey = resolveGeminiApiKey(settings);
    if (forceUserKey) {
      if (!geminiKey) throw new Error("Personal Gemini key is enabled, but API key is missing.");
      return await callGeminiWithFallback(userPrompt, geminiKey, { systemPrompt, jsonMode });
    }
    return await callGeminiRuntimeText(systemPrompt, userPrompt, settings, jsonMode);
    
  } catch (e: any) {
    throw new Error(cleanErrorMessage(e));
  }
};

// --- NOVEL LOCALIZATION SERVICE ---
export const localizeNovel = async (
  text: string, 
  targetLang: string, 
  targetCulture: string,
  adaptationMode: 'translate' | 'adapt',
  settings: GenerationSettings
): Promise<string> => {
  const isAdapt = adaptationMode === 'adapt';
  
  const systemPrompt = `You are an expert Literary Translator and Cultural Adapter.
  
  TASK:
  ${isAdapt ? 'Culturally Adapt' : 'Translate'} the input novel/story into ${targetLang}.
  Target Culture/Setting: ${targetCulture}

  RULES:
  1. **Language**: Output must be in ${targetLang}.
  ${isAdapt ? `2. **Names**: Change character names to match the ${targetCulture} ethnicity/region (e.g., 'Jack' -> 'Arjun', 'Sarah' -> 'Priya').
  3. **Places**: Change locations to ${targetCulture} equivalents (e.g., 'New York' -> 'Mumbai', 'London' -> 'Delhi').
  4. **Context**: Adapt food, currency, idioms, and weather to fit ${targetCulture}.
  5. **Plot**: Keep the core plot events, emotional beats, and dialogue structure IDENTICAL. Just re-skin the world.` 
  : `2. **Names/Places**: Keep original names and places. Do not change them.
  3. **Context**: Maintain original cultural context.`}
  
  Output ONLY the adapted story text. No explanations.`;

  const userPrompt = `Story to Adapt:\n"${text}"`;

  try {
     return await generateText(systemPrompt, userPrompt, settings, false);
  } catch (e: any) {
     throw new Error(cleanErrorMessage(e));
  }
};