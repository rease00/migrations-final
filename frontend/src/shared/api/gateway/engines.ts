/**
 * TTS engine management, voice catalog, routing backend, and log tailing.
 * Extracted from the monolithic gatewayClient.ts.
 */

import type { GenerationSettings } from '@/types';
import type {
  RuntimeLogTailResponse,
  TtsEngineCapabilitiesResponse,
  TtsEngineSwitchResponse,
  TtsVoiceMappingCatalogResponse,
  TtsEngineVoicesResponse,
} from '../contracts';
import { resolveApiBaseUrl, resolveApiUrl } from '../config';
import { requestJson } from '../httpClient';
import { createAbortError, withBaseUrl, createClientRequestId, IDEMPOTENCY_HEADER } from './_helpers';

// ─── Types ────────────────────────────────────────────────────────

export type RuntimeLogService = 'media-backend' | 'gemini-runtime';

export interface RoutingBackendCandidate {
  baseUrl: string;
  probeOk: boolean;
  region?: string;
  healthy?: boolean;
  queueDepth?: number;
  oldestQueuedAgeMs?: number;
  capabilities?: {
    supportsTts?: boolean;
    supportsQueueDrain?: boolean;
    supportsDuplicateSuppression?: boolean;
    supportsBillingIdempotency?: boolean;
    supportsScaleToZero?: boolean;
  };
  healthUrl?: string;
  runtimeUrl?: string;
  latencyMs?: number | null;
}

export interface RoutingBackendCandidatesResponse {
  ok: boolean;
  candidates: RoutingBackendCandidate[];
  fetchedAt: string;
  selectedRegion?: string;
  selectedBaseUrl?: string;
  queueDepth?: number;
  oldestQueuedAgeMs?: number;
  controlPlaneRegion?: string;
  routingMode?: {
    primary?: string;
    client?: string;
  };
}

interface RoutingRegionsSnapshotResponse {
  ok: boolean;
  fetchedAt?: string;
  selectedRegion?: string;
  selectedBaseUrl?: string;
  queueDepth?: number;
  oldestQueuedAgeMs?: number;
  controlPlaneRegion?: string;
  routingMode?: {
    primary?: string;
    client?: string;
  };
  regions?: RoutingBackendCandidate[];
  candidates?: RoutingBackendCandidate[];
}

// ─── Internal helpers ─────────────────────────────────────────────

const fetchPublicJsonWithTimeout = async <T>(
  pathOrUrl: string,
  options?: { baseUrl?: string | undefined; timeoutMs?: number | undefined; signal?: AbortSignal | undefined }
): Promise<T> => {
  const timeoutMs = Number(options?.timeoutMs || 0);
  const hasTimeout = Number.isFinite(timeoutMs) && timeoutMs > 0;
  const externalSignal = options?.signal;
  if (externalSignal?.aborted) {
    throw createAbortError();
  }
  const controller = hasTimeout || externalSignal ? new AbortController() : null;
  let timedOut = false;
  const timer = controller && hasTimeout
    ? globalThis.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, Math.max(500, Math.floor(timeoutMs)))
    : null;
  const forwardAbort = () => controller?.abort();
  if (externalSignal && controller) {
    externalSignal.addEventListener('abort', forwardAbort, { once: true });
  }
  try {
    const requestInit: RequestInit = {
      method: 'GET',
      cache: 'no-store',
      headers: { 'ngrok-skip-browser-warning': 'true' },
    };
    if (controller) {
      requestInit.signal = controller.signal;
    } else if (externalSignal) {
      requestInit.signal = externalSignal;
    }
    const response = await fetch(resolveApiUrl(pathOrUrl, options?.baseUrl), requestInit);
    if (!response.ok) {
      throw new Error(`${response.status} ${response.statusText}`.trim());
    }
    return await response.json() as T;
  } catch (error: unknown) {
    if (externalSignal?.aborted) {
      throw createAbortError();
    }
    if (timedOut) {
      throw new Error(`Request timed out after ${Math.max(1, Math.round(timeoutMs / 1000))}s.`);
    }
    throw error;
  } finally {
    if (timer !== null) {
      globalThis.clearTimeout(timer);
    }
    if (externalSignal && controller) {
      externalSignal.removeEventListener('abort', forwardAbort);
    }
  }
};

