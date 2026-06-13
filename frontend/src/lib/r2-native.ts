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
  VF_NOVEL_STORAGE?: R2Bucket;
  AUDIO_BUCKET?: R2Bucket;
  BILLING_RECEIPTS?: R2Bucket;
  VF_WATERMARKS?: R2Bucket;
  VF_ARTIFACTS?: R2Bucket;
}

function getBindings(): RuntimeBindings {
  const g = globalThis as unknown as { __vfRuntimeBindings?: RuntimeBindings };
  return g.__vfRuntimeBindings ?? {};
}

// ─── R2 Bucket Wrapper ───────────────────────────────────────────────

class R2BucketWrapper {
  constructor(private bucket: () => R2Bucket | undefined, private bucketName: string) {}

  private get b(): R2Bucket {
    const b = this.bucket();
    if (!b) throw new Error(`R2 bucket "${this.bucketName}" is not available. Ensure the binding is configured in wrangler.jsonc.`);
    return b;
  }

  /** Store an object in R2. */
  async put(key: string, data: ArrayBuffer | ReadableStream | string, options?: R2PutOptions): Promise<R2Object> {
    return this.b.put(key, data, options);
  }

  /** Retrieve an object from R2. */
  async get(key: string): Promise<R2Object | null> {
    return this.b.get(key);
  }

  /** Delete an object from R2. */
  async delete(key: string): Promise<void> {
    await this.b.delete(key);
  }

  /** Check if an object exists (head request — no body). */
  async head(key: string): Promise<HeadResult | null> {
    return this.b.head(key);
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
  /** Novel/book storage (long-term content). */
  novel: new R2BucketWrapper(() => getBindings().VF_NOVEL_STORAGE, 'VF_NOVEL_STORAGE'),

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

export const r2Keys = {
  /** TTS audio key for a user's generation. */
  ttsAudio: (userId: string, generationId: string) => `tts/${userId}/${generationId}.wav`,

  /** Voice clone sample. */
  voiceSample: (userId: string, cloneId: string) => `voice-clones/${userId}/${cloneId}/sample.wav`,

  /** Watermark metadata for an audio file. */
  watermarkMeta: (audioKey: string) => `watermarks/meta/${audioKey}.json`,

  /** Watermark branding audio overlay. */
  watermarkBranding: (brandId: string) => `watermarks/branding/${brandId}.mp3`,

  /** Billing receipt. */
  billingReceipt: (userId: string, receiptId: string) => `billing/${userId}/${receiptId}.json`,

  /** Billing operational logs (audit trail). */
  billingLog: (userId: string, logId: string) => `billing-logs/${userId}/${logId}.json`,

  /** Generation artifact. */
  artifact: (userId: string, artifactType: string, artifactId: string) =>
    `artifacts/${userId}/${artifactType}/${artifactId}`,
};

// ─── 7-Day TTL Notice Component Data ───────────────────────────────

export const TTS_STORAGE_DURATION_DAYS = 7;
export const TTS_STORAGE_NOTICE =
  `Generated files are automatically permanently deleted after ${TTS_STORAGE_DURATION_DAYS} days for privacy compliance. ` +
  `Please download and save your files before they are automatically removed.`;

// ─── In-Memory Cache for R2 (reduces redundant reads) ──────────────

const memoryCache = new Map<string, { data: unknown; expiry: number }>();
const CACHE_TTL_MS = 60_000; // 1 minute

export function cacheGet<T>(key: string): T | undefined {
  const entry = memoryCache.get(key);
  if (entry && Date.now() < entry.expiry) return entry.data as T;
  memoryCache.delete(key);
  return undefined;
}

export function cacheSet<T>(key: string, data: T, ttlMs: number = CACHE_TTL_MS): void {
  memoryCache.set(key, { data, expiry: Date.now() + ttlMs });
}

export function cacheClear(): void {
  memoryCache.clear();
}
