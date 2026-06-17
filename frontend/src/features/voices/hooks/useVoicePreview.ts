import { useCallback, useRef, useEffect } from 'react';
import { useStudioStore } from '@/features/studio/stores/useStudioStore';
import { useUser } from '@/contexts/UserContext';
import type { GenerationSettings, CharacterProfile } from '@/types';
import { resolveEngineToken } from '@/app/workspace/mainAppHelpers';
import { buildVoiceSampleSingleFlightKey } from '@/app/workspace/studioUtils';
import { applySafeMediaVolume } from '@/shared/media/safeMediaVolume';
import { reportFrontendSignal } from '@/shared/telemetry/frontendErrors';
import { normalizeAudioVolume } from '@/shared/audio/audioNormalizer';
import { globalStreamPool } from '@/shared/audio/streamUrlPool';

// ── Client-side preview cache (IndexedDB via idb) ────────────────────
// Caches generated voice preview blobs so subsequent plays of the same
// voice do not require a server round-trip.
// Gracefully handles QuotaExceededError by clearing the oldest entries.

const DB_NAME = 'voice-preview-cache';
const DB_VERSION = 1;
const STORE_NAME = 'previews';
const MAX_CACHED_PREVIEWS = 50;

interface PreviewCacheEntry {
  key: string;
  blob: Blob;
  createdAt: number;
}

async function openPreviewDb(): Promise<IDBDatabase | null> {
  // Wrap in try-catch: IndexedDB may be unavailable (private browsing, SSR)
  if (typeof window === 'undefined' || !('indexedDB' in window)) return null;
  try {
    return await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } catch {
    return null;
  }
}

async function getCachedPreviewBlob(key: string): Promise<Blob | null> {
  const db = await openPreviewDb();
  if (!db) return null;
  try {
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result?.blob ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  } finally {
    db.close();
  }
}

async function setCachedPreviewBlob(key: string, blob: Blob): Promise<void> {
  const db = await openPreviewDb();
  if (!db) return;
  try {
    // Prune old entries when cache is full
    await prunePreviewCache(db);

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put({ key, blob, createdAt: Date.now() } satisfies PreviewCacheEntry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (error) {
    // QuotaExceededError or other storage failure — silently degrade
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('Quota') || msg.includes('quota')) {
      // Try clearing the entire store
      try {
        await clearPreviewCache(db);
        // Retry once
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put({ key, blob, createdAt: Date.now() } satisfies PreviewCacheEntry);
      } catch {
        // give up
      }
    }
  } finally {
    db.close();
  }
}

async function prunePreviewCache(db: IDBDatabase): Promise<void> {
  try {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const countReq = store.count();
    const count = await new Promise<number>((resolve, reject) => {
      countReq.onsuccess = () => resolve(countReq.result);
      countReq.onerror = () => reject(countReq.error);
    });
    if (count <= MAX_CACHED_PREVIEWS) return;

    // Delete oldest entries exceeding the limit
    const index = store.index('createdAt');
    const range = IDBKeyRange.lowerBound(0);
    const cursorReq = index.openCursor(range);
    const toDelete: string[] = [];
    let seen = 0;
    await new Promise<void>((resolve, reject) => {
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (!cursor) { resolve(); return; }
        if (seen >= count - MAX_CACHED_PREVIEWS) { resolve(); return; }
        toDelete.push(cursor.value.key);
        seen += 1;
        cursor.continue();
      };
      cursorReq.onerror = () => reject(cursorReq.error);
    });

    if (toDelete.length > 0) {
      const delTx = db.transaction(STORE_NAME, 'readwrite');
      const delStore = delTx.objectStore(STORE_NAME);
      for (const k of toDelete) {
        delStore.delete(k);
      }
    }
  } catch {
    // prune failure is non-fatal
  }
}

async function clearPreviewCache(db?: IDBDatabase): Promise<void> {
  const target = db ?? (await openPreviewDb());
  if (!target) return;
  try {
    const tx = target.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
  } catch {
    // non-fatal
  } finally {
    if (!db) target.close();
  }
}

// ── Feature flag ─────────────────────────────────────────────────────
const FF_CLIENT_PREVIEW = 'vf_ff_client_side_voice_preview';

function isClientPreviewEnabled(): boolean {
  try {
    return localStorage.getItem(FF_CLIENT_PREVIEW) !== 'false';
  } catch {
    return true;
  }
}

// ── Hook ─────────────────────────────────────────────────────────────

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
  const ttsRuntimeStatusRef = useRef<any>({});

  // Cleanup object URLs on unmount
  useEffect(() => {
    const urls = new Set<string>();
    const origCreate = URL.createObjectURL;
    // We track URLs created by this hook by wrapping — but simpler: just
    // clean up any object URLs stored in the ref-based cache on unmount.
    return () => {
      // Iterate all cached sources and release blob URLs via pool
      voiceSampleCacheRef.current.forEach((entry: any) => {
        if (entry?.source?.url?.startsWith('blob:')) {
          globalStreamPool.release(entry.source.url);
        }
      });
    };
  }, []);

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

  /**
   * Build a voice preview source URL.
   *
   * Client-side path (when feature flag is enabled):
   *  1. Check IndexedDB cache — return cached blob URL if found
   *  2. Generate TTS preview, normalize volume via AudioContext, cache in IndexedDB
   *  3. Fall back to server-side URL if client generation fails
   *
   * Server-side path (feature flag disabled or AudioContext unavailable):
   *  1. Check in-memory cache (legacy behavior)
   *  2. Single-flight TTS request → blob URL
   */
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

    // ── In-memory cache hit ──────────────────────────────────────────
    const cachedEntry = cache.get(cacheKey);
    if (cachedEntry?.source) {
      return { url: cachedEntry.source.url, needsCleanup: false };
    }
    if (cachedEntry?.inFlight) {
      const source = await cachedEntry.inFlight;
      return { url: source.url, needsCleanup: false };
    }

    const clientPreviewEnabled = isClientPreviewEnabled();

    // ── IndexedDB cache hit (client-side only) ───────────────────────
    if (clientPreviewEnabled) {
      const cachedBlob = await getCachedPreviewBlob(cacheKey);
      if (cachedBlob) {
        const url = globalStreamPool.acquire(cachedBlob, `voice-preview-cache:${cacheKey}`);
        cache.set(cacheKey, { source: { url, needsCleanup: true } });
        return { url, needsCleanup: true };
      }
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

      // ── Client-side normalization via OfflineAudioContext ──────────
      let normalizedBuffer = buffer;
      if (clientPreviewEnabled) {
        try {
          normalizedBuffer = await normalizeAudioVolume(buffer, 0.95);
        } catch {
          // Normalization failed — use the original buffer
          normalizedBuffer = buffer;
        }
      }

      const blob = audioBufferToWav(normalizedBuffer);

      // ── Cache in IndexedDB (fire-and-forget) ───────────────────────
      if (clientPreviewEnabled) {
        // Use setTimeout(0) to avoid blocking the UI
        setTimeout(() => {
          setCachedPreviewBlob(cacheKey, blob).catch(() => undefined);
        }, 0);
      }

      return { url: globalStreamPool.acquire(blob, `voice-preview:${blob.size}:${blob.type}`), needsCleanup: true };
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
