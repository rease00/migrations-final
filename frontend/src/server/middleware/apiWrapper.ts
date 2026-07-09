import { type LoaderFunctionArgs, type ActionFunctionArgs } from "react-router";
import { auth } from "../auth/better-auth";
import {
  getCachedEntitlements,
  buildEntitlements,
  type CachedEntitlements,
} from "./entitlements";
import { upsertUserProfileWithVersion } from "../account/service";
// Rate limiting handled by in-memory sliding window in functions/_middleware.js
import { getTursoClient } from "@/shared/db/client";
import { buildCorsHeaders } from "@/shared/corsOrigins";
import { createLogger, generateRequestId } from "../observability/logger";
import { respond, respondError, ErrorCode } from "./response";
import { getRawEnv } from "../utils/env";
import { RequestValidationError } from "../validation/requestSchemas";
import { sanitizeError } from "@/shared/utils/sanitizeError";

/**
 * Validate the CSRF token by comparing the `__Host-csrf-token` cookie
 * with the `x-csrf-token` request header. Returns true if both are
 * present and match, false otherwise.
 *
 * This is the server-side half of the CSRF protection scheme:
 *   - A non-HTTP-only cookie (`__Host-csrf-token`) is set on every SSR response
 *   - Client-side JS reads the cookie and includes its value as an
 *     `X-CSRF-Token` header on mutation requests (POST/PUT/DELETE/PATCH)
 *   - The server rejects the request if the header and cookie don't match
 *
 * Call this BEFORE processing any mutation request body.
 */
function validateCsrfToken(request: Request): boolean {
  const cookieHeader = request.headers.get("Cookie") || "";
  const csrfCookieMatch = cookieHeader.match(
    /(?:^|;\s*)__Host-csrf-token=([^;]+)/,
  );
  const csrfCookieValue = csrfCookieMatch ? csrfCookieMatch[1] : null;
  const csrfHeaderValue = request.headers.get("x-csrf-token");
  if (!csrfCookieValue || !csrfHeaderValue) return false;
  return csrfCookieValue === csrfHeaderValue;
}
import { sendEmail } from "../email/service";
import { renderTosAcceptanceEmail } from "../email/templates";
import { getCached } from "@/shared/cacheService";
import { getKv } from "@/shared/kv";

const log = createLogger("api.handler");

// Re-export buildCorsHeaders so existing consumers of this module are unaffected.
export { buildCorsHeaders } from "@/shared/corsOrigins";

export interface ApiUserContext {
  uid: string;
  email: string;
  isAdmin: boolean;
  role: string;
  entitlements: CachedEntitlements;
  displayName?: string | null;
}

const syncCache = new Map<string, number>();
const SYNC_CACHE_TTL = 300_000;

// FIXNEW-21: KV-backed cache for admin check with 30s TTL
// Falls back to in-memory Map when KV is unavailable.
const adminCache = new Map<string, { isAdmin: boolean; expiresAt: number }>();
const ADMIN_CACHE_TTL_MS = 30_000;

async function checkIsAdmin(uid: string): Promise<boolean> {
  // Try KV first — globally shared, survives cold starts
  const kv = getKv();
  if (kv) {
    return getCached(kv, `cache:admin:${uid}`, 30, async () => {
      const db = getTursoClient();
      const result = await db.execute({
        sql: "SELECT role, is_admin FROM user_profiles WHERE uid = ? LIMIT 1",
        args: [uid],
      });
      const row = result.rows[0] as
        | { role?: string; is_admin?: number | boolean }
        | undefined;
      return row
        ? (row.is_admin === true ||
            row.is_admin === 1 ||
            String(row.role ?? "")
              .trim()
              .toLowerCase() === "admin")
        : false;
    });
  }

  // Fallback: in-memory cache
  const cached = adminCache.get(uid);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.isAdmin;
  }

  // Fall through to DB query (original logic)
  const db = getTursoClient();
  const result = await db.execute({
    sql: "SELECT role, is_admin FROM user_profiles WHERE uid = ? LIMIT 1",
    args: [uid],
  });
  const row = result.rows[0] as
    | { role?: string; is_admin?: number | boolean }
    | undefined;
  const isAdmin = row
    ? row.is_admin === true ||
      row.is_admin === 1 ||
      String(row.role ?? "")
        .trim()
        .toLowerCase() === "admin"
    : false;

  // Cache result
  adminCache.set(uid, { isAdmin, expiresAt: Date.now() + ADMIN_CACHE_TTL_MS });

  // Evict stale entries occasionally
  if (adminCache.size > 10_000) {
    const now = Date.now();
    for (const [key, val] of adminCache) {
      if (val.expiresAt <= now) adminCache.delete(key);
    }
  }

  return isAdmin;
}

