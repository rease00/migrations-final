/**
 * Single source of truth for Cloudflare Native Rate Limiting configuration.
 *
 * CANONICAL SOURCE: This file defines ALL rate limiters used across the system.
 * The bindings here MUST match the `[[rate_limiting]]` entries in:
 *   - `frontend/wrangler.jsonc`
 *   - `apps/studio/wrangler.jsonc`
 *
 * If you add, remove, or modify a rate limiter:
 *   1. Update this file
 *   2. Update the `[[rate_limiting]]` section in `wrangler.jsonc` for each app
 *      that deploys with that binding
 *   3. Update the `Env` interface in `entry.worker.ts` if adding a new binding type
 */

export interface RateLimiterDef {
  /** Binding name in `wrangler.jsonc` and `env` (e.g. "TTS_LIMITER"). */
  binding: string;
  /** Short key for routing/switch logic (e.g. "tts"). */
  key: string;
  /** Human-readable display name for error messages. */
  displayName: string;
  /** Maximum requests allowed within the period. */
  limit: number;
  /** Period in seconds. */
  period: number;
  /** Description of what this limiter protects. */
  description: string;
}

/**
 * All rate limiter definitions.
 * Must stay in sync with `frontend/wrangler.jsonc` and `apps/studio/wrangler.jsonc`.
 */
export const RATE_LIMITER_DEFS: RateLimiterDef[] = [
  {
    binding: 'TTS_LIMITER',
    key: 'tts',
    displayName: 'TTS',
    limit: 15,
    period: 60,
    description: 'Per-user rate limit for TTS generation (15 requests per minute). Keyed on userId in handler code.',
  },
  {
    binding: 'VOICE_CLONE_LIMITER',
    key: 'vc',
    displayName: 'VOICE_CLONE',
    limit: 15,
    period: 60,
    description: 'Per-user rate limit for voice cloning (15 requests per minute). Keyed on userId in handler code.',
  },
  {
    binding: 'API_LIMITER',
    key: 'api',
    displayName: 'API',
    limit: 60,
    period: 60,
    description: 'Global API rate limiter for non-TTS/VC endpoints.',
  },
  {
    binding: 'ADMIN_LIMITER',
    key: 'admin',
    displayName: 'ADMIN',
    limit: 30,
    period: 60,
    description: 'Admin API rate limiter — stricter to protect admin endpoints.',
  },
  {
    binding: 'AUTH_LIMITER',
    key: 'auth',
    displayName: 'AUTH',
    limit: 10,
    period: 60,
    description: 'Auth endpoints rate limiter (login, signup, password reset) — 10 req/min to prevent brute force.',
  },
  {
    binding: 'PUBLIC_LIMITER',
    key: 'public',
    displayName: 'PUBLIC',
    limit: 30,
    period: 60,
    description: 'Public (unauthenticated) endpoints rate limiter — prevents anonymous abuse.',
  },
];

/** Map of binding name → RateLimiterDef for fast lookup. */
export const RATE_LIMITER_MAP: Record<string, RateLimiterDef> = Object.fromEntries(
  RATE_LIMITER_DEFS.map((def) => [def.binding, def])
);

/** Map of short key → binding name. */
export const RATE_LIMITER_BY_KEY: Record<string, string> = Object.fromEntries(
  RATE_LIMITER_DEFS.map((def) => [def.key, def.binding])
);

/**
 * Get the configured rate limit count for a binding name.
 * Falls back to 60 if the binding is unknown.
 */
export function getLimiterLimit(bindingName: string): number {
  return RATE_LIMITER_MAP[bindingName]?.limit ?? 60;
}

/**
 * Get the configured rate limit period (seconds) for a binding name.
 * Falls back to 60 if the binding is unknown.
 */
export function getLimiterPeriod(bindingName: string): number {
  return RATE_LIMITER_MAP[bindingName]?.period ?? 60;
}

/**
 * Get the human-readable display name for a binding name.
 * Falls back to the binding name itself if unknown.
 */
export function getLimiterDisplayName(bindingName: string): string {
  return RATE_LIMITER_MAP[bindingName]?.displayName ?? bindingName;
}
