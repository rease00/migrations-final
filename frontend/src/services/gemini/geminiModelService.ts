import { GoogleGenAI } from "@google/genai";

// --- MODEL FALLBACK LISTS (Priority High -> Low) ---
// Keep direct personal-key mode aligned with runtime allocator routing.
const normalizeTextModelCandidate = (value: unknown): string => {
  return String(value || '').trim().replace(/^models\//i, '');
};

const uniqueModelCandidates = (values: string[]): string[] => {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = value.toLowerCase();
    if (!value || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const isRuntimeSafeTextModelCandidate = (value: string): boolean => {
  const normalized = normalizeTextModelCandidate(value).toLowerCase();
  return normalized.startsWith('gemini-') || normalized.startsWith('gemma-');
};

export const TEXT_MODELS_FALLBACK = [
  "gemini-2.5-flash-lite",
  "gemini-2.5-flash",
  "gemini-2.5-pro",
  "gemini-3-flash",
  "gemma-3-27b",
  "gemma-3-12b",
  "gemma-3-4b",
  "gemma-3-2b",
  "gemma-3-1b",
] as const;

export const RUNTIME_TEXT_MODELS_FALLBACK = [...TEXT_MODELS_FALLBACK] as const;

export const STUDIO_CAST_TEXT_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.5-flash-lite',
  'gemini-3-flash',
] as const;

export const resolveTextModelCandidates = (requested?: string[]): string[] => {
  if (!Array.isArray(requested) || requested.length === 0) {
    return [...TEXT_MODELS_FALLBACK];
  }
  return uniqueModelCandidates(
    requested.map((candidate) => normalizeTextModelCandidate(candidate)).filter(Boolean)
  );
};

export const resolveRuntimeTextModelCandidates = (requested?: string[]): string[] | undefined => {
  if (!Array.isArray(requested) || requested.length === 0) {
    return [...RUNTIME_TEXT_MODELS_FALLBACK];
  }
  const filtered = uniqueModelCandidates(
    requested
      .map((candidate) => normalizeTextModelCandidate(candidate))
      .filter((candidate) => isRuntimeSafeTextModelCandidate(candidate))
  );
  return filtered.length > 0 ? filtered : undefined;
};

export const PROJECT_SCOPED_TEXT_SYSTEM_PROMPT = [
  'You are a project-scoped creative writing assistant.',
  'Stay grounded in the current project, script, scene, characters, and story materials.',
  'If the user drifts away from the active work, redirect the user back to project-related work.',
].join(' ');

const GEMINI_MODEL_DISCOVERY_TTL_MS = 10 * 60 * 1000;
const GEMINI_MODEL_DISCOVERY_SCAN_LIMIT = 200;

interface DiscoveredGeminiModels {
  fetchedAt: number;
  textModels: string[];
  ttsModels: string[];
}

const discoveredGeminiModelCache = new Map<string, DiscoveredGeminiModels>();

const normalizeGeminiModelName = (value: string): string => {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  return trimmed.replace(/^models\//i, '').trim();
};

const hasGenerateContentAction = (actions: unknown): boolean => {
  if (!Array.isArray(actions) || actions.length === 0) return true;
  return actions.some((action) => String(action || '').toLowerCase().includes('generatecontent'));
};

const mergeGeminiModelCandidates = (
  preferred: readonly string[],
  discovered: readonly string[],
  forced?: string
): string[] => {
  const out: string[] = [];
  const seen = new Set<string>();
  const pushModel = (candidate: string | undefined) => {
    const normalized = normalizeGeminiModelName(String(candidate || ''));
    if (!normalized) return;
    const key = normalized.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(normalized);
  };
  if (forced) pushModel(forced);
  preferred.forEach((model) => pushModel(model));
  discovered.forEach((model) => pushModel(model));
  return out;
};

const discoverGeminiModels = async (
  ai: GoogleGenAI,
  apiKey: string
): Promise<DiscoveredGeminiModels> => {
  const cacheKey = String(apiKey || '').trim();
  const now = Date.now();
  const cached = discoveredGeminiModelCache.get(cacheKey);
  if (cached && (now - cached.fetchedAt) < GEMINI_MODEL_DISCOVERY_TTL_MS) {
    return cached;
  }

  const textModels: string[] = [];
  const ttsModels: string[] = [];
  const textSeen = new Set<string>();
  const ttsSeen = new Set<string>();

  try {
    const pager: AsyncIterable<any> = await (ai as any).models.list({
      config: { queryBase: true, pageSize: 100 }
    });
    let scanned = 0;
    for await (const model of pager) {
      scanned += 1;
      if (scanned > GEMINI_MODEL_DISCOVERY_SCAN_LIMIT) break;

      const name = normalizeGeminiModelName(String((model as any)?.name || ''));
      if (!name) continue;
      const lowerName = name.toLowerCase();
      if (!lowerName.includes('gemini')) continue;
      if (!hasGenerateContentAction((model as any)?.supportedActions)) continue;

      if (lowerName.includes('tts')) {
        if (!ttsSeen.has(lowerName)) {
          ttsSeen.add(lowerName);
          ttsModels.push(name);
        }
        continue;
      }

      if (
        lowerName.includes('embedding') ||
        lowerName.includes('aqa') ||
        lowerName.includes('image') ||
        lowerName.includes('audio')
      ) {
        continue;
      }

      if (!textSeen.has(lowerName)) {
        textSeen.add(lowerName);
        textModels.push(name);
      }
    }
  } catch (error) {
    // kept for prod error visibility
    console.warn('[Gemini] Model discovery failed. Using static fallbacks.', error);
  }

  const discovered: DiscoveredGeminiModels = {
    fetchedAt: now,
    textModels,
    ttsModels,
  };
  discoveredGeminiModelCache.set(cacheKey, discovered);
  return discovered;
};

export const getGeminiModelCandidates = async (
  ai: GoogleGenAI,
  apiKey: string,
  mode: 'text' | 'tts',
  preferred: readonly string[],
  forcedModel?: string
): Promise<string[]> => {
  const discovered = await discoverGeminiModels(ai, apiKey);
  const dynamic = mode === 'tts' ? discovered.ttsModels : discovered.textModels;
  return mergeGeminiModelCandidates(preferred, dynamic, forcedModel);
};