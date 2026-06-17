/**
 * Generic Cloudflare KV caching layer.
 *
 * Uses the CACHE binding from env (passed as first argument). All helpers
 * gracefully no-op when `kv` is undefined (dev/staging without a KV binding).
 *
 * Implements XFetch probabilistic early expiration to prevent thundering herd
 * when many concurrent requests miss the cache simultaneously.
 *
 * Usage:
 *   const data = await getCached(env.CACHE, "cache:ent:abc", 30, () => fetchFromDB(uid));
 */

/** Minimal subset of Cloudflare KVNamespace we actually need at runtime. */
export interface KVBinder {
  get(key: string): Promise<string | null>;
  getWithMetadata<T = unknown>(
    key: string,
  ): Promise<{ value: string | null; metadata: T | null }>;
  put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
  list(opts?: { prefix: string; limit?: number }): Promise<{ keys: { name: string }[] }>;
}

// ─── Cache Entry Wrapper ───────────────────────────────────────────────
// Stores cachedAt timestamp alongside data for XFetch early expiration.

interface CacheWrapper<T> {
  /** Schema version — must be 2 for wrapped entries. */
  v: 2;
  /** The cached payload. */
  d: T;
  /** Timestamp (epoch ms) when the entry was cached. */
  t: number;
}

function wrapEntry<T>(data: T): CacheWrapper<T> {
  return { v: 2, d: data, t: Date.now() };
}

function unwrapEntry<T>(raw: string): { data: T; cachedAt: number | undefined } {
  try {
    const parsed = JSON.parse(raw);
    // v2 wrapped format
    if (parsed && parsed.v === 2) {
      return { data: parsed.d as T, cachedAt: parsed.t as number };
    }
    // Legacy unwrapped format — no cachedAt available
    return { data: parsed as T, cachedAt: undefined };
  } catch {
    // Not valid JSON — return as-is
    return { data: raw as unknown as T, cachedAt: undefined };
  }
}

// ─── XFetch Probabilistic Early Expiration ─────────────────────────────
//
// When a cached entry is within the last 20% of its TTL, probabilistically
// refresh the cache in the background. ~5% of requests crossing this window
// will trigger a refresh, preventing the thundering herd problem.
//
// A KV lock key (`<key>:lock` with 5s TTL) prevents duplicate concurrent
// refreshes: only the first request to acquire the lock performs the fetch.

const XFETCH_EARLY_REFRESH_WINDOW = 0.2; // last 20% of TTL
const XFETCH_BASE_PROBABILITY = 0.05; // 5% base refresh chance
const XFETCH_LOCK_TTL_S = 5; // lock key TTL in seconds

/**
 * Determine whether a cache entry should be refreshed early (XFetch).
 * Returns true for ~5% of requests within the early-refresh window.
 */
function shouldRefreshEarly(cachedAt: number, ttlSeconds: number): boolean {
  const elapsed = (Date.now() - cachedAt) / 1000;
  const remaining = ttlSeconds - elapsed;
  if (remaining <= 0) return false; // already expired
  const ratio = remaining / ttlSeconds;
  if (ratio > XFETCH_EARLY_REFRESH_WINDOW) return false; // not yet in window

  // Probability increases as we approach expiry
  const p = XFETCH_BASE_PROBABILITY * (1 - ratio / XFETCH_EARLY_REFRESH_WINDOW);
  return Math.random() < p;
}

/**
 * Fire-and-forget background refresh with a KV lock key to prevent stampede.
 */
async function backgroundRefresh<T>(
  kv: KVBinder,
  key: string,
  lockKey: string,
  ttlSeconds: number,
  fetcher: () => Promise<T>,
): Promise<void> {
  try {
    // Try to acquire the lock
    const lock = await kv.get(lockKey);
    if (lock !== null) return; // Another request is already refreshing

    await kv.put(lockKey, '1', { expirationTtl: XFETCH_LOCK_TTL_S });

    // Fetch fresh data and store it
    const data = await fetcher();
    await kv.put(key, JSON.stringify(wrapEntry(data)), { expirationTtl: ttlSeconds });
  } catch (err) {
    console.error(`[cache] background refresh error for ${key}:`, err);
  }
}

// ─── helpers ───────────────────────────────────────────────────────────

