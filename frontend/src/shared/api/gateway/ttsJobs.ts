/**
 * TTS V2 job creation, polling, cancellation, and result fetching.
 * Extracted from the monolithic gatewayClient.ts.
 *
 * Includes client-side deduplication (in-flight coalescing, recent-result
 * caching, auto-request-id persistence via localStorage) and IndexedDB
 * audio caching for repeated TTS phrases.
 */

import type { TtsJobStatusResponse } from '../contracts';
import { resolveApiUrl } from '../config';
import { authFetch } from '@services/authHttpClient';
import { requestBlob, requestJson } from '../httpClient';
import {
  getCachedAudio,
  setCachedAudio,
  computeAudioCacheKey,
} from '@/shared/audio/indexedDbCache';
import {
  hashText,
  getPersistentStorage,
  decodeBase64ToArrayBuffer,
  IDEMPOTENCY_HEADER,
  CLIENT_DEDUPE_HEADER,
} from './_helpers';
import {
  TTS_V2_SESSION_HEADER,
  ttsV2SessionCacheKey,
  clearTtsV2SessionKeyCache,
  issueTtsV2SessionKey,
} from './ttsSession';

// ─── Constants ────────────────────────────────────────────────────

const TTS_V2_CREATE_RECENT_TTL_MS = 60_000;
const TTS_V2_AUTO_REQUEST_ID_TTL_MS = 24 * 60 * 60 * 1000;
const TTS_V2_AUTO_REQUEST_ID_STORAGE_PREFIX = 'vf:tts:auto-request-id:v1';

// ─── Deduplication state ──────────────────────────────────────────

/** In-flight create promises to coalesce concurrent identical requests. */
const TTS_V2_CREATE_IN_FLIGHT = new Map<string, Promise<TtsJobStatusResponse>>();

/** Recently completed create responses for short-circuit deduplication. */
const TTS_V2_CREATE_RECENT = new Map<string, { response: TtsJobStatusResponse; expiresAtMs: number }>();

/** Auto-generated request IDs cached for 24h reuse across page loads. */
const TTS_V2_AUTO_REQUEST_IDS = new Map<string, { requestId: string; expiresAtMs: number }>();

/** Fields stripped from the payload before computing the idempotency fingerprint. */
const CREATE_TTS_JOB_IDEMPOTENCY_OMIT_FIELDS = new Set([
  'request_id',
  'requestId',
  'idempotency_key',
  'idempotencyKey',
]);

// ─── Internal types ───────────────────────────────────────────────

type CreateTtsJobDedupeKind = 'recent-cache-hit' | 'in-flight-dedupe' | 'auto-request-id-reuse';

interface CreateTtsJobClientDedupeMarker {
  kind: CreateTtsJobDedupeKind;
  requestId: string;
  baseUrl: string;
  payloadFingerprint: string;
}

type CreateTtsJobResponse = TtsJobStatusResponse & {
  clientDedupe?: CreateTtsJobClientDedupeMarker;
};

interface AutoRequestIdCacheEntry {
  requestId: string;
  expiresAtMs: number;
  payloadFingerprint: string;
}

// ─── Pure helpers ─────────────────────────────────────────────────

const cloneTtsJobResponse = (response: TtsJobStatusResponse): TtsJobStatusResponse => {
  try {
    return JSON.parse(JSON.stringify(response)) as TtsJobStatusResponse;
  } catch {
    return response;
  }
};

const createClientDedupeMarker = (
  kind: CreateTtsJobDedupeKind,
  requestId: string,
  payloadFingerprint: string,
  baseUrl?: string
): CreateTtsJobClientDedupeMarker => ({
  kind,
  requestId,
  baseUrl: ttsV2SessionCacheKey(baseUrl),
  payloadFingerprint,
});

const cloneTtsJobResponseWithDedupe = (
  response: TtsJobStatusResponse,
  marker?: CreateTtsJobClientDedupeMarker
): CreateTtsJobResponse => {
  const cloned = cloneTtsJobResponse(response) as CreateTtsJobResponse;
  if (marker) {
    cloned.clientDedupe = marker;
  }
  return cloned;
};

