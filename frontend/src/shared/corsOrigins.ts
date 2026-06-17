/**
 * Canonical list of allowed CORS origins for the entire V-Flow AI platform.
 *
 * SINGLE SOURCE OF TRUTH — every consumer (functions/[[path]].ts, _middleware.js,
 * apiWrapper.ts) imports from here. If you need to add/remove an origin,
 * edit ONLY this file.
 *
 * SECURITY:
 * - Wildcard '*' is NEVER used — allows any website to make authenticated
 *   requests to the API when the browser includes credentials.
 * - Subdomain wildcard patterns (*.vercel.app, *.pages.dev) are STRICTLY FORBIDDEN
 *   due to subdomain takeover risk. Every origin must be explicitly listed.
 * - Different origin sets are returned based on the runtime environment so that
 *   dev origins (localhost) are never accepted in production.
 */

/** Production / staging origins — the only origins allowed in production. */
export const PRODUCTION_ORIGINS = [
  'https://v-flow-ai.com',
  'https://www.v-flow-ai.com',
  'https://app.v-flow-ai.com',
  'https://staging.v-flow-ai.com',
] as const;

/** Local development origins — NEVER allowed in production. */
export const DEV_ORIGINS = [
  'http://localhost:3000',
  'http://localhost:3100',
  'http://localhost:3101',
  'http://localhost:3102',
  'http://localhost:3103',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:3100',
  'http://127.0.0.1:3101',
  'http://127.0.0.1:3102',
  'http://127.0.0.1:3103',
] as const;

/** Allowed Cloudflare Pages preview deployment origins (explicit allowlist). */
export const PREVIEW_ORIGINS = [
  'https://vflow-ai.pages.dev',
] as const;

/**
 * Determine whether the current environment is production.
 * Uses NODE_ENV by default, falls back to ENVIRONMENT.
 */
function isProductionEnv(): boolean {
  if (typeof process !== 'undefined' && process.env) {
    const env = process.env.NODE_ENV || process.env.ENVIRONMENT || '';
    return env.toLowerCase() === 'production';
  }
  return false;
}

/**
 * Get the active allowlist based on the runtime environment.
 * In production, ONLY production origins are allowed.
 * In development, production + dev + preview origins are allowed.
 */
export function getAllowedOrigins(): readonly string[] {
  if (isProductionEnv()) {
    return PRODUCTION_ORIGINS;
  }
  return [...PRODUCTION_ORIGINS, ...DEV_ORIGINS, ...PREVIEW_ORIGINS];
}

/**
 * Test whether a request `Origin` header is in the allowlist.
 * Uses `getAllowedOrigins()` which is environment-aware:
 * - In production: only PRODUCTION_ORIGINS are checked
 * - In dev: PRODUCTION_ORIGINS + DEV_ORIGINS + PREVIEW_ORIGINS are checked
 *
 * No wildcard or regex matching is performed — every origin must be
 * explicitly listed to prevent subdomain takeover attacks.
 */
export function isOriginAllowed(origin: string | null): boolean {
  if (!origin) return false;
  return getAllowedOrigins().includes(origin);
}

/**
 * Build the standard CORS response headers for a request.
 * Falls back to the first allowed origin when the request origin is not allowed.
 * The `Vary: Origin` header tells caches to key on the Origin header.
 */
export function buildCorsHeaders(request: Request): Record<string, string> {
  const requestOrigin = request.headers.get('origin') || '';
  const allowed = getAllowedOrigins();
  const fallbackOrigin = allowed[0] ?? 'https://v-flow-ai.com';
  const allowOrigin = isOriginAllowed(requestOrigin) ? requestOrigin : fallbackOrigin;
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With, X-CSRF-Token',
    'Vary': 'Origin',
  };
}
