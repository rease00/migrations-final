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

// ─── Key Utilities ──────────────────────────────────────────────────

export const normalizeR2ObjectKey = (objectKey: string): string =>
  String(objectKey || '').trim().replace(/^\/+/, '');

export const getR2PublicObjectUrl = (objectKey: string): string => {
  const safeKey = normalizeR2ObjectKey(objectKey);
  return `${R2_PUBLIC_URL_BASE}/${safeKey}`;
};

/**
 * Write binary data directly to the AUDIO_BUCKET via native R2 binding.
 * Used by voice clone and TTS workflows that need raw ArrayBuffer storage.
 * The underlying R2BucketWrapper handles retry on transient failures.
 */
export async function writeR2Object(
  key: string,
  data: ArrayBuffer,
  contentType: string = 'audio/wav',
): Promise<void> {
  try {
    const normalizedKey = normalizeR2ObjectKey(key);
    await r2.audio.put(normalizedKey, data, {
      httpMetadata: { contentType },
    });
  } catch (err) {
    console.error(`[r2] writeR2Object failed for key="${key}":`, err);
    throw err;
  }
}

/**
 * Generate a pre-signed download URL for an R2 object.
 * Default expiry: 7 days (604800 seconds).
 * The underlying R2BucketWrapper handles retry on transient failures.
 */
export async function getR2SignedObjectUrl(
  key: string,
  expiresInSeconds: number = 604800,
): Promise<string> {
  try {
    const normalizedKey = normalizeR2ObjectKey(key);
    return r2.audio.getSignedUrl(normalizedKey, expiresInSeconds);
  } catch (err) {
    console.error(`[r2] getR2SignedObjectUrl failed for key="${key}":`, err);
    throw err;
  }
}


