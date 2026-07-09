/**
 * Cache TTL (time-to-live) values in seconds.
 *
 * These are passed as `expirationTtl` to Cloudflare KV `put()` and as the
 * `ttlSeconds` parameter to the generic cache helpers. KV automatically
 * evicts keys after the TTL elapses — no manual cleanup needed.
 *
 * Each TTL can be overridden via environment variables for tuning without
 * code changes. The env var name is `CACHE_TTL_<NAME>` (e.g. `CACHE_TTL_ENTITLEMENTS`).
 */

/** Read a TTL override from environment, falling back to a default. */
function ttlFromEnv(envName: string, defaultSeconds: number): number {
  if (typeof process === 'undefined') return defaultSeconds;
  const raw = process.env[`CACHE_TTL_${envName}`] ?? process.env[`VITE_CACHE_TTL_${envName}`];
  if (raw) {
    const parsed = parseInt(raw, 10);
    if (!isNaN(parsed) && parsed > 0) return parsed;
  }
  return defaultSeconds;
}

/** Entitlements — plan, role, limits (default: 30 s) */
export const ENTITLEMENTS_TTL_S = ttlFromEnv('ENTITLEMENTS', 30);

/** User profile — display name, photo, email (default: 30 s) */
export const PROFILE_TTL_S = ttlFromEnv('PROFILE', 30);

/** Admin check — boolean is_admin (default: 30 s) */
export const ADMIN_CHECK_TTL_S = ttlFromEnv('ADMIN_CHECK', 30);

/** TTS job — status + audio metadata (default: 7 days) */
export const TTS_JOB_TTL_S = ttlFromEnv('TTS_JOB', 7 * 24 * 60 * 60); // 604 800

/** Config cache — admin feature flags (default: 5 min) */
export const CONFIG_TTL_S = ttlFromEnv('CONFIG', 5 * 60); // 300

/** Vertex token — GCP Vertex API auth (default: 55 min) */
export const VERTEX_TOKEN_TTL_S = ttlFromEnv('VERTEX_TOKEN', 55 * 60); // 3300
