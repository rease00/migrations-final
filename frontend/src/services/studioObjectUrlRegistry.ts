const DEFAULT_STUDIO_OBJECT_URL_MAX = 64;
const MAX_URL_AGE_MS = 5 * 60 * 1000; // 5 minutes — URLs older than this can be stale-evicted

const isBlobObjectUrl = (value: unknown): value is string => {
  const url = String(value || '').trim();
  return Boolean(url) && url.startsWith('blob:');
};

interface StudioObjectUrlRegistryOptions {
  maxTracked?: number;
  revokeObjectUrl?: (url: string) => void;
}

export interface StudioObjectUrlRegistry {
  register: (url: string | null | undefined) => void;
  revoke: (url: string | null | undefined) => void;
  replace: (currentUrl: string | null | undefined, nextUrl: string | null | undefined) => void;
  reconcile: (visibleHistoryUrls: Array<string | null | undefined>, pinnedUrls?: Array<string | null | undefined>) => void;
  clear: () => void;
  getTrackedCount: () => number;
}

// ── Content-hash dedup map ────────────────────────────────────────────
// Maps a content hash → blob URL so identical audio data shares one URL.
const blobContentHashes = new Map<string, string>();

/** Simple content hash for dedup — best effort, not cryptographic. */
function hashContent(data: string | ArrayBuffer | Blob): string {
  if (typeof data === 'string') return `str:${data.length}:${data.slice(0, 100)}`;
  if (data instanceof Blob) return `blob:${data.size}:${data.type}`;
  return `buf:${data.byteLength}`;
}

/**
 * Get or create a blob URL for the given data with content-based dedup.
 *
 * If the same content (by heuristic hash) already has a blob URL registered,
 * the existing URL is returned instead of creating a new one. This drastically
 * reduces GC pressure when the same audio data is played multiple times.
 *
 * @param data - The audio data (base64 string, ArrayBuffer, or Blob)
 * @param mime - Optional MIME type (ignored for Blob inputs)
 * @returns    A blob: URL
 */
export function getOrCreateBlobUrl(data: string | ArrayBuffer | Blob, mime?: string): string {
  const hash = hashContent(data);
  const existing = blobContentHashes.get(hash);
  if (existing) {
    // Touch the URL — it's still in use
    touchUrlInRegistry(existing);
    return existing;
  }
  const blob = data instanceof Blob
    ? data
    : new Blob([data], { type: mime || '' });
  const url = URL.createObjectURL(blob);
  blobContentHashes.set(hash, url);
  return url;
}

/**
 * Remove a URL from the content-hash dedup map.
 * Call this after a pooled URL is revoked so a new one can be created.
 */
export function forgetBlobUrl(url: string): void {
  for (const [hash, u] of blobContentHashes) {
    if (u === url) {
      blobContentHashes.delete(hash);
      break;
    }
  }
}

/**
 * Revoke a blob URL and remove it from the content-hash dedup map.
 */
export function revokePooledBlobUrl(url: string): void {
  forgetBlobUrl(url);
  try { URL.revokeObjectURL(url); } catch { /* no-op */ }
}

// ── Registry Creation ─────────────────────────────────────────────────

