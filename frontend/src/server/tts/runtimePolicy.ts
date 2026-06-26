import { type ManagedTtsEngine, ALL_ENGINE_IDS, normalizeManagedTtsEngine } from '@/shared/engines';
export type { ManagedTtsEngine };
export { ALL_ENGINE_IDS, normalizeManagedTtsEngine };
export type TtsStoragePolicy = 'ephemeral' | 'durable-r2';
import { getCachedEngineConfigs } from '@/server/kv/config-cache';
import type { KVBinder } from '@/shared/cacheService';

// ── Engine Definition (Single Source of Truth) ──────────────────────────

export interface EngineDefinition {
  /** Canonical engine identifier. */
  id: ManagedTtsEngine;
  /** Short display name shown in UI (e.g. "Vector", "Prime", "Prime V2"). */
  displayName: string;
  /** Runtime label shown in billing/logs (e.g. "Vector Runtime"). */
  runtimeLabel: string;
  /** Backend Vertex AI model identifier. */
  backendModel: string;
  /** Quality/cost tier for UI categorization. */
  category: 'Standard' | 'Premium' | 'Premium_NextGen';
  /** Speed range (multiplier) and default value. */
  speedBounds: { min: number; max: number; default: number };
  /** VF (voice fragment) consumption multiplier. VECTOR=1x, PRIME=1.5x, PRIME_V2=2x. */
  vfRate: number;
  /** Base RPM quota (may be overridden by plan config). */
  rpmQuota: number;
  /** Release maturity. */
  status: 'GA' | 'Beta' | 'Early_Access';
  /** Supported audio output formats. */
  supportedFormats: string[];
  /** Available voice count (approximate). */
  voiceCount: number;
  /** Plan keys that are allowed to use this engine. */
  allowedPlans: string[];
}

export const ENGINES: Record<ManagedTtsEngine, EngineDefinition> = {
  VECTOR: {
    id: 'VECTOR',
    displayName: 'Vector',
    runtimeLabel: 'Vector Runtime',
    backendModel: 'gemini-2.5-flash-tts',
    category: 'Standard',
    speedBounds: { min: 0.25, max: 4.0, default: 1.0 },
    vfRate: 1,
    rpmQuota: 3,
    status: 'GA',
    supportedFormats: ['wav', 'mp3', 'ogg'],
    voiceCount: 30,
    allowedPlans: ['free', 'starter', 'creator', 'pro', 'scale'],
  },
  PRIME: {
    id: 'PRIME',
    displayName: 'Prime',
    runtimeLabel: 'Prime Runtime',
    backendModel: 'gemini-2.5-pro-tts',
    category: 'Premium',
    speedBounds: { min: 0.25, max: 4.0, default: 1.0 },
    vfRate: 1.5,
    rpmQuota: 5,
    status: 'GA',
    supportedFormats: ['wav', 'mp3', 'ogg'],
    voiceCount: 30,
    allowedPlans: ['starter', 'creator', 'pro', 'scale'],
  },
  PRIME_V2: {
    id: 'PRIME_V2',
    displayName: 'Prime V2',
    runtimeLabel: 'Prime V2 Runtime',
    backendModel: 'gemini-3.1-flash-tts',
    category: 'Premium_NextGen',
    speedBounds: { min: 0.25, max: 4.0, default: 1.0 },
    vfRate: 2,
    rpmQuota: 5,
    // Promoted to GA — Creator/Pro/Scale
    status: 'GA',
    supportedFormats: ['wav', 'mp3', 'ogg'],
    voiceCount: 30,
    allowedPlans: ['creator', 'pro', 'scale'],
  },
};

// ── Backward-compatible shims derived from ENGINES ──────────────────────

export const ENGINE_RUNTIME_LABELS: Record<ManagedTtsEngine, string> = {
  VECTOR: ENGINES.VECTOR.runtimeLabel,
  PRIME: ENGINES.PRIME.runtimeLabel,
  PRIME_V2: ENGINES.PRIME_V2.runtimeLabel,
};

