import { type LoaderFunctionArgs, type ActionFunctionArgs } from 'react-router';
import { db } from '../db/drizzleClient';
import { auth } from '../auth/better-auth';
import { getCachedEntitlements, buildEntitlements, type CachedEntitlements } from './entitlements';
import { userProfiles, wallets, monthlyTokens } from '../db/schema';
import { upsertUserProfileWithVersion } from '../account/service';
import { eq, and, sql } from 'drizzle-orm';
import { SUBSCRIPTION_PLANS } from '../../../../shared/plans';
import { getLimiterLimit, getLimiterDisplayName, getLimiterPeriod } from '@/server/rateLimitConfig';

// SECURITY: Whitelist of allowed origins for CORS. Wildcard '*' is never used
// because it allows any website to make authenticated requests to the API
// when the browser includes credentials. The list is intentionally strict.
const ALLOWED_CORS_ORIGINS: readonly string[] = [
  'https://v-flow-ai.com',
  'https://www.v-flow-ai.com',
  'https://app.v-flow-ai.com',
  'https://staging.v-flow-ai.com',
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
];

const isOriginAllowed = (origin: string): boolean => {
  if (!origin) return false;
  // SECURITY: Exact match against whitelist only. Wildcard patterns
  // (*.vercel.app, *.pages.dev) removed — subdomain takeover risk.
  return ALLOWED_CORS_ORIGINS.includes(origin);
};

export const buildCorsHeaders = (request: Request): Record<string, string> => {
  const requestOrigin = request.headers.get('origin') || '';
  const fallbackOrigin = ALLOWED_CORS_ORIGINS[0] ?? 'https://v-flow-ai.com';
  const allowOrigin: string = isOriginAllowed(requestOrigin) ? requestOrigin : fallbackOrigin;
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
    'Vary': 'Origin',
  };
};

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

function rateLimitResponse(request: Request, name: string, limit: number, retryAfter: number): Response {
  return new Response(JSON.stringify({
    error: `${name} rate limit exceeded`,
    limit,
    remaining: 0,
    retryAfterSeconds: Math.ceil(retryAfter),
  }), {
    status: 429,
    headers: {
      'Content-Type': 'application/json',
      ...buildCorsHeaders(request),
    }
  });
}

// Helper to check if a user is an admin
async function checkIsAdmin(uid: string): Promise<boolean> {
  const row = await db.select({ role: userProfiles.role, isAdmin: userProfiles.isAdmin })
    .from(userProfiles).where(eq(userProfiles.uid, uid)).get();
  if (!row) return false;
  if (row.isAdmin === true) return true;
  if (String(row.role ?? '').trim().toLowerCase() === 'admin') return true;
  return false;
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
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (trimmed) set.add(trimmed);
  }
  return set;
};

/**
 * Rate-limit a key against a Cloudflare native `[[rate_limiting]]` binding.
 * Returns `null` on success, or a `Response` (429) if the limit is exceeded.
 * If the binding is missing the function returns `null` (fail open) — but
 * `wrangler.jsonc` declares these bindings, so missing values indicate a
 * deployment misconfiguration that should fail loudly.
 */
const checkNativeRateLimit = async (
  env: Record<string, unknown> | undefined,
  bindingName: string,
  key: string,
  request: Request,
  corsHeaders: Record<string, string>,
): Promise<Response | null> => {
  const limiter = (env as Record<string, any> | undefined)?.[bindingName] as
    | { limit?: (opts: { key: string }) => Promise<{ success: boolean }> }
    | undefined;
  if (!limiter || typeof limiter.limit !== 'function') {
    // Misconfiguration: log and fail open with a sentinel. This should never
    // happen in production; it would mean the binding was removed from
    // `wrangler.jsonc` without removing the call site.
    console.error(`[rateLimit] CF native binding "${bindingName}" missing — fail open`);
    return null;
  }
  const result = await limiter.limit({ key });
  if (!result.success) {
    return rateLimitResponse(request, getLimiterDisplayName(bindingName), getLimiterLimit(bindingName), getLimiterPeriod(bindingName));
  }
  return null;
};

// Wrapper option config
export interface HandlerOptions {
  bypassAuth?: boolean;
  rateLimitType?: 'tts' | 'vc' | 'admin' | 'general' | 'none';
  enforceTokenLimit?: boolean;
}

export interface ApiHandlerContext {
  /** Worker env bindings (R2, KV, Queue, RateLimit, secrets). */
  env: Record<string, unknown>;
  /** Worker execution context (for `ctx.waitUntil`). */
  ctx: { waitUntil: (promise: Promise<unknown>) => void; passThroughOnException: () => void } | undefined;
}

