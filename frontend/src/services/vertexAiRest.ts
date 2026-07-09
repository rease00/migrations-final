/**
 * Vertex AI REST API Service
 *
 * Replaces the gRPC/SDK-based Google Cloud clients (@google-cloud/text-to-speech,
 * @google/genai) with direct REST API calls to Vertex AI endpoints.
 *
 * Benefits:
 *  - Zero bundle size (no SDKs)
 *  - Native Cloudflare Workers compatibility (no gRPC)
 *  - Full control over region routing
 *  - 3 GCP project support with automatic failover
 *  - Per-region RPM monitoring
 *
 * Architecture:
 *  - 3 GCP projects, each with their own API key and region allowlist
 *  - Cloudflare geo-location headers determine optimal region
 *  - RPM tracking per (project, region) pair
 *  - Automatic failover when a project/region hits rate limits
 *
 * Usage:
 *   1. Call `vertexAi.init(env)` once at worker startup (or import time) to
 *      load GCP project credentials from environment variables.
 *   2. Call `vertexAi.synthesizeSpeech(params)` or
 *      `vertexAi.generateContent(params)` — no need to pass env/country
 *      if `init()` was called or if env is available via `getCloudflareEnv()`.
 *   3. For explicit env passing (e.g., in test or non-CF contexts), pass
 *      `env` as the third argument as before.
 */

// ─── GCP Project Configuration ─────────────────────────────────────────

interface GcpProjectConfig {
  id: string;
  projectNumber: string;
  apiKey: string;
  /** Vertex AI API endpoint regions available for this project. */
  regions: string[];
  /** RPM limit per region in this project. */
  rpmPerRegion: number;
  /** Whether this project is currently active for routing. */
  enabled: boolean;
}

import {
  resolveGcpRegion,
  createGcpKeyRing,
  selectBestKey,
  GcpKeyState,
  getRpmUsageSnapshot,
  recordKeySuccess,
  recordKeyFailure,
  isRpmQuotaError,
  logVertexAiMetrics,
} from '../server/vertex/regionRouter';
import { createLogger } from '../server/observability/logger';

const log = createLogger('vertexAiRest');

/**
 * Models explicitly allowed for TTS synthesis.
 * Only models in this set are permitted — all others are rejected.
 * This is a defense-in-depth control against model parameter injection,
 * ensuring even if the engine→model mapping changes or is bypassed,
 * only known TTS models reach the Vertex AI API.
 */
const ALLOWED_TTS_MODELS = new Set([
  'gemini-2.5-flash-tts',
  'gemini-2.0-flash-tts',
  'gemini-2.5-pro-tts',
  'gemini-3.1-flash-tts',
]);

// NOTE: These are referenced via environment variables for security.
// The actual values must be set in Cloudflare Pages/Workers secrets.
const GCP_PROJECTS: GcpProjectConfig[] = [
  {
    id: 'v-flow-ai-prod-1',
    projectNumber: '',  // Set via env GCP_PROJECT_1_NUMBER
    apiKey: '',          // Set via env GCP_PROJECT_1_API_KEY
    regions: ['us-central1', 'us-east1', 'us-west1'],
    rpmPerRegion: 1800,
    enabled: true,
  },
  {
    id: 'v-flow-ai-prod-2',
    projectNumber: '',  // Set via env GCP_PROJECT_2_NUMBER
    apiKey: '',          // Set via env GCP_PROJECT_2_API_KEY
    regions: ['europe-west1', 'europe-west4', 'europe-north1'],
    rpmPerRegion: 1800,
    enabled: true,
  },
  {
    id: 'v-flow-ai-prod-3',
    projectNumber: '',  // Set via env GCP_PROJECT_3_NUMBER
    apiKey: '',          // Set via env GCP_PROJECT_3_API_KEY
    regions: ['asia-southeast1', 'asia-east1', 'australia-southeast1'],
    rpmPerRegion: 1800,
    enabled: true,
  },
];

// ─── RPM Monitor ───────────────────────────────────────────────────────

interface RpmCounter {
  count: number;
  windowStart: number;
}

const rpmCounters = new Map<string, RpmCounter>();

function getRpmKey(projectId: string, region: string): string {
  return `${projectId}:${region}`;
}

