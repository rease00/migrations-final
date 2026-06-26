/**
 * KV-backed Feature Flag Reader
 *
 * Migrates the feature flag system from Turso (admin_config) to Cloudflare KV.
 * Feature flags are:
 *   - Read-heavy (checked on every voice clone request)
 *   - Write-rare (set by admin panel, rarely changed)
 *   - Small values (single string 'true'/'false')
 *   - No relational queries (no JOINs, no WHERE filters)
 *
 * This is the ideal access pattern for KV. The migration replaces Turso
 * round-trips with sub-5ms KV reads, reducing Turso row-read costs.
 *
 * Migration strategy — dual-read:
 *   1. Check KV first (fast path)
 *   2. Fall back to Turso (legacy path) if KV miss
 *   3. Write path writes to BOTH KV and Turso (dual-write during migration)
 *   4. After migration validated, drop Turso reads
 */

export { getFeatureFlagFromKv, setFeatureFlagToKv, isFeatureEnabledKv };

/**
 * Read a feature flag from KV.
 * Returns null if the key doesn't exist.
 */
async function getFeatureFlagFromKv(
  kv: { get: (key: string) => Promise<string | null> },
  featureKey: string,
): Promise<string | null> {
  return kv.get(`feature_flag:${featureKey}`);
}

/**
 * Write a feature flag to KV with TTL (1 year default — flags are rarely changed).
 */
async function setFeatureFlagToKv(
  kv: { put: (key: string, value: string, options?: { expirationTtl?: number }) => Promise<void> },
  featureKey: string,
  value: string,
): Promise<void> {
  // 1 year TTL — feature flags essentially don't expire
  await kv.put(`feature_flag:${featureKey}`, value, { expirationTtl: 31536000 });
}

/**
 * Check if a feature is enabled.
 * Tries KV first, falls back to Turso (via the legacy isFeatureEnabled function).
 *
 * @param kv - The KV namespace binding (from env.CACHE)
 * @param tursoFallback - Legacy function to read from Turso admin_config
 * @param featureKey - The feature flag key
 */
async function isFeatureEnabledKv(
  kv: { get: (key: string) => Promise<string | null> },
  tursoFallback: () => Promise<boolean>,
  featureKey: string,
): Promise<boolean> {
  try {
    const cached = await getFeatureFlagFromKv(kv, featureKey);
    if (cached !== null) {
      return cached !== 'false';
    }
  } catch {
    // KV error — fall through to Turso
  }

  // Fallback to Turso
  const enabled = await tursoFallback();

  // Populate KV cache for next read (fire-and-forget)
  if (typeof (kv as any).put === 'function') {
    setFeatureFlagToKv(kv as any, featureKey, String(enabled)).catch(() => {});
  }
  return enabled;
}
