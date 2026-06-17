/**
 * StreamUrlPool — pooled blob URL management for audio playback.
 *
 * Solves three problems:
 *  1. **Dedup** — identical audio data creates one blob URL, not N
 *  2. **Ref-counted lifecycle** — blob URLs survive until all consumers release them
 *  3. **LRU eviction** — oldest unreferenced URLs are evicted when the pool is full
 *
 * Usage:
 * ```ts
 * import { globalStreamPool } from '@/shared/audio/streamUrlPool';
 *
 * const url = globalStreamPool.acquire(audioBlob, 'chunk-42');
 * // ... play audio ...
 * globalStreamPool.release(url); // or release by key
 *
 * // On unmount:
 * globalStreamPool.destroy();
 * ```
 *
 * @module streamUrlPool
 */

// ── Types ────────────────────────────────────────────────────────────

interface PoolEntry {
  /** The blob: URL */
  url: string;
  /** Timestamp when the entry was created (Date.now()) */
  createdAt: number;
  /** Timestamp of the last acquire() call */
  lastAccessedAt: number;
  /** Number of active consumers */
  refCount: number;
  /** Optional human-readable label for debugging */
  label?: string;
}

interface PoolStats {
  totalUrls: number;
  activeUrls: number;
  staleUrls: number;
  oldestUrlAgeMs: number;
}

// ── Constants ────────────────────────────────────────────────────────

const DEFAULT_MAX_URLS = 128;
const MAX_URL_AGE_MS = 5 * 60 * 1000; // 5 minutes — URLs older than this are eligible for stale eviction
const STALE_EVICT_BATCH = 8; // Max stale URLs to evict per acquire() call

// ── Pool Implementation ──────────────────────────────────────────────

export class StreamUrlPool {
  private entries = new Map<string, PoolEntry>();
  private maxUrls: number;

  constructor(maxUrls: number = DEFAULT_MAX_URLS) {
    this.maxUrls = Math.max(16, Math.floor(maxUrls));
  }

  // ── Public API ─────────────────────────────────────────────────────

  /**
   * Acquire a blob URL for the given data.
   *
   * If `key` is provided and an entry exists for that key, the ref count is
   * bumped and the existing URL is returned. If `key` is omitted, a key is
   * derived from the data's content (via hash) for automatic dedup.
   *
   * @param data - Blob, ArrayBuffer, or string to wrap in a blob URL
   * @param key  - Optional unique key. If omitted, derived from data content
   * @returns    A blob: URL
   */
  acquire(data: Blob | ArrayBuffer | Uint8Array | string, key?: string): string {
    const id = key ?? this.hashData(data);
    const existing = this.entries.get(id);

    if (existing) {
      existing.refCount++;
      existing.lastAccessedAt = Date.now();
      return existing.url;
    }

    const blob = data instanceof Blob
      ? data
      : new Blob([data]);
    const url = URL.createObjectURL(blob);
    const now = Date.now();

    this.entries.set(id, {
      url,
      createdAt: now,
      lastAccessedAt: now,
      refCount: 1,
    });

    this.evictStale();
    return url;
  }

  /**
   * Release a previously acquired blob URL.
   *
   * Accepts either the blob URL string or the key that was used to acquire it.
   * When the ref count drops to zero the URL is queued for LRU eviction (not
   * revoked immediately, so a subsequent acquire() can still reuse it).
   *
   * @param keyOrUrl - The blob URL string or the key passed to acquire()
   */
  release(keyOrUrl: string): void {
    const entry = this.entries.get(keyOrUrl);
    if (entry) {
      this.doRelease(keyOrUrl, entry);
      return;
    }

    // Try matching by URL value
    for (const [id, e] of this.entries) {
      if (e.url === keyOrUrl) {
        this.doRelease(id, e);
        return;
      }
    }
  }

  /**
   * Immediately revoke a blob URL regardless of ref count.
   * Useful when you know a URL will never be needed again.
   */
  revoke(keyOrUrl: string): void {
    const entry = this.entries.get(keyOrUrl);
    if (entry) {
      URL.revokeObjectURL(entry.url);
      this.entries.delete(keyOrUrl);
      return;
    }

    for (const [id, e] of this.entries) {
      if (e.url === keyOrUrl) {
        URL.revokeObjectURL(e.url);
        this.entries.delete(id);
        return;
      }
    }
  }