function checkAndIncrementRpm(projectId: string, region: string): boolean {
  const key = getRpmKey(projectId, region);
  const now = Date.now();
  const counter = rpmCounters.get(key);

  if (!counter || now - counter.windowStart > 60_000) {
    // New 1-minute window
    rpmCounters.set(key, { count: 1, windowStart: now });
    return true;
  }

  const project = GCP_PROJECTS.find(p => p.id === projectId);
  if (!project) return false;

  if (counter.count >= project.rpmPerRegion) {
    return false; // Rate limited
  }

  counter.count++;
  return true;
}

function getRpmUsage(): Record<string, { current: number; limit: number }> {
  const result: Record<string, { current: number; limit: number }> = {};
  for (const project of GCP_PROJECTS) {
    for (const region of project.regions) {
      const key = getRpmKey(project.id, region);
      const counter = rpmCounters.get(key);
      result[key] = {
        current: counter?.count ?? 0,
        limit: project.rpmPerRegion,
      };
    }
  }
  return result;
}

// ─── Geo-Region Mapping ────────────────────────────────────────────────

/**
 * Maps Cloudflare country code (cf-ipcountry) to the optimal
 * GCP Vertex AI region for lowest latency TTS generation.
 */
const COUNTRY_TO_REGION: Record<string, string> = {
  // North America
  US: 'us-central1',
  CA: 'us-east1',
  MX: 'us-west1',
  // South America
  BR: 'us-central1',
  AR: 'us-central1',
  CL: 'us-central1',
  CO: 'us-central1',
  PE: 'us-central1',
  // Europe
  GB: 'europe-west1',
  IE: 'europe-west1',
  FR: 'europe-west1',
  DE: 'europe-west4',
  ES: 'europe-west1',
  IT: 'europe-west1',
  NL: 'europe-west4',
  BE: 'europe-west1',
  CH: 'europe-west4',
  SE: 'europe-north1',
  NO: 'europe-north1',
  DK: 'europe-north1',
  FI: 'europe-north1',
  PL: 'europe-west4',
  CZ: 'europe-west4',
  AT: 'europe-west4',
  // Asia
  IN: 'asia-southeast1',
  JP: 'asia-east1',
  KR: 'asia-east1',
  SG: 'asia-southeast1',
  HK: 'asia-east1',
  TW: 'asia-east1',
  CN: 'asia-east1',
  // Oceania
  AU: 'australia-southeast1',
  NZ: 'australia-southeast1',
  // Africa / Middle East
  ZA: 'europe-west1',
  AE: 'europe-west4',
  SA: 'europe-west4',
  IL: 'europe-west4',
  TR: 'europe-west4',
};

const DEFAULT_REGION = 'us-central1';

function resolveRegion(country: string | null): string {
  if (!country) return DEFAULT_REGION;
  return COUNTRY_TO_REGION[country.toUpperCase()] ?? DEFAULT_REGION;
}

/**
 * Resolve GCP region from Cloudflare request context properties.
 *
 * Supports `request.cf.region` (state/territory codes like "US-CA", "CA-ON"),
 * `request.cf.country`, and lat/lng from `request.cf.latitude` / `longitude`.
 *
 * Priority: region code > country code > lat/lng > default "us-central1".
 * Falls through to the existing country-based resolver for backward compat.
 */
function resolveRegionFromCf(
  cfRegion?: string | null,
  cfCountry?: string | null,
  cfLatitude?: number | null,
  cfLongitude?: number | null,
): string {
  // Try the full region router (state/territory codes + lat/lng)
  if (cfRegion || cfCountry || (cfLatitude != null && cfLongitude != null)) {
    const gcpRegion = resolveGcpRegion(cfRegion, cfCountry, cfLatitude, cfLongitude);
    if (gcpRegion) return gcpRegion;
  }
  // Fallback to existing country-based resolver
  if (cfCountry) {
    const mapped = resolveRegion(cfCountry);
    if (mapped) return mapped;
  }
  return DEFAULT_REGION;
}

// ─── Project Selection Strategy ───────────────────────────────────────

