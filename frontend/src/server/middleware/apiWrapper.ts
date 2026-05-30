import { type LoaderFunctionArgs, type ActionFunctionArgs } from 'react-router';
import { db } from '../db/drizzleClient';
import { auth } from '../auth/better-auth';
import { getCachedEntitlements, buildEntitlements, type CachedEntitlements } from './entitlements';
import { userProfiles, rateCounters, monthlyTokens } from '../db/schema';
import { eq, and, sql } from 'drizzle-orm';
import { SUBSCRIPTION_PLANS } from '../../../../shared/plans';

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

function rateLimitResponse(name: string, limit: number, retryAfter: number): Response {
  return new Response(JSON.stringify({
    error: `${name} rate limit exceeded`,
    limit,
    remaining: 0,
    retryAfterSeconds: Math.ceil(retryAfter),
  }), {
    status: 429,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Credentials': 'true',
    }
  });
}

async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number = 60
): Promise<{ success: boolean; retryAfter: number }> {
  const now = Date.now();
  const expiresAt = now + windowSeconds * 1000;

  try {
    return await db.transaction(async (tx) => {
      const counter = await tx.select()
        .from(rateCounters)
        .where(eq(rateCounters.key, key))
        .get();

      if (!counter || !counter.expiresAt || counter.expiresAt.getTime() < now) {
        const expiresAtDate = new Date(expiresAt);
        await tx.insert(rateCounters).values({
          key,
          value: 1,
          expiresAt: expiresAtDate,
        }).onConflictDoUpdate({
          target: rateCounters.key,
          set: {
            value: 1,
            expiresAt: expiresAtDate,
          }
        }).run();

        return { success: true, retryAfter: 0 };
      }

      if (counter.value >= limit) {
        const retryAfter = Math.max(1, (counter.expiresAt.getTime() - now) / 1000);
        return { success: false, retryAfter };
      }

      await tx.update(rateCounters)
        .set({ value: counter.value + 1 })
        .where(eq(rateCounters.key, key))
        .run();

      return { success: true, retryAfter: 0 };
    });
  } catch (err) {
    console.error('[rateLimit] Turso rate check error:', err);
    return { success: true, retryAfter: 0 };
  }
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

// Wrapper option config
export interface HandlerOptions {
  bypassAuth?: boolean;
  rateLimitType?: 'tts' | 'vc' | 'general' | 'none';
  enforceTokenLimit?: boolean;
}

export function apiHandler(
  handler: (request: Request, user?: ApiUserContext, params?: Record<string, string>) => Promise<Response>,
  options: HandlerOptions = {}
) {
  return async ({ request, params }: LoaderFunctionArgs | ActionFunctionArgs): Promise<Response> => {
    // ── 1. Setup CORS Headers ──
    const origin = request.headers.get('origin') || '*';
    const corsHeaders = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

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

        const userObj = session.user as any;
        const uid = userObj.id;
        const email = userObj.email;
        const displayName = userObj.name;
        const photoURL = userObj.image || '';
        const now = Date.now();

        // ── 3. Lazy Sync User Profile in Turso ──
        const lastSync = syncCache.get(uid);
        if (!lastSync || now - lastSync > SYNC_CACHE_TTL) {
          try {
            await db.insert(userProfiles).values({
              uid: uid,
              email: email || '',
              displayName: displayName || '',
              photoUrl: photoURL || '',
              createdAt: new Date(),
              updatedAt: new Date(),
              role: userObj.role || 'user',
              plan: 'free',
              isAdmin: userObj.role === 'admin',
              status: 'active',
              vnBalance: 0,
              vffBalance: 0,
              paidVfBalance: 0,
              vcFreeBalance: 0,
              vcPaidBalance: 0,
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

        // ── 4. Rate Limiting ──
        const limitType = options.rateLimitType || 'general';
        if (limitType !== 'none' && !userContext.isAdmin && uid !== 'dev_admin_uid') {
          let limit = 15;
          let windowSeconds = 60;
          let rateKey = `rate:api:${uid}`;

          if (limitType === 'tts') {
            limit = 15;
            rateKey = `rate:tts:${uid}`;
            const limiter = (process.env as any).TTS_LIMITER;
            if (limiter && typeof limiter.limit === 'function') {
              const res = await limiter.limit({ key: uid });
              if (!res.success) {
                return rateLimitResponse('TTS', limit, 60);
              }
            } else {
              const { success, retryAfter } = await checkRateLimit(rateKey, limit, windowSeconds);
              if (!success) {
                return rateLimitResponse('TTS', limit, retryAfter);
              }
            }
          } else if (limitType === 'vc') {
            limit = 15;
            rateKey = `rate:vc:${uid}`;
            const limiter = (process.env as any).VOICE_CLONE_LIMITER;
            if (limiter && typeof limiter.limit === 'function') {
              const res = await limiter.limit({ key: uid });
              if (!res.success) {
                return rateLimitResponse('VOICE_CLONE', limit, 60);
              }
            } else {
              const { success, retryAfter } = await checkRateLimit(rateKey, limit, windowSeconds);
              if (!success) {
                return rateLimitResponse('VOICE_CLONE', limit, retryAfter);
              }
            }
          } else {
            const limiter = (process.env as any).API_LIMITER;
            if (limiter && typeof limiter.limit === 'function') {
              const res = await limiter.limit({ key: uid });
              if (!res.success) {
                return rateLimitResponse('API', limit, 60);
              }
            } else {
              const { success, retryAfter } = await checkRateLimit(rateKey, limit, windowSeconds);
              if (!success) {
                return rateLimitResponse('API', limit, retryAfter);
              }
            }
          }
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
      const response = await handler(request, userContext, params as Record<string, string>);

      // Merge CORS headers into response
      const responseHeaders = new Headers(response.headers);
      for (const [key, value] of Object.entries(corsHeaders)) {
        responseHeaders.set(key, value);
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