// ─── Exported API functions ───────────────────────────────────────

export const fetchRoutingBackendCandidates = async (options?: {
  baseUrl?: string;
  timeoutMs?: number;
  force?: boolean;
  signal?: AbortSignal;
}): Promise<RoutingBackendCandidatesResponse> => {
  const baseUrl = resolveApiBaseUrl(options?.baseUrl);
  void options?.force;
  if (!baseUrl) {
    return {
      ok: false,
      candidates: [],
      fetchedAt: new Date().toISOString(),
    };
  }

  try {
    const routingSnapshot = await fetchPublicJsonWithTimeout<RoutingRegionsSnapshotResponse>('/routing/regions', {
      baseUrl,
      ...(typeof options?.timeoutMs === 'number' && Number.isFinite(options.timeoutMs)
        ? { timeoutMs: options.timeoutMs }
        : {}),
      ...(options?.signal ? { signal: options.signal } : {}),
    });
    const snapshotCandidates = Array.isArray(routingSnapshot?.candidates) && routingSnapshot.candidates.length > 0
      ? routingSnapshot.candidates
      : Array.isArray(routingSnapshot?.regions)
        ? routingSnapshot.regions
        : [];
    const candidates = snapshotCandidates
      .map((candidate) => {
        const candidateBaseUrl = resolveApiBaseUrl(String(candidate?.baseUrl || baseUrl).trim());
        const healthy = Boolean(candidate?.healthy ?? candidate?.probeOk ?? true);
        const queueDepth = Number.isFinite(Number(candidate?.queueDepth))
          ? Math.max(0, Math.floor(Number(candidate?.queueDepth)))
          : 0;
        const oldestQueuedAgeMs = Number.isFinite(Number(candidate?.oldestQueuedAgeMs))
          ? Math.max(0, Math.floor(Number(candidate?.oldestQueuedAgeMs)))
          : 0;
        const region = String(candidate?.region || '').trim();
        const healthUrl = String(candidateBaseUrl ? `${candidateBaseUrl.replace(/\/+$/, '')}/health` : candidate?.healthUrl || '').trim();
        const runtimeUrl = String(candidateBaseUrl || candidate?.runtimeUrl || '').trim();
        const normalizedCandidate: RoutingBackendCandidate = {
          baseUrl: candidateBaseUrl,
          probeOk: Boolean(candidate?.probeOk ?? healthy),
          healthy,
          ...(region ? { region } : {}),
          queueDepth,
          oldestQueuedAgeMs,
          capabilities: {
            supportsTts: true,
            supportsQueueDrain: true,
            supportsDuplicateSuppression: true,
            supportsBillingIdempotency: true,
            supportsScaleToZero: true,
            ...(candidate?.capabilities || {}),
          },
          ...(Number.isFinite(Number(candidate?.latencyMs))
            ? { latencyMs: Number(candidate?.latencyMs) }
            : { latencyMs: null }),
          ...(healthUrl ? { healthUrl } : {}),
          ...(runtimeUrl ? { runtimeUrl } : {}),
        };
        return normalizedCandidate;
      })
      .filter((candidate) => Boolean(candidate.baseUrl));
    const nowIso = new Date().toISOString();
    return {
      ok: Boolean(routingSnapshot?.ok ?? candidates.length > 0),
      candidates: candidates.length > 0
        ? candidates
        : [{
            baseUrl,
            probeOk: true,
            healthy: true,
            region: String(routingSnapshot?.selectedRegion || '').trim(),
            capabilities: {
              supportsTts: true,
              supportsQueueDrain: true,
              supportsDuplicateSuppression: true,
              supportsBillingIdempotency: true,
              supportsScaleToZero: true,
            },
            healthUrl: `${baseUrl.replace(/\/+$/, '')}/health`,
            runtimeUrl: baseUrl,
            latencyMs: null,
            queueDepth: Number.isFinite(Number(routingSnapshot?.queueDepth))
              ? Math.max(0, Math.floor(Number(routingSnapshot?.queueDepth)))
              : 0,
            oldestQueuedAgeMs: Number.isFinite(Number(routingSnapshot?.oldestQueuedAgeMs))
              ? Math.max(0, Math.floor(Number(routingSnapshot?.oldestQueuedAgeMs)))
              : 0,
          }],
      selectedRegion: String(routingSnapshot?.selectedRegion || candidates.find((candidate) => candidate.region)?.region || '').trim(),
      selectedBaseUrl: String(routingSnapshot?.selectedBaseUrl || baseUrl).trim(),
      queueDepth: Number.isFinite(Number(routingSnapshot?.queueDepth))
        ? Math.max(0, Math.floor(Number(routingSnapshot?.queueDepth)))
        : 0,
      oldestQueuedAgeMs: Number.isFinite(Number(routingSnapshot?.oldestQueuedAgeMs))
        ? Math.max(0, Math.floor(Number(routingSnapshot?.oldestQueuedAgeMs)))
        : 0,
      controlPlaneRegion: String(routingSnapshot?.controlPlaneRegion || '').trim(),
      ...(routingSnapshot?.routingMode && typeof routingSnapshot.routingMode === 'object'
        ? {
            routingMode: {
              primary: String(routingSnapshot.routingMode.primary || '').trim(),
              client: String(routingSnapshot.routingMode.client || '').trim(),
            },
          }
        : {}),
      fetchedAt: String(routingSnapshot?.fetchedAt || nowIso),
    };
  } catch {
    const startedAtMs = Date.now();
    const healthUrl = resolveApiUrl('/health', baseUrl);
    try {
      const healthSnapshot = await fetchPublicJsonWithTimeout<Record<string, unknown>>('/health', {
        baseUrl,
        ...(typeof options?.timeoutMs === 'number' && Number.isFinite(options.timeoutMs)
          ? { timeoutMs: options.timeoutMs }
          : {}),
        ...(options?.signal ? { signal: options.signal } : {}),
      });
      const region = String(
        healthSnapshot?.selectedRegion ||
        healthSnapshot?.region ||
        healthSnapshot?.regionHint ||
        ''
      ).trim();
      return {
        ok: true,
        candidates: [{
          baseUrl,
          probeOk: true,
          healthy: true,
          region,
          capabilities: {
            supportsTts: true,
            supportsQueueDrain: true,
            supportsDuplicateSuppression: true,
            supportsBillingIdempotency: true,
            supportsScaleToZero: true,
          },
          healthUrl,
          runtimeUrl: baseUrl,
          latencyMs: Math.max(0, Date.now() - startedAtMs),
          queueDepth: 0,
          oldestQueuedAgeMs: 0,
        }],
        selectedRegion: region,
        selectedBaseUrl: baseUrl,
        queueDepth: 0,
        oldestQueuedAgeMs: 0,
        controlPlaneRegion: '',
        fetchedAt: new Date().toISOString(),
      };
    } catch {
      return {
        ok: false,
        candidates: [{
          baseUrl,
          probeOk: false,
          healthy: false,
          region: '',
          capabilities: {
            supportsTts: false,
            supportsQueueDrain: false,
            supportsDuplicateSuppression: false,
            supportsBillingIdempotency: false,
            supportsScaleToZero: false,
          },
          healthUrl,
          runtimeUrl: baseUrl,
          latencyMs: null,
          queueDepth: 0,
          oldestQueuedAgeMs: 0,
        }],
        selectedBaseUrl: baseUrl,
        queueDepth: 0,
        oldestQueuedAgeMs: 0,
        controlPlaneRegion: '',
        fetchedAt: new Date().toISOString(),
      };
    }
  }
};

