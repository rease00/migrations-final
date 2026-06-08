import {
  getR2SignedObjectUrl,
  headR2Object,
  isR2StorageConfigured,
  normalizeR2ObjectKey,
  readR2Object,
  writeR2Object,
} from '../../lib/r2.ts';

const memoryObjectStore = new Map<string, { body: Uint8Array; contentType: string }>();

const toUint8Array = (input: Uint8Array | string): Uint8Array => {
  if (typeof input === 'string') {
    return new TextEncoder().encode(input);
  }
  return input;
};

const decodeUtf8 = (input: Uint8Array): string => new TextDecoder('utf-8', { fatal: false }).decode(input);

export const headAudioNovelObject = async (objectKey: string): Promise<boolean> => {
  const safeKey = normalizeR2ObjectKey(objectKey);
  if (!safeKey) return false;
  if (!isR2StorageConfigured()) {
    return memoryObjectStore.has(safeKey);
  }
  return headR2Object(safeKey);
};

export const writeAudioNovelObject = async (
  objectKey: string,
  body: Uint8Array | string,
  contentType: string,
): Promise<void> => {
  const safeKey = normalizeR2ObjectKey(objectKey);
  const normalizedBody = toUint8Array(body);
  if (!safeKey) {
    throw new Error('objectKey is required.');
  }

  if (!isR2StorageConfigured()) {
    memoryObjectStore.set(safeKey, { body: normalizedBody, contentType });
    return;
  }

  await writeR2Object(safeKey, normalizedBody, contentType);
};

export const readAudioNovelObject = async (
  objectKey: string,
): Promise<{ body: Uint8Array; contentType: string } | null> => {
  const safeKey = normalizeR2ObjectKey(objectKey);
  if (!safeKey) return null;

  if (!isR2StorageConfigured()) {
    return memoryObjectStore.get(safeKey) || null;
  }

  return readR2Object(safeKey);
};

export const decodeAudioNovelObjectText = (body: Uint8Array): string => decodeUtf8(body);

export const getAudioNovelSignedUrl = async (objectKey: string, expiresInSeconds: number = 10_800): Promise<string> => {
  return getR2SignedObjectUrl(objectKey, expiresInSeconds);
};
