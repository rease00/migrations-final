/**
 * Shared helper utilities for the gateway API modules.
 * Extracted from the monolithic gatewayClient.ts.
 */

export const createAbortError = (): Error => {
  const error = new Error('Operation aborted');
  error.name = 'AbortError';
  return error;
};

export const withBaseUrl = (baseUrl?: string): { baseUrl?: string } => (baseUrl ? { baseUrl } : {});

export const hashText = (value: string): string => {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
};

export const getPersistentStorage = (): Storage | null => {
  try {
    return typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null;
  } catch {
    return null;
  }
};

export const createClientRequestId = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `vf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
};

export const decodeBase64ToArrayBuffer = (value: string): ArrayBuffer => {
  const safe = String(value || '').trim();
  if (!safe) return new ArrayBuffer(0);
  const binary = atob(safe);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes.buffer;
};

/** Idempotency key header used across session, jobs, and engine APIs. */
export const IDEMPOTENCY_HEADER = 'Idempotency-Key';

/** Client-side request deduplication header used by createTtsJob. */
export const CLIENT_DEDUPE_HEADER = 'X-VF-Client-Request-Dedupe';