export const fetchTtsEngineVoices = async (
  engine: GenerationSettings['engine'],
  baseUrl?: string
): Promise<TtsEngineVoicesResponse> => {
  const params = new URLSearchParams({ engine });
  return requestJson<TtsEngineVoicesResponse>(`/tts/engines/voices?${params.toString()}`, undefined, withBaseUrl(baseUrl));
};

export const fetchTtsVoiceMappingCatalog = async (
  baseUrl?: string
): Promise<TtsVoiceMappingCatalogResponse> => {
  return requestJson<TtsVoiceMappingCatalogResponse>('/tts/voice-mapping/catalog', undefined, withBaseUrl(baseUrl));
};

export const switchTtsEngine = async (
  engine: GenerationSettings['engine'],
  options?: { gpu?: boolean; baseUrl?: string; adminUnlockToken?: string }
): Promise<TtsEngineSwitchResponse> => {
  const unlockToken = String(options?.adminUnlockToken || '').trim();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (unlockToken) {
    headers['X-Admin-Unlock'] = `Bearer ${unlockToken}`;
  }
  return requestJson<TtsEngineSwitchResponse>(
    '/tts/engines/switch',
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ engine, gpu: Boolean(options?.gpu) }),
    },
    withBaseUrl(options?.baseUrl)
  );
};

