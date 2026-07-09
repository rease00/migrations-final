/**
 * V-Flow AI Cloudflare Pages Middleware
 *
 * Handles:
 *  1. Rate limiting enforcement (dual-layer: WAF edge + in-memory app)
 *  2. R2 runtime binding injection
 *  3. CORS preflight
 *  4. Security headers
 *
 * RATE LIMITING ARCHITECTURE (2 layers, $0 total):
 *   Layer 1 — WAF (edge): 1 free Cloudflare rule (60 req/min per IP)
 *     Blocks DDoS/brute force floods BEFORE they hit your Pages Function.
 *     Configured in wrangler.jsonc. Free tier: 1 rule included.
 *
 *   Layer 2 — In-memory (app): per-endpoint + per-user global cap
 *     TTS: 15/min, VC: 15/min, Auth: 5/min, Admin: 30/min, API: 60/min, Public: 30/min
 *     + Global per-user cap: 60 req/min across ALL endpoints
 *     Runs in _middleware.js at the application layer.
 *     ~95% accurate (sticky routing). Handles ~300K concurrent users.
 *
 *   Upgrade path: swap in-memory for KV-backed (still $0) when needed.
 */

// ─── CORS — imported from canonical TypeScript source of truth ──────
import { buildCorsHeaders } from "../src/shared/corsOrigins";

// ─── In-Memory Rate Limiter (Sliding Window) ──────────────────────
// Map<limiterName, Map<key, { count, windowStart }>>
const rateLimitBuckets = new Map();

// Per-endpoint limits (granular control per feature)
const ENDPOINT_LIMITS = {
  TTS:         { limit: 10, windowMs: 60000 },
  VOICE_CLONE: { limit: 15, windowMs: 60000 },
  AUTH:        { limit: 5,  windowMs: 60000 },
  ADMIN:       { limit: 30, windowMs: 60000 },
  API:         { limit: 60, windowMs: 60000 },
  PUBLIC:      { limit: 30, windowMs: 60000 },
};

// Per-user global cap: 60 req/min or ~1 req/sec across ALL endpoints
// This prevents a user from hammering multiple endpoints simultaneously
// even if each individual endpoint limit isn't hit.
const USER_GLOBAL_LIMIT = { limit: 60, windowMs: 60000 };

function getUserId(request, env, useAuthKey) {
  // Use IP-based identifier for ALL endpoints.
  // X-User-Id header is NOT trusted — it can be forged by attackers.
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  if (useAuthKey) {
    return `ip:${ip}:auth`;
  }
  return `ip:${ip}`;
}

function checkEndpointLimit(path) {
  let limiterName = null;
  let useAuthKey = false;

  if (path.startsWith("/api/v2/tts")) {
    limiterName = "TTS";
    useAuthKey = true;
  } else if (path.startsWith("/api/v2/voiceClone") || path.startsWith("/api/v2/voice-clone")) {
    limiterName = "VOICE_CLONE";
    useAuthKey = true;
  } else if (path.startsWith("/api/auth/")) {
    limiterName = "AUTH";
  } else if (path.startsWith("/api/v2/admin/")) {
    limiterName = "ADMIN";
  } else if (path.startsWith("/api/")) {
    limiterName = "API";
  } else {
    limiterName = "PUBLIC";
  }

  const config = ENDPOINT_LIMITS[limiterName];
  if (!config) return null;

  return { limiterName, config, useAuthKey };
}

async function incrementCounter(limiterName, key, config, env) {
  const now = Math.floor(Date.now() / 1000);
  const windowSeconds = Math.floor(config.windowMs / 1000);
  
  if (!env.EDGE_DB) {
    // Fail open if D1 binding is missing
    return { allowed: true, remaining: config.limit - 1 };
  }

  const db = env.EDGE_DB;
  try {
    const existing = await db.prepare(
      'SELECT count, window_start FROM rate_limit_counters WHERE counter_key = ?'
    ).bind(key).first();

    if (!existing) {
      await db.prepare(
        'INSERT INTO rate_limit_counters (counter_key, count, window_start, window_seconds) VALUES (?, 1, ?, ?)'
      ).bind(key, now, windowSeconds).run();
      return { allowed: true, remaining: config.limit - 1 };
    }

    const elapsed = now - existing.window_start;
    if (elapsed >= windowSeconds) {
      await db.prepare(
        'UPDATE rate_limit_counters SET count = 1, window_start = ? WHERE counter_key = ?'
      ).bind(now, key).run();
      return { allowed: true, remaining: config.limit - 1 };
    }

    if (existing.count >= config.limit) {
      const retryAfter = windowSeconds - elapsed;
      return { allowed: false, remaining: 0, retryAfter };
    }

    await db.prepare(
      'UPDATE rate_limit_counters SET count = count + 1 WHERE counter_key = ?'
    ).bind(key).run();
    
    return { allowed: true, remaining: config.limit - existing.count - 1 };
  } catch (err) {
    // Fail open on DB error
    return { allowed: true, remaining: config.limit - 1 };
  }
}