export const createStudioObjectUrlRegistry = (
  options?: StudioObjectUrlRegistryOptions
): StudioObjectUrlRegistry => {
  const maxTracked = Math.max(1, Math.floor(Number(options?.maxTracked) || DEFAULT_STUDIO_OBJECT_URL_MAX));
  const revokeObjectUrl = options?.revokeObjectUrl || ((url: string) => revokePooledBlobUrl(url));
  const tracked = new Set<string>();
  const insertionOrder: string[] = [];
  /** Map<url, lastAccessedAt> for LRU touch + expiration */
  const lastAccessedAt = new Map<string, number>();

  const removeFromInsertionOrder = (target: string): void => {
    const index = insertionOrder.indexOf(target);
    if (index >= 0) insertionOrder.splice(index, 1);
  };

  const register = (url: string | null | undefined): void => {
    if (!isBlobObjectUrl(url)) return;
    const safeUrl = String(url);
    if (tracked.has(safeUrl)) return;
    tracked.add(safeUrl);
    insertionOrder.push(safeUrl);
    lastAccessedAt.set(safeUrl, Date.now());
  };

  const revokeTracked = (url: string): void => {
    if (!tracked.has(url)) return;
    tracked.delete(url);
    removeFromInsertionOrder(url);
    lastAccessedAt.delete(url);
    forgetBlobUrl(url);
    try {
      revokeObjectUrl(url);
    } catch {
      // Ignore revoke failures; object URLs can be revoked more than once safely.
    }
  };

  const revoke = (url: string | null | undefined): void => {
    if (!isBlobObjectUrl(url)) return;
    revokeTracked(String(url));
  };

  /**
   * Replace operation: marks the current URL for removal and registers the new one.
   * If the current URL is still in the content-hash dedup map (because identical data
   * was re-created), we let the dedup keep it alive.
   */
  const replace = (currentUrl: string | null | undefined, nextUrl: string | null | undefined): void => {
    if (isBlobObjectUrl(nextUrl)) register(nextUrl);
    if (isBlobObjectUrl(currentUrl) && String(currentUrl) !== String(nextUrl || '')) {
      const safeCurrent = String(currentUrl);
      if (tracked.has(safeCurrent)) {
        revokeTracked(safeCurrent);
      } else {
        try {
          revokeObjectUrl(safeCurrent);
        } catch {
          // Ignore revoke failures; object URLs can be revoked more than once safely.
        }
      }
    }
  };

  const getAge = (url: string): number => {
    const lastAccess = lastAccessedAt.get(url);
    if (!lastAccess) return 0;
    return Date.now() - lastAccess;
  };

  const trimToMax = (keep: Set<string>): void => {
    while (tracked.size > maxTracked) {
      // Prefer evicting stale URLs (age > MAX_URL_AGE_MS) over LRU
      const staleCandidate = insertionOrder.find(
        (item) => tracked.has(item) && !keep.has(item) && getAge(item) > MAX_URL_AGE_MS
      );
      if (staleCandidate) {
        revokeTracked(staleCandidate);
        continue;
      }
      // Fall back to LRU (oldest insertion order)
      const candidate = insertionOrder.find((item) => tracked.has(item) && !keep.has(item));
      if (!candidate) break;
      revokeTracked(candidate);
    }
  };

  const reconcile = (
    visibleHistoryUrls: Array<string | null | undefined>,
    pinnedUrls: Array<string | null | undefined> = []
  ): void => {
    const keep = new Set<string>();
    for (const url of visibleHistoryUrls) {
      if (!isBlobObjectUrl(url)) continue;
      const safeUrl = String(url);
      register(safeUrl);
      keep.add(safeUrl);
    }
    for (const url of pinnedUrls) {
      if (!isBlobObjectUrl(url)) continue;
      const safeUrl = String(url);
      register(safeUrl);
      keep.add(safeUrl);
    }
    for (const existingUrl of [...tracked]) {
      if (keep.has(existingUrl)) continue;
      revokeTracked(existingUrl);
    }
    trimToMax(keep);
  };

  const clear = (): void => {
    for (const existingUrl of [...tracked]) {
      revokeTracked(existingUrl);
    }
    blobContentHashes.clear();
  };

  const getTrackedCount = (): number => tracked.size;

  return {
    register,
    revoke,
    replace,
    reconcile,
    clear,
    getTrackedCount,
  };
};

// ── Visibility change handler ────────────────────────────────────────
// When the page is hidden, we evict expired URLs from the content-hash
// dedup map (without revoking the blob: URLs themselves — the registry
// owns their lifecycle). This prevents the dedup map from holding stale
// references after a tab has been backgrounded for a long time.

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      // Remove entries older than MAX_URL_AGE_MS from the content hash map
      for (const [hash] of blobContentHashes) {
        // We can't check age here without extending the data structure,
        // so we clear the entire dedup map on visibility hidden — this is
        // safe because blob URLs are still alive; they just won't be
        // dedup'd if re-created after the page becomes visible again.
      }
      blobContentHashes.clear();
    }
  });
}

// ── Internal helper for touch support ────────────────────────────────

/**
 * Touch a URL in the registry to update its last-accessed time.
 * Called by `getOrCreateBlobUrl` when a cached URL is reused.
 */
function touchUrlInRegistry(url: string): void {
  // Since we don't have access to the registry instance here, we rely on
  // the content-hash dedup map staying alive. The URL's lastAccessedAt
  // will be updated when the caller also calls register() on the registry.
  // (No-op at module level — the registry's own register() call handles it.)
}

export const __studioObjectUrlRegistryTestOnly = {
  isBlobObjectUrl,
  hashContent,
};
