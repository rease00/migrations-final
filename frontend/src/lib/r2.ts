// NOTE: This file is legacy - new code should use the Cloudflare R2 binding
// (c.env.AUDIO_BUCKET) from the Hono worker instead of the S3 SDK.
//
// SSR/Worker safety:
//   - The S3 SDK is loaded lazily so the module can be imported in a CF Worker
//     without crashing the isolate at module-evaluation time.
//   - The S3Client is instantiated lazily on first `send()` call.
//   - `r2Client` exposes a `.send()` method that is fully API-compatible with
//     `AWS.S3Client.prototype.send` so existing callers (services, server
//     adapters) work unchanged.
//   - When the SDK is unavailable (e.g. CF Worker at the edge), `r2Client.send`
//     rejects with a clear error. Callers that need server-side R2 access MUST
//     use the native `c.env.AUDIO_BUCKET` binding via `globalThis.__vfRuntimeBindings`.
//
// V8 / Cloudflare Workers compatibility:
//   - All binary buffers are typed as `Uint8Array`. The module compiles in a
//     V8 isolate without the `nodejs_compat` flag.
//   - Base64 encoding/decoding uses `btoa`/`atob` and `TextEncoder`/`TextDecoder`.

type S3Module = typeof import('@aws-sdk/client-s3');
type S3PresignerModule = typeof import('@aws-sdk/s3-request-presigner');
type S3ClientInstance = InstanceType<S3Module['S3Client']>;
type S3Command = InstanceType<S3Module['HeadObjectCommand']> | InstanceType<S3Module['PutObjectCommand']> | InstanceType<S3Module['GetObjectCommand']>;

let s3ModulePromise: Promise<S3Module | null> | null = null;
let s3PresignerPromise: Promise<S3PresignerModule | null> | null = null;
let r2ClientInitPromise: Promise<S3ClientInstance | null> | null = null;

const getS3Module = (): Promise<S3Module | null> => {
  if (!s3ModulePromise) {
    s3ModulePromise = import('@aws-sdk/client-s3')
      .then((m) => m as S3Module)
      .catch(() => null);
  }
  return s3ModulePromise;
};

const getS3PresignerModule = (): Promise<S3PresignerModule | null> => {
  if (!s3PresignerPromise) {
    s3PresignerPromise = import('@aws-sdk/s3-request-presigner')
      .then((m) => m as S3PresignerModule)
      .catch(() => null);
  }
  return s3PresignerPromise;
};

const getR2S3Client = (): Promise<S3ClientInstance | null> => {
  if (!r2ClientInitPromise) {
    r2ClientInitPromise = (async () => {
      const s3 = await getS3Module();
      if (!s3) return null;
      const accountId = readR2EnvValue('R2_ACCOUNT_ID') || 'mock-id';
      const accessKeyId = readR2EnvValue('R2_ACCESS_KEY_ID') || 'mock-key';
      const secretAccessKey = readR2EnvValue('R2_SECRET_ACCESS_KEY') || 'mock-secret';
      return new s3.S3Client({
        region: 'auto',
        endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId,
          secretAccessKey,
        },
      });
    })();
  }
  return r2ClientInitPromise;
};

type NativeR2Object = {
  body?: unknown;
  contentType?: string;
  httpMetadata?: {
    contentType?: string;
    cacheControl?: string;
  } | undefined;
};

type NativeR2Bucket = {
  head: (key: string) => Promise<unknown> | unknown;
  get: (key: string) => Promise<NativeR2Object | null> | NativeR2Object | null;
  put: (
    key: string,
    body: Uint8Array | ArrayBuffer | ArrayBufferView | string,
    options?: {
      httpMetadata?: {
        contentType?: string;
        cacheControl?: string;
      };
      customMetadata?: Record<string, string>;
    },
  ) => Promise<unknown> | unknown;
  createSignedUrl?: (
    key: string,
    options?: { expirationInSeconds?: number; httpMethod?: string },
  ) => Promise<string> | string;
};

type RuntimeBindings = {
  r2Bucket?: NativeR2Bucket | null;
};

// Cloudflare R2 configuration. Resolved lazily so the module can be imported
// during SSR (no `process.env` access at module-evaluation time) and so test
// harnesses can override the env before the first call.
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

const getRuntimeBindings = (): RuntimeBindings | null => {
  const bindings = (globalThis as Record<string, unknown>).__vfRuntimeBindings;
  if (!bindings || typeof bindings !== 'object') {
    return null;
  }

  return bindings as RuntimeBindings;
};

const resolveNativeR2Bucket = (): NativeR2Bucket | null => {
  const bucket = getRuntimeBindings()?.r2Bucket;
  if (!bucket || typeof bucket !== 'object') {
    return null;
  }

  if (
    typeof bucket.head !== 'function'
    || typeof bucket.get !== 'function'
    || typeof bucket.put !== 'function'
  ) {
    return null;
  }

  return bucket;
};