/**
 * Dev-mode admin bypass uids. Read from `env.VF_DEV_ADMIN_BYPASS_UIDS` as a
 * comma-separated list. This replaces the previous hard-coded
 * `'dev_admin_uid'` literal that silently granted rate-limit + VF bypass
 * to any session whose uid matched.
 */
const parseBypassUids = (raw: string | undefined): Set<string> => {
  const set = new Set<string>();
  if (!raw) return set;
  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (trimmed) set.add(trimmed);
  }
  return set;
};

// Wrapper option config
export interface HandlerOptions {
  bypassAuth?: boolean;
  enforceTokenLimit?: boolean;
  /** Rate-limit category key used by downstream middleware / testing. */
  rateLimitType?: string;
  /** Max request body size in bytes. Defaults to 1 MB. Routes handling
   *  large uploads (e.g. audio) should override to 15 * 1024 * 1024. */
  maxBodyBytes?: number;
}

/**
 * Validate that mutation requests (POST/PUT/PATCH) include a Content-Type
 * header with application/json or multipart/form-data. Returns a 415
 * response if validation fails, null otherwise.
 */
function validateContentType(request: Request): Response | null {
  const method = request.method.toUpperCase();
  if (method === "POST" || method === "PUT" || method === "PATCH") {
    const contentType = request.headers.get("content-type") || "";
    if (
      !contentType.includes("application/json") &&
      !contentType.includes("multipart/form-data")
    ) {
      return respondError(
        "Unsupported Media Type. Expected Content-Type: application/json or multipart/form-data",
        415,
        undefined,
        ErrorCode.UNSUPPORTED_MEDIA_TYPE,
      );
    }
  }
  return null;
}

export interface ApiHandlerContext {
  /** Worker env bindings (R2, KV, Queue, RateLimit, secrets). */
  env: Record<string, unknown>;
  /** Worker execution context (for `ctx.waitUntil`). */
  ctx:
    | {
        waitUntil: (promise: Promise<unknown>) => void;
        passThroughOnException: () => void;
      }
    | undefined;
}

