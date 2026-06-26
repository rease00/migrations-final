import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { Play, Pause, Download, RefreshCw, SkipBack, SkipForward, Volume2, Loader2, Check, AlertCircle } from 'lucide-react';
import { Visualizer } from './Visualizer';
import { shouldAutoplayFirstLiveChunk, shouldAutoplayGeneratedAudio } from './audioPlayerAutoplay';
import {
  advanceLivePlaybackState,
  appendLivePlaybackChunks,
  createLivePlaybackState,
  resetLivePlaybackState,
  resolveLivePlaybackSessionKey,
} from './audioPlayerLiveHelpers';
import { globalStreamPool } from '@/shared/audio/streamUrlPool';
import { encodeBase64, decodeBase64 } from '@/services/audioWorkerService';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import {
  connectDriveIdentity,
  getDriveProviderToken,
  reconsentDriveScopes,
} from '@services/driveAuthService';
import { authFetch } from '@services/authHttpClient';
import { useNotifications } from '@/shared/notifications/NotificationProvider';
import { sanitizeUiText } from '@/shared/ui/terminology';

export interface LiveAudioChunk {
  jobId: string;
  index: number;
  sessionEpoch?: number;
  contentType?: string;
  durationMs?: number;
  audioBase64?: string;
  audioObjectUrl?: string;
}

interface AudioPlayerProps {
  audioUrl: string | null;
  liveChunks?: LiveAudioChunk[];
  playbackSessionKey?: string;
  isLiveStreaming?: boolean;
  isGenerating?: boolean;
  autoPlayOnFirstChunk?: boolean;
  autoPlayGeneratedAudio?: boolean;
  autoplayNonce?: number;
  onReset: () => void;
  backendBaseUrl?: string;
  generationEngine?: string;
  generationVoiceId?: string;
  isVisualHidden?: boolean;
  onStateChange?: (state: any) => void;
}

const TRANSPORT_SKIP_SECONDS = 5;

const GoogleDriveIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-3.5 w-3.5">
    <path fill="#0F9D58" d="M8.2 3.5h7.4l6.1 10.6h-7.4z" />
    <path fill="#FFC107" d="M2.1 14.1 8.2 3.5l3.7 6.4-6.1 10.6z" />
    <path fill="#4285F4" d="M8.2 20.5h12.2l-3.7-6.4H4.5z" />
  </svg>
);

/**
 * Async version of base64-to-blob-URL using the Web Worker.
 * The atob() decode runs off the main thread; blob URL creation is near-zero cost.
 * Uses the global stream pool for deduplication of identical base64 chunks.
 */
const base64ToBlobUrlAsync = async (audioBase64?: string, contentType?: string): Promise<string | null> => {
  const safe = String(audioBase64 || '').trim();
  if (!safe) return null;
  try {
    // Offload atob() to the worker — avoids main-thread string processing
    const buffer = await decodeBase64(safe);
    // globalStreamPool accepts ArrayBuffer directly
    const poolKey = `base64:${safe.length}:${contentType || 'audio/wav'}`;
    return globalStreamPool.acquire(buffer, poolKey);
  } catch {
    return null;
  }
};

