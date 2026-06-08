/**
 * R2 Audio Cache Service
 *
 * Caches TTS audio in Cloudflare R2 to avoid re-generating identical audio.
 * Cached playback costs 50% VF compared to fresh generation.
 *
 * Key format: audio/{bookId}/{chapterId}/{settingsHash}.wav
 * settingsHash = SHA-256(text + voice + speed + engine)
 */

import { r2Client, R2_BUCKET_NAME } from '../lib/r2';
import {
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
} from '@aws-sdk/client-s3';
import { concatUint8Arrays, encodeBase64, encodeUtf8 } from '../server/bytes';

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
    await r2Client.send(
      new HeadObjectCommand({
        Bucket: R2_BUCKET_NAME,
        Key: r2Key,
      })
    );
    return true;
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
    const response = await r2Client.send(
      new GetObjectCommand({
        Bucket: R2_BUCKET_NAME,
        Key: r2Key,
      })
    );

    if (!response.Body) return null;

    const chunks: Uint8Array[] = [];
    const stream = response.Body as AsyncIterable<Uint8Array>;
    for await (const chunk of stream) {
      chunks.push(chunk);
    }

    return {
      audioContent: concatUint8Arrays(chunks),
      contentType: response.ContentType || 'audio/wav',
      cached: true,
    };
  } catch {
    return null;
  }
}

/**
 * Store generated audio in R2 for future reuse.
 */
export async function cacheAudio(
  key: AudioCacheKey,
  audioContent: Uint8Array,
  contentType: string = 'audio/wav'
): Promise<void> {
  try {
    const r2Key = await buildR2Key(key);
    await r2Client.send(
      new PutObjectCommand({
        Bucket: R2_BUCKET_NAME,
        Key: r2Key,
        Body: audioContent,
        ContentType: contentType,
        Metadata: {
          bookId: key.bookId,
          chapterId: key.chapterId,
          voice: key.voice,
          speed: String(key.speed),
          engine: key.engine,
          cachedAt: new Date().toISOString(),
        },
      })
    );
  } catch (err) {
    // Non-fatal — log and continue; the audio was already synthesized
    console.error('[r2AudioCache] Failed to cache audio:', err);
  }
}

// Re-export so consumers that still expect a base64 string can keep working
// after the migration from `Buffer` to `Uint8Array`.
export const audioContentToBase64 = encodeBase64;
