/**
 * Consistent environment variable accessor.
 *
 * In Cloudflare Workers, prefer env bindings from context.env passed via
 * the apiHandler / request context. This module provides a convenience
 * wrapper with fallback to process.env for local dev / non-Worker
 * environments.
 *
 * ## Required vars (getEnvOrThrow)
 * Use `getEnvOrThrow()` for variables that MUST be set for the application
 * to function (e.g. database URLs, API keys, JWT secrets). If the var is
 * missing, it throws a descriptive error with the missing key name so it's
 * immediately obvious what's not configured.
 *
 * ## Optional vars (getEnv / getEnvBool / getEnvInt)
 * Use `getEnv()` with a sensible default for optional configuration.
 * Missing vars silently return the default — no log noise.
 *
 * Usage (in a worker handler):
 *   import { setEnv, getEnv, getEnvOrThrow, getEnvBool, getEnvInt } from '~/server/utils/env';
 *   setEnv(ctx.env);
 *   const apiKey = getEnvOrThrow('API_KEY');
 *   const debug = getEnvBool('DEBUG');
 *   const port = getEnvInt('PORT', 3100);
 *
 * Legacy code still uses process.env directly. Migrate gradually.
 */

import { createLogger } from '../observability/logger';

let _env: Record<string, unknown> = {};

/**
 * Set the environment binding map (e.g. from ctx.env in a Cloudflare
 * Worker fetch handler, or from process.env in a Node.js context).
 */
export function setEnv(env: Record<string, unknown>): void {
  _env = env;
}

/**
 * Get a string environment variable. Falls back to process.env if not
 * found in the binding map.
 *
 * @param key - The environment variable name.
 * @param defaultValue - Value returned if the variable is not set (default: '').
 * @returns The string value of the variable. NEVER null or undefined.
 */
export function getEnv(key: string, defaultValue = ''): string {
  const val = _env[key] ?? process.env[key] ?? defaultValue;
  return String(val);
}

/**
 * Get a REQUIRED environment variable. Throws if the variable is not set.
 * Use this for secrets and configuration that MUST be present.
 *
 * @param key - The environment variable name.
 * @returns The string value of the variable.
 * @throws {Error} If the variable is empty, undefined, or null.
 *
 * @example
 *   const dbUrl = getEnvOrThrow('DATABASE_URL');
 *   // Throws: "Missing required environment variable: DATABASE_URL"
 */
export function getEnvOrThrow(key: string): string {
  const val = _env[key] ?? process.env[key];
  if (val === undefined || val === null || val === '') {
    const source =
      typeof _env[key] !== 'undefined'
        ? 'env bindings'
        : 'process.env';
    createLogger('env').warn('missing_required_env_var', { key, source });
    throw new Error(
      `Missing required environment variable: ${key}. ` +
      `Set it in wrangler.jsonc, .env, or process.env before starting.`,
    );
  }
  return String(val);
}

/**
 * Get a boolean environment variable. Accepts 'true', '1', 'yes' as true
 * (case-insensitive). Everything else (including missing) is false.
 */
export function getEnvBool(key: string, defaultValue = false): boolean {
  const val =
    _env[key] ?? process.env[key] ?? (defaultValue ? 'true' : 'false');
  if (typeof val === 'boolean') return val;
  const str = String(val).toLowerCase();
  return str === 'true' || str === '1' || str === 'yes';
}

/**
 * Get an integer environment variable. Returns defaultValue if the value
 * is missing or not a valid integer.
 */
export function getEnvInt(key: string, defaultValue = 0): number {
  const val = _env[key] ?? process.env[key] ?? String(defaultValue);
  const n = parseInt(String(val), 10);
  return isNaN(n) ? defaultValue : n;
}

/**
 * Get the raw environment binding map. Returns the combined env bindings
 * (set via setEnv()) merged with process.env for string/number values.
 * In RR8, loaders no longer receive env via context.env, so callers that
 * need the full binding map (e.g. apiWrapper.ts) should use this instead.
 */
export function getRawEnv(): Record<string, unknown> {
  const result: Record<string, unknown> = { ..._env };

  // Merge in process.env values that aren't npm/node internals
  for (const key of Object.keys(process.env)) {
    if (!key.startsWith('npm_') && !key.startsWith('_')) {
      if (!(key in result)) {
        result[key] = process.env[key];
      }
    }
  }

  // Merge in __vfRuntimeBindings for object-type bindings (R2, KV, Queue)
  const rtBindings = (globalThis as Record<string, unknown>).__vfRuntimeBindings;
  if (rtBindings && typeof rtBindings === 'object') {
    Object.assign(result, rtBindings);
  }

  return result;
}
