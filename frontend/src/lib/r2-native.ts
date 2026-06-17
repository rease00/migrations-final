/**
 * Native Cloudflare R2 Bindings
 *
 * Replaces the legacy S3 SDK approach in r2.ts with direct Cloudflare
 * R2 bucket bindings accessed via globalThis.__vfRuntimeBindings (set
 * by the Cloudflare Worker/Pages Functions entry point).
 *
 * Benefits:
 *  - Zero bundle size (no S3 SDK dependency)
 *  - Native R2 performance (no S3 compatibility overhead)
 *  - Automatic region routing (Cloudflare edge)
 *  - Built-in lifecycle policies
 *  - No credentials to manage
 *
 * ─── AUDIO_BUCKET Key Structure ──────────────────────────────────────
 * The AUDIO_BUCKET stores multiple data types organized by prefix:
 *
 *   tts/<userId>/<genId>.wav                     — TTS audio output (7-day TTL)
 *   audio/<bookId>/<chapterId>/<hash>.wav        — Cached TTS audio (7-day TTL)
 *   voice-clones/<userId>/<cloneId>/             — Voice clone samples
 *   invoices/<uid>/<id>.pdf                      — Billing invoices (permanent)
 *   invoices/<uid>/<id>_metadata.json            — Invoice metadata
 *   agreements/<uid>/<type>_<ver>_<ts>.pdf       — Legal agreements (permanent)
 *   kyc/<uid>/<docType>_<ts>.<ext>               — KYC documents (retention-based)
 *   history/<uid>/<genId>.json                   — TTS history metadata
 *   watermarks/meta/<audioKey>.json              — Watermark metadata
 *   watermarks/branding/<brandId>.mp3            — Watermark branding audio
 *   billing-logs/<userId>/<logId>.json           — Billing operational logs
 *   artifacts/<userId>/<type>/<id>               — Generation artifacts
 *   admin/records/<id>.json                      — Admin records
 *   admin/audit/<id>.json                        — Admin audit events
 *   admin/config/<key>.json                      — Admin configuration
 *   billing/webhooks/<id>.json                   — Stripe webhook events
 *   billing/ops/<id>.json                        — Billing operations
 *   studio/gen/<id>.json                         — Studio generation records
 *   profiles/<uid>.json                          — Extended user profiles
 *   characters/<id>.json                         — Voice-character mappings
 *   support/conv/<id>.json                       — Support conversations
 *   support/msg/<id>.json                        — Support messages
 *
 * ⚠️  Each put() call should include customMetadata.expiresAt for
 * TTL-based lifecycle cleanup. Use withExpiry()/withLifecycle() helpers.
 *
 * Usage:
 *   import { r2 } from '@/lib/r2-native';
 *   const audio = await r2.audio.put('key', data);
 *   const url = await r2.audio.getSignedUrl('key', 604800); // 7 days
 */

// Local type definitions to avoid @cloudflare/workers-types dependency
interface R2Bucket {
  put(key: string, value: ReadableStream | ArrayBuffer | ArrayBufferView | string | Blob, options?: any): Promise<any>;
  get(key: string): Promise<{ body: ReadableStream | null; httpMetadata?: { contentType?: string }; customMetadata?: Record<string, string> } | null>;
  head(key: string): Promise<{ httpMetadata?: { contentType?: string }; customMetadata?: Record<string, string> } | null>;
  delete(key: string): Promise<void>;
  list(options?: { prefix?: string; limit?: number; cursor?: string }): Promise<{ objects: any[]; truncated: boolean; cursor?: string }>;
  createSignedUrl(method: 'get' | 'put', key: string, options?: { signedExpiryInSeconds?: number }): Promise<string>;
}
type R2Object = any;
type HeadResult = any;

// ─── Runtime Binding Accessor ──────────────────────────────────────────

interface RuntimeBindings {
  AUDIO_BUCKET?: R2Bucket;
  BILLING_RECEIPTS?: R2Bucket;
  VF_WATERMARKS?: R2Bucket;
  VF_ARTIFACTS?: R2Bucket;
  /** Cloudflare KV namespace — populated by initEnv() in entry.worker.ts */
  CACHE?: {
    get: (key: string) => Promise<string | null>;
    getWithMetadata?: <T = unknown>(key: string) => Promise<{ value: string | null; metadata: T | null }>;
    put: (key: string, value: string, opts?: { expirationTtl?: number }) => Promise<void>;
    delete: (key: string) => Promise<void>;
    list?: (opts?: { prefix: string; limit?: number }) => Promise<{ keys: { name: string }[] }>;
  };
}