function selectProject(region: string): GcpProjectConfig | null {
  // Find the project that has this region in its allowlist and is enabled
  const candidates = GCP_PROJECTS.filter(
    p => p.enabled && p.regions.includes(region)
  );

  // Sort by current RPM usage (least loaded first)
  candidates.sort((a, b) => {
    const aKey = getRpmKey(a.id, region);
    const bKey = getRpmKey(b.id, region);
    const aCount = rpmCounters.get(aKey)?.count ?? 0;
    const bCount = rpmCounters.get(bKey)?.count ?? 0;
    return aCount - bCount;
  });

  return candidates[0] ?? null;
}

// ─── Global Env Cache ───────────────────────────────────────────────

/**
 * Cache for GCP project environment variables so callers don't need to
 * pass `env` explicitly on every call. Set once via `init()` or
 * automatically populated from `getCloudflareEnv()` on first use.
 */
let cachedEnv: Record<string, string> | null = null;
let envInitialized = false;

/**
 * Initialise the REST module with Cloudflare Worker environment bindings.
 *
 * Call this once during worker startup. After calling `init()`, you can
 * call `synthesizeSpeech()` and `generateContent()` without passing `env`.
 *
 * Example (in functions/[[path]].ts or route handler):
 * ```ts
 * import { vertexAi } from '~/services/vertexAiRest';
 * export default { async fetch(request, env) {
 *   vertexAi.init(env as Record<string, string>);
 *   // …
 * }};
 * ```
 */
function init(env: Record<string, string>): void {
  cachedEnv = env;
  loadProjectConfig(env);
  envInitialized = true;
}

/**
 * Resolve env from the cache, falling back to `getCloudflareEnv()` or
 * `process.env` for non-CF environments (dev, tests).
 */
async function resolveEnv(
  explicit?: Record<string, string>,
): Promise<Record<string, string>> {
  if (explicit && Object.keys(explicit).length > 0) return explicit;
  if (cachedEnv) return cachedEnv;
  if (!envInitialized) {
    // Try auto-initialise from global sources
    try {
      const { getCloudflareEnv } = await import('../server/cfEnv');
      const cfEnv = await getCloudflareEnv();
      if (cfEnv) {
        init(cfEnv as Record<string, string>);
        return cachedEnv!;
      }
    } catch {
      // cfEnv module unavailable — not running in CF Worker
    }
    // Fallback to process.env
    if (typeof process !== 'undefined' && process.env) {
      const env = process.env as unknown as Record<string, string>;
      init(env);
      return cachedEnv!;
    }
  }
  return cachedEnv ?? {};
}

// ─── Load Env Configuration ──────────────────────────────────────────

function loadProjectConfig(env: Record<string, string>): void {
  const p1 = GCP_PROJECTS[0];
  const p2 = GCP_PROJECTS[1];
  const p3 = GCP_PROJECTS[2];
  if (p1) {
    p1.projectNumber = env.GCP_PROJECT_1_NUMBER ?? '';
    p1.apiKey = env.GCP_PROJECT_1_API_KEY ?? '';
    p1.enabled = Boolean(p1.projectNumber && p1.apiKey);
  }
  if (p2) {
    p2.projectNumber = env.GCP_PROJECT_2_NUMBER ?? '';
    p2.apiKey = env.GCP_PROJECT_2_API_KEY ?? '';
    p2.enabled = Boolean(p2.projectNumber && p2.apiKey);
  }
  if (p3) {
    p3.projectNumber = env.GCP_PROJECT_3_NUMBER ?? '';
    p3.apiKey = env.GCP_PROJECT_3_API_KEY ?? '';
    p3.enabled = Boolean(p3.projectNumber && p3.apiKey);
  }
}

// ─── REST API Callers ─────────────────────────────────────────────────

export interface VertexAiTtsParams {
  text: string;
  voice: string;
  language?: string;
  speed?: number;
  pitch?: number;
  outputFormat?: 'wav' | 'mp3' | 'ogg';
  /** Optional multi-speaker config for Studio multi-voice requests. */
  multiSpeaker?: Array<{ speaker: string; voice: string }>;
  /** Prompt sent to the first chunk in a streaming sequence. */
  prompt?: string;
  /** Engine type for model resolution. */
  engine?: 'VECTOR' | 'PRIME' | 'NOVA';
}

export interface VertexAiTtsResult {
  audioContent: Uint8Array;
  contentType: string;
}

export interface VertexAiStreamingTtsChunk {
  index: number;
  pcmBuffer: Uint8Array;
}

