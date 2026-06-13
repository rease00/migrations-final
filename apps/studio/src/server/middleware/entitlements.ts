/**
 * Entitlements cache — in-memory Map with 30s TTL.
 * Zero KV calls. Instant invalidation on write. Auto-evicts stale entries.
 */
import { eq } from 'drizzle-orm';
import { db } from '../db/drizzleClient';
import { userProfiles } from '../db/schema';
import { SUBSCRIPTION_PLANS } from '../../../../../packages/shared/plans';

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
  const profile = await db.select({
    role: userProfiles.role,
    isAdmin: userProfiles.isAdmin,
    plan: userProfiles.plan,
    ttsRpm: userProfiles.ttsRpm,
    monthlyTextLimit: userProfiles.monthlyTextLimit,
  }).from(userProfiles).where(eq(userProfiles.uid, uid)).get();

  const role = profile?.role || 'user';
  const isAdmin = profile ? Boolean(profile.isAdmin) : false;
  const plan = profile?.plan || 'free';

  const planCfg = SUBSCRIPTION_PLANS[plan as keyof typeof SUBSCRIPTION_PLANS] || SUBSCRIPTION_PLANS.free;

  return {
    uid,
    role,
    isAdmin,
    plan,
    monthlyVfLimit: planCfg.monthlyVfLimit,
    monthlyTextLimit: profile?.monthlyTextLimit ?? planCfg.monthlyTextLimit,
    ttsRpm: profile?.ttsRpm ?? planCfg.ttsSuccessRpm,
    maxCharsPerGeneration: planCfg.maxCharsPerGen,
    earlyAccess: planCfg.earlyAccess || false,
  };
}
