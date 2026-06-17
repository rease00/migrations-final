import { GenerationSettings, VoiceOption, ClonedVoice } from '@/types';
import { resolveEngineToken } from './mainAppHelpers';
import { audioBufferToWav } from '@/shared/audio/wav';
import { buildVoiceSampleSingleFlightKey } from './studioUtils';
import { normalizeRuntimeUrl } from './studioRuntimeLogic';
import type { VoiceSampleSource } from './studioTypes';
import { globalStreamPool } from '@/shared/audio/streamUrlPool';

export type { VoiceSampleSource } from './studioTypes';
export type VoiceSampleCacheEntry = {
  source?: VoiceSampleSource;
  inFlight?: Promise<VoiceSampleSource>;
};

export const resolveVoicePreviewUrl = (voice?: VoiceOption): string => {
  const raw = String(voice?.previewUrl || '').trim();
  if (!raw) return '';
  return raw;
};

export const resolveClonedVoicePlaybackUrl = (voice?: VoiceOption): string => {
  if (!voice) return '';
  const preview = resolveVoicePreviewUrl(voice);
  if (preview) return preview;
  if (!voice.isCloned) return '';
  const clonedVoice = voice as any as ClonedVoice;
  return String(clonedVoice.originalSampleUrl || clonedVoice.referenceAudioUrl || '').trim();
};

export const buildVoiceSampleCacheKey = (
  voiceId: string,
  _name: string,
  engine: GenerationSettings['engine'] = 'PRIME'
): string => buildVoiceSampleSingleFlightKey(voiceId, engine);

export const buildVoiceSampleSource = async (
  voiceId: string,
  name: string,
  engine: GenerationSettings['engine'],
  cache: Map<string, VoiceSampleCacheEntry>,
  getVoiceByIdFn: (voiceId: string) => VoiceOption | undefined,
  isGemRuntimeEngineFn: (engine: GenerationSettings['engine']) => boolean,
  ensureEngineOnlineFn: (engine: GenerationSettings['engine'], options?: { silent?: boolean; syncVoiceId?: string; requireAccess?: boolean }) => Promise<void>,
  settings: GenerationSettings,
  runSingleFlightTtsRequestFn: (requestId: string, run: () => Promise<AudioBuffer>) => Promise<AudioBuffer>,
  clonedVoices: ClonedVoice[],
  ttsRuntimeStatus: Record<string, { runtimeUrl?: string; provider?: string }>,
  buildVoiceSampleCacheKeyFn: (voiceId: string, name: string, engine: GenerationSettings['engine']) => string
): Promise<{ url: string; needsCleanup: boolean }> => {
  const normalizedVoiceId = String(voiceId || '').trim();
  const normalizedName = String(name || '').trim();
  const normalizedEngine = resolveEngineToken(engine) as GenerationSettings['engine'];
  if (!normalizedVoiceId) {
    throw new Error('Select a voice before previewing.');
  }

  const cacheKey = buildVoiceSampleCacheKeyFn(normalizedVoiceId, normalizedName, normalizedEngine);
  const cachedEntry = cache.get(cacheKey);
  if (cachedEntry?.source) {
    return { url: cachedEntry.source.url, needsCleanup: false };
  }
  if (cachedEntry?.inFlight) {
    const source = await cachedEntry.inFlight;
    return { url: source.url, needsCleanup: false };
  }

  const inFlight = (async (): Promise<VoiceSampleSource> => {
    const selectedVoice = getVoiceByIdFn(normalizedVoiceId);
    const fallbackPreviewUrl = resolveVoicePreviewUrl(selectedVoice);
    const clonedPlaybackUrl = resolveClonedVoicePlaybackUrl(selectedVoice);

    if (clonedPlaybackUrl) {
      return { url: clonedPlaybackUrl, needsCleanup: false };
    }
    if (fallbackPreviewUrl) {
      return { url: fallbackPreviewUrl, needsCleanup: false };
    }

    await ensureEngineOnlineFn(normalizedEngine, { silent: true, syncVoiceId: normalizedVoiceId, requireAccess: true });

    const previewSettings: GenerationSettings = {
      ...settings,
      engine: normalizedEngine,
      voiceId: normalizedVoiceId,
      speed: 1.0,
      emotion: 'Neutral',
      geminiTtsServiceUrl: normalizeRuntimeUrl(
        ttsRuntimeStatus[normalizedEngine]?.runtimeUrl
      ) || settings.geminiTtsServiceUrl,
    };

    const text = `Hello! I am ${normalizedName || 'the speaker'}. I can bring your story to life.`;

    let voiceParam = normalizedName;
    if (isGemRuntimeEngineFn(normalizedEngine)) {
      voiceParam = selectedVoice?.geminiVoiceName || clonedVoices.find((voice) => voice.id === normalizedVoiceId)?.geminiVoiceName || 'Fenrir';
    } else {
      voiceParam = normalizedVoiceId;
    }

    const { generateSpeech } = await import('@services/geminiService');
    const previewRequestId = `voice-preview:${resolveEngineToken(normalizedEngine)}:${String(normalizedVoiceId || normalizedName || 'voice').trim().replace(/\s+/g, '_')}`;
    const buffer = await runSingleFlightTtsRequestFn(previewRequestId, async () => (
      generateSpeech(
        text,
        voiceParam,
        previewSettings,
        'speech',
        undefined,
        { context: 'preview', preferLiveChunks: true, requestId: previewRequestId }
      )
    ));
    const blob = audioBufferToWav(buffer);
    return { url: globalStreamPool.acquire(blob, `preview:${blob.size}:${blob.type}`), needsCleanup: true };
  })();

  cache.set(cacheKey, { inFlight });
  try {
    const source = await inFlight;
    cache.set(cacheKey, { source });
    return { url: source.url, needsCleanup: false };
  } catch (error) {
    const latest = cache.get(cacheKey);
    if (latest?.inFlight === inFlight) {
      cache.delete(cacheKey);
    }
    throw error;
  }
};