function getBindings(): RuntimeBindings {
  const g = globalThis as unknown as { __vfRuntimeBindings?: RuntimeBindings };
  return g.__vfRuntimeBindings ?? {};
}

// ─── Retry Helper ─────────────────────────────────────────────────────

const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 100;

/**
 * Retry a transient R2 operation with exponential backoff.
 * Swallows errors on best-effort operations (head, delete).
 * Exported so other modules (document-storage, tts-consumer, r2-lifecycle,
 * account/service) can wrap their direct env.BUCKET.* calls.
 */
export async function retryWithBackoff<T>(fn: () => Promise<T>, context: string, throwOnFailure: boolean = true): Promise<T | undefined> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < MAX_RETRIES) {
        console.warn(`[r2] ${context} attempt ${attempt + 1}/${MAX_RETRIES + 1} failed, retrying...`, err);
        await new Promise(r => setTimeout(r, RETRY_DELAY_MS * Math.pow(2, attempt)));
      }
    }
  }
  if (throwOnFailure) throw lastError;
  console.error(`[r2] ${context} failed after ${MAX_RETRIES + 1} attempts:`, lastError);
  return undefined;
}

// ─── R2 Bucket Wrapper ───────────────────────────────────────────────

class R2BucketWrapper {
  constructor(private bucket: () => R2Bucket | undefined, private bucketName: string) {}

  private get b(): R2Bucket {
    const b = this.bucket();
    if (!b) throw new Error(`R2 bucket "${this.bucketName}" is not available. Ensure the binding is configured in wrangler.jsonc.`);
    return b;
  }

  /** Store an object in R2. Retries on transient failure. */
  async put(key: string, data: ArrayBuffer | ReadableStream | string, options?: R2PutOptions): Promise<R2Object> {
    return retryWithBackoff(() => this.b.put(key, data, options), `put ${this.bucketName}/${key}`) as Promise<R2Object>;
  }

  /** Retrieve an object from R2. Retries on transient failure. */
  async get(key: string): Promise<R2Object | null> {
    return retryWithBackoff(() => this.b.get(key), `get ${this.bucketName}/${key}`) as Promise<R2Object | null>;
  }

  /** Delete an object from R2. Retries on transient failure (best-effort). */
  async delete(key: string): Promise<void> {
    await retryWithBackoff(() => this.b.delete(key), `delete ${this.bucketName}/${key}`, false);
  }

  /** Check if an object exists (head request — no body). Retries on transient failure (best-effort). */
  async head(key: string): Promise<HeadResult | null> {
    return retryWithBackoff(() => this.b.head(key), `head ${this.bucketName}/${key}`, false) as Promise<HeadResult | null>;
  }

  /** List objects with optional prefix. */
  async list(prefix?: string, options?: { limit?: number; cursor?: string }): Promise<{ objects: R2Object[]; cursor?: string }> {
    return this.b.list({ prefix: prefix ?? '', ...options });
  }

  /** Generate a pre-signed URL for temporary access. */
  async getSignedUrl(key: string, expiresInSeconds: number = 604800): Promise<string> {
    // Use the internal binding's signed URL method if available
    const url = await this.b.createSignedUrl('get', key, { signedExpiryInSeconds: expiresInSeconds });
    return url;
  }

  /** Generate a pre-signed upload URL. */
  async getSignedUploadUrl(key: string, expiresInSeconds: number = 3600): Promise<string> {
    return this.b.createSignedUrl('put', key, { signedExpiryInSeconds: expiresInSeconds });
  }
}

// ─── R2 Put Options ────────────────────────────────────────────────

interface R2PutOptions {
  httpMetadata?: {
    contentType?: string;
    contentLanguage?: string;
    contentDisposition?: string;
    contentEncoding?: string;
    cacheControl?: string;
    cacheExpiry?: Date;
  };
  customMetadata?: Record<string, string>;
}

// ─── Bucket Accessors ───────────────────────────────────────────────

