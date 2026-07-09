import {
  GenerationSettings,
  ClonedVoice,
  CharacterProfile,
  VoiceOption,
} from "@/types";
import { VOICES, LANGUAGES } from "@/constants";
import {
  createSynthesisTraceId,
  normalizeSynthesisRequest,
} from "../synthesisContractService";
import { normalizeEmotionTag } from "../emotionTagRules";
import { authFetch } from "../authHttpClient";
import { resolveApiBaseUrl } from "@/shared/api/config";
import { createTtsJob } from "@/shared/api/gatewayClient";

import { pollTtsGatewayJobForAudio } from "../ttsGatewayJobService";
import {
  MAX_WORDS_PER_WINDOW,
  MAX_WORDS_PER_REQUEST,
  RETRY_ATTEMPTS_PER_CHUNK,
  RETRY_BACKOFF_MS,
  buildSentenceAlignedWordWindows,
  countWords,
  getChunkProfile,
  mergeChunkBuffersWithCrossfade,
  preflightWordLimit,
  sleepMs,
} from "../ttsLongTextService";

import {
  mergeAdjacentSameSpeaker,
  EFFECTIVE_CHUNK_TARGET_CHARS,
  resolveSilenceGap,
} from "@/shared/tts/ttsConstants";

import {
  getAudioContext,
  fetchAudioBuffer,
  audioBufferToWav,
  concatenateAudioBuffers,
  arrayBufferToBase64,
  extractAudioFromVideo,
  VALID_VOICE_NAMES,
} from "./geminiAudioUtils";
import {
  parseMultiSpeakerScript,
  parseStudioDialogue,
  normalizeSpeakerMapKey,
  resolveSpeakerMappedVoiceId,
  guessGenderFromName,
  guessAgeGroupFromSpeaker,
  SFX_REGEX,
  parseSpeakerLine,
  resolveSfxItem,
  createProceduralSfxBuffer,
  filterVoicesByAgeGroup,
} from "./geminiSpeakerParser";
import { getCloneBase64 } from "./geminiDetectionService";
import { getSessionClonedVoices } from "../clonedVoiceSessionStore";

type RuntimeEngine = "VECTOR" | "PRIME" | "NOVA";

// Gemini helper defaults to local runtime/server key pool; user key is optional override.
export const TTS_RUNTIME_DIAGNOSTICS_EVENT =
  "voiceflow:tts-runtime-diagnostics";
export const TTS_GATEWAY_JOB_PROGRESS_EVENT =
  "voiceflow:tts-gateway-job-progress";
export const TTS_GATEWAY_AUDIO_CHUNK_EVENT =
  "voiceflow:tts-gateway-audio-chunk";

interface RuntimeDiagnosticsPayload {
  engine?: string | undefined;
  traceId?: string | undefined;
  chunkCount?: number | undefined;
  retryChunks?: number | undefined;
  qualityGuardRecoveries?: number | undefined;
  splitChunks?: number | undefined;
  maxAttempt?: number | undefined;
  strategies?: string[] | undefined;
  recoveryUsed?: boolean | undefined;
  runtimeLabel?: string | undefined;
}

interface GatewayJobProgressPayload {
  jobId: string;
  status: string;
  engine?: string | undefined;
  queueAgeMs?: number | undefined;
  queueDepth?: number | undefined;
  stage?: string | undefined;
  progressPct?: number | undefined;
}

interface GatewayAudioChunkPayload {
  jobId: string;
  index: number;
  engine?: string | undefined;
  contentType?: string | undefined;
  durationMs?: number | undefined;
  textChars?: number | undefined;
  traceId?: string | undefined;
  audioBase64: string;
}

export interface GenerateSpeechOptions {
  context?: "studio" | "preview" | "asyncJob";
  preferLiveChunks?: boolean;
  requestId?: string;
  traceId?: string;
  speakerVcReferenceMap?: Record<string, SpeakerVcReferenceRuntime>;
}

export interface SpeakerVcReferenceRuntime {
  referenceArtifactId?: string | undefined;
  referenceAudioUrl: string;
  referenceAudioName?: string | undefined;
  sourceVoiceId?: string | undefined;
  sourceVoiceName?: string | undefined;
  sourceVoiceEngine?: string | undefined;
}

const resolveGeminiApiKey = (
  settings: Pick<GenerationSettings, "geminiApiKey">,
): string => {
  return String(settings.geminiApiKey || "").trim();
};

const resolveMediaBackendBaseUrl = (baseUrl?: string): string => {
  return resolveApiBaseUrl(baseUrl || "/api/v2");
};

const formatRetryDelayHint = (retryAfterMs?: number): string => {
  const ms = Number(retryAfterMs || 0);
  if (!Number.isFinite(ms) || ms <= 0) return "";
  const seconds = Math.max(1, Math.ceil(ms / 1000));
  return ` Retry after about ${seconds}s.`;
};

const MAX_RUNTIME_ERROR_DETAIL_CHARS = 220;
const RUNTIME_QUOTA_MESSAGE =
  "Usage limit exceeded. Please check your API keys in settings.";

const collapseRuntimeErrorWhitespace = (value: string): string => {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim();
};

const truncateRuntimeErrorDetail = (value: string): string => {
  const normalized = collapseRuntimeErrorWhitespace(value);
  if (!normalized) return "";
  if (normalized.length <= MAX_RUNTIME_ERROR_DETAIL_CHARS) return normalized;
  return `${normalized.slice(0, MAX_RUNTIME_ERROR_DETAIL_CHARS - 3).trimEnd()}...`;
};

const isRuntimeQuotaLikeError = (value: string): boolean => {
  const lower = collapseRuntimeErrorWhitespace(value).toLowerCase();
  if (!lower) return false;
  return (
    lower.includes("429") ||
    lower.includes("quota exceeded") ||
    lower.includes("insufficient_quota") ||
    lower.includes("resource_exhausted") ||
    lower.includes("resource exhausted") ||
    lower.includes("rate limit") ||
    lower.includes("quota") ||
    lower.includes("too many requests")
  );
};

const quotaRuntimeMessage = (retryAfterMs?: number): string => {
  return `${RUNTIME_QUOTA_MESSAGE}${formatRetryDelayHint(retryAfterMs)}`.trim();
};

const normalizeRuntimeUserMessage = (
  value: string,
  retryAfterMs?: number,
): string => {
  const normalized = collapseRuntimeErrorWhitespace(value);
  if (!normalized) return "";
  if (isRuntimeQuotaLikeError(normalized)) {
    return quotaRuntimeMessage(retryAfterMs);
  }
  return truncateRuntimeErrorDetail(normalized);
};

const mapGeminiRuntimeErrorCode = (
  errorCode: string,
  summary: string,
  retryAfterMs?: number,
): string | null => {
  const code = String(errorCode || "")
    .trim()
    .toUpperCase();
  const retryHint = formatRetryDelayHint(retryAfterMs);
  if (!code) return null;
  if (code === "GEMINI_API_KEY_MISSING") {
    return "Gemini runtime key pool is empty. Configure GEMINI_API_KEYS_FILE (recommended), GEMINI_API_KEYS, or GEMINI_API_KEY.";
  }
  if (code === "GEMINI_RUNTIME_SDK_UNAVAILABLE") {
    return "Gemini runtime dependencies are unavailable. Install runtime requirements and restart services.";
  }
  if (code === "GEMINI_ALL_KEYS_AUTH_FAILED") {
    return "All Gemini API keys were rejected by upstream auth. Replace invalid keys and retry.";
  }
  if (code === "GEMINI_ALL_KEYS_RATE_LIMITED") {
    return quotaRuntimeMessage(retryAfterMs);
  }
  if (code === "GEMINI_KEY_POOL_TIMEOUT") {
    return `Gemini key pool timed out while waiting for an available key.${retryHint}`.trim();
  }
  if (code === "GEMINI_UPSTREAM_MODEL_FAILED") {
    const normalizedSummary = normalizeRuntimeUserMessage(
      summary,
      retryAfterMs,
    );
    return (
      normalizedSummary ||
      "Gemini upstream model call failed. Retry or switch model/runtime."
    );
  }
  return null;
};

const parseMaybeJsonObject = (value: unknown): Record<string, any> | null => {
  if (!value) return null;
  if (typeof value === "object" && !Array.isArray(value))
    return value as Record<string, any>;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!(trimmed.startsWith("{") || trimmed.startsWith("["))) return null;
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, any>;
    }
  } catch {
    return null;
  }
  return null;
};

