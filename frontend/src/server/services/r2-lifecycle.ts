import { retryWithBackoff } from '@/lib/r2-native'
import { novelAudioKey, publishedChapterAudioKey, billingReceiptKey } from '@/shared/r2Keys'

/**
 * All known R2 bucket bindings that may contain expirable objects.
 * New buckets should be added here to be included in lifecycle cleanup.
 */
const ALL_BUCKET_BINDINGS = ['AUDIO_BUCKET', 'VF_ARTIFACTS', 'VF_WATERMARKS', 'BILLING_RECEIPTS'];

/**
 * Clean up all expired objects from the specified R2 bucket.
 *
 * Scans objects under the given prefix in paginated batches, deletes any
 * whose customMetadata.expiresAt is in the past. Includes safety iteration
 * limit and optional prefix filter for targeted cleanup.
 *
 * @param env - Cloudflare Worker env with R2 bucket bindings
 * @param options.bucketBinding - Bucket binding name (e.g. 'AUDIO_BUCKET', 'VF_ARTIFACTS').
 *                                Default: 'AUDIO_BUCKET' (backward compatible).
 * @param options.prefixFilter - Object key prefix to scan. Default: '' (scans entire bucket).
 * @param options.maxIterations - Safety limit on pagination iterations. Default: 100.
 * @param options.limit - Objects per list page. Default: 100.
 */
export async function cleanupExpiredObjects(
  env: any,
  options?: {
    bucketBinding?: string;
    prefixFilter?: string;
    maxIterations?: number;
    limit?: number;
  }
): Promise<{ deleted: number; checkedAt: string }> {
  const checkedAt = new Date().toISOString();
  let deleted = 0;
  let cursor: string | undefined;
  let iterations = 0;
  const MAX_ITER = options?.maxIterations ?? 100;
  const prefix = options?.prefixFilter ?? '';
  const limit = options?.limit ?? 100;
  const bindingName = options?.bucketBinding ?? 'AUDIO_BUCKET';

  const bucket = (env as Record<string, unknown>)[bindingName] as
    | {
        list: (opts: { prefix?: string; cursor?: string; limit?: number }) => Promise<{
          objects: { key: string; customMetadata?: Record<string, string> }[];
          truncated: boolean;
          cursor?: string;
        }>;
        delete: (key: string) => Promise<void>;
      }
    | undefined;

  if (!bucket) {
    console.warn(JSON.stringify({
      event: 'r2_bucket_cleanup_skip',
      bucket: bindingName,
      reason: 'binding_not_available',
      timestamp: checkedAt,
    }));
    return { deleted: 0, checkedAt };
  }

  do {
    if (++iterations > MAX_ITER) {
      console.warn(JSON.stringify({
        event: 'r2_bucket_cleanup_max_iterations',
        bucket: bindingName,
        iterations: MAX_ITER,
        deleted,
        timestamp: new Date().toISOString(),
      }));
      break;
    }
    const listed = await retryWithBackoff(
      () => bucket.list({ prefix, cursor, limit }),
      `cleanupExpiredObjects:list:${bindingName}:${prefix}`,
    ) as any;
    if (!listed) break;
    cursor = listed.truncated ? listed.cursor : undefined;
    for (const obj of listed.objects) {
      const expiresAt = obj.customMetadata?.expiresAt;
      if (expiresAt && new Date(expiresAt).getTime() < Date.now()) {
        await retryWithBackoff(
          () => bucket.delete(obj.key),
          `cleanupExpiredObjects:delete:${bindingName}:${obj.key}`,
          false, // best-effort for individual deletes
        );
        deleted++;
      }
    }
  } while (cursor);

  return { deleted, checkedAt };
}

/**
 * Studio-specific cleanup: delegates to cleanupExpiredObjects.
 * Kept as an alias for backward compatibility.
 */
export async function studioCleanup(env: any): Promise<{ deleted: number; checkedAt: string }> {
  return cleanupExpiredObjects(env, { prefixFilter: 'audio/' })
}

export async function moveToPublished(
  env: any, uid: string, bookId: string, chapterId: string, audioKey: string
): Promise<string> {
  const publishedKey = publishedChapterAudioKey(bookId, chapterId)
  const sourceObj = await retryWithBackoff(
    () => env.AUDIO_BUCKET.get(audioKey),
    `moveToPublished:get:${audioKey}`,
  ) as any
  if (!sourceObj) throw new Error('Source audio not found in R2.')
  await retryWithBackoff(
    () => env.AUDIO_BUCKET.put(publishedKey, sourceObj.body, {
      httpMetadata: sourceObj.httpMetadata,
      customMetadata: {
        ...sourceObj.customMetadata,
        uid,
        publishedAt: new Date().toISOString(),
      },
    }),
    `moveToPublished:put:${publishedKey}`,
  )
  await retryWithBackoff(
    () => env.AUDIO_BUCKET.delete(audioKey),
    `moveToPublished:delete:${audioKey}`,
    false,
  )
  return publishedKey
}

export async function deleteDraftAudio(
  env: any, uid: string, bookId: string, chapterId: string
): Promise<void> {
  const key = novelAudioKey(uid, bookId, chapterId)
  await retryWithBackoff(
    () => env.AUDIO_BUCKET.delete(key),
    `deleteDraftAudio:${key}`,
    false,
  )
}

// Global binding accessor — matches r2-native.ts
function getR2Bindings(): { BILLING_RECEIPTS?: { put: (key: string, body: string, opts?: { customMetadata?: Record<string, string> }) => Promise<unknown> } } {
  const g = globalThis as unknown as { __vfRuntimeBindings?: Record<string, unknown> };
  return (g.__vfRuntimeBindings ?? {}) as Record<string, unknown>;
}

/**
 * Store a billing receipt in the BILLING_RECEIPTS R2 bucket.
 * Receipts are stored under `receipts/{uid}/{stripeSessionId}.json`
 * and kept for compliance (no automatic expiry).
 *
 * Falls back to globalThis.__vfRuntimeBindings when env is empty/missing.
 */
export async function storeBillingReceipt(
  env: any,
  uid: string,
  sessionId: string,
  receipt: Record<string, unknown>,
): Promise<string> {
  const key = billingReceiptKey(uid, sessionId)
  // Try passed env first, fall back to global bindings
  const bucket =
    (env as Record<string, unknown>).BILLING_RECEIPTS as
      | { put: (key: string, body: string, opts?: { customMetadata?: Record<string, string> }) => Promise<unknown> }
      | undefined
    || getR2Bindings().BILLING_RECEIPTS;
  if (!bucket) {
    console.warn('[r2-lifecycle] BILLING_RECEIPTS bucket not bound — receipt not persisted')
    return key
  }
  await retryWithBackoff(
    () => bucket.put(key, JSON.stringify(receipt, null, 2), {
      customMetadata: {
        uid,
        sessionId,
        storedAt: new Date().toISOString(),
        contentType: 'application/json',
      },
    }),
    `storeBillingReceipt:${key}`,
  )
  return key
}
