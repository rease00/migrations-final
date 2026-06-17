/**
 * Centralized cache key patterns for Cloudflare KV.
 *
 * Every key includes a `v1` version segment to support schema migrations.
 * When the cached data format changes, bump the version prefix to
 * invalidate all old entries.
 *
 * Keys use `cache:` prefix (or `tts-cache:`) to avoid collisions with
 * the rate-limiting keys (`ratelimit:*`) that also live in the same
 * KV namespace (`CACHE`).
 */

/** Cache key version prefix — bump when cache schema changes. */
const CACHE_KEY_VERSION = 'v1';

/** Entitlements cache key — user plan/role/limits */
export function entitlementCacheKey(uid: string): string {
  return `cache:${CACHE_KEY_VERSION}:ent:${uid}`;
}

/** User profile cache key — display name, photo URL, email, etc. */
export function profileCacheKey(uid: string): string {
  return `cache:${CACHE_KEY_VERSION}:profile:${uid}`;
}

/** Admin check cache key — boolean is_admin result */
export function adminCheckCacheKey(uid: string): string {
  return `cache:${CACHE_KEY_VERSION}:admin:${uid}`;
}

/** TTS job cache key — job status, audio metadata for UI polling.
 * Includes uid for tenant isolation and v1 version prefix for schema migrations. */
export function ttsJobCacheKey(uid: string, jobId: string): string {
  return `tts-cache:${CACHE_KEY_VERSION}:${uid}:${jobId}`;
}