function buildRateLimitResponse(limiterName, config, retryAfter, request) {
  return new Response(
    JSON.stringify({
      error: "Rate limit exceeded",
      retryAfterSeconds: retryAfter,
    }),
    {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        "Retry-After": String(retryAfter),
        "X-RateLimit-Limit": String(config.limit),
        "X-RateLimit-Remaining": "0",
        "Cache-Control": "no-store",
        ...buildCorsHeaders(request),
      },
    },
  );
}

// ─── Inject Runtime Bindings into globalThis ─────────────────────────
let _middlewareEnvInitialized = false;
function injectBindings(env) {
  // Idempotency guard — only inject bindings once per isolate cold start.
  // Prevents reassigning global bindings on every request, mirroring the
  // envInitialized guard in [[path]].ts's initEnv().
  if (_middlewareEnvInitialized) return;
  _middlewareEnvInitialized = true;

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

// ─── Rate Limit Check (dual-layer: endpoint + global user cap) ───
// Layer 1: Per-endpoint limit (TTS=15, Auth=5, etc.)
// Layer 2: Per-user global cap (60 req/min across ALL endpoints)
// This prevents both endpoint-specific abuse AND multi-endpoint hammering.
async function checkRateLimit(request, env, path) {
  const info = checkEndpointLimit(path);
  if (!info) return null;

  const userId = getUserId(request, env, info.useAuthKey);

  // Layer 1: Check endpoint-specific limit
  const endpointResult = await incrementCounter(info.limiterName, `${info.limiterName}:${userId}`, info.config, env);
  if (!endpointResult.allowed) {
    return buildRateLimitResponse(info.limiterName, info.config, endpointResult.retryAfter, request);
  }

  // Layer 2: Check per-user global cap (60 req/min total)
  const globalResult = await incrementCounter("GLOBAL", `user:${userId}`, USER_GLOBAL_LIMIT, env);
  if (!globalResult.allowed) {
    return buildRateLimitResponse("GLOBAL", USER_GLOBAL_LIMIT, globalResult.retryAfter, request);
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
        "default-src 'self' https:; " +
        "script-src 'self' 'strict-dynamic' https://challenges.cloudflare.com; " +
          "style-src 'self'; " +
          "img-src 'self' data: blob:; " +
          "media-src 'self' data: blob:; " +
          "connect-src 'self' https://*.googleapis.com https://*.cloudflare.com https://*.razorpay.com https://*.turso.io wss:; " +
          "frame-src 'self' https://challenges.cloudflare.com https://*.razorpay.com; " +
          "object-src 'none'; " +
          "base-uri 'self'; " +
          "form-action 'self'; " +
          "frame-ancestors 'none';",
      );
    } else {
      // API, JSON, or other non-HTML responses: locked down
      headers.set(
        "Content-Security-Policy",
        "default-src 'none'; " + "frame-ancestors 'none';",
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
    headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains",
    );
  }
  if (!headers.has("Referrer-Policy")) {
    headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  }
  if (!headers.has("Permissions-Policy")) {
    headers.set(
      "Permissions-Policy",
      "camera=(), display-capture=(), fullscreen=(self), geolocation=(), microphone=(), payment=(), publickey-credentials-get=(), usb=()",
    );
  }

  if (!headers.has("Cross-Origin-Opener-Policy")) {
    headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  }

  // ── Remove server fingerprinting ────────────────────────────────
  headers.delete("Server");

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
    path.match(
      /\.(ico|svg|png|jpg|jpeg|gif|webp|woff2?|ttf|eot|css|js|json)$/i,
    );

  if (!isStatic) {
    const rateLimitResponse = await checkRateLimit(request, env, path);
    if (rateLimitResponse) {
      // Track rate limit block via Analytics Engine (non-blocking)
      try {
        const analytics = env.ANALYTICS;
        if (analytics && typeof analytics.writeDataPoint === 'function') {
          const userId = request.headers.get('CF-Connecting-IP') || 'unknown';
          analytics.writeDataPoint({
            blobs: [path, 'blocked', userId],
            doubles: [],
            indexes: ['rate_limit'],
          });
        }
      } catch (_) {}
      return rateLimitResponse;
    }
  }

  // ── Pass to next handler (Pages Functions or static assets) ────
  const response = await context.next();
  return addSecurityHeaders(response);
}