export interface VertexAiStreamingTtsResult {
  pcmChunks: Uint8Array[];
  totalBytes: number;
  responseChunkCount: number;
  timeToFirstAudioMs: number;
}

/**
 * Synthesize speech using Vertex AI Text-to-Speech REST API.
 *
 * `country` and `env` are optional — when omitted the module uses the
 * env set via `init()` or auto-resolved from `getCloudflareEnv()`.
 *
 * REST endpoint:
 *   POST https://{region}-aiplatform.googleapis.com/v1beta1/projects/{project}/locations/{region}/publishers/google/models/{model}:predict
 */
/**
 * Synthesize speech using Vertex AI Text-to-Speech REST API.
 *
 * `country` and `env` are optional — when omitted the module uses the
 * env set via `init()` or auto-resolved from `getCloudflareEnv()`.
 *
 * REST endpoint:
 *   POST https://{region}-aiplatform.googleapis.com/v1beta1/projects/{project}/locations/{region}/publishers/google/models/{model}:predict
 */
async function synthesizeSpeech(
  params: VertexAiTtsParams,
  country?: string | null,
  env?: Record<string, string>,
  cfRegion?: string | null,
  cfLatitude?: number | null,
  cfLongitude?: number | null,
): Promise<VertexAiTtsResult> {
  const resolvedEnv = await resolveEnv(env);

  // Use cf-aware region resolution when available, otherwise fallback to country
  const region = (cfRegion || cfLatitude != null || cfLongitude != null)
    ? resolveRegionFromCf(cfRegion, country, cfLatitude, cfLongitude)
    : resolveRegion(country ?? null);

  const project = selectProject(region);

  if (!project) {
    // Fallback: try any enabled project
    const fallback = GCP_PROJECTS.find(p => p.enabled);
    if (!fallback) throw new Error('No GCP project configured. Set GCP_PROJECT_* environment variables.');
    const fallbackRegion = fallback.regions[0] ?? DEFAULT_REGION;
    return doTtsRequestWithFailover(params, fallback, fallbackRegion);
  }

  return doTtsRequestWithFailover(params, project, region);
}

/**
 * Execute a TTS request with automatic 429 retry across all available
 * (project, region) combinations.
 *
 * On HTTP 429, the failed combo is skipped and the next least-loaded
 * enabled project/region is tried. Non-rate-limit errors propagate
 * immediately.
 */
async function doTtsRequestWithFailover(
  params: VertexAiTtsParams,
  primaryProject: GcpProjectConfig,
  primaryRegion: string,
): Promise<VertexAiTtsResult> {
  // Build ordered list of (project, region) pairs to try
  const candidates: Array<{ project: GcpProjectConfig; region: string }> = [];

  for (const project of [primaryProject, ...GCP_PROJECTS.filter(p => p.enabled && p.id !== primaryProject.id)]) {
    const regions = project.regions.includes(primaryRegion)
      ? [primaryRegion, ...project.regions.filter(r => r !== primaryRegion)]
      : [...project.regions];
    for (const region of regions) {
      candidates.push({ project, region });
    }
  }

  const tried = new Set<string>();

  for (const { project, region } of candidates) {
    const key = `${project.id}:${region}`;
    if (tried.has(key)) continue;
    tried.add(key);

    if (!checkAndIncrementRpm(project.id, region)) continue;

    try {
      return await doTtsRequest(params, project, region);
    } catch (error) {
      const message = String((error as Error)?.message || error || '');
      const is429 = message.includes('429') || message.includes('RESOURCE_EXHAUSTED');
      if (!is429) throw error; // Non-rate-limit errors propagate
      // 429 — RPM already incremented, try next combo
      continue;
    }
  }

  throw new Error('All GCP projects/regions rate limited or unavailable. Try again shortly.');
}

/**
 * Streaming synthesis — sends sequential REST TTS requests and feeds
 * results through an `onChunk` callback, simulating bidi streaming.
 *
 * This is NOT true gRPC bidi streaming (which requires the SDK) but
 * produces the same logical output: multiple PCM chunks delivered
 * progressively. Each chunk is a separate REST call for one sentence or
 * phrase.
 */
