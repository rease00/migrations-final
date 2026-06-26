/**
 * Cache API Helper — cacheThrough<T>
 *
 * Generic type-safe helper that wraps a fetcher function with
 * Cloudflare's Cache API (caches.default). Used to reduce origin
 * hits for expensive or slow-to-compute responses.
 *
 * Features:
 *  - Type-safe generic: returns Promise<T>
 *  - Graceful fallback: if cache.get/put fails, returns fetcher() result
 *  - Configurable TTL: defaults to 3600s (1 hour)
 *  - No stale-while-revalidate (for simplicity); cache-first strategy
 *
 * Usage:
 *   const data = await cacheThrough('plans:v1', () => fetchPlansFromDb(), 3600);
 *
 * NOTE: The Cache API is only available in Cloudflare Workers runtime.
 * In non-Workers environments (test, local dev without --remote),
 * this falls through to fetcher() directly.
 */

const DEFAULT_TTL_SECONDS = 3600; // 1 hour

/**
 * Attempt to read from cache. Returns the cached Response or null.
 * Gracefully returns null if cache is unavailable or throws.
 */
async function tryCacheGet(cacheKey: string): Promise<Response | null> {
  try {
    const cache = await caches.open('default');
    const request = new Request(`https://cache.local/${cacheKey}`);
    const cached = await cache.match(request);
    return cached ?? null;
  } catch {
    // Cache unavailable (e.g. test env, non-Workers runtime)
    return null;
  }
}

/**
 * Attempt to write to cache. Silently ignores failures.
 */
async function tryCachePut(
  cacheKey: string,
  response: Response,
  ttlSeconds: number,
): Promise<void> {
  try {
    const cache = await caches.open('default');
    const request = new Request(`https://cache.local/${cacheKey}`);
    // The Cache API uses the response's headers for TTL via Cache-Control
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', `public, max-age=${ttlSeconds}`);
    const cachedResponse = new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
    await cache.put(request, cachedResponse);
  } catch {
    // Cache write failure is non-fatal
  }
}

/**
 * Type-safe cache-through helper.
 *
 * @param cacheKey - Unique cache key for this data (e.g. 'plans:v1')
 * @param fetcher - Async function that produces the data
 * @param ttlSeconds - TTL in seconds (default: 3600)
 * @returns The data from cache (if available) or from fetcher()
 */
export async function cacheThrough<T>(
  cacheKey: string,
  fetcher: () => Promise<T>,
  ttlSeconds: number = DEFAULT_TTL_SECONDS,
): Promise<T> {
  // 1. Try cache
  const cached = await tryCacheGet(cacheKey);
  if (cached && cached.ok) {
    try {
      const text = await cached.text();
      return JSON.parse(text) as T;
    } catch {
      // Malformed cache entry — fall through to fetcher
    }
  }

  // 2. Fetch fresh data
  const data = await fetcher();

  // 3. Write to cache (fire-and-forget; never block on cache write)
  try {
    const response = new Response(JSON.stringify(data), {
      headers: { 'Content-Type': 'application/json' },
    });
    // Fire-and-forget — don't await
    tryCachePut(cacheKey, response, ttlSeconds);
  } catch {
    // Non-fatal
  }

  return data;
}