export const AudioPlayer = React.forwardRef<any, AudioPlayerProps>(({
  audioUrl,
  liveChunks = [],
  playbackSessionKey = '',
  isLiveStreaming = false,
  isGenerating = false,
  autoPlayOnFirstChunk = true,
  autoPlayGeneratedAudio = true,
  autoplayNonce = 0,
  onReset,
  backendBaseUrl = '',
  generationEngine = 'VECTOR',
  generationVoiceId = 'default',
  isVisualHidden = false,
  onStateChange,
}, ref) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(Boolean(isGenerating));
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isSavingToDrive, setIsSavingToDrive] = useState(false);
  const [driveNotice, setDriveNotice] = useState('');
  const [driveNoticeTone, setDriveNoticeTone] = useState<'success' | 'error'>('success');
  const [livePlaybackState, setLivePlaybackState] = useState(() => createLivePlaybackState());
  const [isDownloading, setIsDownloading] = useState(false);

  const { emit } = useNotifications();

  const audioRef = useRef<HTMLAudioElement>(null);
  const livePlaybackStateRef = useRef(livePlaybackState);
  const lastAutoplayedLiveIndexRef = useRef(-1);
  const lastConsumedAutoplayNonceRef = useRef(0);

  /**
   * Preloaded blob URLs for upcoming playback chunks.
   * Keeps a small buffer of audio blob URLs so the next chunk can play
   * immediately without waiting for base64 → blob decoding.
   * Map<chunkIndex, { url: string; revokeOnRelease: boolean }>
   */
  const preloadedNextRef = useRef<Map<number, { url: string; revokeOnRelease: boolean }>>(new Map());
  /** Maximum chunks to preload ahead of the current playing index. */
  const PRELOAD_WINDOW = 6;

  useEffect(() => {
    onStateChange?.({
      isPlaying,
      isBuffering,
      currentTime,
      duration,
      isDownloading,
      isSavingToDrive,
      driveNotice,
      driveNoticeTone,
    });
  }, [isPlaying, isBuffering, currentTime, duration, isDownloading, isSavingToDrive, driveNotice, driveNoticeTone, onStateChange]);

  const revokeObjectUrls = useCallback((urls: string[]) => {
    urls.forEach((url) => {
      try {
        // Release from the pool first (decrements ref count); if the pool
        // doesn't track this URL, fall back to direct revoke.
        if (!globalStreamPool.has(url)) {
          URL.revokeObjectURL(url);
        } else {
          globalStreamPool.release(url);
        }
      } catch {
        // Ignore invalid or already-revoked object URLs.
      }
    });
  }, []);

  /**
   * Aggressively preload an audio chunk into the SW cache for offline playback.
   *
   * Performs a full GET (not just HEAD) with `force-cache` so the response
   * is stored in both the browser's HTTP cache and the Service Worker's
   * `vf-audio-v1` cache. Subsequent plays of the same URL will be served
   * instantly from the SW cache, even when offline.
   *
   * Failures are silently swallowed — the audio will be fetched on-demand
   * when the user actually plays it.
   */
  const preloadAudioChunk = useCallback(async (url: string): Promise<void> => {
    try {
      const response = await fetch(url, { method: 'GET', cache: 'force-cache' });
      if (response.ok && 'caches' in self) {
        const cache = await caches.open('vf-audio-v1');
        cache.put(url, response);
      }
    } catch {
      // Prefetch failed silently — will fetch on demand when played
    }
  }, []);

  /** Abort controller for cancelling in-flight preloads on pause/unmount. */
  const audioPreloadAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    livePlaybackStateRef.current = livePlaybackState;
  }, [livePlaybackState]);

  useEffect(() => {
    if (isGenerating) {
      setIsBuffering(true);
    }
  }, [isGenerating]);

  const liveIndex = livePlaybackState.currentEntry?.index ?? -1;
  const activeUrl = livePlaybackState.currentEntry?.url || audioUrl;
  const activeSourceType = liveIndex >= 0 ? 'live' : (activeUrl ? 'final' : 'none');

  useEffect(() => {
    const nextSessionKey = String(playbackSessionKey || '').trim();
    setLivePlaybackState((previousState) => {
      if (previousState.sessionKey === nextSessionKey) {
        return previousState;
      }
      const reset = resetLivePlaybackState(previousState, nextSessionKey);
      revokeObjectUrls(reset.revokedUrls);
      return reset.state;
    });
    lastAutoplayedLiveIndexRef.current = -1;
    setIsPlaying(false);
    setCurrentTime(0);
  }, [playbackSessionKey, revokeObjectUrls]);

  useEffect(() => {
    if (!isLiveStreaming || liveChunks.length === 0) return;
    let cancelled = false;
    (async () => {
      const preparedChunks: Array<{
        index: number;
        sessionKey: string;
        url: string;
        revokeOnRelease: boolean;
      }> = [];
      for (const chunk of liveChunks) {
        const directUrl = String(chunk.audioObjectUrl || '').trim();
        const resolvedUrl = directUrl || (chunk.audioBase64 ? await base64ToBlobUrlAsync(chunk.audioBase64, chunk.contentType) : null);
        if (!resolvedUrl) continue;
        // Aggressively preload direct R2 signed URLs: full GET request with
        // force-cache pushes the audio data into both the browser HTTP cache
        // and the Service Worker's vf-audio-v1 cache for instant replay and
        // offline playback. (PF-023)
        if (directUrl && !directUrl.startsWith('blob:')) {
          preloadAudioChunk(directUrl);
        }
        const sessionKey = resolveLivePlaybackSessionKey({
          jobId: chunk.jobId,
          ...(chunk.sessionEpoch === undefined ? {} : { sessionEpoch: chunk.sessionEpoch }),
        });
        if (!sessionKey) {
          revokeObjectUrls([resolvedUrl]);
          continue;
        }
        preparedChunks.push({
          index: Math.max(0, Math.floor(Number(chunk.index) || 0)),
          sessionKey,
          url: resolvedUrl,
          revokeOnRelease: true,
        });
      }
      if (cancelled || preparedChunks.length <= 0) return;
      setLivePlaybackState((previousState) => {
        const appended = appendLivePlaybackChunks(previousState, preparedChunks);
        revokeObjectUrls(appended.revokedUrls);
        return appended.state;
      });
    })();
    return () => { cancelled = true; };
  }, [isLiveStreaming, liveChunks, revokeObjectUrls]);

  /**
   * Preload next audio chunks into blob URLs before they're needed.
   *
   * When the live index advances, this effect pre-creates blob URLs for
   * the next PRELOAD_WINDOW chunks that are already available in the
   * liveChunks array. This eliminates the base64 → blob decode latency
   * when the user advances to the next chunk.
   *
   * For direct HTTP(S) URLs (signed R2 URLs), performs a full GET preload
   * into the Service Worker's vf-audio-v1 cache for instant replay and
   * offline playback.
   *
   * Stale preloaded URLs (for chunks before or far ahead of the current
   * index) are cleaned up automatically.
   *
   * Preloading is aborted when the user pauses or navigates away.
   */
  useEffect(() => {
    if (!isLiveStreaming || liveChunks.length === 0 || liveIndex < 0) return;

    let cancelled = false;

    const preloadStart = liveIndex + 1;
    const preloadEnd = liveIndex + PRELOAD_WINDOW;
    const preloaded = preloadedNextRef.current;

    // Cancel any in-flight preloads and create a new abort controller
    audioPreloadAbortRef.current?.abort();
    const abortController = new AbortController();
    audioPreloadAbortRef.current = abortController;

    (async () => {
      // Pre-create blob URLs for upcoming chunks (base64 decode done in worker)
      for (let idx = preloadStart; idx <= preloadEnd; idx++) {
        if (cancelled) return;
        if (preloaded.has(idx)) continue; // Already preloaded

        const chunk = liveChunks.find((c) => c.index === idx);
        if (!chunk) continue;

        // Direct HTTP(S) URLs: full GET preload into SW cache
        if (chunk.audioObjectUrl && !chunk.audioObjectUrl.startsWith('blob:')) {
          preloadAudioChunk(chunk.audioObjectUrl);
          continue;
        }

        // Base64 chunks: pre-create blob URL via worker decode to avoid latency
        const preloadedUrl = await base64ToBlobUrlAsync(chunk.audioBase64, chunk.contentType);
        if (preloadedUrl) {
          preloaded.set(idx, { url: preloadedUrl, revokeOnRelease: true });
        }
      }

      if (cancelled) return;

      // Clean up stale preloaded URLs — use pool release so ref counts stay correct
      for (const [storedIndex, entry] of preloaded) {
        if (storedIndex <= liveIndex || storedIndex > preloadEnd) {
          if (entry.revokeOnRelease) {
            globalStreamPool.release(entry.url);
          }
          preloaded.delete(storedIndex);
        }
      }
    })();

    return () => {
      cancelled = true;
      abortController.abort();
    };
  }, [isLiveStreaming, liveChunks, liveIndex, preloadAudioChunk]);

  useEffect(() => {
    if (!audioRef.current || !isLiveStreaming) return;
    if (
      !shouldAutoplayFirstLiveChunk({
        autoPlayOnFirstChunk,
        activeSourceType,
        currentLiveIndex: liveIndex,
        isPlaying,
        lastAutoplayedLiveIndex: lastAutoplayedLiveIndexRef.current,
      })
    ) {
      return;
    }
    lastAutoplayedLiveIndexRef.current = liveIndex;
    audioRef.current.currentTime = 0;
    audioRef.current.play().catch(() => {});
    setIsPlaying(true);
  }, [activeSourceType, autoPlayOnFirstChunk, isLiveStreaming, isPlaying, liveIndex]);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
  }, [audioUrl]);

  useEffect(() => {
    if (!audioRef.current) return;
    if (!shouldAutoplayGeneratedAudio({
      autoPlayGeneratedAudio,
      activeSourceType,
      activeUrl,
      finalAudioUrl: audioUrl,
      autoplayNonce,
      lastConsumedAutoplayNonce: lastConsumedAutoplayNonceRef.current,
    })) {
      return;
    }

    lastConsumedAutoplayNonceRef.current = autoplayNonce;
    const el = audioRef.current;
    el.currentTime = 0;
    el.play()
      .then(() => {
        setIsPlaying(true);
        setIsBuffering(false);
      })
      .catch(() => setIsPlaying(false));
  }, [activeSourceType, activeUrl, audioUrl, autoPlayGeneratedAudio, autoplayNonce]);

  useEffect(() => {
    return () => {
      const reset = resetLivePlaybackState(livePlaybackStateRef.current);
      revokeObjectUrls(reset.revokedUrls);
      // Cancel any in-flight audio preloads
      audioPreloadAbortRef.current?.abort();
      // Clean up any preloaded blob URLs from the preload buffer via pool
      const preloaded = preloadedNextRef.current;
      for (const [, entry] of preloaded) {
        if (entry.revokeOnRelease) {
          try { globalStreamPool.release(entry.url); } catch { /* no-op */ }
        }
      }
      preloaded.clear();
    };
  }, [revokeObjectUrls]);

  const togglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
      // Cancel in-flight audio preloads when user pauses
      audioPreloadAbortRef.current?.abort();
      return;
    }
    el.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
  }, [isPlaying]);

  const handleTimeUpdate = () => {
    const el = audioRef.current;
    if (!el) return;
    setCurrentTime(el.currentTime);
    if (!Number.isNaN(el.duration)) setDuration(el.duration);
  };

  const handleLoaded = (e: React.SyntheticEvent<HTMLAudioElement>) => {
    setDuration(e.currentTarget.duration || 0);
    setIsBuffering(false);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    const el = audioRef.current;
    if (!el || Number.isNaN(time)) return;
    el.currentTime = time;
    setCurrentTime(time);
  };

  const formatTime = (time: number) => {
    const min = Math.floor(time / 60);
    const sec = Math.floor(time % 60);
    return `${min}:${sec < 10 ? '0' + sec : sec}`;
  };

  const advanceLiveQueue = useCallback((autoplay: boolean) => {
    const advanced = advanceLivePlaybackState(livePlaybackStateRef.current);
    revokeObjectUrls(advanced.revokedUrls);
    livePlaybackStateRef.current = advanced.state;
    setLivePlaybackState(advanced.state);

    // ── Aggressively preload next queued chunk ──────────────────
    // When advancing to the current chunk, start a full GET fetch of
    // the next chunk's audio data in the background. This populates
    // both the browser HTTP cache and the SW vf-audio-v1 cache,
    // ensuring instant playback and offline availability. (PF-023)
    const nextQueued = advanced.state.queuedEntries[0];
    if (nextQueued?.url) {
      const preloaded = preloadedNextRef.current;
      if (!preloaded.has(nextQueued.index)) {
        if (nextQueued.url.startsWith('http') && !nextQueued.url.startsWith('blob:')) {
          // Preload into SW cache for offline + instant replay
          preloadAudioChunk(nextQueued.url);
          // Also create a blob URL (via pool) for instant switching
          fetch(nextQueued.url, { cache: 'force-cache', mode: 'cors' })
            .then(async (resp) => {
              if (!resp.ok) return;
              const blob = await resp.blob();
              const blobUrl = globalStreamPool.acquire(blob, `prefetch:${nextQueued.url}`);
              preloaded.set(nextQueued.index, { url: blobUrl, revokeOnRelease: true });
            })
            .catch(() => {});
        }
      }
    }

    if (autoplay && advanced.state.currentEntry && audioRef.current) {
      // Use preloaded blob URL if available (faster than signed URL fetch)
      const currentIdx = advanced.state.currentEntry.index;
      const preloaded = preloadedNextRef.current.get(currentIdx);
      const srcUrl = preloaded?.url || advanced.state.currentEntry.url;
      audioRef.current.src = srcUrl;
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => setIsPlaying(false));
    }
  }, [revokeObjectUrls, preloadAudioChunk]);

  const canRender = useMemo(() => Boolean(activeUrl), [activeUrl]);
  const canExportFinalAudio = useMemo(() => Boolean(audioUrl), [audioUrl]);

  const handleReset = useCallback(() => {
    const reset = resetLivePlaybackState(livePlaybackStateRef.current);
    revokeObjectUrls(reset.revokedUrls);
    livePlaybackStateRef.current = reset.state;
    setLivePlaybackState(reset.state);
    lastAutoplayedLiveIndexRef.current = -1;
    onReset();
  }, [onReset, revokeObjectUrls]);

  /** Secure download via backend watermark endpoint */
  const handleSecureDownload = useCallback(async () => {
    if (!activeUrl || isDownloading) return;
    setIsDownloading(true);
    try {
      // Fetch the audio blob from the active URL using authFetch (sends session cookie)
      const audioResponse = await authFetch(activeUrl, { cache: 'no-store' }, { requireAuth: true });
      if (!audioResponse.ok) throw new Error('Unable to read audio.');
      const audioBuffer = await audioResponse.arrayBuffer();
      // Offload btoa() to the worker — avoids main-thread string processing
      const audioBase64 = await encodeBase64(audioBuffer);

      // Call backend watermark endpoint with auth headers
      const watermarkUrl = `${backendBaseUrl}/studio/tts/download/watermark`;
      const wmResponse = await authFetch(
        watermarkUrl,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64,
            engine: generationEngine,
            voiceId: generationVoiceId,
          }),
        },
        { requireAuth: true },
      );

      if (!wmResponse.ok) {
        const errorDetail = await wmResponse.text().catch(() => 'Watermark service unavailable');
        throw new Error(errorDetail || 'Watermark service unavailable');
      }

      const wmBlob = await wmResponse.blob();
      const downloadUrl = URL.createObjectURL(wmBlob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = `vflow_${Date.now()}.wav`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 5000);
    } catch (error) {
      // REAL FIX: Fail closed — do NOT serve unprotected audio.
      // Silently falling back to an unwatermarked direct URL defeats
      // the purpose of the watermark endpoint and leaks unprotected
      // generated audio.
      const message = error instanceof Error ? error.message : 'Download failed';
      emit('custom.message', {
        message: sanitizeUiText(`Secure download failed: ${message}`),
        severity: 'error',
        category: 'system',
        channel: 'toast',
      });
    } finally {
      setIsDownloading(false);
    }
  }, [activeUrl, isDownloading, backendBaseUrl, generationEngine, generationVoiceId, emit]);

  const handleSaveToDrive = useCallback(async () => {
    if (!audioUrl || isSavingToDrive) return;
    setIsSavingToDrive(true);
    setDriveNotice('');
    setDriveNoticeTone('success');
    try {
      const user = useAuthStore.getState().user;
      if (!user || !user.uid) {
        throw new Error('Sign in with Google first.');
      }

      let driveTokenResult = await getDriveProviderToken();
      if (!driveTokenResult.ok) {
        if (driveTokenResult.status === 'needs_consent') {
          await reconsentDriveScopes();
        } else {
          await connectDriveIdentity();
        }
        driveTokenResult = await getDriveProviderToken();
      }

      if (!driveTokenResult.ok || !driveTokenResult.token) {
        throw new Error(driveTokenResult.message || 'Google Drive authorization failed.');
      }

      const audioResponse = await fetch(audioUrl, { cache: 'no-store' });
      if (!audioResponse.ok) {
        throw new Error('Unable to read the generated audio file.');
      }
      const audioBlob = await audioResponse.blob();
      const extension = audioBlob.type.includes('mpeg') ? 'mp3' : 'audio';
      const formData = new FormData();
      formData.set('googleAccessToken', driveTokenResult.token);
      formData.set('fileName', `voiceflow_${Date.now()}.${extension}`);
      formData.set('file', new File([audioBlob], `voiceflow_${Date.now()}.${extension}`, { type: audioBlob.type || 'audio/mpeg' }));

      const exportResponse = await fetch(`${backendBaseUrl}/studio/tts/export/drive`, {
        method: 'POST',
        body: formData,
      });
      const exportPayload = await exportResponse.json().catch(() => null) as { fileName?: string; error?: string } | null;
      if (!exportResponse.ok) {
        throw new Error(exportPayload?.error || 'Drive export failed.');
      }

      setDriveNotice(exportPayload?.fileName ? `Saved to Drive as ${exportPayload.fileName}` : 'Saved to Google Drive');
      setDriveNoticeTone('success');
    } catch (error) {
      setDriveNotice(error instanceof Error ? error.message : 'Drive export failed.');
      setDriveNoticeTone('error');
    } finally {
      setIsSavingToDrive(false);
    }
  }, [audioUrl, isSavingToDrive]);

  React.useImperativeHandle(ref, () => ({
    seek: (time: number) => {
      const el = audioRef.current;
      if (el && Number.isFinite(time)) {
        el.currentTime = time;
        setCurrentTime(time);
      }
    },
    saveToDrive: () => handleSaveToDrive(),
    play: () => {
      audioRef.current?.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    },
    pause: () => {
      audioRef.current?.pause();
      setIsPlaying(false);
    },
    reset: () => handleReset(),
    download: () => handleSecureDownload(),
  }));

  // Compute seek bar fill percentage
  const seekProgress = duration > 0 ? (currentTime / duration) * 100 : 0;

  if (isVisualHidden) {
    return (
      <div className="hidden pointer-events-none">
        {canRender ? (
          <audio
            ref={audioRef}
            src={activeUrl || undefined}
            onTimeUpdate={handleTimeUpdate}
            onLoadedMetadata={handleLoaded}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={() => {
              setIsPlaying(false);
              if (liveIndex >= 0) {
                advanceLiveQueue(true);
              }
            }}
            onWaiting={() => setIsBuffering(true)}
            onCanPlay={() => setIsBuffering(false)}
            // perf: preload="metadata" downloads only the audio file's
            // header, not the entire file. Prevents bandwidth waste
            // when the user may never hit play. (PF-016)
            preload="metadata"
            crossOrigin="anonymous"
          />
        ) : null}
      </div>
    );
  }

  return (
    <div
      className="vf-audio-player w-full rounded-[24px] border border-[color:var(--vf-border)]/50 p-5 sm:p-6 bg-[color:var(--vf-surface)] shadow-[0_16px_40px_rgba(0,0,0,0.12),inset_0_1px_1px_rgba(255,255,255,0.06)] hover:shadow-[0_24px_50px_rgba(0,0,0,0.18)] transition-all duration-300 relative overflow-hidden"
    >
      {/* Dynamic Background Glow Overlay */}
      <div 
        className="absolute -inset-10 opacity-30 blur-3xl pointer-events-none transition-all duration-1000"
        style={{
          background: 'radial-gradient(circle at bottom, var(--vf-brand-accent-primary, #38e8d0) 0%, transparent 70%)',
        }}
      />

      {canRender ? (
        <audio
          ref={audioRef}
          src={activeUrl || undefined}
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={handleLoaded}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            setIsPlaying(false);
            if (liveIndex >= 0) {
              advanceLiveQueue(true);
            }
          }}
          onWaiting={() => setIsBuffering(true)}
          onCanPlay={() => setIsBuffering(false)}
          // perf: preload="metadata" downloads only the audio file's
          // header, not the entire file. (PF-016)
          preload="metadata"
          crossOrigin="anonymous"
        />
      ) : null}

      {/* Header Info */}
      <div className="mb-4.5 flex items-center justify-between gap-3 relative z-10">
        <div>
          <h3 className="text-[13px] font-black text-[color:var(--vf-text)] tracking-wider uppercase">Generated Audio Stream</h3>
          <div className="mt-1.5 flex items-center gap-2">
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest"
              style={{
                background: 'rgba(234, 179, 8, 0.15)',
                color: '#ca8a04',
                border: '1px solid rgba(234, 179, 8, 0.3)',
              }}
              title="This audio is AI-generated synthetic speech"
            >
              AI-Generated
            </span>
            {liveIndex >= 0 ? (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-black uppercase tracking-wider"
                style={{
                  background: 'rgba(56, 232, 208, 0.12)',
                  color: 'var(--vf-brand-accent-primary, #38e8d0)',
                  border: '1px solid rgba(56, 232, 208, 0.25)',
                  boxShadow: '0 0 10px var(--vf-accent-primary-glow)',
                }}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                Live Chunk {liveIndex + 1}
              </span>
            ) : (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-black uppercase tracking-wider"
                style={{
                  background: 'rgba(79, 124, 255, 0.12)',
                  color: 'var(--vf-brand-accent-secondary, #4f7cff)',
                  border: '1px solid rgba(79, 124, 255, 0.25)',
                }}
              >
                Final Production Wave
              </span>
            )}
            {isGenerating ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-widest text-[color:var(--vf-accent-tertiary)] animate-pulse">
                <Loader2 size={10} className="animate-spin" /> Rendering AI Voice
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {/* Visualizer */}
      <div
        className="rounded-xl flex items-center justify-center overflow-hidden mb-4 relative z-10"
        style={{
          height: '112px',
          border: '1px solid color-mix(in srgb, var(--vf-border) 45%, transparent)',
        }}
      >
        {!isPlaying && currentTime === 0 && (
          <div className="absolute inset-0 flex items-center justify-center text-[color:var(--vf-text-muted)]/80 text-xs font-black uppercase tracking-wider z-20 pointer-events-none">
            Click play to verify audio
          </div>
        )}
        <Visualizer audioElement={audioRef.current} isPlaying={isPlaying} height={112} />
      </div>

      {/* Seek Timeline */}
      <div className="flex items-center gap-3.5 text-xs font-mono mb-4.5 text-[color:var(--vf-text-muted)] relative z-10 select-none">
        <span className="w-9 text-right font-black tabular-nums">{formatTime(currentTime)}</span>
        <div className="flex-1 relative h-6 flex items-center group/timeline">
          <div className="absolute inset-x-0 h-1.5 rounded-full bg-[color:var(--vf-surface-soft)] border border-[color:var(--vf-border)]/40 transition-all duration-300 group-hover/timeline:h-2" />
          <div
            className="absolute left-0 h-1.5 rounded-full transition-all duration-300 group-hover/timeline:h-2"
            style={{
              width: `${seekProgress}%`,
              background: `linear-gradient(90deg, var(--vf-brand-accent-secondary, #4f7cff) 0%, var(--vf-brand-accent-primary, #38e8d0) 100%)`,
              boxShadow: '0 0 10px var(--vf-accent-primary-glow)',
            }}
          />
          <input
            type="range"
            min={0}
            max={duration || 0}
            step="0.01"
            value={Math.min(currentTime, duration || 0)}
            onChange={handleSeek}
            aria-label="Seek playback"
            className="vf-audio-seek absolute inset-x-0 w-full h-6 opacity-0 cursor-pointer"
            style={{ zIndex: 12 }}
          />
          {/* Glowing Seek Thumb */}
          <div
            className="absolute top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-[color:var(--vf-accent-primary)] shadow-[0_0_10px_var(--vf-accent-primary-glow)] scale-90 group-hover/timeline:scale-110 pointer-events-none transition-all duration-200"
            style={{
              left: `calc(${seekProgress}% - 7px)`,
              zIndex: 10,
            }}
          />
        </div>
        <span className="w-9 font-black tabular-nums">{formatTime(duration)}</span>
      </div>

      {/* Control Actions Row */}
      <div className="flex items-center justify-between gap-4 flex-wrap relative z-10">
        
        {/* Playback Controls */}
        <div className="flex items-center gap-2.5">
          {/* Skip Back */}
          <button
            onClick={() => {
              const el = audioRef.current;
              if (el) el.currentTime = Math.max(0, el.currentTime - TRANSPORT_SKIP_SECONDS);
            }}
            className="p-2.5 rounded-xl text-[color:var(--vf-text)] border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] transition-all duration-300 hover:scale-105 hover:bg-[color:var(--vf-surface-soft)]/60 hover:text-[color:var(--vf-text)] hover:border-[color:var(--vf-accent-primary)]/40 active:scale-95 shadow-sm cursor-pointer"
            title="-5s"
          >
            <SkipBack size={15} />
          </button>
          
          {/* Play / Pause Toggle button */}
          <button
            onClick={togglePlay}
            className={`w-12.5 h-12.5 rounded-full flex items-center justify-center transition-all duration-300 transform hover:scale-105 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed`}
            disabled={!canRender}
            title={isPlaying ? 'Pause' : 'Play'}
            style={{
              background: 'linear-gradient(135deg, var(--vf-brand-accent-primary, #38e8d0) 0%, var(--vf-brand-accent-secondary, #4f7cff) 100%)',
              color: 'var(--vf-bg, #0c1017)',
              boxShadow: isPlaying
                ? '0 0 20px var(--vf-accent-primary-glow), 0 4px 12px var(--vf-accent-secondary-glow)'
                : '0 4px 12px rgba(0, 0, 0, 0.15)',
            }}
          >
            {isBuffering ? (
              <Loader2 size={18} className="animate-spin text-current" />
            ) : isPlaying ? (
              <Pause size={18} className="text-current fill-current" />
            ) : (
              <Play size={18} className="ml-0.5 text-current fill-current" />
            )}
          </button>

          {/* Skip Forward */}
          <button
            onClick={() => {
              const el = audioRef.current;
              if (!el || !duration) return;
              el.currentTime = Math.min(duration, el.currentTime + TRANSPORT_SKIP_SECONDS);
            }}
            className="p-2.5 rounded-xl text-[color:var(--vf-text)] border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] transition-all duration-300 hover:scale-105 hover:bg-[color:var(--vf-surface-soft)]/60 hover:text-[color:var(--vf-text)] hover:border-[color:var(--vf-accent-primary)]/40 active:scale-95 shadow-sm cursor-pointer"
            title="+5s"
          >
            <SkipForward size={15} />
          </button>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2.5">
          {/* Volume */}
          <div className="hidden sm:flex items-center gap-2 text-[color:var(--vf-text-muted)] border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] px-3 py-2 rounded-xl">
            <Volume2 size={14} className="shrink-0 text-slate-400" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                setVolume(val);
                if (audioRef.current) audioRef.current.volume = val;
              }}
              aria-label="Adjust volume"
              className="vf-audio-volume w-18 h-1 rounded-full appearance-none cursor-pointer bg-[color:var(--vf-border)]"
              style={{
                backgroundImage: `linear-gradient(90deg, var(--vf-brand-accent-primary, #38e8d0) ${volume * 100}%, transparent ${volume * 100}%)`,
              }}
            />
          </div>

          {/* AI-Generated disclosure badge */}
          <div className="inline-flex items-center gap-1 rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-400/80" title="This audio was created by AI voice synthesis">
            <svg className="h-2.5 w-2.5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z" clipRule="evenodd" />
            </svg>
            AI-Generated
          </div>

          {/* Save Local Download */}
          {activeUrl ? (
            <button
              onClick={() => { void handleSecureDownload(); }}
              disabled={isDownloading}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider text-[color:var(--vf-text)] border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] transition-all duration-300 hover:scale-105 hover:bg-[color:var(--vf-surface-soft)]/60 hover:border-[color:var(--vf-accent-primary)]/40 disabled:opacity-50 cursor-pointer"
              title="Download with watermark"
            >
              {isDownloading ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />}
              <span>Save</span>
            </button>
          ) : null}

          {/* Google Drive Export */}
          {canExportFinalAudio ? (
            <button
              onClick={() => { void handleSaveToDrive(); }}
              disabled={isSavingToDrive}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider text-[color:var(--vf-text)] border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] transition-all duration-300 hover:scale-105 hover:bg-[color:var(--vf-surface-soft)]/60 hover:border-[color:var(--vf-accent-primary)]/40 disabled:opacity-50 cursor-pointer"
              title="Save to Google Drive"
            >
              {isSavingToDrive ? <Loader2 size={12} className="animate-spin" /> : <GoogleDriveIcon />}
              <span>Drive</span>
            </button>
          ) : null}

          {/* Reset Generation */}
          <button
            onClick={handleReset}
            className="p-2.5 rounded-xl text-[color:var(--vf-text-muted)] border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] transition-all duration-300 hover:text-rose-400 hover:scale-105 hover:border-rose-500/20 active:scale-95 cursor-pointer"
            title="Reset / New Generation"
          >
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {/* Drive Export Alerts/Notices */}
      {driveNotice ? (
        <div className={`mt-3.5 flex items-center gap-2 text-xs border border-[color:var(--vf-border)]/30 px-3 py-2 rounded-lg ${driveNoticeTone === 'success' ? 'bg-emerald-500/5 text-emerald-300/90' : 'bg-rose-500/5 text-rose-300/90'} relative z-10 animate-in fade-in slide-in-from-bottom-1 duration-200`}>
          {driveNoticeTone === 'success' ? (
            <Check size={12} className="text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle size={12} className="text-rose-400 shrink-0" />
          )}
          <span className="font-medium tracking-wide">{driveNotice}</span>
        </div>
      ) : null}
    </div>
  );
});