export function apiHandler(
  handler: (
    request: Request,
    user: ApiUserContext | undefined,
    params: Record<string, string> | undefined,
    ctx: ApiHandlerContext,
  ) => Promise<Response>,
  options: HandlerOptions = {}
) {
  return async ({ request, params, context }: LoaderFunctionArgs | ActionFunctionArgs): Promise<Response> => {
    // ── 1. Setup CORS Headers ──
    const corsHeaders = buildCorsHeaders(request);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    // Pull env from the per-request context. React Router forwards whatever
    // `entry.worker.ts` passes via the second arg of `handleRequest`.
    const env = ((context as { env?: Record<string, unknown> })?.env ?? {}) as Record<string, unknown>;

    try {
      let userContext: ApiUserContext | undefined;

      // ── 2. Authentication Check ──
      if (!options.bypassAuth) {
        const session = await auth.api.getSession({
          headers: request.headers,
        });

        if (!session || !session.user) {
          return Response.json({ error: 'Missing Authorization' }, {
            status: 401,
            headers: corsHeaders
          });
        }

        const userObj = session.user as typeof session.user & { role?: string };
        const uid = userObj.id;
        const email = userObj.email;
        const displayName = userObj.name;
        const photoURL = userObj.image || '';
        const now = Date.now();

        // Dev-mode admin bypass — only honored when the env flag is set.
        // Production environments must leave `VF_DEV_ADMIN_BYPASS_UIDS` empty.
        const bypassUids = parseBypassUids(env.VF_DEV_ADMIN_BYPASS_UIDS as string | undefined);
        const isDevBypassAdmin = bypassUids.has(uid);

        // ── 3. Lazy Sync User Profile in Turso ──
        const lastSync = syncCache.get(uid);
        if (!lastSync || now - lastSync > SYNC_CACHE_TTL) {
          try {
            await upsertUserProfileWithVersion(uid, {
              email: email || '',
              displayName: displayName || '',
              photoUrl: photoURL || '',
              role: userObj.role || 'user',
              plan: 'free',
              isAdmin: userObj.role === 'admin',
              status: 'active',
            });
            await db.insert(wallets).values({
              uid: uid,
              vffBalance: 0,
              paidVfBalance: 0,
              vcFreeBalance: 0,
              vcPaidBalance: 0,
              monthlyFreeRemaining: 0,
              createdAt: new Date(),
              updatedAt: new Date(),
            }).onConflictDoNothing();
            syncCache.set(uid, now);
            if (syncCache.size > 10000) syncCache.clear();
          } catch (e) {
            console.error('[auth] lazy sync error:', e);
          }
        }

        // Load entitlements
        const entitlements = await getCachedEntitlements(uid, () => buildEntitlements(uid));
        userContext = {
          uid,
          email: email || '',
          displayName: displayName,
          isAdmin: entitlements.isAdmin,
          role: entitlements.role,
          entitlements,
        };

        // ── 4. Rate Limiting (Cloudflare native — zero DB calls) ──
        // Every rate-limit decision now goes through a `[[rate_limiting]]`
        // binding declared in `wrangler.jsonc`. There is no Turso counter
        // table, no DB read, no DB write. At 10M MAU this saves ~100M
        // libsql operations per day.
        const limitType = options.rateLimitType || 'general';
        if (limitType !== 'none' && !userContext.isAdmin && !isDevBypassAdmin) {
          const baseLimit = userContext.entitlements.ttsRpm || 15;

          let limited: Response | null = null;
          if (limitType === 'tts') {
            limited = await checkNativeRateLimit(env, 'TTS_LIMITER', uid, request, corsHeaders);
          } else if (limitType === 'admin') {
            // Stricter admin cap from config. Bounded blast radius for
            // compromised admin tokens.
            limited = await checkNativeRateLimit(env, 'ADMIN_LIMITER', uid, request, corsHeaders);
          } else if (limitType === 'vc') {
            limited = await checkNativeRateLimit(env, 'VOICE_CLONE_LIMITER', uid, request, corsHeaders);
          } else {
            limited = await checkNativeRateLimit(env, 'API_LIMITER', uid, request, corsHeaders);
          }
          if (limited) return limited;
        }

        // ── 5. Token Limit Enforcer ──
        if (options.enforceTokenLimit && !userContext.isAdmin) {
          const textLimit = userContext.entitlements.monthlyTextLimit || 100_000;
          const monthKey = new Date().toISOString().slice(0, 7);
          const usageRow = await db.select({ used: monthlyTokens.used })
            .from(monthlyTokens)
            .where(and(eq(monthlyTokens.uid, uid), eq(monthlyTokens.month, monthKey)))
            .get();
          
          const used = usageRow?.used ?? 0;
          if (used >= textLimit) {
            return Response.json({
              error: 'Monthly token limit exceeded',
              limit: textLimit,
              used,
              remaining: 0
            }, {
              status: 429,
              headers: corsHeaders
            });
          }
        }
      }

      // ── 6. Execute Route Handler ──
      const response = await handler(
        request,
        userContext,
        params as Record<string, string>,
        { env, ctx: (context as { ctx?: ApiHandlerContext['ctx'] })?.ctx },
      );

      // Merge CORS headers into response
      const responseHeaders = new Headers(response.headers);
      for (const [key, value] of Object.entries(corsHeaders)) {
        responseHeaders.set(key, value);
      }

      // ── 7. Cache-Control Headers ──
      // Only set Cache-Control if the route handler didn't already set it.
      // Routes with user-specific data use 'private'. Public endpoints
      // (bypassAuth) can be CDN-cached. Mutations always no-store.
      if (!responseHeaders.has('Cache-Control')) {
        const method = request.method.toUpperCase();
        if (method === 'GET' || method === 'HEAD') {
          if (options.bypassAuth || !userContext) {
            // Public GET endpoints: CDN-cacheable for 60 seconds
            responseHeaders.set('Cache-Control', 'public, max-age=60, s-maxage=60');
          } else {
            // Authenticated GET endpoints: private to user, no CDN cache
            responseHeaders.set('Cache-Control', 'private, max-age=30, s-maxage=0');
          }
        } else {
          // Mutations: never cache
          responseHeaders.set('Cache-Control', 'no-store');
        }
      }

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
      });

    } catch (error: any) {
      console.error('[API Handler Error]', error);
      const errorMessage = error instanceof Error ? error.message : 'Internal Server Error';
      return Response.json({ error: errorMessage }, {
        status: 500,
        headers: corsHeaders
      });
    }
  };
}