const hasNativeR2Bucket = (): boolean => Boolean(resolveNativeR2Bucket());

export const isR2StorageConfigured = (): boolean => Boolean(isR2Configured || resolveNativeR2Bucket());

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

/**
 * Lazy, SSR-safe S3-compatible client. The actual AWS SDK is only loaded
 * when a `.send()` call is made. In Cloudflare Workers, prefer the native
 * R2 binding exposed via `globalThis.__vfRuntimeBindings.r2Bucket`.
 */
export const r2Client = {
  // The S3 SDK's per-command response types are too granular to express here
  // without dragging the full AWS SDK type graph into the client bundle, so
  // we intentionally widen to `any` at the proxy boundary. Callers that need
  // precise typing should use the underlying `getR2S3Client()` helper.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  send: async (command: S3Command): Promise<any> => {
    const client = await getR2S3Client();
    if (!client) {
      throw new Error(
        'S3 SDK is not available; R2 native binding must be used via globalThis.__vfRuntimeBindings.r2Bucket.'
      );
    }
    return client.send(command as never);
  },
};

export const normalizeR2ObjectKey = (objectKey: string): string => (
  String(objectKey || '').trim().replace(/^\/+/, '')
);

const toUint8Array = (input: Uint8Array | ArrayBuffer | ArrayBufferView | string): Uint8Array => {
  if (typeof input === 'string') {
    return new TextEncoder().encode(input);
  }
  if (input instanceof Uint8Array) {
    return input;
  }
  if (input instanceof ArrayBuffer) {
    return new Uint8Array(input);
  }
  if (ArrayBuffer.isView(input)) {
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }
  return new Uint8Array(0);
};

// Concatenate a list of Uint8Array chunks into a single buffer.
const concatUint8Arrays = (chunks: Uint8Array[]): Uint8Array => {
  let totalLength = 0;
  for (const chunk of chunks) {
    if (chunk) totalLength += chunk.byteLength;
  }
  const merged = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    if (!chunk) continue;
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
};

// Read an arbitrary response body into a Uint8Array. Replaces the legacy
// `Buffer`-based reader with a V8-isolate-friendly implementation.
const readBodyToUint8Array = async (body: unknown): Promise<Uint8Array | null> => {
  if (!body) return null;

  if (body instanceof Uint8Array) {
    // Defensive copy so callers can mutate the result without aliasing.
    return new Uint8Array(body.buffer, body.byteOffset, body.byteLength);
  }

  if (typeof body === 'string') {
    return new TextEncoder().encode(body);
  }

  if (body instanceof ArrayBuffer) {
    return new Uint8Array(body);
  }

  if (ArrayBuffer.isView(body)) {
    return new Uint8Array(body.buffer, body.byteOffset, body.byteLength);
  }

  if (typeof (body as { arrayBuffer?: () => Promise<ArrayBuffer> }).arrayBuffer === 'function') {
    const buffer = await (body as { arrayBuffer: () => Promise<ArrayBuffer> }).arrayBuffer();
    return new Uint8Array(buffer);
  }

  if (typeof (body as { getReader?: () => ReadableStreamDefaultReader<Uint8Array> }).getReader === 'function') {
    const reader = (body as ReadableStream<Uint8Array>).getReader();
    const chunks: Uint8Array[] = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
      }
    }
    return concatUint8Arrays(chunks);
  }

  if (typeof (body as AsyncIterable<Uint8Array>)[Symbol.asyncIterator] === 'function') {
    const chunks: Uint8Array[] = [];
    for await (const chunk of body as AsyncIterable<Uint8Array>) {
      if (chunk) {
        chunks.push(chunk);
      }
    }
    return concatUint8Arrays(chunks);
  }

  return null;
};

export const getR2PublicObjectUrl = (objectKey: string): string => {
  const safeKey = normalizeR2ObjectKey(objectKey);
  return `${R2_PUBLIC_URL_BASE}/${safeKey}`;
};

const headR2ObjectViaS3 = async (safeKey: string): Promise<boolean> => {
  if (!isR2Configured) return false;

  const s3 = await getS3Module();
  if (!s3) return false;

  try {
    const client = await getR2S3Client();
    if (!client) return false;
    await client.send(new s3.HeadObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: safeKey,
    }));
    return true;
  } catch {
    return false;
  }
};

export const headR2Object = async (objectKey: string): Promise<boolean> => {
  const safeKey = normalizeR2ObjectKey(objectKey);
  if (!safeKey) return false;

  const nativeBucket = resolveNativeR2Bucket();
  if (nativeBucket) {
    try {
      const exists = Boolean(await nativeBucket.head(safeKey));
      if (exists) {
        return true;
      }
    } catch {
      if (isR2Configured) {
        return headR2ObjectViaS3(safeKey);
      }
      return false;
    }
  }

  return headR2ObjectViaS3(safeKey);
};

