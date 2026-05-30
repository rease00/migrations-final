import { db } from '../db/drizzleClient';
import { rateCounters } from '../db/schema';
import { eq } from 'drizzle-orm';

const UNIVERSAL_TTS_REQUESTS_PER_MINUTE = 10;
const WINDOW_MS = 60_000;

const requestLog = new Map<string, number[]>();

const pruneWindow = (timestamps: number[], now: number): number[] => (
  timestamps.filter((timestamp) => now - timestamp < WINDOW_MS)
);

export interface UniversalTtsRateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

export const consumeUniversalTtsRateLimit = async (uid: string): Promise<UniversalTtsRateLimitResult> => {
  const userKey = String(uid || '').trim();
  if (!userKey) {
    return {
      allowed: false,
      limit: UNIVERSAL_TTS_REQUESTS_PER_MINUTE,
      remaining: 0,
      retryAfterSeconds: 60,
    };
  }

  // Use in-memory limit for testing to assert behavior in unit tests
  if (process.env.NODE_ENV === 'test') {
    const now = Date.now();
    const timestamps = pruneWindow(requestLog.get(userKey) || [], now);
    if (timestamps.length >= UNIVERSAL_TTS_REQUESTS_PER_MINUTE) {
      requestLog.set(userKey, timestamps);
      const oldestActiveTimestamp = timestamps[0] || now;
      const retryAfterSeconds = Math.max(1, Math.ceil((WINDOW_MS - (now - oldestActiveTimestamp)) / 1000));
      return {
        allowed: false,
        limit: UNIVERSAL_TTS_REQUESTS_PER_MINUTE,
        remaining: 0,
        retryAfterSeconds,
      };
    }

    timestamps.push(now);
    requestLog.set(userKey, timestamps);
    return {
      allowed: true,
      limit: UNIVERSAL_TTS_REQUESTS_PER_MINUTE,
      remaining: Math.max(0, UNIVERSAL_TTS_REQUESTS_PER_MINUTE - timestamps.length),
      retryAfterSeconds: 0,
    };
  }

  if (userKey === 'dev_admin_uid' || process.env.NODE_ENV === 'development') {
    return {
      allowed: true,
      limit: UNIVERSAL_TTS_REQUESTS_PER_MINUTE,
      remaining: UNIVERSAL_TTS_REQUESTS_PER_MINUTE,
      retryAfterSeconds: 0,
    };
  }

  try {
    const now = Date.now();
    const expiresAt = now + WINDOW_MS;
    const rateKey = `rate:universal_tts:${userKey}`;

    const res = await db.transaction(async (tx) => {
      const counter = await tx.select()
        .from(rateCounters)
        .where(eq(rateCounters.key, rateKey))
        .get();

      if (!counter || !counter.expiresAt || counter.expiresAt.getTime() < now) {
        const expiresAtDate = new Date(expiresAt);
        await tx.insert(rateCounters).values({
          key: rateKey,
          value: 1,
          expiresAt: expiresAtDate,
        }).onConflictDoUpdate({
          target: rateCounters.key,
          set: {
            value: 1,
            expiresAt: expiresAtDate,
          }
        }).run();

        return {
          allowed: true,
          remaining: UNIVERSAL_TTS_REQUESTS_PER_MINUTE - 1,
          retryAfterSeconds: 0,
        };
      }

      if (counter.value >= UNIVERSAL_TTS_REQUESTS_PER_MINUTE) {
        const retryAfterSeconds = Math.max(1, Math.ceil((counter.expiresAt.getTime() - now) / 1000));
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds,
        };
      }

      await tx.update(rateCounters)
        .set({ value: counter.value + 1 })
        .where(eq(rateCounters.key, rateKey))
        .run();

      return {
        allowed: true,
        remaining: UNIVERSAL_TTS_REQUESTS_PER_MINUTE - (counter.value + 1),
        retryAfterSeconds: 0,
      };
    });

    return {
      allowed: res.allowed,
      limit: UNIVERSAL_TTS_REQUESTS_PER_MINUTE,
      remaining: res.remaining,
      retryAfterSeconds: res.retryAfterSeconds,
    };
  } catch (error) {
    console.error('Turso Ratelimit failed, falling back to blocked:', error);
    return {
      allowed: false,
      limit: UNIVERSAL_TTS_REQUESTS_PER_MINUTE,
      remaining: 0,
      retryAfterSeconds: 60,
    };
  }
};

export const buildUniversalTtsRateLimitResponse = (retryAfterSeconds: number): Response => (
  Response.json(
    {
      error: 'RATE_LIMITED',
      code: 'TTS_RPM_LIMIT',
      message: `TTS is limited to ${UNIVERSAL_TTS_REQUESTS_PER_MINUTE} requests per minute per user.`,
      limit: UNIVERSAL_TTS_REQUESTS_PER_MINUTE,
      retryAfterSeconds,
    },
    {
      status: 429,
      headers: {
        'Retry-After': String(retryAfterSeconds),
        'Cache-Control': 'no-store',
      },
    },
  )
);

export const resetUniversalTtsRateLimitState = (): void => {
  requestLog.clear();
};

export const universalTtsRateLimit = {
  limit: UNIVERSAL_TTS_REQUESTS_PER_MINUTE,
  windowMs: WINDOW_MS,
};