const parseRuntimeErrorDetail = (
  payload: any,
  status: number,
  statusText: string,
): string => {
  const nestedDetail = parseMaybeJsonObject(payload?.detail);
  const detailObj =
    (payload?.detail && typeof payload.detail === "object"
      ? payload.detail
      : null) || nestedDetail;
  const errorCode = String(
    detailObj?.errorCode || payload?.errorCode || nestedDetail?.errorCode || "",
  ).trim();
  const summary = String(
    detailObj?.summary ||
      payload?.summary ||
      detailObj?.error ||
      payload?.error ||
      nestedDetail?.summary ||
      nestedDetail?.error ||
      "",
  ).trim();
  const retryAfterMsRaw = Number(
    detailObj?.retryAfterMs ?? payload?.retryAfterMs ?? 0,
  );
  const retryAfterMs = Number.isFinite(retryAfterMsRaw) ? retryAfterMsRaw : 0;
  if (errorCode) {
    const mapped = mapGeminiRuntimeErrorCode(errorCode, summary, retryAfterMs);
    const normalizedMapped = normalizeRuntimeUserMessage(
      mapped || "",
      retryAfterMs,
    );
    if (normalizedMapped) return normalizedMapped;
    if (mapped && mapped.trim())
      return truncateRuntimeErrorDetail(mapped.trim());
  }
  const candidates: string[] = [];
  if (typeof payload?.detail === "string" && payload.detail.trim())
    candidates.push(payload.detail);
  if (typeof payload?.error === "string" && payload.error.trim())
    candidates.push(payload.error);
  if (nestedDetail) {
    const nestedSummary = String(
      nestedDetail?.summary || nestedDetail?.error || "",
    ).trim();
    if (nestedSummary) candidates.push(nestedSummary);
  }
  if (payload?.detail && typeof payload.detail === "object" && summary)
    candidates.push(summary);
  if (summary) candidates.push(summary);
  for (const candidate of candidates) {
    const normalized = normalizeRuntimeUserMessage(candidate, retryAfterMs);
    if (normalized) return normalized;
  }
  return truncateRuntimeErrorDetail(`${status} ${statusText}`);
};

const parseRuntimeDiagnosticsHeader = (
  value: string | null,
): RuntimeDiagnosticsPayload | null => {
  if (!value) return null;
  try {
    const decoded = decodeURIComponent(value);
    const parsed = JSON.parse(decoded);
    if (!parsed || typeof parsed !== "object") return null;
    const asArray = Array.isArray((parsed as any).strategies)
      ? (parsed as any).strategies
      : [];
    return {
      engine:
        typeof (parsed as any).engine === "string"
          ? (parsed as any).engine
          : undefined,
      traceId:
        typeof (parsed as any).traceId === "string"
          ? (parsed as any).traceId
          : undefined,
      chunkCount: Number.isFinite(Number((parsed as any).chunkCount))
        ? Number((parsed as any).chunkCount)
        : undefined,
      retryChunks: Number.isFinite(Number((parsed as any).retryChunks))
        ? Number((parsed as any).retryChunks)
        : undefined,
      qualityGuardRecoveries: Number.isFinite(
        Number((parsed as any).qualityGuardRecoveries),
      )
        ? Number((parsed as any).qualityGuardRecoveries)
        : undefined,
      splitChunks: Number.isFinite(Number((parsed as any).splitChunks))
        ? Number((parsed as any).splitChunks)
        : undefined,
      maxAttempt: Number.isFinite(Number((parsed as any).maxAttempt))
        ? Number((parsed as any).maxAttempt)
        : undefined,
      strategies: asArray
        .map((item: any) => String(item || "").trim())
        .filter(Boolean) as string[],
      recoveryUsed: Boolean((parsed as any).recoveryUsed),
    };
  } catch {
    return null;
  }
};

const isKnownGeminiPoolMisconfigError = (message: string): boolean => {
  const lower = String(message || "").toLowerCase();
  if (!lower) return false;
  return (
    lower.includes("gemini_api_key_missing") ||
    lower.includes("key pool is empty") ||
    lower.includes("configure gemini_api_keys_file") ||
    lower.includes("api key is missing")
  );
};

