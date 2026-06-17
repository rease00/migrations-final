/**
 * Studio audio mixing service.
 *
 * All OfflineAudioContext operations are wrapped in try-catch.
 * Falls back to the original speech buffer when:
 * - AudioContext is unavailable (SSR, unsupported browser, privacy mode)
 * - The client-side mixing feature flag (`vf_ff_client_side_audio_mixing`) is 'false'
 * - Rendering fails for any reason
 *
 * Also re-exports the client-side normalizeAudioVolume helper so the
 * server does not need to reprocess audio for volume normalization.
 */

import { MUSIC_TRACKS } from '@/constants';
import type { GenerationSettings } from '@/types';
import { detectCapabilities } from '@/shared/runtime/computeCapabilities';
import {
  resolveStudioMusicGain,
  resolveStudioSpeechGain,
} from '@/shared/studio/studioGain';
import { normalizeAudioVolume } from '@/shared/audio/audioNormalizer';

export {
  STUDIO_MUSIC_GAIN_DEFAULT,
  STUDIO_MUSIC_GAIN_MAX,
  STUDIO_MUSIC_GAIN_MIN,
  STUDIO_SPEECH_GAIN_DEFAULT,
  STUDIO_SPEECH_GAIN_MAX,
  STUDIO_SPEECH_GAIN_MIN,
  resolveStudioMusicGain,
  resolveStudioSpeechGain,
} from '@/shared/studio/studioGain';

export { normalizeAudioVolume } from '@/shared/audio/audioNormalizer';

// ── Client-side feature flag ─────────────────────────────────────────
// localStorage allows a synchronous check (no server round-trip).
// Defaults to enabled when no override is set.

const FF_CLIENT_SIDE_MIXING = 'vf_ff_client_side_audio_mixing';

function isClientSideMixingEnabled(): boolean {
  try {
    const raw = localStorage.getItem(FF_CLIENT_SIDE_MIXING);
    return raw !== 'false'; // enabled by default
  } catch {
    return true;
  }
}

// ── Safe AudioContext factory (returns null instead of throwing) ─────

/**
 * Attempt to create an AudioContext. Returns null instead of throwing
 * so callers can fall back gracefully.
 */
function tryGetAudioContext(): AudioContext | null {
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (typeof AudioContextClass !== 'function') return null;
    return new AudioContextClass();
  } catch {
    return null;
  }
}

/**
 * Attempt to create an OfflineAudioContext. Returns null instead of throwing.
 */
function tryGetOfflineAudioContext(
  channels: number,
  frameCount: number,
  sampleRate: number,
): OfflineAudioContext | null {
  try {
    const OfflineContextClass =
      window.OfflineAudioContext ||
      (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
        .webkitOfflineAudioContext;
    if (typeof OfflineContextClass !== 'function') return null;
    return new OfflineContextClass(channels, frameCount, sampleRate);
  } catch {
    return null;
  }
}

/**
 * Fetch and decode an audio track buffer.
 * Returns null on any error instead of throwing.
 */
async function tryFetchTrackBuffer(url: string): Promise<AudioBuffer | null> {
  const ctx = tryGetAudioContext();
  if (!ctx) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.arrayBuffer();
    if (!data.byteLength) return null;
    return await ctx.decodeAudioData(data.slice(0));
  } catch {
    return null;
  }
}

/**
 * Returns true if the current client supports OfflineAudioContext for client-side mixing.
 * Callers can use this to decide whether to request client-side or server-side mixing.
 */
export function canMixOnClient(): boolean {
  const caps = detectCapabilities();
  return caps.hasOfflineAudioContext && caps.hasWebAudio;
}

/**
 * Apply studio audio mix (speech gain + optional background music).
 *
 * Wraps ALL AudioContext operations in try-catch. Falls back to the
 * original speech buffer if mixing is unavailable or fails.
 *
 * @param speechBuffer Input speech AudioBuffer
 * @param settings     Studio generation settings
 * @param options      Optional custom music track URL
 * @returns The mixed AudioBuffer, or the original if mixing failed
 */
export async function applyStudioAudioMix(
  speechBuffer: AudioBuffer,
  settings: GenerationSettings,
  options?: { customMusicTrackUrl?: string | undefined }
): Promise<AudioBuffer> {
  // Feature flag: allow runtime disable of client-side mixing
  if (!isClientSideMixingEnabled()) {
    return speechBuffer;
  }

  const hasMusic = !!settings.musicTrackId && settings.musicTrackId !== 'm_none';
  const speechGainValue = resolveStudioSpeechGain(settings.speechVolume);
  const musicGainValue = resolveStudioMusicGain(settings.musicVolume);

  // Preserve source fidelity when no effective mix operation is requested.
  if (!hasMusic && Math.abs(speechGainValue - 1.0) < 0.001) {
    return speechBuffer;
  }

  const sampleRate = speechBuffer.sampleRate || 24000;
  const duration = speechBuffer.duration || 0;
  if (duration <= 0) return speechBuffer;
  const channels = Math.max(1, speechBuffer.numberOfChannels || 1);
  const frameCount = Math.ceil(duration * sampleRate);

  const offline = tryGetOfflineAudioContext(channels, frameCount, sampleRate);
  if (!offline) {
    // OfflineAudioContext not supported or unavailable — fall through
    return speechBuffer;
  }

  try {
    const speechSource = offline.createBufferSource();
    speechSource.buffer = speechBuffer;
    const speechGain = offline.createGain();
    speechGain.gain.value = speechGainValue;
    speechSource.connect(speechGain);
    speechGain.connect(offline.destination);
    speechSource.start(0);

    if (hasMusic && musicGainValue > 0) {
      const track = MUSIC_TRACKS.find((t) => t.id === settings.musicTrackId);
      const musicSourceUrl = track?.url ?? options?.customMusicTrackUrl;
      if (musicSourceUrl) {
        const musicBuffer = await tryFetchTrackBuffer(musicSourceUrl);
        if (musicBuffer) {
          try {
            const musicGain = offline.createGain();
            musicGain.gain.value = musicGainValue;
            musicGain.connect(offline.destination);

            let cursor = 0;
            while (cursor < duration) {
              const musicSource = offline.createBufferSource();
              musicSource.buffer = musicBuffer;
              musicSource.connect(musicGain);
              musicSource.start(cursor);
              musicSource.stop(duration);
              cursor += Math.max(0.1, musicBuffer.duration);
            }
          } catch (musicError) {
            console.warn(
              '[studioMixService] Failed to apply background music; continuing with speech only.',
              musicError,
            );
          }
        }
      }
    }

    return await offline.startRendering();
  } catch (mixError) {
    console.warn(
      '[studioMixService] OfflineAudioContext rendering failed; returning original buffer.',
      mixError,
    );
    return speechBuffer;
  }
}
