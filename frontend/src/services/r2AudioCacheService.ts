/**
 * R2 Audio Cache Service
 *
 * Caches TTS audio in Cloudflare R2 to avoid re-generating identical audio.
 * Cached playback costs 50% VF compared to fresh generation.
 *
 * ── Dual Cache Architecture ──────────────────────────────────────────
 *   Server-side (this file):  Cloudflare R2 — persistent, shared across users
 *   Client-side (IndexedDB):  Browser IndexedDB — offline-capable, instant replay
 *
 * See @/shared/audio/indexedDbCache.ts for the client-side cache.
 * The client checks IndexedDB first, falls back to the server API (which
 * uses this R2 cache internally), then stores the result in IndexedDB.
 *
 * ── Key Format ────────────────────────────────────────────────────────
 *   audio/{bookId}/{chapterId}/{settingsHash}.wav
 *   settingsHash = SHA-256(text + voice + speed + engine)
 *
 * Cache is content-addressable: the key is derived entirely from the input
 * parameters, so any change to text/voice/speed/engine produces a different
 * key — automatic invalidation by cache miss.
 *
 * Each cached entry includes customMetadata with:
 *   - expiresAt: ISO timestamp for TTL-based lifecycle cleanup
 *   - contentType: audio format hint
 *   - All input params for debugging/audit
 *
 * Default cache TTL: 7 days for audio, configurable via AUDIO_CACHE_TTL_DAYS env var.
 *
 * Uses native R2 bucket bindings (AUDIO_BUCKET) via the r2-native wrapper.
 */

import { r2, withLifecycle, DEFAULT_AUDIO_CACHE_TTL_MS } from '../lib/r2-native';
import { concatUint8Arrays, encodeBase64, encodeUtf8 } from '../server/bytes';

// ─── Cache TTL Configuration ────────────────────────────────────────

/** Audio cache TTL in ms (default: 7 days). */
function getAudioCacheTtlMs(): number {
  if (typeof process === 'undefined') return DEFAULT_AUDIO_CACHE_TTL_MS;
  const days = Number(process.env.AUDIO_CACHE_TTL_DAYS || 7);
  return days * 24 * 60 * 60 * 1000;
}

export interface AudioCacheKey {
  bookId: string;
  chapterId: string;
  text: string;
  voice: string;
  speed: number;
  engine: string;
}

export interface CachedAudio {
  audioContent: Uint8Array;
  contentType: string;
  cached: true;
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encodeUtf8(input));
  return toHex(new Uint8Array(digest));
}

function toHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    out += (bytes[i] ?? 0).toString(16).padStart(2, '0');
  }
  return out;
}

async function buildSettingsHash(key: AudioCacheKey): Promise<string> {
  const payload = [key.text, key.voice, String(key.speed), key.engine].join('|');
  return sha256Hex(payload);
}

async function buildR2Key(key: AudioCacheKey): Promise<string> {
  const hash = await buildSettingsHash(key);
  const safeBookId = key.bookId.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeChapterId = key.chapterId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `audio/${safeBookId}/${safeChapterId}/${hash}.wav`;
}

/**
 * Check if cached audio exists in R2.
 */
export async function hasCachedAudio(key: AudioCacheKey): Promise<boolean> {
  try {
    const r2Key = await buildR2Key(key);
    const result = await r2.audio.head(r2Key);
    return result !== null;
  } catch {
    return false;
  }
}

/**
 * Retrieve cached audio from R2.
 * Returns null if not found.
 */
export async function getCachedAudio(key: AudioCacheKey): Promise<CachedAudio | null> {
  try {
    const r2Key = await buildR2Key(key);
    const response = await r2.audio.get(r2Key);
    if (!response) return null;

    // Read the body stream into a consolidated Uint8Array
    const chunks: Uint8Array[] = [];
    // R2Object.body is a ReadableStream<Uint8Array> which is async iterable
    const stream = response.body as unknown as AsyncIterable<Uint8Array>;
    for await (const chunk of stream) {
      chunks.push(chunk);
    }

    return {
      audioContent: concatUint8Arrays(chunks),
      contentType: response.httpMetadata?.contentType || 'audio/wav',
      cached: true,
    };
  } catch {
    return null;
  }
}

