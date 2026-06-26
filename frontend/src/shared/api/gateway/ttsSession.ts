/**
 * TTS V2 session key management.
 * Extracted from the monolithic gatewayClient.ts.
 *
 * Handles session key issuance, caching, cancellation, and in-flight
 * deduplication for TTS V2 API calls.
 */

import { requestJson } from '../httpClient';
import { resolveApiBaseUrl } from '../config';
import { hashText, withBaseUrl } from './_helpers';

// ─── Constants ────────────────────────────────────────────────────

/** Header used to pass the TTS session key on job creation requests. */
export const TTS_V2_SESSION_HEADER = 'x-vf-tts-session-key';

/** Skew window before session key expiry to trigger early refresh. */
const TTS_V2_SESSION_REFRESH_SKEW_MS = 30_000;

/** Window for session idempotency key computation (5 min). */
const TTS_V2_SESSION_IDEMPOTENCY_WINDOW_MS = 5 * 60_000;

/** In-memory cache of issued session keys. */
const TTS_V2_SESSION_CACHE = new Map<string, { sessionKey: string; expiresAtMs: number }>();

/** Maximum number of cached session keys before LRU eviction. */
const TTS_V2_SESSION_CACHE_MAX_SIZE = 500;

/** In-flight session-issue promises for request coalescing. */
const TTS_V2_SESSION_IN_FLIGHT = new Map<string, Promise<string>>();

// ─── Internal helpers ─────────────────────────────────────────────

const ttsV2SessionCacheSet = (key: string, value: { sessionKey: string; expiresAtMs: number }): void => {
  TTS_V2_SESSION_CACHE.set(key, value);
  if (TTS_V2_SESSION_CACHE.size > TTS_V2_SESSION_CACHE_MAX_SIZE) {
    const oldest = TTS_V2_SESSION_CACHE.keys().next().value;
    if (oldest !== undefined) {
      TTS_V2_SESSION_CACHE.delete(oldest);
    }
  }
};

export const ttsV2SessionCacheKey = (baseUrl?: string): string => {
  return resolveApiBaseUrl(baseUrl) || 'default';
};

const createTtsV2SessionIdempotencyKey = (requestKey: string, nowMs: number): string => {
  return `vf:tts:session:${hashText(requestKey)}:${Math.floor(nowMs / TTS_V2_SESSION_IDEMPOTENCY_WINDOW_MS).toString(36)}`;
};

const createTtsV2SessionCancelIdempotencyKey = (cacheKey: string, sessionKey: string): string => {
  return `vf:tts:session-cancel:${hashText(`${cacheKey}:${sessionKey}`)}`;
};

// ─── Response types ───────────────────────────────────────────────

interface TtsV2SessionIssueResponse {
  ok?: boolean;
  sessionKey?: string;
  expiresAtMs?: number;
  ttlSeconds?: number;
}

interface TtsV2SessionCancelResponse {
  ok?: boolean;
  sessionKey?: string;
  cancelledCount?: number;
  jobs?: Array<Record<string, unknown>>;
}

// ─── Exported API functions ───────────────────────────────────────

export const clearTtsV2SessionKeyCache = (baseUrl?: string): void => {
  const cacheKey = ttsV2SessionCacheKey(baseUrl);
  TTS_V2_SESSION_CACHE.delete(cacheKey);
  for (const requestKey of Array.from(TTS_V2_SESSION_IN_FLIGHT.keys())) {
    if (requestKey === cacheKey || requestKey.startsWith(`${cacheKey}:`)) {
      TTS_V2_SESSION_IN_FLIGHT.delete(requestKey);
    }
  }
};

export const issueTtsV2SessionKey = async (options?: {
  baseUrl?: string;
  force?: boolean;
  regionHint?: string;
  regionSource?: string;
  probeAllSlotRegions?: boolean;
  signal?: AbortSignal;
}): Promise<string> => {
  const cacheKey = ttsV2SessionCacheKey(options?.baseUrl);
  const now = Date.now();
  if (!options?.force) {
    const cached = TTS_V2_SESSION_CACHE.get(cacheKey);
    if (cached && cached.expiresAtMs > (now + TTS_V2_SESSION_REFRESH_SKEW_MS)) {
      return cached.sessionKey;
    }
  }

  const requestBody = {
    ...(String(options?.regionHint || '').trim() ? { regionHint: String(options?.regionHint || '').trim() } : {}),
    ...(String(options?.regionSource || '').trim() ? { regionSource: String(options?.regionSource || '').trim() } : {}),
    probeAllSlotRegions: options?.probeAllSlotRegions === true,
  };
  const requestKey = `${cacheKey}:${JSON.stringify(requestBody)}`;
  const idempotencyKey = createTtsV2SessionIdempotencyKey(requestKey, now);
  const inFlight = TTS_V2_SESSION_IN_FLIGHT.get(requestKey);
  if (inFlight) {
    return inFlight;
  }

  const pending = (async () => {
    const issued = await requestJson<TtsV2SessionIssueResponse>(
      '/tts/v2/sessions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(requestBody),
        ...(options?.signal ? { signal: options.signal } : {}),
      },
      { ...withBaseUrl(options?.baseUrl), requireAuth: true }
    );
    const sessionKey = String(issued?.sessionKey || '').trim();
    if (!sessionKey) {
      throw new Error('Gateway did not return a valid TTS session key.');
    }
    const ttlSeconds = Math.max(60, Math.floor(Number(issued?.ttlSeconds || 1800)));
    const expiresAtMsRaw = Math.floor(Number(issued?.expiresAtMs || 0));
    const expiresAtMs = expiresAtMsRaw > now ? expiresAtMsRaw : (now + (ttlSeconds * 1000));
    ttsV2SessionCacheSet(cacheKey, { sessionKey, expiresAtMs });
    return sessionKey;
  })();

  TTS_V2_SESSION_IN_FLIGHT.set(requestKey, pending);
  try {
    return await pending;
  } finally {
    if (TTS_V2_SESSION_IN_FLIGHT.get(requestKey) === pending) {
      TTS_V2_SESSION_IN_FLIGHT.delete(requestKey);
    }
  }
};

export const cancelTtsSession = async (options?: {
  baseUrl?: string;
  sessionKey?: string;
}): Promise<TtsV2SessionCancelResponse> => {
  const cacheKey = ttsV2SessionCacheKey(options?.baseUrl);
  const sessionKey = String(options?.sessionKey || TTS_V2_SESSION_CACHE.get(cacheKey)?.sessionKey || '').trim();
  if (!sessionKey) {
    return { ok: false };
  }

  try {
    return await requestJson<TtsV2SessionCancelResponse>(
      `/tts/v2/sessions/${encodeURIComponent(sessionKey)}/cancel`,
      {
        method: 'POST',
        headers: {
          'Idempotency-Key': createTtsV2SessionCancelIdempotencyKey(cacheKey, sessionKey),
        },
      },
      { ...withBaseUrl(options?.baseUrl), requireAuth: true }
    );
  } finally {
    clearTtsV2SessionKeyCache(options?.baseUrl);
  }
};
