/**
 * Cloudflare Native Rate Limiting Enforcement
 *
 * This module enforces rate limits using Cloudflare's native rate limiting
 * API bindings. All software-based and database-based rate limiting has been
 * removed — ONLY Cloudflare native rate limiting is used.
 *
 * Architecture:
 *  - Cloudflare Rate Limiting bindings defined in wrangler.jsonc handle
 *    the global rate limits (per-IP by default).
 *  - For Per-User rate limiting (15 RPM for TTS/VC), we use the Rate
 *    Limiting binding with a custom key derived from the authenticated
 *    userId. This ensures each user gets their own 15 RPM budget.
 *  - The custom key format: `{binding_name}:{user_id}` which maps to
 *    Cloudflare's rate limit counter keyed on arbitrary strings.
 *
 * Usage in API handlers:
 *   import { checkRateLimit, RATE_LIMITERS } from '@/server/rateLimit';
 *
 *   // In your handler:
 *   const rateCheck = await checkRateLimit(env.TTS_LIMITER, userId, 'tts');
 *   if (!rateCheck.allowed) {
 *     return new Response(JSON.stringify({
 *       error: 'Rate limit exceeded. You can make 15 TTS requests per minute.',
 *       retryAfter: rateCheck.retryAfter,
 *     }), {
 *       status: 429,
 *       headers: {
 *         'Content-Type': 'application/json',
 *         'Retry-After': String(rateCheck.retryAfter),
 *         'X-RateLimit-Limit': '15',
 *         'X-RateLimit-Remaining': '0',
 *       },
 *     });
 *   }
 */

import { getLimiterLimit } from '@vflow/config/rateLimitConfig';

// ─── Rate Limiter Names (must match wrangler.jsonc bindings) ──────────

export const RATE_LIMITERS = {
  TTS: 'TTS_LIMITER',
  VOICE_CLONE: 'VOICE_CLONE_LIMITER',
  API: 'API_LIMITER',
  ADMIN: 'ADMIN_LIMITER',
  AUTH: 'AUTH_LIMITER',
  PUBLIC: 'PUBLIC_LIMITER',
} as const;

// ─── Rate Limit Check Interface ───────────────────────────────────────

interface RateLimitBinding {
  /**
   * Check if a request should be rate limited.
   * Cloudflare's Rate Limiting API provides this method.
   */
  check: (key: string) => Promise<{ allowed: boolean; retryAfter: number }>;
}

interface RateLimitResult {
  /** Whether the request is allowed through. */
  allowed: boolean;
  /** Seconds to wait before retrying (0 if allowed). */
  retryAfter: number;
  /** Remaining requests in the current window. */
  remaining?: number;
  /** Total limit for the window. */
  limit?: number;
}

// ─── Rate Limit Check Function ────────────────────────────────────────

/**
 * Check rate limit for a given binding and user key.
 *
 * Cloudflare native rate limiting bindings accept a custom key that
 * can encode user identity for per-user rate limiting.
 *
 * @param binding - The rate limiter binding from env (e.g., env.TTS_LIMITER)
 * @param userId - The authenticated user's ID (for per-user limits)
 * @param limiterName - The rate limiter name (for diagnostic headers)
 * @returns RateLimitResult with allowed status and retry info
 */
export async function checkRateLimit(
  binding: RateLimitBinding | undefined,
  userId: string | null,
  limiterName: string
): Promise<RateLimitResult> {
  // If the binding isn't configured, allow through (dev mode)
  if (!binding || typeof binding.check !== 'function') {
    console.warn(`[rateLimit] ${limiterName} binding not available — allowing request`);
    return { allowed: true, retryAfter: 0, remaining: 999, limit: 999 };
  }

  // Build the rate limit key:
  // - Authenticated users: key on userId for per-user rate limit
  // - Anonymous users: key on 'anonymous' (IP-based fallback from CF)
  const key = userId ? `${limiterName}:user:${userId}` : `${limiterName}:anonymous`;

  try {
    const result = await binding.check(key);
    return {
      allowed: result.allowed,
      retryAfter: result.retryAfter ?? 60,
      remaining: result.allowed ? undefined : 0,
      limit: result.allowed ? undefined : getLimiterLimit(limiterName),
    };
  } catch (error) {
    // If rate limiting check fails, allow the request through (fail-open)
    // but log the error for monitoring
    console.error(`[rateLimit] ${limiterName} check failed for key ${key}:`, error);
    return { allowed: true, retryAfter: 0 };
  }
}

/**
 * Get the rate limit period and count for a given limiter.
 * Delegates to the canonical config in rateLimitConfig.ts (single source of truth).
 */
// `getLimiterLimit` is now imported from `@vflow/config/rateLimitConfig`.

// ─── Rate Limit Response Helper ───────────────────────────────────────

/**
 * Create a standard 429 Rate Limited response with proper headers.
 */
export function rateLimitResponse(limiterName: string, retryAfter: number): Response {
  const limit = getLimiterLimit(limiterName);
  return new Response(
    JSON.stringify({
      error: `Rate limit exceeded. Maximum ${limit} requests per minute.`,
      retryAfter,
      limit,
      limiter: limiterName,
    }),
    {
      status: 429,
      headers: {
        'Content-Type': 'application/json',
        'Retry-After': String(retryAfter),
        'X-RateLimit-Limit': String(limit),
        'X-RateLimit-Remaining': '0',
        'X-RateLimit-Reset': String(Math.ceil(Date.now() / 1000) + retryAfter),
        'Cache-Control': 'no-store',
      },
    }
  );
}

// ─── Middleware-Style Rate Limit Guard ─────────────────────────────────

/**
 * Higher-order function that wraps an API handler with rate limiting.
 * Automatically applies the TTS_LIMITER for TTS routes and authenticates
 * the user before checking the rate limit.
 *
 * @param handler - The API handler function
 * @param limiterName - Which rate limiter to apply
 */
export function withRateLimit(
  handler: (request: Request, env: any, ctx: any) => Promise<Response>,
  limiterName: string
) {
  return async (request: Request, env: any, ctx: any): Promise<Response> => {
    // Extract userId from authenticated request context
    // (set by auth middleware, passed through env or request headers)
    const userId = (env as Record<string, string>)?.VF_USER_ID ?? null;

    const binding = env[limiterName] as RateLimitBinding | undefined;
    const check = await checkRateLimit(binding, userId, limiterName);

    if (!check.allowed) {
      return rateLimitResponse(limiterName, check.retryAfter);
    }

    return handler(request, env, ctx);
  };
}

// ─── IMPORTANT: Software/DB Rate Limiting Removal ────────────────────
//
// ALL software-based and database-based rate limiting has been removed.
// Only Cloudflare native rate limiting (configured in wrangler.jsonc and
// enforced via this module) is used.
//
// Removed patterns:
//  - In-memory rate limit counters (race conditions, worker cold starts)
//  - Database-based rate limit tables (latency, cost, complexity)
//  - Redis-based rate limiting (unnecessary with Cloudflare native)
//
// If you find any software-based rate limiting code, REMOVE IT and use
// this module instead.
