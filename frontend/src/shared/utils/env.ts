/**
 * Lightweight environment variable accessor — shared between client and server.
 *
 * In Cloudflare Workers, prefer env bindings passed via context.env.
 * This provides a convenience wrapper with fallback to process.env
 * for local dev / non-Worker environments.
 *
 * NOTE: Only `getEnv` lives here. Server-only utilities (setEnv, getEnvOrThrow,
 * getEnvBool, getEnvInt) remain in `src/server/utils/env.ts` to avoid pulling
 * Node-specific code into client bundles.
 */

/**
 * Get a string environment variable. Falls back to process.env if not
 * found in the binding map.
 *
 * @param key - The environment variable name.
 * @param defaultValue - Value returned if the variable is not set (default: '').
 * @returns The string value of the variable. NEVER null or undefined.
 */
export function getEnv(key: string, defaultValue = ''): string {
  if (typeof process !== 'undefined' && process.env) {
    return process.env[key] ?? defaultValue;
  }
  return defaultValue;
}