export function apiHandler(
  handler: (
    request: Request,
    user: ApiUserContext | undefined,
    params: Record<string, string> | undefined,
    ctx: ApiHandlerContext,
  ) => Promise<Response>,
  options: HandlerOptions = {},
) {
  return async ({
    request,
    params,
    context,
  }: LoaderFunctionArgs | ActionFunctionArgs): Promise<Response> => {
    // ── 1. Setup CORS Headers ──
    const corsHeaders = buildCorsHeaders(request);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    // Pull env from the per-request context (RR7) or from the initialized
    // env bindings (RR8). In RR8, the load context is a RouterContextProvider,
    // not a plain object, so context.env is no longer available.
    // getRawEnv() combines _env (set by initEnv in functions/[[path]].ts),
    // __vfRuntimeBindings, and process.env into a single map.
    const env = ((context as { env?: Record<string, unknown> })?.env ??
      getRawEnv()) as Record<string, unknown>;

    // ── 1.5 Content-Type Validation ──
    const contentTypeError = validateContentType(request);
    if (contentTypeError) return contentTypeError;

    // ── 2. Request Body Size Limit ──
    const contentLength = parseInt(
      request.headers.get("content-length") || "0",
      10,
    );
    const MAX_BODY_BYTES = options.maxBodyBytes ?? 1 * 1024 * 1024; // 1 MB default
    if (contentLength > MAX_BODY_BYTES) {
      return respondError(
        "Request body too large. Maximum size is 1 MB.",
        413,
        undefined,
        ErrorCode.CONTENT_TOO_LARGE,
      );
    }

    // ── 2.5 CSRF Validation ──────────────────────────────────────────
    // Validate CSRF token for mutation methods on authenticated endpoints.
    // The `__Host-csrf-token` cookie is set by the SSR entry point
    // (entry.server.tsx). API routes called from the SPA carry this cookie
    // and the corresponding `x-csrf-token` header. Webhook endpoints
    // (bypassAuth) have their own signature verification and are skipped.
    const mutationMethods = new Set(["POST", "PUT", "DELETE", "PATCH"]);
    if (!options.bypassAuth && mutationMethods.has(request.method.toUpperCase())) {
      if (!validateCsrfToken(request)) {
        return respondError(
          "CSRF validation failed",
          403,
          undefined,
          ErrorCode.AUTH_ERROR,
        );
      }
    }

    const requestId = generateRequestId();
    let reqLog = log.withRequestId(requestId);

    try {
      let userContext: ApiUserContext | undefined;

      // ── 3. Authentication Check ──
      if (!options.bypassAuth) {
        let userObj: any = null;
        let uid: string = '';

        // Check D1 session cache first (fast path)
        const cookieHeader = request.headers.get('cookie') || '';
        const sessionMatch = cookieHeader.match(/better-auth.session_token=([^;]+)/);
        const sessionId = sessionMatch ? decodeURIComponent(sessionMatch[1]!) : null;
        if (sessionId && env?.EDGE_DB) {
          try {
            const { getCachedSession } = await import('../d1/client');
            const cached = await getCachedSession(env, sessionId);
            if (cached) {
              uid = cached.uid;
              userObj = { id: cached.uid, email: cached.email || '', name: cached.name || '', role: cached.role || 'user' } as any;
            }
          } catch { /* D1 unavailable — fall through */ }
        }

        if (!userObj) {
          const session = await auth.api.getSession({
            headers: request.headers,
          });
          if (!session || !session.user) {
            return respondError(
              "Missing Authorization",
              401,
              undefined,
              ErrorCode.AUTH_ERROR,
            );
          }
          userObj = session.user as typeof session.user & { role?: string };
          uid = userObj.id;

          // Cache in D1 for subsequent requests
          if (sessionId && env?.EDGE_DB) {
            try {
              const { setCachedSession } = await import('../d1/client');
              await setCachedSession(env, sessionId, uid, {
                email: userObj.email,
                name: userObj.name,
                role: (userObj as any).role,
              });
            } catch { /* best-effort */ }
          }
        }
        const email = userObj.email;
        const displayName = userObj.name;
        const photoURL = userObj.image || "";
        const now = Date.now();

        // Dev-mode admin bypass — only honored when the env flag is set.
        // Production environments must leave `VF_DEV_ADMIN_BYPASS_UIDS` empty.
        let bypassUids: Set<string>;
        const envNodeEnv = String(env.NODE_ENV || "").trim();
        const envEnvironment = String(env.ENVIRONMENT || "").trim();
        if (envNodeEnv === "production" || envEnvironment === "production") {
          // Never apply dev bypass in production
          bypassUids = new Set();
          if (env.VF_DEV_ADMIN_BYPASS_UIDS) {
            reqLog.warn(
              "dev_admin_bypass_ignored",
              { uid, message: "Dev admin bypass UIDs configured in production — IGNORED" },
            );
          }
        } else {
          bypassUids = parseBypassUids(
            env.VF_DEV_ADMIN_BYPASS_UIDS as string | undefined,
          );
        }
        const isDevBypassAdmin = bypassUids.has(uid);

        // ── 4. Lazy Sync User Profile in Turso ──
        const lastSync = syncCache.get(uid);
        if (!lastSync || now - lastSync > SYNC_CACHE_TTL) {
          try {
            await upsertUserProfileWithVersion(uid, {
              email: email || "",
              displayName: displayName || "",
              photoUrl: photoURL || "",
              role: userObj.role || "user",
              plan: "free",
              isAdmin: userObj.role === "admin",
              status: "active",
            });
            const db = getTursoClient();
            await db.execute({
              sql: `INSERT INTO wallets (uid, vff_balance, paid_vf_balance, vc_free_balance, vc_paid_balance, monthly_free_remaining, created_at, updated_at)
                    VALUES (?, 0, 0, 0, 0, 0, ?, ?)
                    ON CONFLICT(uid) DO NOTHING`,
              args: [uid, Date.now(), Date.now()],
            });

            // ── Send welcome email for new users ──
            if (email) {
              // Send ToS acceptance record email on first signup
              try {
                const { subject, html } = renderTosAcceptanceEmail({
                  uid,
                  userEmail: email,
                  userName: displayName || email,
                  tosVersion: '1.0',
                  privacyVersion: '1.0',
                  acceptedAt: String(Date.now()),
                  acceptedAtFormatted: new Date().toLocaleDateString('en-IN', {
                    year: 'numeric', month: 'long', day: 'numeric',
                    hour: '2-digit', minute: '2-digit',
                  }),
                  ipAddress: request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || 'unknown',
                  termsUrl: '/legal/terms',
                  privacyUrl: '/legal/privacy',
                });
                sendEmail({
                  to: email,
                  subject,
                  html,
                  category: 'legal:tos_accepted',
                  uid,
                });
              } catch {
                // Fire-and-forget — don't block the sync for email
              }
            }

            syncCache.set(uid, now);
            if (syncCache.size > 10000) syncCache.clear();
          } catch (e) {
            reqLog.error("lazy_sync_error", {
              uid,
              error: e instanceof Error ? e.message : String(e),
            });
          }
        }

        // Load entitlements
        const entitlements = await getCachedEntitlements(uid, () =>
          buildEntitlements(uid),
        );
        userContext = {
          uid,
          email: email || "",
          displayName: displayName,
          isAdmin: entitlements.isAdmin,
          role: entitlements.role,
          entitlements,
        };

        // ── 6. Token Limit Enforcer ──
        if (options.enforceTokenLimit && !userContext.isAdmin) {
          const textLimit = userContext.entitlements.monthlyTextLimit ?? 100_000;
          const monthKey = new Date().toISOString().slice(0, 7);
          const db = getTursoClient();
          const usageResult = await db.execute({
            sql: "SELECT used FROM monthly_tokens WHERE uid = ? AND month = ? LIMIT 1",
            args: [uid, monthKey],
          });
          const usageRow = usageResult.rows[0] as { used?: number } | undefined;
          const used = usageRow?.used ?? 0;
          if (used >= textLimit) {
            return respondError(
              "Monthly token limit exceeded",
              429,
              { limit: textLimit, used, remaining: 0 },
              ErrorCode.PAYMENT_REQUIRED,
            );
          }
        }
      }

      if (userContext) {
        reqLog = log.withUser(requestId, userContext.uid);
      }

      // ── 7. Execute Route Handler ──
      const response = await handler(
        request,
        userContext,
        params as Record<string, string>,
        { env, ctx: (context as { ctx?: ApiHandlerContext["ctx"] })?.ctx },
      );

      // Merge CORS headers into response
      const responseHeaders = new Headers(response.headers);
      for (const [key, value] of Object.entries(corsHeaders)) {
        if (!responseHeaders.has(key)) {
          responseHeaders.set(key, value);
        }
      }

      // ── 8. Request-ID Header ──
      if (!responseHeaders.has("x-request-id")) {
        responseHeaders.set("x-request-id", requestId);
      }

      // ── 9. Cache-Control Headers ──
      // Only set Cache-Control if the route handler didn't already set it.
      // Routes with user-specific data use 'private'. Public endpoints
      // (bypassAuth) can be CDN-cached. Mutations always no-store.
      if (!responseHeaders.has("Cache-Control")) {
        const method = request.method.toUpperCase();
        if (method === "GET" || method === "HEAD") {
          if (options.bypassAuth || !userContext) {
            // Public GET endpoints: CDN-cacheable for 60 seconds
            responseHeaders.set(
              "Cache-Control",
              "public, max-age=60, s-maxage=60",
            );
          } else {
            // Authenticated GET endpoints: private to user, no CDN cache
            responseHeaders.set(
              "Cache-Control",
              "private, max-age=30, s-maxage=0",
            );
          }
        } else {
          // Mutations: never cache
          responseHeaders.set("Cache-Control", "no-store");
        }
      }

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
      });
    } catch (error: unknown) {
      // RequestValidationError from parseJsonBody — return structured validation error
      if (error instanceof RequestValidationError) {
        return error.toResponse();
      }

      const safeError = sanitizeError(error);
      // Log with structured logger — no stack traces in logs to avoid leaking internals
      reqLog.error("api_handler_error", {
        method: request.method,
        pathname: new URL(request.url).pathname,
        error: safeError.message,
      });
      // Report server-side errors to Sentry
      try {
        const Sentry = await import("@sentry/node");
        Sentry.captureException(error);
      } catch {
        // Sentry unavailable — non-blocking
      }
      // SECURITY: Never expose internal error details to clients.
      // Always return a sanitized generic message regardless of environment.
      return respondError(
        safeError.message || "Internal Server Error",
        500,
        undefined,
        ErrorCode.INTERNAL_ERROR,
      );
    }
  };
}