export const r2 = {
  /** TTS audio storage (7-day lifecycle). */
  audio: new R2BucketWrapper(() => getBindings().AUDIO_BUCKET, 'AUDIO_BUCKET'),

  /** Billing receipts & payment records. */
  billing: new R2BucketWrapper(() => getBindings().BILLING_RECEIPTS, 'BILLING_RECEIPTS'),

  /** Watermark metadata & branding audio (legal compliance). */
  watermark: new R2BucketWrapper(() => getBindings().VF_WATERMARKS, 'VF_WATERMARKS'),

  /** Voice cloning samples & generation artifacts. */
  artifacts: new R2BucketWrapper(() => getBindings().VF_ARTIFACTS, 'VF_ARTIFACTS'),
};

// ─── Key Prefix Helpers ─────────────────────────────────────────────

// Re-export the canonical versioned key helpers from @/shared/r2Keys.
// All key construction should go through these helpers for consistency.
export { r2Keys } from '@/shared/r2Keys';

// ─── 7-Day TTL Notice Component Data ───────────────────────────────

export const TTS_STORAGE_DURATION_DAYS = 7;
export const TTS_STORAGE_NOTICE =
  `Generated files are automatically permanently deleted after ${TTS_STORAGE_DURATION_DAYS} days for privacy compliance. ` +
  `Please download and save your files before they are automatically removed.`;

// ─── Lifecycle Helpers ──────────────────────────────────────────────

/** Default TTL for cached audio (7 days in ms). */
export const DEFAULT_AUDIO_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Default TTL for temporary documents (30 days in ms). */
export const DEFAULT_DOCUMENT_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Build customMetadata with expiresAt for TTL-based cleanup.
 * @param ttlMs - TTL in milliseconds (default: 7 days)
 */
export function withExpiry(ttlMs: number = DEFAULT_AUDIO_CACHE_TTL_MS): Record<string, string> {
  return { expiresAt: new Date(Date.now() + ttlMs).toISOString() };
}

/**
 * Merge base metadata with expiry metadata for R2 put() calls.
 * Every stored object gets an expiresAt timestamp for lifecycle policies.
 */
export function withLifecycle(
  base: Record<string, string>,
  ttlMs?: number,
): Record<string, string> {
  return { ...base, ...withExpiry(ttlMs) };
}

/**
 * Check if an R2 object's customMetadata indicates it has expired.
 * Can be used for client-side expiry checks before serving.
 */
export function isExpired(metadata: Record<string, string> | undefined | null): boolean {
  if (!metadata?.expiresAt) return false;
  return Date.now() > new Date(metadata.expiresAt).getTime();
}

// ─── In-Memory LRU Cache for R2 (reduces redundant reads) ──────────

const MAX_CACHE_SIZE = 1000;
const CACHE_TTL_MS = 60_000; // 1 minute

const memoryCache = new Map<string, { data: unknown; expiry: number }>();

export function cacheGet<T>(key: string): T | undefined {
  const entry = memoryCache.get(key);
  if (!entry || Date.now() > entry.expiry) {
    if (entry) memoryCache.delete(key); // expired — purge
    return undefined;
  }
  // LRU: move to end (most recently used)
  memoryCache.delete(key);
  memoryCache.set(key, entry);
  return entry.data as T;
}

export function cacheSet<T>(key: string, data: T, ttlMs: number = CACHE_TTL_MS): void {
  // Enforce LRU max size: evict oldest (first) entry when at capacity
  if (memoryCache.size >= MAX_CACHE_SIZE) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey !== undefined) memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, { data, expiry: Date.now() + ttlMs });
}

export function cacheClear(): void {
  memoryCache.clear();
}

/**
 * Get cache stats for monitoring.
 */
export function cacheStats(): { size: number; maxSize: number; ttlMs: number } {
  return { size: memoryCache.size, maxSize: MAX_CACHE_SIZE, ttlMs: CACHE_TTL_MS };
}

// ─── R2 CORS Configuration ──────────────────────────────────────────
//
// For public R2 buckets (e.g. serving audio files directly), configure
// CORS via the Cloudflare Dashboard or wrangler CLI:
//
//   wrangler r2 bucket cors set BUCKET_NAME --rules '[
//     {
//       "allowedOrigins": ["https://app.vflow.ai", "http://localhost:3100"],
//       "allowedMethods": ["GET", "HEAD"],
//       "allowedHeaders": ["*"],
//       "maxAgeSeconds": 3600
//     }
//   ]'
//
// For private buckets accessed only via Workers/Pages Functions:
//   ⚠️  No CORS needed — access goes through the binding, not HTTP.
//   Keep CORS disabled to prevent direct browser access.