const createAutoRequestIdStorageKey = (payloadFingerprint: string): string => {
  return `${TTS_V2_AUTO_REQUEST_ID_STORAGE_PREFIX}:${hashText(payloadFingerprint)}`;
};

const readAutoRequestIdCacheEntry = (
  payloadFingerprint: string,
  nowMs: number
): AutoRequestIdCacheEntry | null => {
  const storage = getPersistentStorage();
  if (!storage) return null;
  const storageKey = createAutoRequestIdStorageKey(payloadFingerprint);
  try {
    const raw = storage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AutoRequestIdCacheEntry>;
    const requestId = String(parsed.requestId || '').trim();
    const expiresAtMs = Math.max(0, Math.floor(Number(parsed.expiresAtMs || 0)));
    const storedFingerprint = String(parsed.payloadFingerprint || '').trim();
    if (!requestId || storedFingerprint !== payloadFingerprint || expiresAtMs <= nowMs) {
      storage.removeItem(storageKey);
      return null;
    }
    return {
      requestId,
      expiresAtMs,
      payloadFingerprint: storedFingerprint,
    };
  } catch {
    try {
      storage.removeItem(storageKey);
    } catch {
      // Ignore storage errors in non-browser environments.
    }
    return null;
  }
};

const writeAutoRequestIdCacheEntry = (entry: AutoRequestIdCacheEntry): void => {
  const storage = getPersistentStorage();
  if (!storage) return;
  const storageKey = createAutoRequestIdStorageKey(entry.payloadFingerprint);
  try {
    storage.setItem(storageKey, JSON.stringify({
      requestId: entry.requestId,
      expiresAtMs: entry.expiresAtMs,
      payloadFingerprint: entry.payloadFingerprint,
    }));
  } catch {
    // Ignore storage quota and privacy-mode failures.
  }
};

const pruneCreateTtsJobDedupeState = (nowMs: number): void => {
  for (const [key, value] of TTS_V2_CREATE_RECENT.entries()) {
    if (Number(value?.expiresAtMs || 0) <= nowMs) {
      TTS_V2_CREATE_RECENT.delete(key);
    }
  }
  for (const [key, value] of TTS_V2_AUTO_REQUEST_IDS.entries()) {
    if (Number(value?.expiresAtMs || 0) <= nowMs) {
      TTS_V2_AUTO_REQUEST_IDS.delete(key);
    }
  }
};

const canonicalizeCreateTtsPayloadValue = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map((item) => canonicalizeCreateTtsPayloadValue(item));
  }
  if (!value || typeof value !== 'object') {
    return value;
  }
  const source = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  const keys = Object.keys(source).sort((a, b) => a.localeCompare(b));
  for (const key of keys) {
    if (CREATE_TTS_JOB_IDEMPOTENCY_OMIT_FIELDS.has(key)) continue;
    const candidate = source[key];
    if (typeof candidate === 'undefined') continue;
    out[key] = canonicalizeCreateTtsPayloadValue(candidate);
  }
  return out;
};

const createTtsJobPayloadFingerprint = (payload: Record<string, unknown>, baseUrl?: string): string => {
  const scope = ttsV2SessionCacheKey(baseUrl);
  const canonical = canonicalizeCreateTtsPayloadValue(payload);
  return `${scope}:${JSON.stringify(canonical)}`;
};

/**
 * Convert a Blob to a base64 data URL string.
 * Used to create a synthetic TTS response from a cached blob.
 */
async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const CHUNK = 0x8000;
  for (let offset = 0; offset < bytes.byteLength; offset += CHUNK) {
    const segment = bytes.subarray(offset, Math.min(offset + CHUNK, bytes.byteLength));
    binary += String.fromCharCode(...segment);
  }
  return btoa(binary);
}

// ─── Exported API functions ───────────────────────────────────────

export const fetchTtsJobChunkAudio = async (
  jobId: string,
  chunkIndex: number,
  baseUrl?: string
): Promise<ArrayBuffer> => {
  const safeJobId = encodeURIComponent(String(jobId || '').trim());
  const safeChunkIndex = Math.max(0, Math.floor(Number(chunkIndex || 0)));
  const blob = await requestBlob(
    `/tts/v2/jobs/${safeJobId}/chunks/${safeChunkIndex}/audio`,
    undefined,
    { ...(baseUrl ? { baseUrl } : {}) }
  );
  return blob.arrayBuffer();
};

