import { getTursoClient } from '@/shared/db/client';
import { SUBSCRIPTION_PLANS } from '@/shared/plans';
import { getCached } from '@/shared/cacheService';
import { getKv } from '@/shared/kv';

export interface CachedEntitlements {
  uid: string;
  role: string;
  isAdmin: boolean;
  plan: string;
  monthlyVfLimit: number;
  monthlyTextLimit: number;
  ttsRpm: number;
  maxCharsPerGeneration: number;
  earlyAccess: boolean;
}

const cache = new Map<string, { data: CachedEntitlements; expires: number }>();
const MAX_CACHE_SIZE = 10_000;

function cacheKey(uid: string): string {
  return `ent:${uid}`;
}

export async function getCachedEntitlements(
  uid: string,
  fetcher: () => Promise<CachedEntitlements>
): Promise<CachedEntitlements> {
  // Try KV first — survives cold starts, globally shared
  const kv = getKv();
  if (kv) {
    return getCached(kv, `cache:ent:${uid}`, 30, fetcher);
  }

  // Fallback: in-memory cache when KV is unavailable
  const hit = cache.get(cacheKey(uid));
  if (hit && hit.expires > Date.now()) return hit.data;

  const data = await fetcher();
  cache.set(cacheKey(uid), { data, expires: Date.now() + 30_000 });

  if (cache.size > MAX_CACHE_SIZE) {
    const now = Date.now();
    for (const [k, v] of cache) {
      if (v.expires < now) cache.delete(k);
    }
    if (cache.size > MAX_CACHE_SIZE) {
      const keys = [...cache.keys()].slice(0, 1000);
      keys.forEach((k) => cache.delete(k));
    }
  }
  return data;
}

export function invalidateEntitlements(uid: string): void {
  cache.delete(cacheKey(uid));
}

export async function buildEntitlements(uid: string): Promise<CachedEntitlements> {
  const db = getTursoClient();
  const result = await db.execute({
    sql: 'SELECT role, is_admin, plan, tts_rpm, monthly_text_limit FROM user_profiles WHERE uid = ? LIMIT 1',
    args: [uid]
  });
  const profile = result.rows[0] as { role?: string; is_admin?: number | boolean; plan?: string; tts_rpm?: number; monthly_text_limit?: number } | undefined;

  const role = profile?.role || 'user';
  const isAdmin = profile ? (profile.is_admin === true || profile.is_admin === 1) : false;
  const plan = profile?.plan || 'free';

  const planCfg = SUBSCRIPTION_PLANS[plan as keyof typeof SUBSCRIPTION_PLANS] || SUBSCRIPTION_PLANS.free;

  return {
    uid,
    role,
    isAdmin,
    plan,
    monthlyVfLimit: planCfg.monthlyVfLimit,
    monthlyTextLimit: profile?.monthly_text_limit ?? planCfg.monthlyTextLimit,
    ttsRpm: profile?.tts_rpm ?? planCfg.ttsSuccessRpm,
    maxCharsPerGeneration: planCfg.maxCharsPerGen,
    earlyAccess: planCfg.earlyAccess || false,
  };
}
