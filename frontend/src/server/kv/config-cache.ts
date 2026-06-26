/**
 * KV Config Cache — Read-heavy static config caching layer
 *
 * Caches frequently-read, rarely-changed configuration data in Cloudflare KV
 * to reduce Turso read load. All configs use a 300-second (5-minute) TTL.
 *
 * WHY KV (not in-memory, not D1):
 *   - Survives cold starts (unlike in-memory caches)
 *   - Globally distributed at the edge (unlike Turso round-trips)
 *   - Sub-5ms reads (vs 20-50ms Turso queries)
 *   - Config data is small (< 1KB per key)
 *   - No relational queries needed (no JOINs, no WHERE filters)
 *
 * DATA OWNERSHIP:
 *   - KV = hot cache for config data
 *   - Source of truth remains in the static TypeScript config modules:
 *     src/shared/plans.ts, src/shared/engines.ts, src/shared/voices/
 *   - KV cache is write-through: populate on read, invalidate on demand
 *
 * CACHED CONFIGS:
 *   1. Plan configs: Plan limits, pricing, engine access per plan tier
 *   2. Engine configs: Engine names, display order, VF cost multipliers
 *   3. Voice lists: Available voice IDs, display names, languages
 *
 * Usage:
 *   import { getCachedPlanConfigs, invalidateConfigCache } from '@/server/kv/config-cache';
 *   const plans = await getCachedPlanConfigs(env.CACHE);
 */

import { getCached, type KVBinder } from '@/shared/cacheService';
import {
  SUBSCRIPTION_PLANS,
  getAllPlanConfigs,
  type PlanConfig,
  type PlanKey,
} from '@/shared/plans';
import {
  ALL_ENGINE_IDS,
  ENGINE_DISPLAY_NAMES,
  type ManagedTtsEngine,
} from '@/shared/engines';
import { ENGINE_VF_RATES } from '@/shared/plans';

// ─── Cache Key Prefixes ────────────────────────────────────────────────

const CACHE_PREFIX = 'cache:config:';
const CACHE_TTL = 300; // 5 minutes — configs rarely change

const KEYS = {
  PLANS: `${CACHE_PREFIX}plans`,
  ENGINES: `${CACHE_PREFIX}engines`,
  ENGINE_RATES: `${CACHE_PREFIX}engine_rates`,
} as const;

// ─── Types ──────────────────────────────────────────────────────────────

export interface CachedPlanConfigs {
  plans: Record<PlanKey, PlanConfig>;
  displayOrder: PlanKey[];
}

export interface CachedEngineConfigs {
  engines: Record<ManagedTtsEngine, string>;
  displayOrder: ManagedTtsEngine[];
}

// ─── Plan Config Cache ─────────────────────────────────────────────────

/**
 * Get all plan configs, cached in KV for 300s.
 * Reduces Turso reads from plan-dependent consumers (entitlements, billing,
 * admin panel) by caching the static plan configuration.
 *
 * The plan config is defined in src/shared/plans.ts and is effectively
 * immutable at runtime — the KV cache covers cold-start and reduces
 * the cost of repeated reads across function invocations.
 */
export async function getCachedPlanConfigs(
  kv: KVBinder | undefined,
): Promise<CachedPlanConfigs> {
  return getCached<CachedPlanConfigs>(kv, KEYS.PLANS, CACHE_TTL, async () => {
    const plans = getAllPlanConfigs();
    const planMap: Record<string, PlanConfig> = {};
    const displayOrder: PlanKey[] = [];
    for (const plan of plans) {
      planMap[plan.key] = plan;
      displayOrder.push(plan.key);
    }
    return { plans: planMap as Record<PlanKey, PlanConfig>, displayOrder };
  });
}

/**
 * Get a single plan config by key, through the KV cache layer.
 * Falls back to free plan if key is not found.
 */
export async function getCachedPlanConfig(
  kv: KVBinder | undefined,
  planKey: string,
): Promise<PlanConfig> {
  const cached = await getCachedPlanConfigs(kv);
  const normalizedKey = planKey.toLowerCase() as PlanKey;
  return cached.plans[normalizedKey] ?? cached.plans.free;
}

// ─── Engine Config Cache ───────────────────────────────────────────────

/**
 * Get engine display names and order, cached in KV for 300s.
 *
 * Engine config is read on every TTS generation request to determine
 * which engines a plan can use and to display engine names in the UI.
 * Caching this in KV avoids redundant reads from the static TypeScript
 * config (not Turso, but still a module evaluation cost).
 */
export async function getCachedEngineConfigs(
  kv: KVBinder | undefined,
): Promise<CachedEngineConfigs> {
  return getCached<CachedEngineConfigs>(kv, KEYS.ENGINES, CACHE_TTL, async () => {
    const engines: Record<string, string> = {};
    for (const engineId of ALL_ENGINE_IDS) {
      engines[engineId] = ENGINE_DISPLAY_NAMES[engineId];
    }
    return {
      engines: engines as Record<ManagedTtsEngine, string>,
      displayOrder: [...ALL_ENGINE_IDS],
    };
  });
}

/**
 * Get engine VF cost rates, cached in KV for 300s.
 */
export async function getCachedEngineRates(
  kv: KVBinder | undefined,
): Promise<Record<ManagedTtsEngine, number>> {
  return getCached<Record<ManagedTtsEngine, number>>(
    kv,
    KEYS.ENGINE_RATES,
    CACHE_TTL,
    async () => ({ ...ENGINE_VF_RATES }),
  );
}

// ─── Cache Invalidation ────────────────────────────────────────────────

/**
 * Invalidate all config cache entries.
 * Call this after modifying config data (e.g., via admin panel).
 */
export async function invalidateConfigCache(
  kv: KVBinder | undefined,
): Promise<void> {
  if (!kv) return;
  try {
    await Promise.all([
      kv.delete(KEYS.PLANS),
      kv.delete(KEYS.ENGINES),
      kv.delete(KEYS.ENGINE_RATES),
    ]);
  } catch (err) {
    console.error('[config-cache] invalidation error:', err);
  }
}

/**
 * Invalidate a specific config cache key.
 */
export async function invalidateConfigCacheKey(
  kv: KVBinder | undefined,
  key: keyof typeof KEYS,
): Promise<void> {
  if (!kv) return;
  try {
    await kv.delete(KEYS[key]);
  } catch (err) {
    console.error(`[config-cache] invalidation error for ${key}:`, err);
  }
}