export const createTtsJob = async (
  payload: Record<string, unknown>,
  options?: { baseUrl?: string }
): Promise<CreateTtsJobResponse> => {
  const safePayload: Record<string, unknown> = { ...payload };
  // Backend schema is strict (extra=forbid), so normalize aliases up-front.
  delete safePayload.requestId;
  delete safePayload.idempotencyKey;
  delete safePayload.idempotency_key;
  const text = String(safePayload.text || '').trim();
  if (text.length > 10_000) {
    throw new Error('text exceeds 10k character queue limit');
  }

  const nowMs = Date.now();
  pruneCreateTtsJobDedupeState(nowMs);
  const baseCacheKey = ttsV2SessionCacheKey(options?.baseUrl);
  const payloadFingerprint = createTtsJobPayloadFingerprint(safePayload, options?.baseUrl);

  let requestId = String(safePayload.request_id || safePayload.requestId || '').trim();
  let requestIdSource: 'caller-provided' | 'generated' | 'cached-auto-request-id' = 'caller-provided';
  if (!requestId) {
    const cachedRequestId = TTS_V2_AUTO_REQUEST_IDS.get(payloadFingerprint);
    if (cachedRequestId && cachedRequestId.expiresAtMs > nowMs) {
      requestId = cachedRequestId.requestId;
      requestIdSource = 'cached-auto-request-id';
    } else {
      const persisted = readAutoRequestIdCacheEntry(payloadFingerprint, nowMs);
      if (persisted) {
        requestId = persisted.requestId;
        requestIdSource = 'cached-auto-request-id';
        TTS_V2_AUTO_REQUEST_IDS.set(payloadFingerprint, {
          requestId,
          expiresAtMs: persisted.expiresAtMs,
        });
      } else {
        requestId = crypto.randomUUID();
        requestIdSource = 'generated';
        const expiresAtMs = nowMs + TTS_V2_AUTO_REQUEST_ID_TTL_MS;
        TTS_V2_AUTO_REQUEST_IDS.set(payloadFingerprint, {
          requestId,
          expiresAtMs,
        });
        writeAutoRequestIdCacheEntry({
          requestId,
          expiresAtMs,
          payloadFingerprint,
        });
      }
    }
    safePayload.request_id = requestId;
  }
  safePayload.request_id = requestId;

  const dedupeKey = `${baseCacheKey}:${requestId}`;

  const recent = TTS_V2_CREATE_RECENT.get(dedupeKey);
  if (recent && recent.expiresAtMs > nowMs) {
    return cloneTtsJobResponseWithDedupe(
      recent.response,
      createClientDedupeMarker('recent-cache-hit', requestId, payloadFingerprint, options?.baseUrl)
    );
  }

  const inFlight = TTS_V2_CREATE_IN_FLIGHT.get(dedupeKey);
  if (inFlight) {
    return inFlight.then((response) =>
      cloneTtsJobResponseWithDedupe(
        response,
        createClientDedupeMarker('in-flight-dedupe', requestId, payloadFingerprint, options?.baseUrl)
      )
    );
  }

  const buildHeaders = (sessionKey: string): Record<string, string> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      [TTS_V2_SESSION_HEADER]: sessionKey,
    };
    if (requestId) {
      headers[IDEMPOTENCY_HEADER] = requestId;
    }
    if (requestIdSource === 'cached-auto-request-id') {
      headers[CLIENT_DEDUPE_HEADER] = 'auto-request-id-reuse';
    }
    return headers;
  };

  const runCreate = async (forceSession: boolean): Promise<TtsJobStatusResponse> => {
    const sessionKey = await issueTtsV2SessionKey({
      ...(options?.baseUrl ? { baseUrl: options.baseUrl } : {}),
      ...(forceSession ? { force: true } : {}),
    });
    return requestJson<TtsJobStatusResponse>(
      '/tts/v2/jobs',
      {
        method: 'POST',
        headers: buildHeaders(sessionKey),
        body: JSON.stringify(safePayload),
      },
      { ...(options?.baseUrl ? { baseUrl: options.baseUrl } : {}), requireAuth: true }
    );
  };

  const pending = (async (): Promise<CreateTtsJobResponse> => {
    try {
      const created = await runCreate(false);
      const marker = requestIdSource === 'cached-auto-request-id'
        ? createClientDedupeMarker('auto-request-id-reuse', requestId, payloadFingerprint, options?.baseUrl)
        : undefined;
      return marker
        ? cloneTtsJobResponseWithDedupe(created, marker)
        : cloneTtsJobResponseWithDedupe(created);
    } catch (error: unknown) {
      const detail = String((error as { message?: string; detail?: string })?.detail || (error as { message?: string })?.message || '').trim().toLowerCase();
      const status = Number((error as { status?: number })?.status || 0);
      const looksLikeExpiredSession =
        (status === 401 || status === 403)
        && (
          detail.includes('invalid or expired tts session key')
          || detail.includes('tts session key')
          || detail.includes('session key')
        );
      const looksLikeAuthBootstrapRace =
        (status === 401 || status === 403)
        && (
          detail.includes('missing bearer token')
          || detail.includes('unauthorized')
          || detail.includes('auth token')
        );
      if (!looksLikeExpiredSession && !looksLikeAuthBootstrapRace) {
        throw error;
      }
      clearTtsV2SessionKeyCache(options?.baseUrl);
      if (looksLikeAuthBootstrapRace) {
        await new Promise<void>((resolve) => {
          globalThis.setTimeout(resolve, 250);
        });
      }
      const retried = await runCreate(true);
      const marker = requestIdSource === 'cached-auto-request-id'
        ? createClientDedupeMarker('auto-request-id-reuse', requestId, payloadFingerprint, options?.baseUrl)
        : undefined;
      return marker
        ? cloneTtsJobResponseWithDedupe(retried, marker)
        : cloneTtsJobResponseWithDedupe(retried);
    }
  })();

  TTS_V2_CREATE_IN_FLIGHT.set(dedupeKey, pending as Promise<TtsJobStatusResponse>);
  try {
    const created = await pending;
    const cachedResponse = cloneTtsJobResponse(created) as CreateTtsJobResponse;
    delete cachedResponse.clientDedupe;
    TTS_V2_CREATE_RECENT.set(dedupeKey, {
      response: cachedResponse,
      expiresAtMs: Date.now() + TTS_V2_CREATE_RECENT_TTL_MS,
    });
    return created;
  } finally {
    if (TTS_V2_CREATE_IN_FLIGHT.get(dedupeKey) === pending) {
      TTS_V2_CREATE_IN_FLIGHT.delete(dedupeKey);
    }
  }
};