async function streamingSynthesize(
  inputChunks: Array<{ text: string; index: number }>,
  voice: string,
  options?: {
    language?: string;
    speed?: number;
    pitch?: number;
    engine?: 'VECTOR' | 'PRIME' | 'NOVA';
    country?: string | null;
    env?: Record<string, string>;
    prompt?: string;
    cfRegion?: string | null;
    cfLatitude?: number | null;
    cfLongitude?: number | null;
    onChunk?: (chunk: VertexAiStreamingTtsChunk) => void | Promise<void>;
  },
): Promise<VertexAiStreamingTtsResult> {
  const startedAt = Date.now();
  let firstChunkAt = 0;
  let responseChunkCount = 0;
  let totalBytes = 0;
  const pcmChunks: Uint8Array[] = [];
  const safeChunks = (inputChunks ?? []).filter((c) => String(c.text || '').trim().length > 0);

  for (let i = 0; i < safeChunks.length; i += 1) {
    const chunk = safeChunks[i];
    if (!chunk) continue;

    const text = chunk.text;
    // Prepend prompt only to the first chunk
    const textWithPrompt =
      i === 0 && options?.prompt
        ? `${options.prompt}\n\n${text}`
        : text;

    const result = await synthesizeSpeech(
      {
        text: textWithPrompt,
        voice,
        language: options?.language,
        speed: options?.speed,
        pitch: options?.pitch,
        outputFormat: 'wav',
        engine: options?.engine,
      },
      options?.country ?? null,
      options?.env,
      options?.cfRegion ?? null,
      options?.cfLatitude ?? null,
      options?.cfLongitude ?? null,
    );

    const pcmBuffer = result.audioContent;
    if (pcmBuffer.byteLength <= 0) continue;

    if (firstChunkAt === 0) firstChunkAt = Date.now();
    responseChunkCount += 1;
    totalBytes += pcmBuffer.byteLength;
    pcmChunks.push(pcmBuffer);

    const outChunk: VertexAiStreamingTtsChunk = {
      index: chunk.index,
      pcmBuffer,
    };

    if (options?.onChunk) {
      await options.onChunk(outChunk);
    }
  }

  return {
    pcmChunks,
    totalBytes,
    responseChunkCount,
    timeToFirstAudioMs: firstChunkAt > 0 ? Math.max(0, firstChunkAt - startedAt) : -1,
  };
}

const resolveModelForEngine = (engine?: string): string => {
  const e = String(engine || '').trim().toUpperCase();
  if (e === 'NOVA') return 'gemini-3.1-flash-tts';
  if (e === 'PRIME') return 'gemini-2.5-pro-tts';
  if (e === 'VECTOR') return 'gemini-2.5-flash-tts';
  throw new Error(`Engine resolution failed: strict mode requires VECTOR, PRIME, or NOVA.`);
};