/**
 * Get a value from KV cache. On miss, call `fetcher`, store the result, and
 * return it.
 *
 * Implements XFetch probabilistic early expiration to prevent thundering herd:
 * when within the last 20% of TTL, ~5% of requests trigger a background
 * refresh. A KV lock key prevents duplicate concurrent refreshes.
 *
 * @param kv          KV namespace binding (pass `undefined` to skip caching)
 * @param key         Full cache key (e.g. `"cache:ent:abc"`)
 * @param ttlSeconds  Seconds until the key auto-expires in KV
 * @param fetcher     Async function that produces the value on cache miss
 * @returns           The cached or freshly-fetched value
 */
export async function getCached<T>(
  kv: KVBinder | undefined,
  key: string,
  ttlSeconds: number,
  fetcher: () => Promise<T>,
): Promise<T> {
  if (!kv) return fetcher();

  try {
    const raw = await kv.get(key);
    if (raw !== null) {
      const { data, cachedAt } = unwrapEntry<T>(raw);

      // XFetch: probabilistically refresh early to prevent thundering herd
      if (cachedAt !== undefined && shouldRefreshEarly(cachedAt, ttlSeconds)) {
        const lockKey = `${key}:lock`;
        // Fire-and-forget; don't block the current request
        backgroundRefresh(kv, key, lockKey, ttlSeconds, fetcher).catch((err) =>
          console.error(`[cache] background refresh error for ${key}:`, err),
        );
      }

      return data;
    }
  } catch (err) {
    // KV read failed — fall through to fetcher
    console.error(`[cache] get error for ${key}:`, err);
  }

  // Cache miss — fetch fresh data
  const data = await fetcher();

  try {
    // Store wrapped with cachedAt timestamp for XFetch
    await kv.put(key, JSON.stringify(wrapEntry(data)), { expirationTtl: ttlSeconds });
  } catch (err) {
    console.error(`[cache] put error for ${key}:`, err);
  }

  return data;
}

/**
 * Delete a single cache entry.
 *
 * @param kv  KV namespace binding
 * @param key Full cache key
 */
export async function invalidateCache(
  kv: KVBinder | undefined,
  key: string,
): Promise<void> {
  if (!kv) return;

  try {
    await kv.delete(key);
  } catch (err) {
    console.error(`[cache] delete error for ${key}:`, err);
  }
}

/**
 * Delete **all** keys that start with `prefix`.
 *
 * KV `list()` is paginated — this iterates through every page and deletes
 * each key. Suitable for targeted invalidation (e.g. all entries for a user).
 *
 * @param kv      KV namespace binding
 * @param prefix  Key prefix to match (e.g. `"cache:ent:"`)
 */
export async function invalidateCachePattern(
  kv: KVBinder | undefined,
  prefix: string,
): Promise<void> {
  if (!kv) return;

  try {
    let cursor: string | undefined;
    do {
      const page = await kv.list({ prefix, limit: 100, ...(cursor ? { cursor } : {}) });
      await Promise.all(page.keys.map((k) => kv.delete(k.name)));
      cursor = (page as unknown as { list_complete?: boolean; cursor?: string }).cursor;
      if ((page as unknown as { list_complete?: boolean }).list_complete) cursor = undefined;
    } while (cursor);
  } catch (err) {
    console.error(`[cache] pattern delete error for prefix "${prefix}":`, err);
  }
}

/**
 * Pre-populate (warm) the cache with known data.
 *
 * @param kv         KV namespace binding
 * @param key        Full cache key
 * @param data       Value to store (will be JSON-serialised with wrapper)
 * @param ttlSeconds Seconds until auto-expiry
 */
export async function warmCache<T>(
  kv: KVBinder | undefined,
  key: string,
  data: T,
  ttlSeconds: number,
): Promise<void> {
  if (!kv) return;

  try {
    await kv.put(key, JSON.stringify(wrapEntry(data)), { expirationTtl: ttlSeconds });
  } catch (err) {
    console.error(`[cache] warm error for ${key}:`, err);
  }
}

/**
 * Pre-populate commonly-accessed cache entries at startup.
 *
 * Warms multiple keys in parallel. Call this during app initialization
 * for known popular entries (voice list, pricing data, feature flags).
 *
 * @param kv         KV namespace binding
 * @param entries    Array of { key, data, ttlSeconds } to warm
 */
export async function warmKnownCache<T>(
  kv: KVBinder | undefined,
  entries: Array<{ key: string; data: T; ttlSeconds: number }>,
): Promise<void> {
  if (!kv || entries.length === 0) return;

  await Promise.allSettled(
    entries.map(({ key, data, ttlSeconds }) => warmCache(kv, key, data, ttlSeconds)),
  );
}
