/**
 * Long text TTS service.
 *
 * Re-exports all pure chunking logic from the shared textChunker module.
 * Keeps only browser-dependent functions (sleepMs, mergeChunkBuffersWithCrossfade)
 * that depend on AudioContext / window APIs.
 */

import type { ActiveTtsEngineKey } from '@/types';

export type PrimaryTtsEngine = ActiveTtsEngineKey;

export type {
  ChunkingProfile,
  LongTextChunk,
  LongTextPreflightResult,
  LiveChunkRequestProfile,
} from '@/shared/audio/textChunker';

export {
  // Constants
  MAX_WORDS_PER_REQUEST,
  MAX_WORDS_PER_WINDOW,
  RETRY_ATTEMPTS_PER_CHUNK,
  RETRY_BACKOFF_MS,
  // Core utilities
  normalizeForSegmentation,
  countWords,
  preflightWordLimit,
  isPrimaryTtsEngine,
  getChunkProfile,
  // Chunking
  buildLongTextChunks,
  buildSentenceAlignedWordWindows,
  buildSentenceAlignedCharWindows,
  resolveLiveChunkRequest,
  // New convenience functions
  splitTextAtSentences,
  estimateChunkCount,
  getOptimalChunkSize,
} from '@/shared/audio/textChunker';

export interface ChunkSynthesisAttempt {
  chunkIndex: number;
  chunkTotal: number;
  attempt: number;
  traceId?: string;
}

// Browser-dependent functions below — these use window / AudioContext APIs.
// All pure computation is in @/shared/audio/textChunker.

export const sleepMs = async (delayMs: number): Promise<void> => {
  const safeDelay = Math.max(0, Math.floor(delayMs));
  if (safeDelay <= 0) return;
  await new Promise<void>((resolve) => {
    window.setTimeout(() => resolve(), safeDelay);
  });
};

export const mergeChunkBuffersWithCrossfade = (
  ctx: AudioContext,
  buffers: AudioBuffer[],
  crossfadeMs: number
): AudioBuffer => {
  if (!Array.isArray(buffers) || buffers.length === 0) {
    return ctx.createBuffer(1, 1, 24000);
  }
  if (buffers.length === 1) {
    const only = buffers[0];
    return only || ctx.createBuffer(1, 1, 24000);
  }

  const firstBuffer = buffers[0];
  if (!firstBuffer) {
    return ctx.createBuffer(1, 1, 24000);
  }
  const sampleRate = firstBuffer.sampleRate;
  const channels = Math.max(1, ...buffers.map((buffer) => buffer.numberOfChannels || 1));
  const maxOverlap = Math.max(0, Math.floor((sampleRate * Math.max(0, crossfadeMs)) / 1000));

  let totalFrames = 0;
  for (let i = 0; i < buffers.length; i += 1) {
    const current = buffers[i];
    if (!current) continue;
    totalFrames += current.length;
    if (i > 0) {
      const previous = buffers[i - 1];
      if (previous) {
        totalFrames -= Math.min(maxOverlap, previous.length, current.length);
      }
    }
  }

  const output = ctx.createBuffer(channels, Math.max(1, totalFrames), sampleRate);
  let writeOffset = 0;

  const first = firstBuffer;
  for (let channel = 0; channel < channels; channel += 1) {
    const sourceChannel = Math.min(channel, first.numberOfChannels - 1);
    output.getChannelData(channel).set(first.getChannelData(sourceChannel), 0);
  }
  writeOffset = first.length;

  for (let index = 1; index < buffers.length; index += 1) {
    const current = buffers[index];
    if (!current) continue;
    const overlap = Math.min(maxOverlap, writeOffset, current.length);
    const start = writeOffset - overlap;

    for (let channel = 0; channel < channels; channel += 1) {
      const outputData = output.getChannelData(channel);
      const sourceChannel = Math.min(channel, current.numberOfChannels - 1);
      const sourceData = current.getChannelData(sourceChannel);

      for (let i = 0; i < overlap; i += 1) {
        const ratio = overlap <= 1 ? 1 : i / (overlap - 1);
        const writeIndex = start + i;
        outputData[writeIndex] = (outputData[writeIndex] ?? 0) * (1 - ratio) + (sourceData[i] ?? 0) * ratio;
      }

      outputData.set(sourceData.subarray(overlap), start + overlap);
    }

    writeOffset = start + current.length;
  }

  return output;
};


