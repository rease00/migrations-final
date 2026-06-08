/**
 * SSR Cache Utilities — Cache-Control + ETag helpers for SSR-rendered routes.
 *
 * Used by route `headers` exports to add caching directives to public pages
 * (landing, legal, marketing) while keeping authenticated pages uncacheable.
 */

export interface CacheControlOptions {
  /** Browser max-age in seconds. Omit to exclude from header. */
  maxAge?: number;
  /** CDN/edge cache max-age in seconds (default: 300) */
  sMaxage?: number;
  /** stale-while-revalidate in seconds (default: 86400) */
  staleWhileRevalidate?: number;
  /** Cache visibility directive */
  visibility?: 'public' | 'private' | 'no-store';
  /** Pre-computed ETag value (must be a quoted string per HTTP spec, e.g. `"abc123"`) */
  etag?: string;
}

const DEFAULT_PUBLIC: Required<Pick<CacheControlOptions, 'sMaxage' | 'staleWhileRevalidate' | 'visibility'>> = {
  sMaxage: 300,
  staleWhileRevalidate: 86400,
  visibility: 'public',
};

/**
 * Adds Cache-Control and optional ETag headers to a Headers object (in place).
 * Returns the same Headers for chaining.
 */
export function applyCacheHeaders(headers: Headers, options: CacheControlOptions = {}): Headers {
  const opts = { ...DEFAULT_PUBLIC, ...options };
  if (opts.visibility === 'no-store') {
    headers.set('Cache-Control', 'no-store');
  } else if (opts.visibility === 'private') {
    headers.set('Cache-Control', 'private, no-store');
  } else {
    const parts: string[] = [opts.visibility];
    if (typeof opts.maxAge === 'number' && opts.maxAge > 0) {
      parts.push(`max-age=${opts.maxAge}`);
    }
    parts.push(`s-maxage=${opts.sMaxage}`);
    parts.push(`stale-while-revalidate=${opts.staleWhileRevalidate}`);
    headers.set('Cache-Control', parts.join(', '));
  }
  if (opts.etag) {
    headers.set('ETag', opts.etag);
  }
  return headers;
}

/**
 * Generates a SHA-256 hash of the input string and returns it as a
 * hex-encoded ETag value (quoted string per HTTP spec).
 */
export async function generateETag(body: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(body);
  const hash = await crypto.subtle.digest('SHA-256', data);
  const hex = Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `"${hex}"`;
}