export const warmVoiceSample = async (
  voiceId: string,
  name: string,
  engine: GenerationSettings['engine'],
  buildVoiceSampleSourceFn: (voiceId: string, name: string, engine: GenerationSettings['engine']) => Promise<{ url: string; needsCleanup: boolean }>,
  showToastFn: (msg: string, type: 'success' | 'error' | 'info') => void,
  syncRuntimeBlockedStateFromErrorFn: (engine: GenerationSettings['engine'], error: unknown) => void,
  options?: { silent?: boolean }
): Promise<void> => {
  try {
    await buildVoiceSampleSourceFn(voiceId, name, engine);
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    if (options?.silent) return;
    syncRuntimeBlockedStateFromErrorFn(engine, err);
    showToastFn(err.message || 'Unable to prepare the voice preview.', 'error');
  }
};

export const playVoiceSample = async (
  voiceId: string,
  name: string,
  engine: GenerationSettings['engine'],
  previewState: { id: string; status: 'loading' | 'playing' } | null,
  setPreviewState: (state: { id: string; status: 'loading' | 'playing' } | null) => void,
  previewAudioRef: { current: HTMLAudioElement | null },
  buildVoiceSampleSourceFn: (voiceId: string, name: string, engine: GenerationSettings['engine']) => Promise<{ url: string; needsCleanup: boolean }>,
  showToastFn: (msg: string, type: 'error', error?: Error) => void,
  syncRuntimeBlockedStateFromErrorFn: (engine: GenerationSettings['engine'], error: unknown) => void
) => {
  const normalizedEngine = resolveEngineToken(engine) as GenerationSettings['engine'];
  if (previewAudioRef.current) {
    previewAudioRef.current.pause();
    previewAudioRef.current = null;
  }

  if (previewState?.id === voiceId && previewState.status === 'playing') {
    setPreviewState(null);
    return;
  }

  setPreviewState({ id: voiceId, status: 'loading' });

  const playAudioSource = async (sourceUrl: string): Promise<void> => {
    const audio = new Audio(sourceUrl);
    audio.crossOrigin = 'anonymous';
    previewAudioRef.current = audio;
    const { applySafeMediaVolume } = await import('@/shared/media/safeMediaVolume');
    applySafeMediaVolume(audio, 1.0, { fallback: 1, context: 'voice_preview', onError: () => {} });
    audio.onended = () => {
      setPreviewState(null);
      previewAudioRef.current = null;
    };
    await audio.play();
    setPreviewState({ id: voiceId, status: 'playing' });
  };

  try {
    const sampleSource = await buildVoiceSampleSourceFn(voiceId, name, normalizedEngine);
    await playAudioSource(sampleSource.url);
  } catch (e) {
    const err = e instanceof Error ? e : new Error(String(e));
    syncRuntimeBlockedStateFromErrorFn(normalizedEngine, err);
    showToastFn(err.message, 'error');
    setPreviewState(null);
  }
};

export const handlePreviewCharacter = async (
  char: { voiceId: string; name: string },
  getVoiceByIdFn: (voiceId: string) => VoiceOption | undefined,
  playVoiceSampleFn: (voiceId: string, name: string, engine: GenerationSettings['engine']) => Promise<void>
) => {
  const vid = char.voiceId;
  const engine: GenerationSettings['engine'] = resolveEngineToken(getVoiceByIdFn(vid)?.engine) as GenerationSettings['engine'];
  await playVoiceSampleFn(char.voiceId, char.name, engine);
};