/**
 * Client-side audio normalization using OfflineAudioContext.
 *
 * Falls back gracefully when AudioContext is unavailable.
 * Use `requestIdleCallback` / `setTimeout(0)` to avoid blocking UI.
 */

/**
 * Normalize audio volume by applying a gain node and re-rendering.
 * Runs entirely client-side — no server round-trip needed.
 *
 * @param buffer     Source AudioBuffer
 * @param targetGain Gain value (0–1). 1.0 = no change.
 * @returns Normalized AudioBuffer, or the original buffer if OfflineAudioContext is unavailable.
 */
export async function normalizeAudioVolume(
  buffer: AudioBuffer,
  targetGain: number,
): Promise<AudioBuffer> {
  // Clamp to valid range
  const gain = Math.max(0, Math.min(1, Number(targetGain) || 1));

  // Fast path: no amplification needed
  if (Math.abs(gain - 1.0) < 0.001) {
    return buffer;
  }

  const sampleRate = buffer.sampleRate || 24000;
  const duration = buffer.duration || 0;
  if (duration <= 0) return buffer;

  const channels = Math.max(1, buffer.numberOfChannels || 1);
  const frameCount = Math.ceil(duration * sampleRate);

  let offlineCtx: OfflineAudioContext;

  try {
    const OfflineContextClass =
      window.OfflineAudioContext ||
      (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
        .webkitOfflineAudioContext;

    if (typeof OfflineContextClass !== 'function') {
      return buffer; // Not supported — return original
    }

    offlineCtx = new OfflineContextClass(channels, frameCount, sampleRate);
  } catch {
    // AudioContext not available in this environment
    return buffer;
  }

  try {
    const source = offlineCtx.createBufferSource();
    source.buffer = buffer;

    const gainNode = offlineCtx.createGain();
    gainNode.gain.value = gain;

    source.connect(gainNode);
    gainNode.connect(offlineCtx.destination);
    source.start(0);

    return await offlineCtx.startRendering();
  } catch {
    // Rendering failed — return original buffer
    return buffer;
  }
}

/**
 * Schedules audio normalization to run during idle time.
 * Falls back to setTimeout(0) if requestIdleCallback is not available.
 *
 * @returns A promise that resolves with the normalized AudioBuffer.
 */
export function normalizeAudioVolumeIdle(
  buffer: AudioBuffer,
  targetGain: number,
): Promise<AudioBuffer> {
  return new Promise((resolve) => {
    const task = () => {
      normalizeAudioVolume(buffer, targetGain).then(resolve);
    };

    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(() => task(), { timeout: 3000 });
    } else {
      setTimeout(task, 0);
    }
  });
}
