/**
 * R2 Storage Abstraction Layer
 *
 * Thin re-export wrapper around the native R2 bucket bindings (r2-native.ts).
 * Keeps the same public API surface as the legacy S3 SDK wrapper so existing
 * callers continue to work unchanged.
 *
 * All underlying operations delegate to r2-native.ts which uses Cloudflare's
 * native R2 bucket bindings via globalThis.__vfRuntimeBindings.
 *
 * SSR/Worker safety:
 *   - No S3 SDK imports — zero bundle size impact.
 *   - All operations go through the native binding.
 *   - Falls back to public URL generation when binding is unavailable.
 */

import {
  r2,
  cacheGet,
  cacheSet,
  cacheClear,
} from './r2-native';

// ─── Environment Configuration ──────────────────────────────────────

const readR2EnvValue = (key: string): string | undefined => {
  if (typeof process === 'undefined') return undefined;
  const value = process.env[key];
  return value == null ? undefined : String(value);
};

const R2_BUCKET = readR2EnvValue('R2_BUCKET_NAME') || 'vf-novel-storage';
const R2_PUBLIC_BASE_URL =
  import.meta.env.VITE_R2_AUDIO_URL ||
  readR2EnvValue('R2_PUBLIC_BASE_URL') ||
  `https://pub-${R2_BUCKET}.r2.dev`;

const isDev = import.meta.env.DEV || readR2EnvValue('NODE_ENV') === 'development';

export const isR2Configured = Boolean(
  readR2EnvValue('R2_ACCOUNT_ID') && readR2EnvValue('R2_ACCESS_KEY_ID') && readR2EnvValue('R2_SECRET_ACCESS_KEY')
);

let hasLoggedMissingR2Configuration = false;

/** Resolve the legacy globalThis.__vfRuntimeBindings.r2Bucket (plain object shape). */
const resolveLegacyNativeR2Bucket = (): unknown => {
  const bindings = (globalThis as Record<string, unknown>).__vfRuntimeBindings;
  if (!bindings || typeof bindings !== 'object') return null;
  return (bindings as Record<string, unknown>).r2Bucket ?? null;
};

const hasNativeR2Bucket = (): boolean => Boolean(resolveLegacyNativeR2Bucket());

export const isR2StorageConfigured = (): boolean => Boolean(isR2Configured || hasNativeR2Bucket());

export const warnIfR2NotConfigured = (feature: string): boolean => {
  if (isR2Configured || hasNativeR2Bucket()) {
    return false;
  }
  if (!hasLoggedMissingR2Configuration) {
    const normalizedFeature = String(feature || 'This feature').trim() || 'This feature';
    const log = isDev ? console.warn : console.error;
    log(
      `${normalizedFeature} requires Cloudflare R2, but R2 is not configured. ` +
      'Check R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY.'
    );
    hasLoggedMissingR2Configuration = true;
  }
  return true;
};

export const R2_BUCKET_NAME = R2_BUCKET;
export const R2_PUBLIC_URL_BASE = R2_PUBLIC_BASE_URL.replace(/\/+$/, '');

// ─── Compatibility Client ───────────────────────────────────────────

/**
 * Minimal compatibility client that delegates to the native R2 binding via
 * the `r2.novel` wrapper (VF_NOVEL_STORAGE bucket).
 *
 * Accepts raw command objects with `{ Key }` for backward compatibility
 * with callers that previously passed S3 SDK command objects.
 */
export const r2Client = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  send: async (command: Record<string, unknown>): Promise<any> => {
    const key = String(command?.Key ?? command?.key ?? '');
    if (!key) throw new Error('R2 command requires a Key');

    // Determine operation from constructor name (if any) or default to GetObject
    const ctorName = (command as { constructor?: { name?: string } })?.constructor?.name;

    if (ctorName === 'HeadObjectCommand') {
      return (await r2.novel.head(key)) ?? null;
    }

    if (ctorName === 'PutObjectCommand') {
      const body = command.Body as Uint8Array | string | undefined;
      const contentType = command.ContentType as string | undefined;
      await r2.novel.put(key, body ?? new Uint8Array(0), {
        httpMetadata: contentType ? { contentType } : undefined,
      });
      return {};
    }

    // Default: GetObject / raw read
    const response = await r2.novel.get(key);
    if (!response) return { Body: null, ContentType: undefined };
    return {
      Body: response.body,
      ContentType: response.httpMetadata?.contentType ?? response.contentType ?? undefined,
    };
  },
};

// ─── Key Utilities ──────────────────────────────────────────────────

export const normalizeR2ObjectKey = (objectKey: string): string =>
  String(objectKey || '').trim().replace(/^\/+/, '');

export const getR2PublicObjectUrl = (objectKey: string): string => {
  const safeKey = normalizeR2ObjectKey(objectKey);
  return `${R2_PUBLIC_URL_BASE}/${safeKey}`;
};

// ─── Read / Write / Head / Signed URL ────────────────────────────────

/**
 * Check if an object exists in the novel storage bucket.
 * Returns true if the object exists, false otherwise.
 */
export const headR2Object = async (objectKey: string): Promise<boolean> => {
  const safeKey = normalizeR2ObjectKey(objectKey);
  if (!safeKey) return false;
  try {
    const result = await r2.novel.head(safeKey);
    return result !== null;
  } catch {
    return false;
  }
};

/**
 * Write an object to the novel storage bucket.
 */
export const writeR2Object = async (
  objectKey: string,
  body: Uint8Array | string,
  contentType: string,
  cacheControl: string = 'public, max-age=31536000, immutable',
): Promise<void> => {
  const safeKey = normalizeR2ObjectKey(objectKey);
  if (!safeKey) throw new Error('objectKey is required.');
  const normalizedBody = typeof body === 'string' ? new TextEncoder().encode(body) : body;
  await r2.novel.put(safeKey, normalizedBody, {
    httpMetadata: { contentType, cacheControl },
  });
};

/**
 * Read an object from the novel storage bucket.
 * Returns the body as Uint8Array and the content type, or null if not found.
 */
export const readR2Object = async (
  objectKey: string,
): Promise<{ body: Uint8Array; contentType: string } | null> => {
  const safeKey = normalizeR2ObjectKey(objectKey);
  if (!safeKey) return null;
  try {
    const response = await r2.novel.get(safeKey);
    if (!response) return null;
    const body = new Uint8Array(await response.arrayBuffer());
    return {
      body,
      contentType: response.httpMetadata?.contentType ?? response.contentType ?? 'application/octet-stream',
    };
  } catch {
    return null;
  }
};

/**
 * Generate a signed URL for temporary access to an object in the novel storage bucket.
 */
export const getR2SignedObjectUrl = async (
  objectKey: string,
  expiresInSeconds: number = 10_800,
): Promise<string> => {
  const safeKey = normalizeR2ObjectKey(objectKey);
  if (!safeKey) throw new Error('objectKey is required.');
  try {
    const url = await r2.novel.getSignedUrl(safeKey, Math.max(60, Math.floor(expiresInSeconds)));
    return String(url).trim();
  } catch {
    warnIfR2NotConfigured('Signed R2 URL generation');
    return getR2PublicObjectUrl(safeKey);
  }
};