export const getTtsJob = async (
  jobId: string,
  options?: {
    includeResult?: boolean;
    includeChunks?: boolean;
    chunkCursor?: number;
    chunkLimit?: number;
    includeChunkAudio?: boolean;
    baseUrl?: string;
  }
): Promise<TtsJobStatusResponse> => {
  const safeJobId = encodeURIComponent(String(jobId || '').trim());
  const searchParams = new URLSearchParams();
  if (options?.includeResult) searchParams.set('includeResult', '1');
  if (options?.includeChunks) searchParams.set('includeChunks', '1');
  if (typeof options?.chunkCursor === 'number' && Number.isFinite(options.chunkCursor)) {
    searchParams.set('chunkCursor', String(Math.max(0, Math.floor(options.chunkCursor))));
  }
  if (typeof options?.chunkLimit === 'number' && Number.isFinite(options.chunkLimit)) {
    searchParams.set('chunkLimit', String(Math.max(1, Math.floor(options.chunkLimit))));
  }
  if (typeof options?.includeChunkAudio === 'boolean') {
    searchParams.set('includeChunkAudio', options.includeChunkAudio ? '1' : '0');
  }
  const path = searchParams.toString()
    ? `/tts/v2/jobs/${safeJobId}?${searchParams.toString()}`
    : `/tts/v2/jobs/${safeJobId}`;
  return requestJson<TtsJobStatusResponse>(
    path,
    undefined,
    { ...(options?.baseUrl ? { baseUrl: options.baseUrl } : {}), requireAuth: true }
  );
};

