import { useCallback, useRef } from 'react';
import { useStudioStore } from '@/features/studio/stores/useStudioStore';
import { useUser } from '@/contexts/UserContext';
import { GenerationSettings, CharacterProfile } from '@/types';
import { resolveEngineToken } from '@/app/workspace/mainAppHelpers';
import { buildVoiceSampleSingleFlightKey } from '@/app/workspace/studioUtils';
import { applySafeMediaVolume } from '@/shared/media/safeMediaVolume';
import { reportFrontendSignal } from '@/shared/telemetry/frontendErrors';

interface UseVoicePreviewProps {
  getVoiceById: (id: string) => any;
  ensureEngineOnline: (engine: any, opts: any) => Promise<any>;
  normalizeRuntimeUrl: (url: string | undefined) => string;
  isGemRuntimeEngine: (engine: any) => boolean;
  loadGeminiService: () => Promise<any>;
  runSingleFlightTtsRequest: (requestId: string, run: () => Promise<AudioBuffer>) => Promise<AudioBuffer>;
  audioBufferToWav: (buffer: AudioBuffer) => Blob;
  syncRuntimeBlockedStateFromError: (engine: any, error: any) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function useVoicePreview({
  getVoiceById,
  ensureEngineOnline,
  normalizeRuntimeUrl,
  isGemRuntimeEngine,
  loadGeminiService,
  runSingleFlightTtsRequest,
  audioBufferToWav,
  syncRuntimeBlockedStateFromError,
  showToast,
}: UseVoicePreviewProps) {
  const { previewState, setPreviewState, settings } = useStudioStore();
  const { clonedVoices } = useUser();

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const voiceSampleCacheRef = useRef<Map<string, any>>(new Map());
  const ttsRuntimeStatusRef = useRef<any>({}); // Will be updated by caller if needed, or we can just import from store

  const resolveVoicePreviewUrl = useCallback((voice?: any): string => {
    const raw = String(voice?.previewUrl || '').trim();
    if (!raw) return '';
    return raw;
  }, []);

  const resolveClonedVoicePlaybackUrl = useCallback((voice?: any): string => {
    if (!voice) return '';
    const preview = resolveVoicePreviewUrl(voice);
    if (preview) return preview;
    if (!voice.isCloned) return '';
    return String(voice.originalSampleUrl || voice.referenceAudioUrl || '').trim();
  }, [resolveVoicePreviewUrl]);

  const buildVoiceSampleCacheKey = useCallback(
    (voiceId: string, _name: string, engine: GenerationSettings['engine'] = 'PRIME'): string => 
      buildVoiceSampleSingleFlightKey(voiceId, engine),
    []
  );

  const buildVoiceSampleSource = useCallback(async (
    voiceId: string,
    name: string,
    engine: GenerationSettings['engine'] = 'PRIME'
  ): Promise<{ url: string; needsCleanup: boolean }> => {
    const normalizedVoiceId = String(voiceId || '').trim();
    const normalizedName = String(name || '').trim();
    const normalizedEngine = resolveEngineToken(engine) as GenerationSettings['engine'];
    if (!normalizedVoiceId) {
      throw new Error('Select a voice before previewing.');
    }

    const cacheKey = buildVoiceSampleCacheKey(normalizedVoiceId, normalizedName, normalizedEngine);
    const cache = voiceSampleCacheRef.current;
    const cachedEntry = cache.get(cacheKey);
    if (cachedEntry?.source) {
      return { url: cachedEntry.source.url, needsCleanup: false };
    }
    if (cachedEntry?.inFlight) {
      const source = await cachedEntry.inFlight;
      return { url: source.url, needsCleanup: false };
    }

    const inFlight = (async (): Promise<any> => {
      const selectedVoice = getVoiceById(normalizedVoiceId);
      const fallbackPreviewUrl = resolveVoicePreviewUrl(selectedVoice);
      const clonedPlaybackUrl = resolveClonedVoicePlaybackUrl(selectedVoice);

      if (clonedPlaybackUrl) {
        return { url: clonedPlaybackUrl, needsCleanup: false };
      }
      if (fallbackPreviewUrl) {
        return { url: fallbackPreviewUrl, needsCleanup: false };
      }

      await ensureEngineOnline(normalizedEngine, { silent: true, syncVoiceId: normalizedVoiceId, requireAccess: true });

      const previewSettings: GenerationSettings = {
        ...settings,
        engine: normalizedEngine,
        voiceId: normalizedVoiceId,
        speed: 1.0,
        emotion: 'Neutral',
        geminiTtsServiceUrl: normalizeRuntimeUrl(
          ttsRuntimeStatusRef.current[normalizedEngine]?.runtimeUrl
        ) || settings.geminiTtsServiceUrl,
      };

      const text = `Hello! I am ${normalizedName || 'the speaker'}. I can bring your story to life.`;

      let voiceParam = normalizedName;
      if (isGemRuntimeEngine(normalizedEngine)) {
        voiceParam = selectedVoice?.geminiVoiceName || clonedVoices.find((voice: any) => voice.id === normalizedVoiceId)?.geminiVoiceName || 'Fenrir';
      } else {
        voiceParam = normalizedVoiceId;
      }

      const { generateSpeech } = await loadGeminiService();
      const previewRequestId = `voice-preview:${resolveEngineToken(normalizedEngine)}:${String(normalizedVoiceId || normalizedName || 'voice').trim().replace(/\s+/g, '_')}`;
      const buffer = await runSingleFlightTtsRequest(previewRequestId, async () => (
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
      return { url: URL.createObjectURL(blob), needsCleanup: true };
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
  }, [buildVoiceSampleCacheKey, clonedVoices, ensureEngineOnline, getVoiceById, isGemRuntimeEngine, resolveClonedVoicePlaybackUrl, resolveVoicePreviewUrl, runSingleFlightTtsRequest, settings]);

  const playVoiceSample = async (voiceId: string, name: string, engine: GenerationSettings['engine'] = 'PRIME') => {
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
      applySafeMediaVolume(audio, 1.0, {
        fallback: 1,
        context: 'voice_preview',
        onError: (error, info) => {
          void reportFrontendSignal({
            message: 'studio.media_volume_assignment_failed',
            component: 'MainApp',
            severity: 'warning',
            metadata: {
              channel: 'voice_preview',
              attemptedVolume: info.attemptedVolume,
              appliedFallback: info.appliedFallback,
              context: info.context,
              error: error instanceof Error ? error.message : String(error || 'unknown'),
            },
          });
        },
      });
      audio.onended = () => {
        setPreviewState(null);
        previewAudioRef.current = null;
      };
      await audio.play();
      setPreviewState({ id: voiceId, status: 'playing' });
    };

    try {
      const sampleSource = await buildVoiceSampleSource(voiceId, name, normalizedEngine);
      await playAudioSource(sampleSource.url);
    } catch (e: any) {
      syncRuntimeBlockedStateFromError(normalizedEngine, e);
      showToast(e.message, 'error');
      setPreviewState(null);
    }
  };

  const handleVoicePreview = useCallback(async (voiceId: string, name: string) => {
    const voice = getVoiceById(voiceId);
    const engine: GenerationSettings['engine'] = resolveEngineToken(voice?.engine) as GenerationSettings['engine'];
    await playVoiceSample(voiceId, name, engine);
  }, [playVoiceSample, getVoiceById]);

  const handlePreviewCharacter = useCallback(async (character: CharacterProfile) => {
    await handleVoicePreview(character.voiceId, character.name || 'Preview');
  }, [handleVoicePreview]);

  return {
    previewAudioRef,
    voiceSampleCacheRef,
    ttsRuntimeStatusRef,
    playVoiceSample,
    handleVoicePreview,
    handlePreviewCharacter,
  };
}