/**
 * Store generated audio in R2 for future reuse.
 * Each entry includes an expiresAt timestamp and content-type-appropriate TTL.
 */
export async function cacheAudio(
  key: AudioCacheKey,
  audioContent: Uint8Array,
  contentType: string = 'audio/wav'
): Promise<void> {
  try {
    const r2Key = await buildR2Key(key);
    const ttlMs = getAudioCacheTtlMs();
    await r2.audio.put(r2Key, audioContent, {
      httpMetadata: { contentType },
      customMetadata: withLifecycle({
        bookId: key.bookId,
        chapterId: key.chapterId,
        voice: key.voice,
        speed: String(key.speed),
        engine: key.engine,
        cachedAt: new Date().toISOString(),
      }, ttlMs),
    });
  } catch (err) {
    // Non-fatal — log and continue; the audio was already synthesized
    console.error('[r2AudioCache] Failed to cache audio:', err);
  }
}

/**
 * Invalidate cached audio for a specific book/chapter.
 * This forces re-generation on the next request by deleting all cached
 * entries under the book/chapter prefix.
 *
 * @param bookId    The book ID
 * @param chapterId The chapter ID (optional — omit to invalidate entire book)
 */
export async function invalidateAudioCache(
  bookId: string,
  chapterId?: string,
): Promise<void> {
  try {
    const safeBookId = bookId.replace(/[^a-zA-Z0-9_-]/g, '');
    const prefix = chapterId
      ? `audio/${safeBookId}/${chapterId.replace(/[^a-zA-Z0-9_-]/g, '')}/`
      : `audio/${safeBookId}/`;

    // List all matching entries
    const listed = await r2.audio.list(prefix);
    if (listed.objects.length === 0) return;

    // Delete all found entries in parallel
    await Promise.all(listed.objects.map((obj: any) => r2.audio.delete(obj.key)));
    console.log(`[r2AudioCache] Invalidated ${listed.objects.length} entries under "${prefix}"`);
  } catch (err) {
    console.error('[r2AudioCache] Failed to invalidate cache:', err);
  }
}

// Re-export so consumers that still expect a base64 string can keep working
// after the migration from `Buffer` to `Uint8Array`.
export const audioContentToBase64 = encodeBase64;

// ─── Signed URL Support ─────────────────────────────────────────────

/**
 * Generate a pre-signed R2 URL for direct client-side audio streaming.
 *
 * Signed URLs allow the browser to fetch audio directly from Cloudflare R2
 * without proxying through the Worker, reducing Worker CPU usage to zero
 * for cache hits. The URL is temporary (default 7-day expiry).
 *
 * @param key      Audio cache key (same as used in getCachedAudio)
 * @param ttlSecs  Signed URL TTL in seconds (default 604800 = 7 days)
 * @returns        Pre-signed HTTPS URL to the R2 object, or null on failure
 */
export async function getSignedAudioUrl(
  key: AudioCacheKey,
  ttlSecs: number = 604800,
): Promise<string | null> {
  try {
    const r2Key = await buildR2Key(key);
    const signedUrl = await r2.audio.getSignedUrl(r2Key, ttlSecs);
    return signedUrl || null;
  } catch (err) {
    console.error('[r2AudioCache] Failed to generate signed URL:', err);
    return null;
  }
}

/**
 * Get signed URL directly from an R2 cache key string (pre-built key).
 * Skips the AudioCacheKey → R2 key transformation.
 *
 * @param r2Key    The full R2 object key (e.g. "audio/book1/ch1/<hash>.wav")
 * @param ttlSecs  Signed URL TTL in seconds (default 604800 = 7 days)
 */
export async function getSignedUrlFromR2Key(
  r2Key: string,
  ttlSecs: number = 604800,
): Promise<string | null> {
  try {
    const safeKey = String(r2Key || '').trim();
    if (!safeKey) return null;
    return await r2.audio.getSignedUrl(safeKey, ttlSecs) || null;
  } catch {
    return null;
  }
}
