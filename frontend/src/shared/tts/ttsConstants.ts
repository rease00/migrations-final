/**
 * TTS Constants � Single source of truth for TTS pipeline configuration.
 *
 * All TTS-related constants live here. Import from this file everywhere.
 *
 * Key design decisions:
 *   - All engines use 4K uniform chunk size (simpler, consistent quality)
 *   - 4 parallel Vertex AI calls for 2� faster generation
 *   - Variable silence gap 120-500ms by trailing punctuation
 *   - 25 max chunks per job
 *   - Clean WAV stored in R2 � no DSP at generation time
 */

// -- Generation Constants ------------------------------------------

/** Max chars per chunk sent to Vertex AI. Uniform across all engines. */
export const MAX_CHARS_PER_CHUNK = 4_000;

/** Max parallel chunks to send to Vertex AI simultaneously. */
export const MAX_PARALLEL_CHUNKS = 4;

/** Max chunks per single generation job. */
export const MAX_CHUNKS_PER_JOB = 25;

/** Max text length allowed in a single direct TTS request. */
export const MAX_TEXT_LENGTH_DIRECT_TTS = 35_000;

// -- Silence Gap (stitch) ----------------------------------------

/**
 * Silence gap in MS inserted between stitched chunks, by trailing punctuation.
 */
export const SILENCE_GAP_MS: Record<string, number> = {
  '.': 500,
  '!': 450,
  '?': 450,
  ',': 250,
  ';': 275,
  ':': 300,
  '�': 300,
  '...': 500,
  '\n': 350,
  '\n\n': 500,
  default: 200,
};

/** Get silence gap based on trailing punctuation. */
export function resolveSilenceGap(text: string): number {
  const trimmed = text.trimEnd();
  const lastChars = trimmed.slice(-3);
  if (lastChars === '...') return SILENCE_GAP_MS['...']!;
  if (trimmed.endsWith('\n\n')) return SILENCE_GAP_MS['\n\n']!;
  if (trimmed.endsWith('\n')) return SILENCE_GAP_MS['\n']!;
  const lastChar = trimmed.slice(-1);
  return (SILENCE_GAP_MS[lastChar] ?? SILENCE_GAP_MS.default)!;
}

// -- Engine Chunk Profiles ---------------------------------------

/** All engines use 4K uniform chunk size. */
export const ENGINE_CHUNK_PROFILES = {
  VECTOR: { hardCharCap: MAX_CHARS_PER_CHUNK, targetCharCap: 3500, maxWordsPerChunk: 600 },
  PRIME: { hardCharCap: MAX_CHARS_PER_CHUNK, targetCharCap: 3500, maxWordsPerChunk: 600 },
  NOVA: { hardCharCap: MAX_CHARS_PER_CHUNK, targetCharCap: 3500, maxWordsPerChunk: 600 },
} as const;

// -- Session / Cache Constants ------------------------------------

/** TTS job cache TTL. */
export const TTS_JOB_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Session TTL for better-auth. */
export const SESSION_TTL_DAYS = 7;

/** Refresh token TTL. */
export const REFRESH_TTL_HOURS = 12;

// -- Audio / Storage Constants ------------------------------------

/** R2 audio storage TTL. */
export const AUDIO_STORAGE_TTL_DAYS = 7;

/** R2 audio key prefix. */
export const R2_AUDIO_PREFIX = 'v1/tts';

/** Clean WAV stored in R2 — no DSP at generation time. */
export const R2_AUDIO_STORAGE_MODE = 'clean_wav';

// ── Multi-Speaker Dialog Batching ──────────────────────────────────────

/** Headroom below MAX_CHARS_PER_CHUNK for smart splitting (500 chars). */
export const SPLITTING_HEADROOM_CHARS = 500;

/** Effective target for chunk splitting: 4000 - 500 = 3500 chars. */
export const EFFECTIVE_CHUNK_TARGET_CHARS = MAX_CHARS_PER_CHUNK - SPLITTING_HEADROOM_CHARS;

/**
 * Merge adjacent same-speaker segments where combined text fits in one chunk.
 * SFX segments are never merged. This reduces API calls and produces more
 * natural speech by avoiding mid-dialog breaks.
 *
 * @param segments  Parsed studio dialogue segments
 * @param maxChars  Maximum combined char count before splitting (default: EFFECTIVE_CHUNK_TARGET_CHARS)
 * @returns         Merged segments array
 */
export function mergeAdjacentSameSpeaker<T extends { speaker?: string; text: string; isSfx?: boolean }>(
  segments: T[],
  maxChars: number = EFFECTIVE_CHUNK_TARGET_CHARS,
): T[] {
  if (segments.length <= 1) return segments;

  const merged: T[] = [];
  let pending = segments[0]!;

  for (let i = 1; i < segments.length; i++) {
    const next = segments[i]!;
    const sameSpeaker = !pending.isSfx && !next.isSfx
      && (pending.speaker || 'Narrator') === (next.speaker || 'Narrator');
    const combinedLen = pending.text.length + 1 + next.text.length; // +1 for newline separator

    if (sameSpeaker && combinedLen <= maxChars) {
      // Merge: concatenate with newline separator to preserve natural pause
      pending = {
        ...pending,
        text: `${pending.text}\n${next.text}`,
      } as T;
    } else {
      merged.push(pending);
      pending = next;
    }
  }
  merged.push(pending);

  return merged;
}