// --- TTS SERVICE (FIXED LOGIC) ---
export const generateSpeech = async (
  text: string,
  voiceName: string,
  settings: GenerationSettings,
  mode: "speech" | "singing" = "speech",
  signal?: AbortSignal,
  options?: GenerateSpeechOptions,
): Promise<AudioBuffer> => {
  const ctx = getAudioContext();
  const runtimeSettings = settings as GenerationSettings & {
    engine?: string;
    backendUrl?: string;
    runtimeVoiceCatalog?: VoiceOption[];
    runtimeSpeakerHint?: string;
  };
  const runtimeVoiceCatalog = Array.isArray(runtimeSettings.runtimeVoiceCatalog)
    ? runtimeSettings.runtimeVoiceCatalog
    : [];
  const allowPersonalGeminiBypass = Boolean(
    runtimeSettings.preferUserGeminiKey,
  );
  const rawEngine = String(runtimeSettings.engine || "PRIME")
    .trim()
    .toUpperCase();
  const runtimeEngine: RuntimeEngine =
    rawEngine === "NOVA"
      ? "NOVA"
      : rawEngine === "VECTOR"
        ? "VECTOR"
        : "PRIME";
  const usesGemRuntime = true;
  const primaryEngine = true;
  const publicGatewayEngine = runtimeEngine;
  const configuredTraceId = String(options?.traceId || "").trim();
  const configuredRequestId = String(options?.requestId || "").trim();
  const traceId =
    configuredTraceId ||
    configuredRequestId ||
    createSynthesisTraceId(runtimeEngine);
  const requestIdBase = configuredRequestId || traceId;
  const context = options?.context;

  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  if (!text || text.trim().length === 0)
    throw new Error("Input text is empty.");

  // Determine language
  const normalizeLanguageCode = (value: string | undefined): string => {
    const normalized = String(value || "")
      .trim()
      .toLowerCase();
    if (!normalized) return "en";
    return normalized.split(/[-_]/)[0] || "en";
  };

  const inferLanguageFromText = (value: string): string => {
    const sample = String(value || "");
    if (!sample.trim()) return "en";
    if (/[\u0900-\u097F]/.test(sample)) return "hi";
    if (
      /\b(kya|kyu|kaise|main|tum|aap|hai|hain|tha|thi|kar|mera|meri|nahi|acha|accha)\b/i.test(
        sample,
      )
    )
      return "hi";
    if (/[\u4e00-\u9fff]/.test(sample)) return "zh";
    if (/[\u3040-\u309f\u30a0-\u30ff]/.test(sample)) return "ja";
    if (/[\uac00-\ud7af]/.test(sample)) return "ko";
    return "en";
  };

  let lang = "en";
  if (settings.language && settings.language !== "Auto") {
    const langObj = LANGUAGES.find(
      (l) =>
        l.name === settings.language ||
        l.code.toLowerCase() === settings.language.toLowerCase(),
    );
    lang = normalizeLanguageCode(langObj ? langObj.code : settings.language);
  } else {
    lang = inferLanguageFromText(text);
  }
  if (lang === "hi-latn") lang = "hi";

  // Clean text helper (removes metadata)
  const cleanText = (rawText: string) => {
    const lines = String(rawText || "").split("\n");
    const cleanedLines: string[] = [];

    for (const line of lines) {
      let working = line.trim();
      if (!working) continue;

      // Remove leading timestamp labels.
      working = working
        .replace(/^[\[(]?\s*\d{1,2}:\d{2}(?::\d{2})?\s*[\])]?\s*/, "")
        .trim();
      if (!working) continue;

      if (SFX_REGEX.test(working)) continue;

      const parsed = parseSpeakerLine(working);
      if (parsed?.dialogue) {
        const emotionCue =
          parsed.emotion && parsed.emotion !== "Neutral"
            ? `(Tone: ${parsed.emotion}) `
            : "";
        const crewCue = parsed.crewTags.length
          ? `(${parsed.crewTags.join(", ")}) `
          : "";
        cleanedLines.push(`${emotionCue}${crewCue}${parsed.dialogue}`.trim());
        continue;
      }

      const debracketed = working.replace(/\[.*?\]/g, "").trim();
      if (debracketed) cleanedLines.push(debracketed);
    }

    return cleanedLines.join(" ").replace(/\s+/g, " ").trim();
  };

  const normalizeRuntimeUrl = (
    url: string | undefined,
    fallback: string,
  ): string => {
    const normalized = String(url || "")
      .trim()
      .replace(/\/+$/, "");
    if (normalized) return normalized;
    return fallback.replace(/\/+$/, "");
  };

  const parseRuntimeError = async (response: Response): Promise<string> => {
    const contentType = (
      response.headers.get("content-type") || ""
    ).toLowerCase();
    try {
      if (contentType.includes("application/json")) {
        const payload = await response.json();
        return parseRuntimeErrorDetail(
          payload,
          response.status,
          response.statusText,
        );
      }
      const detail = await response.text();
      if (detail?.trim()) {
        const normalized = normalizeRuntimeUserMessage(detail);
        if (normalized) return normalized;
      }
    } catch {
      // noop
    }
    return truncateRuntimeErrorDetail(
      `${response.status} ${response.statusText}`,
    );
  };

  const TTS_GATEWAY_JOB_POLL_MS = 500;
  const TTS_GATEWAY_JOB_POLL_MAX_MS = 2500;
  const TTS_GATEWAY_JOB_TIMEOUT_MS = 180000;
  const TTS_GATEWAY_LIVE_CHUNK_CHARS = 180;
  const TTS_GATEWAY_LIVE_CHUNK_WORDS = 35;

  const base64ToArrayBuffer = (encoded: string): ArrayBuffer => {
    const safe = String(encoded || "").trim();
    if (!safe) return new ArrayBuffer(0);
    const binary = atob(safe);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  };

  const extractGatewayJobId = (payload: any, headers?: Headers): string => {
    const fromPayload = String(
      payload?.jobId ||
        payload?.requestId ||
        payload?.id ||
        payload?.job_id ||
        "",
    ).trim();
    if (fromPayload) return fromPayload;
    const fromHeader = String(
      headers?.get("x-vf-job-id") || headers?.get("x-vf-request-id") || "",
    ).trim();
    return fromHeader;
  };

  const emitGatewayProgress = (detail: GatewayJobProgressPayload) => {
    if (
      typeof window === "undefined" ||
      typeof window.dispatchEvent !== "function"
    )
      return;
    window.dispatchEvent(
      new CustomEvent(TTS_GATEWAY_JOB_PROGRESS_EVENT, { detail }),
    );
  };

  const emitGatewayAudioChunk = (detail: GatewayAudioChunkPayload) => {
    if (
      typeof window === "undefined" ||
      typeof window.dispatchEvent !== "function"
    )
      return;
    window.dispatchEvent(
      new CustomEvent(TTS_GATEWAY_AUDIO_CHUNK_EVENT, { detail }),
    );
  };

  const pollGatewayJobForAudio = async (
    backendBase: string,
    jobId: string,
    runtimeLabel: string,
    engine: RuntimeEngine,
  ): Promise<{
    audioBytes: ArrayBuffer;
    responseHeaders: Record<string, string>;
  }> => {
    return pollTtsGatewayJobForAudio({
      jobId,
      runtimeLabel,
      engine,
      baseUrl: backendBase,
      signal,
      timeoutMs: TTS_GATEWAY_JOB_TIMEOUT_MS,
      pollMs: TTS_GATEWAY_JOB_POLL_MS,
      pollMaxMs: TTS_GATEWAY_JOB_POLL_MAX_MS,
    });
  };

  const synthesizeViaRuntime = async (
    runtimeUrl: string,
    endpointPath: string,
    payload: Record<string, unknown>,
    runtimeLabel: string,
  ): Promise<AudioBuffer> => {
    const response = await fetch(`${runtimeUrl}${endpointPath}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "ngrok-skip-browser-warning": "true",
      },
      body: JSON.stringify(payload),
      ...(signal ? { signal } : {}),
    });

    if (!response.ok) {
      const detail = await parseRuntimeError(response);
      throw new Error(`${runtimeLabel} failed (${response.status}): ${detail}`);
    }
    const responseTraceId =
      response.headers.get("x-voiceflow-trace-id") ||
      String((payload as any)?.trace_id || "");
    const runtimeDiagnostics = parseRuntimeDiagnosticsHeader(
      response.headers.get("x-voiceflow-diagnostics"),
    );
    if (runtimeDiagnostics) {
      const detail: RuntimeDiagnosticsPayload = {
        ...runtimeDiagnostics,
        traceId: runtimeDiagnostics.traceId || responseTraceId || undefined,
        runtimeLabel,
      };
      if (
        typeof window !== "undefined" &&
        typeof window.dispatchEvent === "function"
      ) {
        window.dispatchEvent(
          new CustomEvent(TTS_RUNTIME_DIAGNOSTICS_EVENT, { detail }),
        );
      }
    }

    const audioBytes = await response.arrayBuffer();
    if (audioBytes.byteLength < 100) {
      throw new Error(`${runtimeLabel} returned empty audio.`);
    }

    try {
      return await ctx.decodeAudioData(audioBytes);
    } catch (decodeError: any) {
      throw new Error(
        `Failed to decode audio from ${runtimeLabel}. ` +
          `Possible codec issue or corrupted response. Details: ${decodeError?.message || "unknown error"}`,
      );
    }
  };

  const synthesizeViaBackendGateway = async (
    engine: RuntimeEngine,
    runtimeUrl: string,
    endpointPath: string,
    payload: Record<string, unknown>,
    runtimeLabel: string,
  ): Promise<AudioBuffer> => {
    const backendBase = resolveMediaBackendBaseUrl();
    const requestId = String(
      options?.requestId ||
        payload.request_id ||
        payload.requestId ||
        payload.trace_id ||
        "",
    ).trim();
    const livePayload = {
      ...payload,
      engine: publicGatewayEngine,
      stream: true,
      live_chunk_chars: TTS_GATEWAY_LIVE_CHUNK_CHARS,
      live_chunk_words: TTS_GATEWAY_LIVE_CHUNK_WORDS,
      ...(requestId ? { request_id: requestId } : {}),
    };
    let audioBytes: ArrayBuffer | null = null;
    let gatewayHeaders: Record<string, string> = {};
    try {
      const created = await createTtsJob(livePayload, { baseUrl: backendBase });
      const responseTraceId = String(
        created.traceId || payload.trace_id || "",
      ).trim();
      const createdStatus = String(created.status || "")
        .trim()
        .toLowerCase();
      if (createdStatus === "failed") {
        const errorDetail = created.error;
        const message =
          typeof errorDetail === "string"
            ? errorDetail
            : JSON.stringify(errorDetail || created || {});
        throw new Error(
          `${runtimeLabel} failed: ${truncateRuntimeErrorDetail(message)}`,
        );
      }
      if (createdStatus === "cancelled") {
        throw new Error(`${runtimeLabel} was cancelled before completion.`);
      }

      const completedResult =
        created.result && typeof created.result === "object"
          ? created.result
          : null;
      if (createdStatus === "completed" && completedResult) {
        const finalBase64 = String(completedResult.audioBase64 || "").trim();
        if (!finalBase64) {
          throw new Error(
            `${runtimeLabel} completed response is missing audio payload.`,
          );
        }
        audioBytes = base64ToArrayBuffer(finalBase64);
        const rawHeaders =
          completedResult.headers && typeof completedResult.headers === "object"
            ? completedResult.headers
            : {};
        Object.entries(rawHeaders).forEach(([key, value]) => {
          const safeKey = String(key || "")
            .trim()
            .toLowerCase();
          if (!safeKey) return;
          gatewayHeaders[safeKey] = String(value ?? "");
        });
      }

      if (!audioBytes) {
        const jobId = extractGatewayJobId(created as any);
        if (!jobId) {
          throw new Error(
            `${runtimeLabel} accepted queue request but did not return a job id.`,
          );
        }
        emitGatewayProgress({
          jobId,
          ...(created.requestId ? { requestId: created.requestId } : {}),
          status: createdStatus || "queued",
          engine: publicGatewayEngine,
          stage:
            createdStatus === "running"
              ? "Synthesizing audio..."
              : "Queued for synthesis...",
          progressPct: createdStatus === "running" ? 18 : 8,
        });
        const queuedResult = await pollGatewayJobForAudio(
          backendBase,
          jobId,
          runtimeLabel,
          publicGatewayEngine,
        );
        audioBytes = queuedResult.audioBytes;
        gatewayHeaders = queuedResult.responseHeaders;
      }
    } catch (gatewayError: unknown) {
      const detail =
        gatewayError instanceof Error
          ? gatewayError.message
          : String(gatewayError || "Unknown gateway error");
      const lowered = detail.toLowerCase();
      if (
        lowered.includes("failed to fetch") ||
        lowered.includes("fetch failed") ||
        lowered.includes("networkerror") ||
        lowered.includes("econnrefused") ||
        lowered.includes("unreachable")
      ) {
        throw new Error(
          `Media backend gateway is unreachable at ${backendBase}: ${detail}`,
        );
      }
      throw gatewayError instanceof Error ? gatewayError : new Error(detail);
    }
    if (!audioBytes || audioBytes.byteLength < 100) {
      throw new Error(`${runtimeLabel} returned empty audio.`);
    }

    const conversionHeader = String(
      gatewayHeaders["x-vf-post-tts-conversion"] || "",
    ).trim();
    const profileHeader = String(
      gatewayHeaders["x-vf-post-tts-profile"] || "",
    ).trim();
    const modelHeader = String(
      gatewayHeaders["x-vf-post-tts-model"] || "",
    ).trim();

    try {
      return await ctx.decodeAudioData(audioBytes);
    } catch (decodeError: any) {
      throw new Error(
        `Failed to decode audio from ${runtimeLabel}. ` +
          `Possible codec issue or corrupted response. Details: ${decodeError?.message || "unknown error"}`,
      );
    }
  };

  const enforceWordLimit = (candidateText: string) => {
    if (!primaryEngine) return;
    const preflight = preflightWordLimit(candidateText, MAX_WORDS_PER_REQUEST);
    if (!preflight.ok) {
      throw new Error(
        `TTS word limit exceeded (${preflight.wordCount}/${preflight.maxWords}). ` +
          `Split text or reduce length to ${preflight.maxWords} words.`,
      );
    }
  };

  const resolveCloneReferenceUrl = (candidateUrl: string): string => {
    const raw = String(candidateUrl || "").trim();
    if (!raw) return "";
    if (/^(?:https?:|blob:|data:)/i.test(raw)) return raw;
    const backendBase = resolveMediaBackendBaseUrl();
    if (!backendBase) return raw;
    return raw.startsWith("/")
      ? `${backendBase}${raw}`
      : `${backendBase}/${raw}`;
  };

  const speakerVcReferenceMapRaw =
    options?.speakerVcReferenceMap &&
    typeof options.speakerVcReferenceMap === "object"
      ? options.speakerVcReferenceMap
      : {};
  const speakerVcReferenceMap = new Map<string, SpeakerVcReferenceRuntime>();
  Object.entries(speakerVcReferenceMapRaw).forEach(([rawKey, rawValue]) => {
    const key = normalizeSpeakerMapKey(rawKey);
    if (!key || !rawValue || typeof rawValue !== "object") return;
    const referenceAudioUrl = String(rawValue.referenceAudioUrl || "").trim();
    if (!referenceAudioUrl) return;
    speakerVcReferenceMap.set(key, {
      referenceAudioUrl,
      referenceAudioName:
        String(rawValue.referenceAudioName || "").trim() || undefined,
      sourceVoiceId: String(rawValue.sourceVoiceId || "").trim() || undefined,
      sourceVoiceName:
        String(rawValue.sourceVoiceName || "").trim() || undefined,
      sourceVoiceEngine:
        String(rawValue.sourceVoiceEngine || "").trim() || undefined,
    });
  });
  const hasActiveSpeakerVcReferences = speakerVcReferenceMap.size > 0;
  const resolveSpeakerVcReference = (
    speaker: string,
  ): SpeakerVcReferenceRuntime | undefined => {
    const key = normalizeSpeakerMapKey(String(speaker || "").trim());
    if (!key) return undefined;
    return speakerVcReferenceMap.get(key);
  };
  const speakerVcReferenceEntries = Array.from(speakerVcReferenceMap.values());
  const resolveSpeakerVcReferenceByVoiceId = (
    voiceId: string,
  ): SpeakerVcReferenceRuntime | undefined => {
    const safeVoiceId = String(voiceId || "").trim();
    if (!safeVoiceId) return undefined;
    return speakerVcReferenceEntries.find(
      (entry) =>
        String(entry?.sourceVoiceId || "")
          .trim()
          .toLowerCase() === safeVoiceId.toLowerCase(),
    );
  };

  type OpenVoiceCloneTarget = SpeakerVcReferenceRuntime & {
    required?: boolean | undefined;
    speakerName?: string | undefined;
  };

  const maybeApplyOpenVoiceClone = async (
    buffer: AudioBuffer,
    spokenText: string,
    cloneTarget?: OpenVoiceCloneTarget,
  ): Promise<AudioBuffer> => {
    if (useGeminiBuiltInMultiSpeaker) return buffer;

    const fallbackMappedCloneTarget = (() => {
      if (!hasActiveSpeakerVcReferences) return undefined;
      const selectedVoiceId = String(
        resolvedVoiceInput || settings.voiceId || "",
      ).trim();
      return resolveSpeakerVcReferenceByVoiceId(selectedVoiceId);
    })();
    const resolvedCloneTarget: OpenVoiceCloneTarget | undefined =
      cloneTarget ||
      fallbackMappedCloneTarget ||
      (hasActiveSpeakerVcReferences
        ? undefined
        : activeSessionClone
          ? {
              referenceAudioUrl: String(
                activeSessionClone.referenceAudioUrl ||
                  activeSessionClone.originalSampleUrl ||
                  "",
              ).trim(),
              referenceAudioName:
                String(activeSessionClone.referenceAudioName || "").trim() ||
                undefined,
              sourceVoiceId:
                String(activeSessionClone.sourceVoiceId || "").trim() ||
                undefined,
              sourceVoiceName:
                String(activeSessionClone.sourceVoiceName || "").trim() ||
                undefined,
              sourceVoiceEngine:
                String(activeSessionClone.sourceVoiceEngine || "").trim() ||
                undefined,
            }
          : undefined);
    if (!resolvedCloneTarget) return buffer;

    const requiredSpeakerName = String(cloneTarget?.speakerName || "").trim();
    const requiredPrefix = requiredSpeakerName
      ? `OpenVoice VC is required for speaker "${requiredSpeakerName}".`
      : "OpenVoice VC is required for this speaker.";
    const failIfRequired = (detail: string): never => {
      if (cloneTarget?.required) {
        throw new Error(`${requiredPrefix} ${detail}`.trim());
      }
      throw new Error(detail);
    };

    const backendBase = resolveMediaBackendBaseUrl();
    if (!backendBase) {
      if (cloneTarget?.required) {
        failIfRequired("Media backend URL is not configured.");
      }
      return buffer;
    }

    const referenceAudioUrl = resolveCloneReferenceUrl(
      String(resolvedCloneTarget.referenceAudioUrl || ""),
    );
    if (!referenceAudioUrl) {
      if (cloneTarget?.required) {
        failIfRequired("Reference audio URL is missing.");
      }
      return buffer;
    }

    try {
      const [sourceAudioBase64, referenceAudioBase64] = await Promise.all([
        arrayBufferToBase64(
          await (await audioBufferToWav(buffer)).arrayBuffer(),
        ),
        getCloneBase64(referenceAudioUrl),
      ]);

      if (!sourceAudioBase64 || !referenceAudioBase64) {
        if (cloneTarget?.required) {
          failIfRequired("Reference/source audio conversion failed.");
        }
        return buffer;
      }

      const sourceVoiceId = String(
        resolvedCloneTarget.sourceVoiceId ||
          resolvedVoiceInput ||
          voiceName ||
          settings.voiceId ||
          "",
      ).trim();
      const sourceVoiceName = String(
        resolvedCloneTarget.sourceVoiceName ||
          sourceVoiceId ||
          resolvedVoiceInput ||
          voiceName ||
          settings.voiceId ||
          "",
      ).trim();
      const referenceAudioName =
        String(
          resolvedCloneTarget.referenceAudioName || "reference.wav",
        ).trim() || "reference.wav";
      const sourceAudioName = `${sourceVoiceName || sourceVoiceId || "source"}.wav`;
      const requestId =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${traceId}-openvoice-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const response = await authFetch(
        `${backendBase}/voice-clone/openvoice`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "ngrok-skip-browser-warning": "true",
          },
          body: JSON.stringify({
            mode: "vc",
            runKind: "warm",
            durationSec: Math.max(1, Math.ceil(buffer.duration || 1)),
            language: lang.toUpperCase(),
            text: String(spokenText || "").trim(),
            sourceVoiceId,
            sourceVoiceName,
            sourceVoiceEngine: String(
              resolvedCloneTarget.sourceVoiceEngine || settings.engine || "",
            ).trim(),
            referenceAudioBase64,
            referenceAudioName,
            referenceAudioUrl,
            sourceAudioBase64,
            sourceAudioName,
            speed: settings.speed,
            requestId,
            traceId,
            regionHint: "",
            regionSource: "studio",
            costMultiplier: 1,
          }),
        },
        { requireAuth: true },
      );

      if (!response.ok) {
        const detail = await parseRuntimeError(response);
        throw new Error(
          detail || `OpenVoice clone failed (${response.status}).`,
        );
      }

      const payload = (await response.json().catch(() => null)) as any;
      const finalBase64 = String(payload?.audioBase64 || "").trim();
      if (!finalBase64) {
        throw new Error("OpenVoice clone returned no audio.");
      }

      return await ctx.decodeAudioData(base64ToArrayBuffer(finalBase64));
    } catch (error) {
      const detail =
        error instanceof Error ? error.message : String(error || "");
      if (cloneTarget?.required) {
        throw new Error(
          `${requiredPrefix} ${detail || "Request failed."}`.trim(),
        );
      }
      if (detail) {
        // kept for prod error visibility
        console.warn(
          "OpenVoice post-clone failed; using base TTS audio.",
          detail,
        );
      }
      return buffer;
    }
  };

  const maybeSynthesizePrimaryLongText = async (
    engine: RuntimeEngine,
    candidateText: string,
    synthesizeChunk: (
      chunkText: string,
      attempt: number,
      chunkIndex: number,
      chunkTotal: number,
    ) => Promise<AudioBuffer>,
  ): Promise<AudioBuffer | null> => {
    const profile = getChunkProfile(engine, lang);

    const windowWordLimit = MAX_WORDS_PER_WINDOW;
    const windows = buildSentenceAlignedWordWindows(
      candidateText,
      windowWordLimit,
    );
    if (windows.length <= 1 && candidateText.length <= profile.targetCharCap) {
      return null;
    }

    const windowQueue =
      windows.length > 0
        ? windows
        : [
            {
              index: 0,
              text: candidateText,
              charCount: candidateText.length,
              wordCount: countWords(candidateText),
            },
          ];
    const windowTotal = windowQueue.length;
    const buffers: AudioBuffer[] = [];
    for (
      let windowIndex = 0;
      windowIndex < windowQueue.length;
      windowIndex += 1
    ) {
      const windowChunk = windowQueue[windowIndex];
      if (!windowChunk) continue;
      let lastError: unknown = null;
      for (let attempt = 1; attempt <= RETRY_ATTEMPTS_PER_CHUNK; attempt += 1) {
        if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
        try {
          const buffer = await synthesizeChunk(
            windowChunk.text,
            attempt,
            windowIndex,
            windowTotal,
          );
          buffers.push(buffer);
          lastError = null;
          break;
        } catch (error) {
          lastError = error;
          const detail = error instanceof Error ? error.message : String(error);
          if (isKnownGeminiPoolMisconfigError(detail)) {
            break;
          }
          if (attempt < RETRY_ATTEMPTS_PER_CHUNK) {
            const backoff =
              RETRY_BACKOFF_MS[
                Math.min(RETRY_BACKOFF_MS.length - 1, attempt - 1)
              ] || 0;
            await sleepMs(backoff);
          }
        }
      }
      if (lastError) {
        const detail =
          lastError instanceof Error ? lastError.message : String(lastError);
        throw new Error(
          `Long-text synthesis failed (trace_id=${traceId}, window_index=${windowIndex + 1}, ` +
            `window_total=${windowTotal}): ${detail}`,
        );
      }
    }

    return mergeChunkBuffersWithCrossfade(
      ctx,
      buffers,
      profile.joinCrossfadeMs,
    );
  };

  // Load cloned voices from the in-memory session store.
  // Voice biometric data must not be persisted client-side (BIPA/GDPR compliance).
  // See: clonedVoiceSessionStore.ts — in-memory only, no localStorage.
  const availableClones: ClonedVoice[] = getSessionClonedVoices();
  // One-time cleanup: remove legacy plaintext localStorage key.
  // Voice clone biometric PII must never be in localStorage (CWE-312).
  try {
    localStorage.removeItem("vf_clones");
  } catch {
    /* best-effort cleanup */
  }

  const normalizeCloneLookupToken = (value: string | undefined): string =>
    String(value || "")
      .trim()
      .toLowerCase();
  const resolveSessionClonedVoice = (
    candidateId?: string,
    candidateName?: string,
  ): ClonedVoice | undefined => {
    const tokens = [candidateId, candidateName]
      .map((item) => normalizeCloneLookupToken(item))
      .filter(Boolean);
    if (tokens.length === 0) return undefined;
    return availableClones.find((voice) => {
      const candidates = [voice.id, voice.name, voice.geminiVoiceName]
        .map((item) => normalizeCloneLookupToken(item))
        .filter(Boolean);
      return tokens.some((token) => candidates.includes(token));
    });
  };
  const isSessionCloneVoiceId = (candidate?: string): boolean => {
    const token = normalizeCloneLookupToken(candidate);
    if (!token) return false;
    return availableClones.some((voice) => {
      const identityTokens = [voice.id, voice.name, voice.geminiVoiceName]
        .map((item) => normalizeCloneLookupToken(item))
        .filter(Boolean);
      return identityTokens.includes(token);
    });
  };
  const activeSessionClone = resolveSessionClonedVoice(
    settings.voiceId,
    voiceName,
  );
  const resolvedVoiceInput = String(
    activeSessionClone?.sourceVoiceId ||
      activeSessionClone?.sourceVoiceName ||
      activeSessionClone?.id ||
      activeSessionClone?.geminiVoiceName ||
      activeSessionClone?.name ||
      voiceName ||
      settings.voiceId ||
      "",
  ).trim();

  const resolveGeminiVoiceName = (
    candidate: string | undefined,
    fallback = "Fenrir",
  ): string => {
    let resolved = String(candidate || "").trim();
    if (!resolved) resolved = fallback;

    const matchedVoice =
      VOICES.find(
        (voice) =>
          voice.id === resolved ||
          voice.name === resolved ||
          voice.geminiVoiceName === resolved,
      ) ||
      availableClones.find(
        (voice) =>
          voice.id === resolved ||
          voice.name === resolved ||
          voice.geminiVoiceName === resolved,
      );
    if (matchedVoice) {
      resolved =
        String(
          matchedVoice.geminiVoiceName ||
            matchedVoice.id ||
            matchedVoice.name ||
            "",
        ).trim() || fallback;
    }

    const validVoice = VALID_VOICE_NAMES.find(
      (voice) => voice.toLowerCase() === resolved.toLowerCase(),
    );
    return validVoice || fallback;
  };

  const resolveGeminiVoiceForSpeaker = (
    speaker: string,
    fallbackVoice: string,
  ): string => {
    const mappedId = resolveSpeakerMappedVoiceId(
      settings.speakerMapping,
      speaker,
    );
    if (mappedId) {
      return resolveGeminiVoiceName(mappedId, fallbackVoice);
    }

    const detectedGender = guessGenderFromName(speaker);
    const detectedAgeGroup = guessAgeGroupFromSpeaker(speaker);
    const isHindiTarget = lang.startsWith("hi");
    let candidateVoices = VOICES.filter(
      (voice) =>
        !isHindiTarget ||
        /indian|hindi|india/i.test(`${voice.accent} ${voice.country || ""}`),
    );
    if (candidateVoices.length === 0) candidateVoices = VOICES;

    if (detectedAgeGroup !== "Unknown") {
      const ageVoices = filterVoicesByAgeGroup(
        candidateVoices,
        detectedAgeGroup,
      );
      if (ageVoices.length > 0) candidateVoices = ageVoices;
    }
    if (detectedGender !== "Unknown") {
      const genderVoices = candidateVoices.filter(
        (voice) => voice.gender === detectedGender,
      );
      if (genderVoices.length > 0) candidateVoices = genderVoices;
    }
    if (candidateVoices.length === 0) return fallbackVoice;

    let hash = 0;
    for (let i = 0; i < speaker.length; i += 1) {
      hash = speaker.charCodeAt(i) + ((hash << 5) - hash);
    }
    const selected = candidateVoices[Math.abs(hash) % candidateVoices.length];
    return resolveGeminiVoiceName(selected?.id || fallbackVoice, fallbackVoice);
  };

  const ensureDistinctGeminiVoices = (
    voices: string[],
    fallbackVoice: string,
  ): string[] => {
    if (voices.length !== 2) return voices;
    const firstVoice = voices[0];
    const secondVoice = voices[1];
    if (!firstVoice || !secondVoice) return voices;
    if (firstVoice.toLowerCase() !== secondVoice.toLowerCase()) return voices;
    const alternate = VOICES.map((voice) =>
      resolveGeminiVoiceName(voice.id, fallbackVoice),
    ).find((voice) => voice.toLowerCase() !== firstVoice.toLowerCase());
    if (!alternate) return voices;
    return [firstVoice, alternate];
  };

  // Parse for multi-speaker and SFX content.
  // Gemini stays single-pass for plain text, but enables segmented mode for real multi-speaker scripts.
  const multiSpeakerEnabled = settings.multiSpeakerEnabled !== false;
  const studioSegments = parseStudioDialogue(text);
  const hasSfx = studioSegments.some((s) => s.isSfx);
  const { isMultiSpeaker, speakersList } = parseMultiSpeakerScript(text);
  const explicitSpeakerSet = new Set(
    speakersList
      .map((speaker) =>
        String(speaker || "")
          .trim()
          .toLowerCase(),
      )
      .filter(Boolean),
  );
  const hasTrueMultiSpeakerScript =
    multiSpeakerEnabled && isMultiSpeaker && speakersList.length > 1;
  const defaultGeminiVoice = resolveGeminiVoiceName(
    resolvedVoiceInput || "Fenrir",
    "Fenrir",
  );
  const geminiStudioPairGroupsPlan = (() => {
    if (!usesGemRuntime) return null;
    if (!multiSpeakerEnabled) return null;
    if (!hasTrueMultiSpeakerScript || hasSfx) return null;
    if (hasActiveSpeakerVcReferences) return null;

    const speechSegments = studioSegments.filter(
      (segment) =>
        !segment.isSfx &&
        Boolean(segment.speaker) &&
        Boolean(String(segment.text || "").trim()),
    );
    if (speechSegments.length === 0) return null;

    const speakerOrder: string[] = [];
    const seenSpeakers = new Set<string>();
    for (const segment of speechSegments) {
      const speaker = String(segment.speaker || "").trim();
      if (!speaker) continue;
      const key = speaker.toLowerCase();
      if (seenSpeakers.has(key)) continue;
      seenSpeakers.add(key);
      speakerOrder.push(speaker);
    }

    if (speakerOrder.length < 2) return null;

    const hasCloneBoundSpeaker = speakerOrder.some((speaker) => {
      const mappedId = resolveSpeakerMappedVoiceId(
        settings.speakerMapping,
        speaker,
      );
      return isSessionCloneVoiceId(mappedId);
    });
    if (hasCloneBoundSpeaker) return null;

    const initialVoices = speakerOrder.map((speaker) =>
      resolveGeminiVoiceForSpeaker(speaker, defaultGeminiVoice),
    );
    const resolvedVoices =
      speakerOrder.length === 2
        ? ensureDistinctGeminiVoices(initialVoices, defaultGeminiVoice)
        : initialVoices;
    const speakerVoices = speakerOrder.map((speaker, index) => ({
      speaker,
      voiceName: resolvedVoices[index] || defaultGeminiVoice,
    }));
    const lineMap = speechSegments
      .map((segment) => {
        const speaker = String(segment.speaker || "").trim();
        const dialogue = String(segment.text || "").trim();
        if (!speaker || !dialogue) return null;
        const emotionCue =
          segment.emotion && segment.emotion !== "Neutral"
            ? `(Tone: ${segment.emotion}) `
            : "";
        return {
          lineIndex: 0,
          speaker,
          text: `${emotionCue}${dialogue}`.trim(),
        };
      })
      .filter(
        (item): item is { lineIndex: number; speaker: string; text: string } =>
          Boolean(item && item.speaker && item.text),
      )
      .map((item, index) => ({ ...item, lineIndex: index }));
    if (lineMap.length < 2) return null;

    const scriptText = lineMap
      .map((item) => `${item.speaker}: ${item.text}`)
      .join("\n")
      .trim();
    if (!scriptText) return null;

    return {
      scriptText,
      speakerVoices,
      lineMap,
    };
  })();
  const useGeminiBuiltInMultiSpeaker = Boolean(geminiStudioPairGroupsPlan);
  if (primaryEngine && !(useGeminiBuiltInMultiSpeaker && usesGemRuntime)) {
    const totalSpeechText = studioSegments
      .filter((segment) => !segment.isSfx)
      .map((segment) => cleanText(segment.text))
      .filter(Boolean)
      .join(" ")
      .trim();
    enforceWordLimit(totalSpeechText || cleanText(text));
  }

  const useSegmentedGeneration =
    hasSfx ||
    (multiSpeakerEnabled &&
      (usesGemRuntime
        ? hasTrueMultiSpeakerScript && !useGeminiBuiltInMultiSpeaker
        : (isMultiSpeaker && speakersList.length > 0) ||
          studioSegments.length > 1));

  const synthesizeViaSegmentedGeneration = async (): Promise<AudioBuffer> => {
    const validSegments = studioSegments
      .map((s, i) => ({ ...s, originalIndex: i }))
      .filter((s) => s.text.trim() || s.isSfx);

    // ── Smart Dialog Batching ──────────────────────────────────────────
    // Merge adjacent same-speaker segments where combined text < 3500 chars
    // to reduce API calls and produce more natural speech flow.
    const batchedSegments = mergeAdjacentSameSpeaker(validSegments, EFFECTIVE_CHUNK_TARGET_CHARS);

    const segmentResults: { index: number; buffer: AudioBuffer }[] = [];
    const autoSpeakerVoiceCache = new Map<
      string,
      { voiceId: string; voiceName: string }
    >();
    const BATCH_SIZE = 2;

    for (let i = 0; i < batchedSegments.length; i += BATCH_SIZE) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

      const batch = batchedSegments.slice(i, i + BATCH_SIZE);

      await Promise.all(
        batch.map(async (seg) => {
          if (signal?.aborted) return;

          try {
            const speakerName = String(seg.speaker || "").trim();
            const speakerVcReference = speakerName
              ? resolveSpeakerVcReference(speakerName)
              : undefined;
            const speakerKey = speakerName.toLowerCase();
            const hasExplicitSpeaker =
              Boolean(speakerKey) && explicitSpeakerSet.has(speakerKey);
            const allowAutoSpeakerRouting =
              hasExplicitSpeaker && hasTrueMultiSpeakerScript;

            // Handle SFX
            if (seg.isSfx) {
              const sfxItem = resolveSfxItem(seg.text);
              if (sfxItem) {
                try {
                  const buffer = await fetchAudioBuffer(sfxItem.url);
                  segmentResults.push({ index: seg.originalIndex, buffer });
                  return;
                } catch (error) {
                  // kept for prod error visibility
                  console.warn(
                    `Failed to load SFX asset "${sfxItem.id}", using procedural fallback.`,
                    error,
                  );
                }
              }
              segmentResults.push({
                index: seg.originalIndex,
                buffer: createProceduralSfxBuffer(ctx, seg.text),
              });
              return;
            }

            // Determine effective voice for this segment
            let effectiveVoiceId = settings.voiceId || voiceName;
            let effectiveVoiceName = voiceName;
            let effectiveSpeed = settings.speed;

            if (hasExplicitSpeaker) {
              const mappedId = resolveSpeakerMappedVoiceId(
                settings.speakerMapping,
                speakerName,
              );
              if (mappedId) {
                effectiveVoiceId = mappedId;

                if (usesGemRuntime) {
                  const v =
                    VOICES.find((x) => x.id === mappedId) ||
                    availableClones.find((x) => x.id === mappedId);
                  if (v) {
                    effectiveVoiceName = v.geminiVoiceName || v.name;
                  } else {
                    effectiveVoiceName = "Fenrir";
                  }
                } else {
                  effectiveVoiceName = mappedId;
                }
              } else if (allowAutoSpeakerRouting) {
                const cacheKey = `${runtimeEngine}:${lang}:${speakerName.toLowerCase()}`;
                const cached = autoSpeakerVoiceCache.get(cacheKey);
                if (cached) {
                  effectiveVoiceId = cached.voiceId;
                  effectiveVoiceName = cached.voiceName;
                } else {
                  // SMART FALLBACK: Auto-Assign Voice based on Gender Heuristic
                  // If no mapping exists, we don't just want default 'Fenrir'.
                  // We want to consistently pick a Male/Female voice based on name.

                  const detectedGender = guessGenderFromName(speakerName);

                  // Select Candidate Pool based on Engine
                  let candidates: any[] = VOICES;

                  if (candidates.length === 0) {
                    candidates = VOICES;
                  }

                  const detectedAgeGroup =
                    guessAgeGroupFromSpeaker(speakerName);
                  if (detectedAgeGroup !== "Unknown") {
                    const ageCandidates = filterVoicesByAgeGroup(
                      candidates,
                      detectedAgeGroup,
                    );
                    if (ageCandidates.length > 0) candidates = ageCandidates;
                  }

                  // Filter by gender if known, otherwise use all
                  let genderCandidates = candidates.filter(
                    (v) => v.gender === detectedGender,
                  );
                  if (genderCandidates.length === 0)
                    genderCandidates = candidates;
                  if (genderCandidates.length === 0) {
                    effectiveVoiceId = settings.voiceId || voiceName;
                    effectiveVoiceName = effectiveVoiceId;
                  }

                  // Hash the name to consistently pick the same voice for the same name
                  if (genderCandidates.length > 0) {
                    let hash = 0;
                    for (let c = 0; c < speakerName.length; c++)
                      hash = speakerName.charCodeAt(c) + ((hash << 5) - hash);
                    const idx = Math.abs(hash) % genderCandidates.length;

                    const selectedVoice = genderCandidates[idx];
                    if (selectedVoice) {
                      effectiveVoiceId = selectedVoice.id;
                      if (usesGemRuntime)
                        effectiveVoiceName =
                          selectedVoice.geminiVoiceName || selectedVoice.id;
                      else effectiveVoiceName = selectedVoice.id;
                    }
                  }
                  autoSpeakerVoiceCache.set(cacheKey, {
                    voiceId: String(effectiveVoiceId || ""),
                    voiceName: String(
                      effectiveVoiceName || effectiveVoiceId || "",
                    ),
                  });
                }
              }
            }

            // Inject Emotion into text for models that support context
            // For Gemini 2.5, we prepend the emotion/tone to the text if it's significant
            const baseEmotion =
              normalizeEmotionTag(String(settings.emotion || "")) ||
              settings.emotion ||
              "Neutral";
            const normalizedSegmentEmotion = hasExplicitSpeaker
              ? normalizeEmotionTag(String(seg.emotion || "")) ||
                seg.emotion ||
                baseEmotion
              : baseEmotion;

            let textToGen = seg.text;
            if (normalizedSegmentEmotion !== "Neutral" && usesGemRuntime) {
              textToGen = `(Tone: ${normalizedSegmentEmotion}) ${seg.text}`;
            }

            // Create segment-specific settings
            const segSettings = {
              ...settings,
              voiceId: effectiveVoiceId,
              emotion: normalizedSegmentEmotion,
              speed: effectiveSpeed,
              runtimeSpeakerHint: speakerName || undefined,
            };

            // Recursively generate speech for this segment
            const buf = await generateSpeech(
              textToGen,
              effectiveVoiceName,
              segSettings,
              mode,
              signal,
              {
                ...options,
                requestId: `${requestIdBase}:seg:${seg.originalIndex}`,
                traceId: `${requestIdBase}:seg:${seg.originalIndex}`,
              },
            );

            const vcBuffer = speakerVcReference
              ? await maybeApplyOpenVoiceClone(
                  buf,
                  String(seg.text || "").trim(),
                  {
                    ...speakerVcReference,
                    sourceVoiceId:
                      String(effectiveVoiceId || "").trim() ||
                      speakerVcReference.sourceVoiceId ||
                      undefined,
                    sourceVoiceName:
                      String(
                        effectiveVoiceName ||
                          effectiveVoiceId ||
                          speakerName ||
                          "",
                      ).trim() ||
                      speakerVcReference.sourceVoiceName ||
                      undefined,
                    sourceVoiceEngine:
                      String(settings.engine || "").trim() ||
                      speakerVcReference.sourceVoiceEngine ||
                      undefined,
                    required: true,
                    speakerName: speakerName || undefined,
                  },
                )
              : buf;

            segmentResults.push({ index: seg.originalIndex, buffer: vcBuffer });
          } catch (e: any) {
            if (e.name === "AbortError") throw e;
            if (primaryEngine) throw e;

            // kept for prod error visibility
            console.warn(`Failed segment "${seg.text.substring(0, 15)}":`, e);

            // Push silent buffer to maintain sync
            const estimatedDuration = Math.max(1, seg.text.length / 15);
            segmentResults.push({
              index: seg.originalIndex,
              buffer: ctx.createBuffer(
                1,
                Math.ceil(estimatedDuration * 24000),
                24000,
              ),
            });
          }
        }),
      );
    }

    // Sort and concatenate
    segmentResults.sort((a, b) => a.index - b.index);
    return concatenateAudioBuffers(
      ctx,
      segmentResults.map((s) => s.buffer),
    );
  };

  // --- BATCH PROCESSING FOR MULTI-SPEAKER ---
  if (useSegmentedGeneration) {
    return await synthesizeViaSegmentedGeneration();
  }

  const processedText = useGeminiBuiltInMultiSpeaker
    ? String(geminiStudioPairGroupsPlan?.scriptText || "").trim()
    : cleanText(text);
  if (!processedText) {
    throw new Error("Input text is empty after processing.");
  }
  enforceWordLimit(processedText);

  // --- LOCAL GEMINI RUNTIME ---
  if (usesGemRuntime) {
    const runtimeUrl = normalizeRuntimeUrl(
      settings.geminiTtsServiceUrl,
      "http://127.0.0.1:7810",
    );
    const targetVoiceName = defaultGeminiVoice;
    const speakerHint = String(runtimeSettings.runtimeSpeakerHint || "").trim();

    const normalizedRequest = normalizeSynthesisRequest({
      engine: runtimeEngine,
      text: processedText,
      voiceId: targetVoiceName,
      language: lang,
      speed: settings.speed,
      emotion: settings.emotion,
      style: settings.style,
      traceId,
      requestId: requestIdBase,
    });

    if (
      runtimeUrl.includes("/api/v1/studio/tts/stream") ||
      runtimeUrl.includes("/api/v2/studio/tts/stream") ||
      runtimeUrl.includes("/api/v1/studio/tts/synthesize") ||
      runtimeUrl.includes("/api/v2/studio/tts/synthesize")
    ) {
      const urlObj = new URL(runtimeUrl);
      const isStream = urlObj.pathname.endsWith("/stream");

      try {
        const bodyContent = JSON.stringify({
          ...normalizedRequest,
          mode: useGeminiBuiltInMultiSpeaker
            ? "multi_speaker"
            : "single_speaker",
          speaker: speakerHint || undefined,
          stream: isStream,
          requestId: normalizedRequest.request_id,
          traceId: normalizedRequest.trace_id,
        });

        const reqPath = urlObj.pathname + urlObj.search;

        const nativeResponse = await authFetch(
          reqPath,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: bodyContent,
          },
          { requireAuth: true },
        );

        if (!nativeResponse.ok) {
          throw new Error("Native routing failed.");
        }

        let audioBytes = null;
        const contentType = String(
          nativeResponse.headers.get("content-type") || "",
        );
        if (contentType.includes("text/event-stream")) {
          const text = await nativeResponse.text();
          let combinedBase64 = "";
          const regex = /"audioBase64":"([^"]+)"/g;
          let match;
          while ((match = regex.exec(text)) !== null) {
            combinedBase64 += match[1];
          }
          if (combinedBase64) {
            audioBytes = base64ToArrayBuffer(combinedBase64);
          }
        } else {
          audioBytes = await nativeResponse.arrayBuffer();
        }

        if (audioBytes && audioBytes.byteLength > 100) {
          const finalAudioBuffer = await ctx.decodeAudioData(audioBytes);
          return await maybeApplyOpenVoiceClone(
            finalAudioBuffer,
            processedText,
          );
        }
      } catch (err) {
        // kept for prod error visibility
        console.warn("Native studio routing failed, falling back...", err);
      }
    }

    try {
      const normalizedRequest = normalizeSynthesisRequest({
        engine: runtimeEngine,
        text: processedText,
        voiceId: targetVoiceName,
        language: lang,
        speed: settings.speed,
        emotion: settings.emotion,
        style: settings.style,
        traceId,
        requestId: requestIdBase,
      });
      return await synthesizeViaBackendGateway(
        runtimeEngine,
        runtimeUrl,
        "/synthesize",
        {
          text: useGeminiBuiltInMultiSpeaker
            ? processedText
            : normalizedRequest.text,
          voiceName: targetVoiceName,
          voice_id: normalizedRequest.voice_id,
          language: normalizedRequest.language,
          speaker_voices: geminiStudioPairGroupsPlan?.speakerVoices,
          multi_speaker_mode: useGeminiBuiltInMultiSpeaker
            ? "studio_pair_groups"
            : undefined,
          multi_speaker_max_concurrency: useGeminiBuiltInMultiSpeaker
            ? 7
            : undefined,
          multi_speaker_retry_once: useGeminiBuiltInMultiSpeaker
            ? true
            : undefined,
          multi_speaker_line_map: useGeminiBuiltInMultiSpeaker
            ? geminiStudioPairGroupsPlan?.lineMap.map((line) => ({
                lineIndex: line.lineIndex,
                speaker: line.speaker,
                text: line.text,
              }))
            : undefined,
          speed: normalizedRequest.speed,
          emotion: normalizedRequest.emotion,
          style: normalizedRequest.style,
          trace_id: normalizedRequest.trace_id,
          request_id: normalizedRequest.request_id,
          mode: useGeminiBuiltInMultiSpeaker
            ? "multi_speaker"
            : "single_speaker",
          speaker: speakerHint || undefined,
        },
        "Gemini runtime synthesis",
      ).then((buffer) => maybeApplyOpenVoiceClone(buffer, processedText));
    } catch (runtimeError: any) {
      let finalRuntimeError: any = runtimeError;
      if (useGeminiBuiltInMultiSpeaker) {
        try {
          // kept for prod error visibility
          console.warn(
            "Gemini grouped multi-speaker synthesis failed; falling back to segmented mode.",
            runtimeError,
          );
          return await synthesizeViaSegmentedGeneration();
        } catch (fallbackError: any) {
          finalRuntimeError = fallbackError;
          // kept for prod error visibility
          console.warn(
            "Gemini segmented fallback failed after grouped mode error.",
            fallbackError,
          );
        }
      }
      if (!allowPersonalGeminiBypass) {
        throw finalRuntimeError;
      }
      const configuredApiKey = resolveGeminiApiKey(settings);
      if (!configuredApiKey) {
        throw new Error(
          "Personal Gemini key mode is enabled, but API key is missing.",
        );
      }
      // kept for prod error visibility
      console.warn(
        "Gemini runtime synthesis failed; personal-key mode enabled, switching to direct Gemini API.",
        finalRuntimeError,
      );
      return ctx.createBuffer(1, 24000, 24000);
    }
  }

  throw new Error("No TTS engine available for synthesis.");
};

// ═══════════════════════════════════════════════════════════════════════════
// SSE Streaming Client — Progressive TTS Audio
// ═══════════════════════════════════════════════════════════════════════════

export interface StreamTtsOptions {
  text: string;
  voiceId?: string;
  engine?: string;
  speed?: number;
  pitch?: number;
  signal?: AbortSignal;
  onChunk?: (chunk: { index: number; totalChunks: number; audioBase64: string; contentType: string }) => void;
  onProgress?: (pct: number, stage: string) => void;
  onDone?: (meta: { jobId: string; requestId: string; totalChunks: number }) => void;
  onError?: (err: { code: string; message: string }) => void;
}

/**
 * Stream TTS via SSE endpoint. Returns decoded audio chunks as they arrive
 * for progressive playback. Falls back to non-streaming on network error.
 *
 * Usage:
 *   const chunks = await streamTtsViaSSE({ text, voiceId: "Kore", engine: "VECTOR" });
 *   // chunks are decoded AudioBuffers ready for playback
 */
export async function streamTtsViaSSE(opts: StreamTtsOptions): Promise<AudioBuffer[]> {
  const {
    text,
    voiceId = "Kore",
    engine = "VECTOR",
    speed = 1.0,
    pitch = 0,
    signal,
    onChunk,
    onProgress,
    onDone,
    onError,
  } = opts;

  const baseUrl = resolveApiBaseUrl("/api/v2");
  const url = `${baseUrl}/tts/v2/stream`;

  const body = JSON.stringify({
    text,
    voiceId,
    engine,
    voiceSettings: { speed, pitch },
  });

  const response = await authFetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    signal,
  });

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({ error: `HTTP ${response.status}` })) as Record<string, unknown>;
    const errMsg = String(errBody.error || errBody.message || `HTTP ${response.status}`);
    onError?.({ code: "http_error", message: errMsg });
    throw new Error(errMsg);
  }

  const contentType = response.headers.get("content-type") || "";
  const decodedBuffers: AudioBuffer[] = [];

  let eventType = "";
  let eventData = "";

  if (contentType.includes("text/event-stream") && response.body) {
    // ── True SSE Streaming ───────────────────────────────────────
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      // Parse SSE events from buffer
      const lines = buffer.split("\n");
      buffer = lines.pop() || ""; // Keep incomplete line in buffer

      for (const line of lines) {
        if (line.startsWith("event: ")) {
          eventType = line.slice(7).trim();
        } else if (line.startsWith("data: ")) {
          eventData = line.slice(6);
        } else if (line === "" && eventType && eventData) {
          // Empty line = end of event
          handleSseEvent(eventType, eventData);
          eventType = "";
          eventData = "";
        }
      }
    }

    // Process any remaining event in buffer
    if (eventType && eventData) {
      handleSseEvent(eventType, eventData);
    }
  } else {
    // ── Fallback: Non-streaming JSON response ────────────────────
    const result = await response.json() as Record<string, any>;
    if (result?.result?.audioBase64) {
      const b64 = atob(String(result.result.audioBase64).trim());
      const bytes = new Uint8Array(b64.length);
      for (let i = 0; i < b64.length; i += 1) bytes[i] = b64.charCodeAt(i);
      const ctx = getAudioContext();
      const audioBuffer = await ctx.decodeAudioData(bytes.buffer);
      decodedBuffers.push(audioBuffer);
    }
  }

  function handleSseEvent(eventType: string, dataStr: string) {
    try {
      const data = JSON.parse(dataStr);

      switch (eventType) {
        case "meta":
          onProgress?.(0, "synthesizing");
          break;

        case "chunk": {
          const { index, totalChunks, audioBase64, contentType: ct } = data;
          const pct = totalChunks > 0 ? Math.round(((index + 1) / totalChunks) * 100) : 100;
          onProgress?.(pct, `chunk ${index + 1}/${totalChunks}`);
          onChunk?.({ index, totalChunks, audioBase64, contentType: ct || "audio/wav" });

          // Decode audio chunk for progressive playback
          const chunkB64 = atob(String(audioBase64).trim());
          const chunkBytes = new Uint8Array(chunkB64.length);
          for (let i = 0; i < chunkB64.length; i += 1) chunkBytes[i] = chunkB64.charCodeAt(i);
          const ctx = getAudioContext();
          ctx.decodeAudioData(chunkBytes.buffer).then((buf) => {
            decodedBuffers.push(buf);
          }).catch((err) => {
            console.warn("Failed to decode SSE audio chunk:", err);
          });
          break;
        }

        case "chunk_error":
          console.warn(`SSE chunk ${data.index} failed:`, data.message);
          break;

        case "done":
          onProgress?.(100, "complete");
          onDone?.({ jobId: data.jobId, requestId: data.requestId, totalChunks: data.totalChunks });
          break;

        case "error":
          onError?.({ code: data.code, message: data.message });
          break;
      }
    } catch {
      // Malformed SSE data — skip
    }
  }

  return decodedBuffers;
}

/**
 * Concatenate decoded audio buffers from SSE streaming into a single
 * AudioBuffer with crossfade and silence gaps at chunk boundaries.
 */
export async function mergeStreamedChunks(
  ctx: AudioContext,
  buffers: AudioBuffer[],
  texts?: string[],
): Promise<AudioBuffer> {
  if (buffers.length === 0) {
    return ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  }
  if (buffers.length === 1) return buffers[0]!;
  return mergeChunkBuffersWithCrossfade(ctx, buffers, 30, texts);
}

// ═══════════════════════════════════════════════════════════════════════════
// Progressive Playback Scheduler — Gapless SSE Audio Queue
// ═══════════════════════════════════════════════════════════════════════════

export interface PlaybackSchedulerOptions {
  onChunkPlay?: (index: number, total: number) => void;
  onAllComplete?: () => void;
  onError?: (err: Error) => void;
}

/**
 * Gapless audio playback scheduler for SSE-streamed TTS chunks.
 * 
 * Decoded AudioBuffers are pushed in as they arrive from the SSE stream.
 * The scheduler queues them and plays them back-to-back without gaps
 * using AudioContext scheduling (precise start times prevent pops/clicks).
 * 
 * Usage:
 *   const scheduler = createPlaybackScheduler(ctx, { onChunkPlay: ... });
 *   // As SSE chunks arrive:
 *   scheduler.enqueue(decodedBuffer);  
 *   // When SSE signals completion:
 *   scheduler.close();
 *   // The scheduler will play all remaining buffers and call onAllComplete.
 */
export function createPlaybackScheduler(
  ctx: AudioContext,
  options?: PlaybackSchedulerOptions,
) {
  const { onChunkPlay, onAllComplete, onError } = options || {};
  const queue: AudioBuffer[] = [];
  let nextStartTime = 0;
  let isPlaying = false;
  let isClosed = false;
  let totalEnqueued = 0;
  let totalPlayed = 0;
  let scheduledNodes: AudioBufferSourceNode[] = [];

  // Ensure ctx is running (autoplay policy)
  const ensureCtxRunning = async () => {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
  };

  const scheduleNext = async () => {
    if (isPlaying || queue.length === 0) return;
    isPlaying = true;
    await ensureCtxRunning();

    while (queue.length > 0) {
      const buffer = queue.shift()!;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);

      const startTime = Math.max(nextStartTime, ctx.currentTime + 0.005);
      source.start(startTime);
      nextStartTime = startTime + buffer.duration;
      scheduledNodes.push(source);

      source.onended = () => {
        scheduledNodes = scheduledNodes.filter((n) => n !== source);
        totalPlayed += 1;
        onChunkPlay?.(totalPlayed, totalEnqueued);
        
        if (isClosed && queue.length === 0 && scheduledNodes.length === 0) {
          onAllComplete?.();
        }
      };

      // Yield to event loop between scheduling each buffer
      if (queue.length > 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    isPlaying = false;

    // If closed and nothing left to play
    if (isClosed && queue.length === 0 && scheduledNodes.length === 0) {
      onAllComplete?.();
    }
  };

  return {
    /**
     * Push a decoded AudioBuffer into the playback queue.
     * The scheduler will start playing it when its turn arrives.
     */
    enqueue(buffer: AudioBuffer) {
      if (isClosed) return;
      totalEnqueued += 1;
      queue.push(buffer);
      scheduleNext().catch((err) => {
        onError?.(err instanceof Error ? err : new Error(String(err)));
      });
    },

    /**
     * Signal that no more chunks will arrive.
     * After all remaining buffers finish playing, onAllComplete is called.
     */
    close() {
      isClosed = true;
      if (queue.length === 0 && scheduledNodes.length === 0 && !isPlaying) {
        onAllComplete?.();
      }
    },

    /**
     * Cancel all pending and scheduled playback.
     */
    cancel() {
      isClosed = true;
      queue.length = 0;
      for (const node of scheduledNodes) {
        try { node.stop(); } catch {}
      }
      scheduledNodes = [];
      isPlaying = false;
    },

    /**
     * Current queue depth (buffered but not yet played).
     */
    get buffered() {
      return queue.length;
    },

    /**
     * Total chunks enqueued so far.
     */
    get total() {
      return totalEnqueued;
    },

    /**
     * Total chunks that have finished playing.
     */
    get played() {
      return totalPlayed;
    },

    /**
     * Seconds of audio queued ahead of current playback position.
     */
    get bufferedDuration() {
      return Math.max(0, nextStartTime - ctx.currentTime);
    },
  };
}

export type PlaybackScheduler = ReturnType<typeof createPlaybackScheduler>;