async function doTtsRequest(
  params: VertexAiTtsParams,
  project: GcpProjectConfig,
  region: string
): Promise<VertexAiTtsResult> {
  const model = resolveModelForEngine(params.engine);

  // SECURITY: Defense-in-depth — verify resolved model is in the allowlist.
  // This catches any future engine→model mapping changes, bypasses, or
  // model parameter injection from upstream callers.
  if (!ALLOWED_TTS_MODELS.has(model)) {
    log.error('model_not_allowed_for_tts', { model, engine: params.engine });
    throw new Error(`Model ${model} is not allowed for TTS`);
  }

  const endpoint = `https://${region}-aiplatform.googleapis.com/v1beta1/projects/${project.projectNumber}/locations/${region}/publishers/google/models/${model}:predict`;

  // Map internal voice names to Gemini TTS voice names
  const voiceMap: Record<string, string> = {
    'en-US-Neural2-A': 'en-US-Neural2-A',
    'en-US-Neural2-B': 'en-US-Neural2-B',
    'en-US-Neural2-C': 'en-US-Neural2-C',
    'en-US-Neural2-D': 'en-US-Neural2-D',
    'en-US-Neural2-E': 'en-US-Neural2-E',
    'en-US-Neural2-F': 'en-US-Neural2-F',
    'en-US-Neural2-G': 'en-US-Neural2-G',
    'en-US-Neural2-H': 'en-US-Neural2-H',
    'en-US-Neural2-I': 'en-US-Neural2-I',
    'en-US-Neural2-J': 'en-US-Neural2-J',
  };

  const voiceName = voiceMap[params.voice] ?? params.voice;

  const payload = {
    instances: [
      {
        text: params.text,
        voice: { name: voiceName, languageCode: params.language ?? 'en-US' },
        audioConfig: {
          audioEncoding: params.outputFormat === 'mp3' ? 'MP3' : params.outputFormat === 'ogg' ? 'OGG_VORBIS' : 'LINEAR16',
          speakingRate: params.speed ?? 1.0,
          pitch: params.pitch ?? 0,
        },
      },
    ],
    parameters: {
      sampleRateHertz: 24000,
    },
  };

  // Retry with exponential backoff on rate-limit (429) and service-unavailable (503)
  const MAX_RETRIES = 3;
  let lastError: Error | null = null;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (attempt > 0) {
      const delay = Math.min(1000 * Math.pow(2, attempt - 1), 8000);
      log.info('vertex_ai_tts_retry', { attempt, delay, model });
      await new Promise(resolve => setTimeout(resolve, delay));
    }

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${project.apiKey}`,
      },
      body: JSON.stringify(payload),
    });

    if (response.ok) {
      const result = await response.json() as { predictions?: Array<{ bytesBase64Encoded?: string }> };

      if (!result.predictions?.[0]?.bytesBase64Encoded) {
        throw new Error('Vertex AI TTS: No audio content in response');
      }

      const audioBase64 = result.predictions[0].bytesBase64Encoded;
      const audioBytes = Uint8Array.from(atob(audioBase64), c => c.charCodeAt(0));

      return {
        audioContent: audioBytes,
        contentType: params.outputFormat === 'mp3' ? 'audio/mpeg' : params.outputFormat === 'ogg' ? 'audio/ogg' : 'audio/wav',
      };
    }

    const errorText = await response.text();
    lastError = new Error(`Vertex AI TTS error (${response.status}): AI service temporarily unavailable`);
    log.error('vertex_ai_tts_error', { error: errorText, model, status: response.status, attempt });

    // Only retry on 429 (rate limit) or 503 (service unavailable)
    if (response.status !== 429 && response.status !== 503) {
      break;
    }
  }

  throw lastError || new Error('Vertex AI TTS: Max retries exceeded');
}

// ─── Gemini REST API ─────────────────────────────────────────────────

export interface GeminiGenerateParams {
  prompt: string;
  systemPrompt?: string;
  model?: string;
  temperature?: number;
  maxOutputTokens?: number;
  jsonMode?: boolean;
}

export interface GeminiGenerateResult {
  text: string;
  model: string;
}

/**
 * Generate content using Gemini REST API via Vertex AI.
 *
 * `country` and `env` are optional — when omitted the module uses the
 * env set via `init()` or auto-resolved from `getCloudflareEnv()`.
 *
 * Also accepts optional Cloudflare request context properties for
 * geo-aware region routing and 429 retry failover.
 */
async function generateContent(
  params: GeminiGenerateParams,
  country?: string | null,
  env?: Record<string, string>,
  cfRegion?: string | null,
  cfLatitude?: number | null,
  cfLongitude?: number | null,
): Promise<GeminiGenerateResult> {
  const resolvedEnv = await resolveEnv(env);

  // Use cf-aware region resolution when available
  const region = (cfRegion || cfLatitude != null || cfLongitude != null)
    ? resolveRegionFromCf(cfRegion, country, cfLatitude, cfLongitude)
    : resolveRegion(country ?? null);

  const project = selectProject(region);
  const model = params.model ?? 'gemini-2.5-flash-lite';

  if (!project) {
    throw new Error('No GCP project configured for Gemini. Set GCP_PROJECT_* environment variables.');
  }

  // Retry across project/region combos on 429
  const candidates: Array<{ project: GcpProjectConfig; region: string }> = [];
  for (const p of [project, ...GCP_PROJECTS.filter(p2 => p2.enabled && p2.id !== project.id)]) {
    const regions = p.regions.includes(region)
      ? [region, ...p.regions.filter(r => r !== region)]
      : [...p.regions];
    for (const r of regions) candidates.push({ project: p, region: r });
  }

  const tried = new Set<string>();
  let lastError: Error | null = null;

  for (const { project: proj, region: reg } of candidates) {
    const key = `${proj.id}:${reg}`;
    if (tried.has(key)) continue;
    tried.add(key);

    if (!checkAndIncrementRpm(proj.id, reg)) continue;

    try {
      return await doGeminiRequest(params, proj, reg, model);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      const message = lastError.message || '';
      const is429 = message.includes('429') || message.includes('RESOURCE_EXHAUSTED');
      if (!is429) throw lastError;
      // 429 — RPM already incremented, try next combo
      continue;
    }
  }

  throw lastError || new Error('All GCP projects/regions rate limited or unavailable for Gemini.');
}

async function doGeminiRequest(
  params: GeminiGenerateParams,
  project: GcpProjectConfig,
  region: string,
  model: string,
): Promise<GeminiGenerateResult> {
  const endpoint = `https://${region}-aiplatform.googleapis.com/v1beta1/projects/${project.projectNumber}/locations/${region}/publishers/google/models/${model}:generateContent`;

  const parts: Array<{ text: string }> = [{ text: params.prompt }];

  const payload: Record<string, unknown> = {
    contents: [{ parts }],
    generationConfig: {
      temperature: params.temperature ?? 0.7,
      maxOutputTokens: params.maxOutputTokens ?? 8192,
      ...(params.jsonMode ? { responseMimeType: 'application/json' } : {}),
    },
  };

  if (params.systemPrompt) {
    payload.systemInstruction = { parts: [{ text: params.systemPrompt }] };
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${project.apiKey}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text();
    // SECURITY: Log full error server-side but DO NOT expose internal
    // project IDs, model names, or infrastructure details to the client.
    // Vertex AI error responses may contain GCP project numbers, region names,
    // model identifiers, and other internal infrastructure details.
    log.error('vertex_ai_gemini_error', { error: errorText, model, status: response.status });
    throw new Error(`Vertex AI Gemini error (${response.status}): AI service temporarily unavailable`);
  }

  const result = await response.json() as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };

  const text = result.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  if (!text) {
    log.error('gemini_empty_response', { model });
    throw new Error('Gemini model returned empty text');
  }
  return { text, model };
}

