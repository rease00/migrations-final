/**
 * WebCodecs-based audio extraction — lower latency than MediaRecorder
 * and supports higher sample rates. Falls back to MediaRecorder method.
 *
 * This is a thin wrapper — the actual WebCodecs implementation can be
 * added later. For now, the extractAudioClientSide() with MediaRecorder
 * is the primary path.
 */

export function supportsWebCodecs(): boolean {
  return typeof VideoDecoder !== 'undefined'
    && typeof AudioDecoder !== 'undefined';
}