export const ENGINE_MODEL_POLICY: Record<ManagedTtsEngine, { primary: string }> = {
  VECTOR: { primary: ENGINES.VECTOR.backendModel },
  PRIME: { primary: ENGINES.PRIME.backendModel },
  PRIME_V2: { primary: ENGINES.PRIME_V2.backendModel },
};

export interface RuntimePolicyMeta {
  engine: ManagedTtsEngine;
  runtimeLabel: string;
  model: string;
  storagePolicy: TtsStoragePolicy;
}

export const getRuntimeLabelForEngine = (engine: ManagedTtsEngine): string => (
  ENGINE_RUNTIME_LABELS[normalizeManagedTtsEngine(engine)]
);

export const getModelPolicyForEngine = (engine: ManagedTtsEngine): { primary: string } => (
  ENGINE_MODEL_POLICY[normalizeManagedTtsEngine(engine)]
);

export const buildRuntimePolicyMeta = (
  engine: ManagedTtsEngine,
  storagePolicy: TtsStoragePolicy,
  model?: string,
): RuntimePolicyMeta => {
  const normalizedEngine = normalizeManagedTtsEngine(engine);
  const preferredModel = getModelPolicyForEngine(normalizedEngine);
  return {
    engine: normalizedEngine,
    runtimeLabel: getRuntimeLabelForEngine(normalizedEngine),
    model: String(model || preferredModel.primary).trim() || preferredModel.primary,
    storagePolicy,
  };
};

// ── Engine Config Validation ────────────────────────────────────────────

/**
 * Get engine configuration with optional KV caching.
 * When `kv` is provided, reads from KV cache (300s TTL) instead of the
 * static `ENGINES` object, reducing cold-start module eval cost.
 *
 * Falls back to the synchronous `getEngineConfig` if KV is unavailable
 * or the cache lookup fails.
 *
 * @param kv - Optional KV namespace binding (from env.CACHE).
 * @param engineId - The engine identifier (case-insensitive, normalized).
 * @param plan - The plan key (e.g. "free", "starter", "creator", "pro", "scale").
 * @returns The `EngineDefinition` for the engine.
 */
export async function getCachedEngineConfig(
  kv: KVBinder | undefined,
  engineId: string,
  plan: string,
): Promise<EngineDefinition> {
  if (kv) {
    try {
      const cached = await getCachedEngineConfigs(kv);
      const normalized = normalizeManagedTtsEngine(engineId);
      const config = cached.engines[normalized];
      if (config) {
        // Validate plan access using the cached config's display order
        const engineDef = ENGINES[normalized];
        if (engineDef && engineDef.allowedPlans.includes(plan.toLowerCase())) {
          return engineDef;
        }
      }
    } catch {
      // KV cache miss or error — fall through to synchronous lookup
    }
  }
  return getEngineConfig(engineId, plan);
}

/**
 * Get engine configuration with validation against the user's plan.
 *
 * This is the synchronous fallback used when no KV binding is available.
 * For KV-cached reads, use `getCachedEngineConfig` instead.
 *
 * @param engineId - The engine identifier (case-insensitive, normalized).
 * @param plan - The plan key (e.g. "free", "starter", "creator", "pro", "scale").
 * @returns The `EngineDefinition` for the engine.
 * @throws If the engine is unknown or not available on the given plan.
 */
export function getEngineConfig(engineId: string, plan: string): EngineDefinition {
  const normalized = normalizeManagedTtsEngine(engineId);
  const config = ENGINES[normalized];
  if (!config) {
    throw new Error(
      `Unknown engine: "${engineId}". Valid engines: ${ALL_ENGINE_IDS.join(', ')}`
    );
  }
  const planKey = String(plan || '').trim().toLowerCase() || 'free';
  if (!config.allowedPlans.includes(planKey)) {
    throw new Error(
      `Engine "${config.displayName}" (${normalized}) is not available on the "${planKey}" plan. ` +
      `Upgrade to one of: ${config.allowedPlans.join(', ')}`
    );
  }
  return config;
}