export const activateTtsEngine = async (
  engine: GenerationSettings['engine'],
  options?: { baseUrl?: string }
): Promise<TtsEngineSwitchResponse> => {
  const requestId = createClientRequestId();
  return requestJson<TtsEngineSwitchResponse>(
    '/tts/engines/activate',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [IDEMPOTENCY_HEADER]: requestId,
      },
      body: JSON.stringify({ engine }),
    },
    { ...withBaseUrl(options?.baseUrl), requireAuth: true }
  );
};

export const fetchTtsEngineCapabilities = async (baseUrl?: string): Promise<TtsEngineCapabilitiesResponse> => {
  return requestJson<TtsEngineCapabilitiesResponse>(
    '/tts/engines/capabilities',
    undefined,
    { ...withBaseUrl(baseUrl), requireAuth: true }
  );
};

/**
 * Extract audio from a video file via the media backend.
 * Uses plain fetch to allow multipart/form-data upload.
 */
export const extractAudioFromVideo = async (
  videoFile: File,
  options?: { baseUrl?: string }
): Promise<Blob> => {
  const formData = new FormData();
  formData.append('video', videoFile);

  const baseUrl = options?.baseUrl;
  const url = resolveApiUrl('/media/extract-audio', baseUrl);

  const response = await fetch(url, {
    method: 'POST',
    body: formData,
    headers: {
      // Don't set Content-Type — browser sets multipart boundary automatically
    },
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => 'Unknown error');
    throw new Error(`Audio extraction failed (${response.status}): ${detail}`);
  }

  return response.blob();
};

export const tailRuntimeLogs = async (
  service: RuntimeLogService,
  options?: { cursor?: number; maxBytes?: number; lineLimit?: number; baseUrl?: string }
): Promise<RuntimeLogTailResponse> => {
  const params = new URLSearchParams({ service });
  if (typeof options?.cursor === 'number' && Number.isFinite(options.cursor)) {
    params.set('cursor', String(Math.max(0, Math.floor(options.cursor))));
  }
  if (typeof options?.maxBytes === 'number' && Number.isFinite(options.maxBytes)) {
    params.set('max_bytes', String(Math.max(1024, Math.floor(options.maxBytes))));
  }
  if (typeof options?.lineLimit === 'number' && Number.isFinite(options.lineLimit)) {
    params.set('line_limit', String(Math.max(1, Math.floor(options.lineLimit))));
  }
  return requestJson<RuntimeLogTailResponse>(
    `/runtime/logs/tail?${params.toString()}`,
    undefined,
    withBaseUrl(options?.baseUrl)
  );
};