// ─── Public API ───────────────────────────────────────────────────────

export const vertexAi = {
  /** Initialise with Cloudflare Worker env bindings (call once at startup). */
  init,
  /** Single-shot TTS synthesis via REST. */
  synthesizeSpeech,
  /** Sequential chunk synthesis that mimics bidi streaming. */
  streamingSynthesize,
  /** Gemini text generation via REST (supports systemPrompt + jsonMode). */
  generateContent,
  /** Get per-(project,region) RPM usage for observability. */
  getRpmUsage,
  /** Load GCP project config from env (idempotent). */
  loadProjectConfig,
  /** Resolve GCP region from a country code (backward compat). */
  resolveRegion,
  /** Resolve GCP region from CF request context (region code + lat/lng). */
  resolveRegionFromCf,
  /** Region router: resolve GCP region from CF region/state code. */
  resolveGcpRegion,
  /** Create a GCP key ring from environment variables. */
  createGcpKeyRing,
  /** Select the best GCP project key for a given region. */
  selectBestKey,
  /** Get RPM usage snapshot from a key ring. */
  getRpmUsageSnapshot,
  /** Record a successful request against a key. */
  recordKeySuccess,
  /** Record a failed request against a key (circuit breaker). */
  recordKeyFailure,
  /** Check whether an error is a Vertex AI rate-limit/quota error. */
  isRpmQuotaError,
  /** Log structured Vertex AI call metrics. */
  logVertexAiMetrics,
};

export type { GcpKeyState } from '../server/vertex/regionRouter';

// ─── Environment Variable Reference ──────────────────────────────────
//
// Required environment variables (set via Cloudflare Pages/Workers secrets):
//
//   GCP_PROJECT_1_NUMBER    - GCP project number for project 1
//   GCP_PROJECT_1_API_KEY   - Vertex AI API key for project 1
//   GCP_PROJECT_2_NUMBER    - GCP project number for project 2
//   GCP_PROJECT_2_API_KEY   - Vertex AI API key for project 2
//   GCP_PROJECT_3_NUMBER    - GCP project number for project 3
//   GCP_PROJECT_3_API_KEY   - Vertex AI API key for project 3
//
//   GCP_REGION_MONITORING   - Set to "1" to enable RPM monitoring output
//                             (for observability dashboards)
