/**
 * R2 Data Layer
 *
 * Typed key-value access for JSON payloads stored in Cloudflare R2.
 * All operations accept an R2Bucket binding directly — no global state,
 * no environment variable lookups. Callers resolve the bucket themselves
 * (via `r2.audio`, `r2.billing`, etc.) and pass it in.
 *
 * Every function is generic over `T` so the caller gets strong types back.
 *
 * Usage:
 *   import { r2 } from '@/lib/r2-native';
 *   import { getPayload, putPayload } from '@v-flow-ai/shared/r2DataLayer';
 *   import { profileKey } from '@v-flow-ai/shared/r2Keys';
 *
 *   const profile = await getPayload<Profile>(r2.audio, profileKey(uid));
 *   await putPayload(r2.billing, webhookEventKey(id), webhookData);
 */

// ─── R2 Bucket Interface (matches Cloudflare native bindings) ───────

/**
 * Minimal interface for a Cloudflare R2 bucket binding.
 * Defined locally to avoid importing @cloudflare/workers-types which
 * would pull in env-specific ambient types.
 */
export interface R2BucketBinding {
  get(key: string): Promise<R2ObjectResponse | null>;
  put(
    key: string,
    value: ReadableStream | ArrayBuffer | ArrayBufferView | string | Blob,
    options?: R2PutOptions,
  ): Promise<R2Object>;
  delete(key: string): Promise<void>;
  list(options?: {
    prefix?: string;
    limit?: number;
    cursor?: string;
  }): Promise<{ objects: R2Object[]; truncated: boolean; cursor?: string }>;
  head(
    key: string,
  ): Promise<{
    httpMetadata?: { contentType?: string };
    customMetadata?: Record<string, string>;
  } | null>;
}

/** Response from R2.get() — body is a ReadableStream. */
interface R2ObjectResponse {
  body: ReadableStream | null;
  httpMetadata?: { contentType?: string };
  customMetadata?: Record<string, string>;
}

/** Object metadata returned by R2.put(). */
interface R2Object {
  key: string;
  version: string;
  size: number;
  etag: string;
  httpMetadata?: { contentType?: string };
}

/** Options for R2.put(). */
interface R2PutOptions {
  httpMetadata?: {
    contentType?: string;
  };
  customMetadata?: Record<string, string>;
}

// ─── Helpers ────────────────────────────────────────────────────────

/** Read the full body of an R2 object as a UTF-8 string. */
async function readBodyAsString(res: R2ObjectResponse): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
  }
  const decoder = new TextDecoder();
  return decoder.decode(new Uint8Array(chunks.flatMap((c) => [...c])));
}

import { safeJsonParse } from './utils/safeJson';

// ─── Constants ─────────────────────────────────────────────────────

/** Maximum payload size in bytes (10 MB). */
const MAX_PAYLOAD_SIZE = 10 * 1024 * 1024;

// ─── Core CRUD ──────────────────────────────────────────────────────

/**
 * Fetch a JSON payload from R2 and deserialize it.
 *
 * @returns The deserialized object, or `null` if the key does not exist or
 *          the stored content is not valid JSON.
 */
export async function getPayload<T>(
  bucket: R2BucketBinding,
  key: string,
): Promise<T | null> {
  const res = await bucket.get(key);
  if (!res || !res.body) return null;
  const raw = await readBodyAsString(res);
  if (!raw) return null;
  return safeJsonParse<T | null>(raw, null);
}

/**
 * Serialize data as JSON and write it to R2.
 *
 * @param data - Any JSON-serializable value.
 * @param bucket - The R2 bucket binding to write to.
 * @param key  - The object key (use helpers from r2Keys.ts).
 * @throws If the serialized payload exceeds {@link MAX_PAYLOAD_SIZE}.
 */
export async function putPayload<T>(
  bucket: R2BucketBinding,
  key: string,
  data: T,
): Promise<void> {
  const body = JSON.stringify(data, null, 0);
  const size = new TextEncoder().encode(body).byteLength;
  if (size > MAX_PAYLOAD_SIZE) {
    throw new Error(
      `[r2DataLayer] Payload for key "${key}" exceeds maximum size of ${MAX_PAYLOAD_SIZE} bytes (${size} bytes)`,
    );
  }
  await bucket.put(key, body, {
    httpMetadata: { contentType: 'application/json' },
  });
}

/**
 * Delete an object from R2.
 *
 * No-op if the key does not exist (R2.delete is idempotent).
 */
export async function deletePayload(
  bucket: R2BucketBinding,
  key: string,
): Promise<void> {
  await bucket.delete(key);
}

// ─── List ───────────────────────────────────────────────────────────

/** A single entry returned by `listPayloads`. */
export interface R2PayloadEntry<T> {
  key: string;
  data: T;
}

/**
 * List all objects under a prefix, deserialize each one, and return
 * them as `{ key, data }` pairs.
 *
 * Handles R2 pagination automatically — calls `list()` in a loop until
 * `truncated` is false. For very large result sets consider adding a
 * `maxKeys` parameter in the future.
 *
 * Objects that fail to parse are silently skipped (logged at warn level)
 * so a single corrupt payload doesn't break the entire list.
 */
export async function listPayloads<T>(
  bucket: R2BucketBinding,
  prefix: string,
): Promise<R2PayloadEntry<T>[]> {
  const results: R2PayloadEntry<T>[] = [];
  let cursor: string | undefined;

  for (;;) {
    const res = await bucket.list({ prefix, limit: 1000, cursor });
    for (const obj of res.objects) {
      try {
        const data = await getPayload<T>(bucket, obj.key);
        if (data !== null) {
          results.push({ key: obj.key, data });
        }
      } catch (err) {
        console.warn(`[r2DataLayer] Failed to parse ${obj.key}:`, err);
      }
    }
    if (!res.truncated) break;
    cursor = res.cursor;
  }

  return results;
}

// ─── Fallback ───────────────────────────────────────────────────────

/**
 * Try to fetch a payload from R2; if the key is missing or the parse
 * fails, return the caller-supplied fallback instead.
 *
 * This is useful for config lookups, cache-aside patterns, and
 * "first run with defaults" scenarios.
 */
export async function getPayloadOrFallback<T>(
  bucket: R2BucketBinding,
  r2Key: string,
  fallbackData: T,
): Promise<T> {
  try {
    const result = await getPayload<T>(bucket, r2Key);
    return result ?? fallbackData;
  } catch {
    return fallbackData;
  }
}
