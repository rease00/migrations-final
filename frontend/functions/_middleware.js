/**
 * V-Flow AI Cloudflare Pages Middleware
 *
 * Handles:
 *  1. Rate limiting enforcement (Cloudflare native)
 *  2. R2 runtime binding injection
 *  3. CORS preflight
 *  4. Security headers
 *
 * This runs on EVERY request to the Pages deployment.
 */

// ─── Rate Limiter Names (must match wrangler.jsonc) ───────────────────
const RATE_LIMITERS = {
  TTS: "TTS_LIMITER",
  VOICE_CLONE: "VOICE_CLONE_LIMITER",
  API: "API_LIMITER",
  ADMIN: "ADMIN_LIMITER",
  AUTH: "AUTH_LIMITER",
  PUBLIC: "PUBLIC_LIMITER",
};

// ─── CORS Config ──────────────────────────────────────────────────────
const ALLOWED_ORIGINS = [
  "https://v-flow-ai.com",
  "https://www.v-flow-ai.com",
  "https://app.v-flow-ai.com",
  "https://staging.v-flow-ai.com",
  "http://localhost:3000",
  "http://localhost:3100",
  "http://localhost:3101",
  "http://localhost:3102",
  "http://localhost:3103",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:3100",
  "http://127.0.0.1:3101",
  "http://127.0.0.1:3102",
  "http://127.0.0.1:3103",
];
function isOriginAllowed(origin) {
  if (!origin) return false;
  // SECURITY: Exact match against whitelist only.
  // Wildcard patterns removed — subdomain takeover risk.
  return ALLOWED_ORIGINS.includes(origin);
}

function buildCorsHeaders(request) {
  const requestOrigin = request.headers.get("origin") || "";
  const allowOrigin = isOriginAllowed(requestOrigin) ? requestOrigin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, PATCH, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With, X-User-Id",
    "Vary": "Origin",
  };
}

// ─── Inject Runtime Bindings into globalThis ─────────────────────────
function injectBindings(env) {
  const runtimeBindings = {};
  for (const key of Object.keys(env)) {
    const value = env[key];
    // Capture binding objects (R2, KV, DO, Queue, RateLimit)
    if (value && typeof value === "object" && typeof value !== "function") {
      runtimeBindings[key] = value;
    }
  }
  globalThis.__vfRuntimeBindings = runtimeBindings;
}

// ─── Rate Limit Check ──────────────────────────────────────────────
async function checkRateLimit(request, env, path) {
  let rateLimiterName = null;
  let useAuthKey = false;

  if (path.startsWith("/api/v2/tts")) {
    rateLimiterName = RATE_LIMITERS.TTS;
    useAuthKey = true;
  } else if (path.startsWith("/api/v2/voiceClone") || path.startsWith("/api/v2/voice-clone")) {
    rateLimiterName = RATE_LIMITERS.VOICE_CLONE;
    useAuthKey = true;
  } else if (path.startsWith("/api/auth/")) {
    rateLimiterName = RATE_LIMITERS.AUTH;
  } else if (path.startsWith("/api/v2/admin/")) {
    rateLimiterName = RATE_LIMITERS.ADMIN;
  } else if (path.startsWith("/api/")) {
    rateLimiterName = RATE_LIMITERS.API;
  }

  if (!rateLimiterName) return null;

  const binding = env[rateLimiterName];
  if (!binding || typeof binding.check !== "function") return null;

  // Per-user rate limit key
  const userId = useAuthKey
    ? (env.VF_USER_ID || request.headers.get("X-User-Id") || "anonymous")
    : "global";
  const key = `${rateLimiterName}:${userId}`;

  try {
    const result = await binding.check(key);
    if (!result.allowed) {
      const retryAfter = result.retryAfter || 60;
      return new Response(JSON.stringify({
        error: "Rate limit exceeded",
        retryAfter,
      }), {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": String(retryAfter),
          "X-RateLimit-Limit": String(useAuthKey ? 15 : 60),
          "X-RateLimit-Remaining": "0",
          "Cache-Control": "no-store",
          ...buildCorsHeaders(request),
        },
      });
    }
  } catch (err) {
    console.error(`[rateLimit] Check failed for ${key}:`, err);
  }

  return null;
}

// ─── Security Headers ──────────────────────────────────────────────
function addSecurityHeaders(response) {
  const headers = new Headers(response.headers);

  // ── Content-Security-Policy ─────────────────────────────────────
  // Only set CSP if the upstream handler hasn't already set one.
  // HTML responses get their CSP from entry.server.tsx (with nonce);
  // this is a fallback for static Pages or direct middleware paths.
  if (!headers.has("Content-Security-Policy")) {
    const contentType = headers.get("Content-Type") || "";
    if (contentType.includes("text/html")) {
      headers.set(
        "Content-Security-Policy",
        "default-src 'self'; " +
        "script-src 'self'; " +
        "style-src 'self' 'unsafe-inline'; " +
        "img-src 'self' data: blob:; " +
        "media-src 'self' data: blob:; " +
        "connect-src 'self' https://*.googleapis.com https://*.cloudflare.com https://*.stripe.com wss:; " +
        "frame-src 'self' https://*.stripe.com; " +
        "object-src 'none'; " +
        "base-uri 'self'; " +
        "form-action 'self'; " +
        "frame-ancestors 'none';"
      );
    } else {
      // API, JSON, or other non-HTML responses: locked down
      headers.set(
        "Content-Security-Policy",
        "default-src 'none'; " +
        "frame-ancestors 'none';"
      );
    }
  }

  // ── Universal headers (apply to ALL responses) ─────────────────
  if (!headers.has("X-Content-Type-Options")) {
    headers.set("X-Content-Type-Options", "nosniff");
  }
  if (!headers.has("X-Frame-Options")) {
    headers.set("X-Frame-Options", "DENY");
  }
  if (!headers.has("Strict-Transport-Security")) {
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  if (!headers.has("Referrer-Policy")) {
    headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  }
  if (!headers.has("Permissions-Policy")) {
    headers.set(
      "Permissions-Policy",
      "camera=(), display-capture=(), fullscreen=(self), geolocation=(), microphone=(), payment=(), publickey-credentials-get=(), usb=()"
    );
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

// ─── Main Middleware Handler ───────────────────────────────────────
export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);
  const path = url.pathname;

  // ── CORS Preflight ──────────────────────────────────────────────
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: buildCorsHeaders(request),
    });
  }

  // ── Inject R2 bindings into global scope ────────────────────────
  injectBindings(env);

  // ── Rate Limiting ───────────────────────────────────────────────
  const isStatic =
    path.startsWith("/assets/") ||
    path.match(/\.(ico|svg|png|jpg|jpeg|gif|webp|woff2?|ttf|eot|css|js|json)$/i);

  if (!isStatic) {
    const rateLimitResponse = await checkRateLimit(request, env, path);
    if (rateLimitResponse) return rateLimitResponse;
  }

  // ── Pass to next handler (Pages Functions or static assets) ────
  const response = await context.next();
  return addSecurityHeaders(response);
}