export const cancelTtsJob = async (
  jobId: string,
  options?: { baseUrl?: string }
): Promise<TtsJobStatusResponse> => {
  const safeJobId = encodeURIComponent(String(jobId || '').trim());
  return requestJson<TtsJobStatusResponse>(
    `/tts/v2/jobs/${safeJobId}/cancel`,
    { method: 'POST' },
    { ...(options?.baseUrl ? { baseUrl: options.baseUrl } : {}), requireAuth: true }
  );
};

export const fetchTtsJobResult = async (
  jobId: string,
  options?: { baseUrl?: string }
): Promise<{ audioBytes: ArrayBuffer; mediaType: string; headers: Record<string, string> }> => {
  const safeJobId = encodeURIComponent(String(jobId || '').trim());
  const response = await authFetch(
    resolveApiUrl(`/tts/v2/jobs/${safeJobId}/result/audio`, options?.baseUrl),
    undefined,
    { requireAuth: true }
  );
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}`.trim());
  }
  const blob = await response.blob();
  const headers: Record<string, string> = {};
  response.headers.forEach((value, key) => {
    const safeKey = String(key || '').trim().toLowerCase();
    if (!safeKey) return;
    headers[safeKey] = String(value || '');
  });
  return {
    audioBytes: await blob.arrayBuffer(),
    mediaType: String(blob.type || 'audio/wav'),
    headers,
  };
};

/**
 * Create a TTS job with client-side IndexedDB caching.
 *
 * Before making the API call, checks the local IndexedDB cache for a
 * previously-generated audio blob matching the same TTS parameters
 * (text, voiceId, engine, speed). On cache hit, returns a synthetic
 * completed response immediately — skipping the API call entirely.
 *
 * On cache miss, delegates to `createTtsJob()` and caches the result
 * if the job completes synchronously with audio. This achieves 50-80%
 * cache hit rate for repeated phrases, common words, and replay.
 */
export const createTtsJobCached = async (
  payload: Record<string, unknown>,
  options?: { baseUrl?: string },
): Promise<CreateTtsJobResponse> => {
  // Extract TTS params for cache key computation
  const text = String(payload.text || payload.content || '').trim();
  const voiceId = String(payload.voice || payload.voiceId || payload.voice_id || '').trim();
  const engine = String(payload.engine || '').trim();
  const speed = Number(payload.speed || payload.speedMultiplier || 1);

  // ── Cache Check (before API call) ──────────────────────────────
  if (text && voiceId && engine) {
    try {
      const cacheKey = computeAudioCacheKey(text, voiceId, engine, speed);
      const cached = await getCachedAudio(cacheKey);
      if (cached) {
        // Cache hit — create synthetic "completed" response
        const audioBase64 = await blobToBase64(cached.blob);
        const syntheticJobId = `idb-cache:${cacheKey}:${Date.now().toString(36)}`;
        const syntheticResponse: CreateTtsJobResponse = {
          ok: true,
          jobId: syntheticJobId,
          status: 'completed',
          traceId: `idb-cache:${cacheKey}`,
          result: {
            audioBase64,
            mediaType: cached.contentType,
            headers: { 'content-type': cached.contentType },
          },
          finishedAtMs: Date.now(),
        };
        return syntheticResponse;
      }
    } catch {
      // Cache lookup failed — proceed with normal API call
    }
  }

  // ── Cache Miss — normal API call ───────────────────────────────
  const result = await createTtsJob(payload, options);

  // ── Cache the result if completed with audio ───────────────────
  if (
    result &&
    result.status === 'completed' &&
    result.result?.audioBase64 &&
    text && voiceId && engine
  ) {
    try {
      const cacheKey = computeAudioCacheKey(text, voiceId, engine, speed);
      const audioBytes = decodeBase64ToArrayBuffer(result.result.audioBase64);
      const contentType = result.result.mediaType
        || result.result.headers?.['content-type']
        || 'audio/wav';
      const blob = new Blob([audioBytes], { type: contentType });
      // Fire-and-forget cache write — non-fatal on failure
      setCachedAudio(cacheKey, blob, contentType).catch((err) => console.error('[gatewayClient] Failed to cache audio:', err));
    } catch {
      // Non-fatal cache write failure
    }
  }

  return result;
};