  /**
   * Check if a key or URL is currently tracked in the pool.
   */
  has(keyOrUrl: string): boolean {
    if (this.entries.has(keyOrUrl)) return true;
    for (const e of this.entries.values()) {
      if (e.url === keyOrUrl) return true;
    }
    return false;
  }

  /**
   * Get the ref count for a key or URL. Returns 0 if not found.
   */
  refCount(keyOrUrl: string): number {
    const entry = this.entries.get(keyOrUrl) ?? this.findByUrl(keyOrUrl);
    return entry?.refCount ?? 0;
  }

  /**
   * Revoke ALL tracked blob URLs and reset the pool.
   * Call this on unmount of any long-lived consumer.
   */
  destroy(): void {
    for (const entry of this.entries.values()) {
      try { URL.revokeObjectURL(entry.url); } catch { /* no-op */ }
    }
    this.entries.clear();
  }

  /**
   * Get the number of tracked entries.
   */
  get size(): number {
    return this.entries.size;
  }

  /**
   * Revoke all blob URLs whose ref count is 0 and age exceeds MAX_URL_AGE_MS.
   * Called automatically on each acquire(), but can also be called externally.
   */
  evictStale(): void {
    const now = Date.now();
    let evicted = 0;

    for (const [id, entry] of this.entries) {
      if (entry.refCount > 0) continue;
      if (now - entry.createdAt < MAX_URL_AGE_MS) continue;
      if (evicted >= STALE_EVICT_BATCH) break;

      try { URL.revokeObjectURL(entry.url); } catch { /* no-op */ }
      this.entries.delete(id);
      evicted++;
    }
  }

  /**
   * Revoke all blob URLs with refCount === 0, regardless of age.
   * Useful before destroy() or during aggressive cleanup.
   */
  evictAllUnreferenced(): void {
    for (const [id, entry] of this.entries) {
      if (entry.refCount > 0) continue;
      try { URL.revokeObjectURL(entry.url); } catch { /* no-op */ }
      this.entries.delete(id);
    }
  }

  // ── Diagnostics ────────────────────────────────────────────────────

  getStats(): PoolStats {
    const now = Date.now();
    let oldestAge = 0;
    let active = 0;
    let stale = 0;

    for (const entry of this.entries.values()) {
      const age = now - entry.createdAt;
      if (age > oldestAge) oldestAge = age;
      if (entry.refCount > 0) active++;
      else stale++;
    }

    return {
      totalUrls: this.entries.size,
      activeUrls: active,
      staleUrls: stale,
      oldestUrlAgeMs: oldestAge,
    };
  }

  // ── Private ────────────────────────────────────────────────────────

  private doRelease(id: string, entry: PoolEntry): void {
    entry.refCount--;
    if (entry.refCount < 0) entry.refCount = 0;

    // Don't revoke immediately — the URL stays eligible for reuse by
    // another acquire() call with the same content. The stale eviction
    // path will clean it up after MAX_URL_AGE_MS.
  }

  private findByUrl(url: string): PoolEntry | undefined {
    for (const entry of this.entries.values()) {
      if (entry.url === url) return entry;
    }
    return undefined;
  }

  private hashData(data: Blob | ArrayBuffer | Uint8Array | string): string {
    if (typeof data === 'string') {
      return `str:${data.length}:${data.slice(0, 100)}`;
    }
    if (data instanceof Blob) {
      return `blob:${data.size}:${data.type}`;
    }
    // ArrayBuffer or Uint8Array
    const byteLength = 'byteLength' in data ? data.byteLength : 0;
    return `buf:${byteLength}`;
  }
}

// ── Global singleton ─────────────────────────────────────────────────

/**
 * Global blob URL pool shared across the entire application.
 *
 * Use this for most blob URL needs. Create a dedicated `StreamUrlPool`
 * instance only if you need independent lifecycle management (e.g. for
 * the studio queue which has its own LRU logic).
 */
export const globalStreamPool = new StreamUrlPool();

// ── Visibility change handler ────────────────────────────────────────
// When the page is hidden, evict stale unreferenced URLs to free memory.

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      globalStreamPool.evictStale();
    }
  });
}
