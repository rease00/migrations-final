// V8-isolate–safe binary helpers.
//
// All helpers return / accept `Uint8Array` so the same code runs on:
//   • Cloudflare Workers (V8 isolate) without `nodejs_compat`
//   • Node.js 22+ dev runtime
//
// We never import `node:buffer` directly.

// Concatenate a list of Uint8Array chunks into a single buffer.
export const concatUint8Arrays = (chunks: Uint8Array[]): Uint8Array => {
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

// UTF-8 encode a string into a fresh Uint8Array.
export const encodeUtf8 = (value: string): Uint8Array => new TextEncoder().encode(value);

// Decode a Uint8Array as UTF-8.
export const decodeUtf8 = (value: Uint8Array): string =>
  new TextDecoder('utf-8', { fatal: false }).decode(value);

// Decode a base64 string into a Uint8Array.
export const decodeBase64 = (value: string): Uint8Array => {
  const raw = String(value || '').trim();
  if (!raw) return new Uint8Array(0);
  // `atob` is provided by the V8 isolate (and modern Node). For the
  // URL-safe base64 alphabet, swap `-_` to `+/` before decoding.
  const normalized = raw.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

// Encode a Uint8Array into a base64 string.
export const encodeBase64 = (value: Uint8Array): string => {
  if (value.byteLength === 0) return '';
  // Chunked to avoid call-stack limits on very large buffers.
  const CHUNK = 0x8000;
  let binary = '';
  for (let i = 0; i < value.byteLength; i += CHUNK) {
    const slice = value.subarray(i, Math.min(i + CHUNK, value.byteLength));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
};

// Allocate a zero-filled Uint8Array of the requested length.
export const allocUint8 = (length: number): Uint8Array => new Uint8Array(Math.max(0, length));

// Coerce an arbitrary binary value (Buffer, Uint8Array, ArrayBuffer,
// ArrayBufferView, string) into a Uint8Array.
export const toUint8Array = (input: unknown): Uint8Array => {
  if (input == null) return new Uint8Array(0);
  if (input instanceof Uint8Array) {
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }
  if (input instanceof ArrayBuffer) {
    return new Uint8Array(input);
  }
  if (ArrayBuffer.isView(input as ArrayBufferView)) {
    const view = input as ArrayBufferView;
    return new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
  }
  if (typeof input === 'string') {
    return encodeUtf8(input);
  }
  if (Array.isArray(input)) {
    return Uint8Array.from(input as number[]);
  }
  return new Uint8Array(0);
};

// Read a stream / async-iterable of Uint8Array chunks into a single buffer.
export const readStreamToUint8Array = async (stream: AsyncIterable<Uint8Array> | ReadableStream<Uint8Array>): Promise<Uint8Array> => {
  if (!stream) return new Uint8Array(0);

  if (typeof (stream as ReadableStream<Uint8Array>).getReader === 'function') {
    const reader = (stream as ReadableStream<Uint8Array>).getReader();
    const chunks: Uint8Array[] = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) chunks.push(value);
    }
    return concatUint8Arrays(chunks);
  }

  const chunks: Uint8Array[] = [];
  for await (const chunk of stream as AsyncIterable<Uint8Array>) {
    if (chunk) chunks.push(chunk);
  }
  return concatUint8Arrays(chunks);
};