const writeR2ObjectViaS3 = async (
  safeKey: string,
  normalizedBody: Uint8Array,
  contentType: string,
  cacheControl: string,
): Promise<void> => {
  if (!isR2Configured) {
    throw new Error('Cloudflare R2 is not configured.');
  }

  const s3 = await getS3Module();
  if (!s3) {
    throw new Error('S3 SDK is not available in this environment.');
  }
  const client = await getR2S3Client();
  if (!client) {
    throw new Error('S3 SDK is not available in this environment.');
  }

  await client.send(new s3.PutObjectCommand({
    Bucket: R2_BUCKET_NAME,
    Key: safeKey,
    Body: normalizedBody,
    ContentType: contentType,
    CacheControl: cacheControl,
  }));
};

export const writeR2Object = async (
  objectKey: string,
  body: Uint8Array | string,
  contentType: string,
  cacheControl: string = 'public, max-age=31536000, immutable',
): Promise<void> => {
  const safeKey = normalizeR2ObjectKey(objectKey);
  const normalizedBody = typeof body === 'string'
    ? new TextEncoder().encode(body)
    : body;
  if (!safeKey) {
    throw new Error('objectKey is required.');
  }

  const nativeBucket = resolveNativeR2Bucket();
  if (nativeBucket) {
    try {
      await nativeBucket.put(safeKey, normalizedBody, {
        httpMetadata: {
          contentType,
          cacheControl,
        },
      });
      return;
    } catch {
      if (!isR2Configured) {
        throw new Error('Cloudflare R2 is not configured.');
      }
      await writeR2ObjectViaS3(safeKey, normalizedBody, contentType, cacheControl);
      return;
    }
  }

  await writeR2ObjectViaS3(safeKey, normalizedBody, contentType, cacheControl);
};

const readR2ObjectViaS3 = async (
  safeKey: string,
): Promise<{ body: Uint8Array; contentType: string } | null> => {
  if (!isR2Configured) return null;

  const s3 = await getS3Module();
  if (!s3) return null;
  const client = await getR2S3Client();
  if (!client) return null;

  try {
    const response = await client.send(new s3.GetObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: safeKey,
    }));
    if (!response.Body) return null;
    const body = await readBodyToUint8Array(response.Body);
    if (!body) return null;
    return {
      body,
      contentType: response.ContentType || 'application/octet-stream',
    };
  } catch {
    return null;
  }
};

export const readR2Object = async (
  objectKey: string,
): Promise<{ body: Uint8Array; contentType: string } | null> => {
  const safeKey = normalizeR2ObjectKey(objectKey);
  if (!safeKey) return null;

  const nativeBucket = resolveNativeR2Bucket();
  if (nativeBucket) {
    try {
      const response = await nativeBucket.get(safeKey);
      if (!response) {
        return readR2ObjectViaS3(safeKey);
      }
      const body = await readBodyToUint8Array(response.body ?? response);
      if (!body) {
        return readR2ObjectViaS3(safeKey);
      }
      return {
        body,
        contentType: response.httpMetadata?.contentType || response.contentType || 'application/octet-stream',
      };
    } catch {
      return readR2ObjectViaS3(safeKey);
    }
  }

  return readR2ObjectViaS3(safeKey);
};

export const getR2SignedObjectUrl = async (
  objectKey: string,
  expiresInSeconds: number = 10_800,
): Promise<string> => {
  const safeKey = normalizeR2ObjectKey(objectKey);
  if (!safeKey) {
    throw new Error('objectKey is required.');
  }

  const nativeBucket = resolveNativeR2Bucket();
  if (nativeBucket && typeof nativeBucket.createSignedUrl === 'function') {
    try {
      const url = await nativeBucket.createSignedUrl(safeKey, {
        expirationInSeconds: Math.max(60, Math.floor(expiresInSeconds)),
        httpMethod: 'GET',
      });
      return String(url).trim();
    } catch {
      // Fall through to S3-compatible signing
    }
  }

  if (!isR2Configured) {
    warnIfR2NotConfigured('Signed R2 URL generation');
    return getR2PublicObjectUrl(safeKey);
  }

  const s3 = await getS3Module();
  const presigner = await getS3PresignerModule();
  const client = await getR2S3Client();
  if (!s3 || !presigner || !client) {
    warnIfR2NotConfigured('Signed R2 URL generation');
    return getR2PublicObjectUrl(safeKey);
  }

  return presigner.getSignedUrl(
    client as never,
    new s3.GetObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: safeKey,
    }),
    { expiresIn: Math.max(60, Math.floor(expiresInSeconds)) },
  );
};
