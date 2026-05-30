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
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import {
  connectDriveIdentity,
  getDriveProviderToken,
  reconsentDriveScopes,
} from '@services/driveAuthService';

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

const base64ToBlobUrl = (audioBase64?: string, contentType?: string): string | null => {
  const safe = String(audioBase64 || '').trim();
  if (!safe) return null;
  try {
    const binary = atob(safe);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    const blob = new Blob([bytes], { type: contentType || 'audio/wav' });
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
};

const arrayBufferToBase64 = (buffer: ArrayBuffer): string => {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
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

  const audioRef = useRef<HTMLAudioElement>(null);
  const livePlaybackStateRef = useRef(livePlaybackState);
  const lastAutoplayedLiveIndexRef = useRef(-1);
  const lastConsumedAutoplayNonceRef = useRef(0);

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
        URL.revokeObjectURL(url);
      } catch {
        // Ignore invalid or already-revoked object URLs.
      }
    });
  }, []);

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
    const preparedChunks = liveChunks.flatMap((chunk) => {
      const directUrl = String(chunk.audioObjectUrl || '').trim();
      const resolvedUrl = directUrl || base64ToBlobUrl(chunk.audioBase64, chunk.contentType);
      if (!resolvedUrl) return [];
      const sessionKey = resolveLivePlaybackSessionKey({
        jobId: chunk.jobId,
        ...(chunk.sessionEpoch === undefined ? {} : { sessionEpoch: chunk.sessionEpoch }),
      });
      if (!sessionKey) {
        revokeObjectUrls([resolvedUrl]);
        return [];
      }
      return [{
        index: Math.max(0, Math.floor(Number(chunk.index) || 0)),
        sessionKey,
        url: resolvedUrl,
        revokeOnRelease: true,
      }];
    });
    if (preparedChunks.length <= 0) return;
    setLivePlaybackState((previousState) => {
      const appended = appendLivePlaybackChunks(previousState, preparedChunks);
      revokeObjectUrls(appended.revokedUrls);
      return appended.state;
    });
  }, [isLiveStreaming, liveChunks, revokeObjectUrls]);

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
    };
  }, [revokeObjectUrls]);

  const togglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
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
    if (autoplay && advanced.state.currentEntry && audioRef.current) {
      audioRef.current.src = advanced.state.currentEntry.url;
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => setIsPlaying(false));
    }
  }, [revokeObjectUrls]);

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
      // Fetch the audio blob from the active URL
      const audioResponse = await fetch(activeUrl, { cache: 'no-store' });
      if (!audioResponse.ok) throw new Error('Unable to read audio.');
      const audioBuffer = await audioResponse.arrayBuffer();
      const audioBase64 = arrayBufferToBase64(audioBuffer);

      // Check authentication
      const user = useAuthStore.getState().user;
      if (!user || !user.uid) throw new Error('Not authenticated');

      // Call backend watermark endpoint
      const watermarkUrl = `${backendBaseUrl}/studio/tts/download/watermark`;
      const wmResponse = await fetch(watermarkUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          audioBase64,
          engine: generationEngine,
          voiceId: generationVoiceId,
        }),
      });

      if (!wmResponse.ok) {
        // Fallback to direct download if watermark fails
        throw new Error('Watermark service unavailable');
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
    } catch {
      // Fallback: direct download without watermark
      if (activeUrl) {
        const a = document.createElement('a');
        a.href = activeUrl;
        a.download = `vflow_${Date.now()}.mp3`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
    } finally {
      setIsDownloading(false);
    }
  }, [activeUrl, isDownloading, backendBaseUrl, generationEngine, generationVoiceId]);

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
            preload="auto"
            crossOrigin="anonymous"
          />
        ) : null}
      </div>
    );
  }

  return (
    <div
      className="vf-audio-player w-full rounded-3xl border border-white/[0.08] p-4 sm:p-6"
      style={{
        background: 'linear-gradient(135deg, rgba(10, 17, 40, 0.75) 0%, rgba(7, 15, 32, 0.80) 50%, rgba(10, 17, 40, 0.75) 100%)',
        backdropFilter: 'blur(20px) saturate(130%)',
        WebkitBackdropFilter: 'blur(20px) saturate(130%)',
        boxShadow: '0 0 40px rgba(56, 232, 208, 0.06), 0 20px 60px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.04)',
      }}
    >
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
          preload="auto"
          crossOrigin="anonymous"
        />
      ) : null}

      {/* Header */}
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-100 tracking-wide">Generated Audio</h3>
          <div className="mt-1 flex items-center gap-2 text-[11px] uppercase tracking-[0.22em]">
            {liveIndex >= 0 ? (
              <span
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold"
                style={{
                  background: 'rgba(56, 232, 208, 0.12)',
                  color: 'var(--vf-brand-accent-primary, #38e8d0)',
                  border: '1px solid rgba(56, 232, 208, 0.2)',
                  boxShadow: '0 0 8px rgba(56, 232, 208, 0.15)',
                }}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                Live Chunk {liveIndex + 1}
              </span>
            ) : (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold"
                style={{
                  background: 'rgba(255, 183, 107, 0.12)',
                  color: 'var(--vf-brand-accent-tertiary, #ffb76b)',
                  border: '1px solid rgba(255, 183, 107, 0.2)',
                }}
              >
                Final Output
              </span>
            )}
            {isGenerating ? (
              <span className="inline-flex items-center gap-1" style={{ color: 'var(--vf-brand-accent-tertiary, #ffb76b)' }}>
                <Loader2 size={11} className="animate-spin" /> Rendering
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {/* Visualizer */}
      <div
        className="rounded-2xl flex items-center justify-center overflow-hidden mb-4 relative"
        style={{
          height: '112px',
          background: 'rgba(15, 23, 42, 0.5)',
          border: '1px solid rgba(255, 255, 255, 0.04)',
        }}
      >
        {!isPlaying && currentTime === 0 && (
          <div className="absolute inset-0 flex items-center justify-center text-slate-500 text-sm font-medium z-10"
            style={{ pointerEvents: 'none' }}
          >
            Press Play to listen
          </div>
        )}
        <Visualizer audioElement={audioRef.current} isPlaying={isPlaying} height={112} />
      </div>

      {/* Seek Bar */}
      <div className="flex items-center gap-3 text-xs font-mono mb-4" style={{ color: 'rgba(148, 163, 184, 0.9)' }}>
        <span className="w-10 text-right tabular-nums">{formatTime(currentTime)}</span>
        <div className="flex-1 relative h-6 flex items-center">
          <div className="absolute inset-x-0 h-[6px] rounded-full" style={{ background: 'rgba(30, 41, 59, 0.8)' }} />
          <div
            className="absolute left-0 h-[6px] rounded-full"
            style={{
              width: `${seekProgress}%`,
              background: `linear-gradient(90deg, var(--vf-brand-accent-primary, #38e8d0) 0%, var(--vf-brand-accent-tertiary, #ffb76b) 100%)`,
              boxShadow: '0 0 8px rgba(56, 232, 208, 0.3)',
            }}
          />
          <input
            type="range"
            min={0}
            max={duration || 0}
            step="0.01"
            value={Math.min(currentTime, duration || 0)}
            onChange={handleSeek}
            className="vf-audio-seek absolute inset-x-0 w-full h-6 opacity-0 cursor-pointer"
            style={{ zIndex: 2 }}
          />
          {/* Visible thumb */}
          <div
            className="absolute top-1/2 -translate-y-1/2 w-4 h-4 rounded-full pointer-events-none"
            style={{
              left: `calc(${seekProgress}% - 8px)`,
              background: 'white',
              border: '2px solid var(--vf-brand-accent-primary, #38e8d0)',
              boxShadow: '0 0 8px var(--vf-brand-accent-primary, #38e8d0), 0 2px 4px rgba(0, 0, 0, 0.3)',
              transition: 'left 0.05s linear',
              zIndex: 1,
            }}
          />
        </div>
        <span className="w-10 tabular-nums">{formatTime(duration)}</span>
      </div>

      {/* Controls */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        {/* Transport */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              const el = audioRef.current;
              if (el) el.currentTime = Math.max(0, el.currentTime - TRANSPORT_SKIP_SECONDS);
            }}
            className="p-2.5 rounded-xl text-slate-300 transition-all duration-200 hover:scale-110 hover:text-white"
            style={{ border: '1px solid rgba(255, 255, 255, 0.08)', background: 'rgba(255, 255, 255, 0.03)' }}
            title="-5s"
          >
            <SkipBack size={18} />
          </button>
          <button
            onClick={togglePlay}
            className={`w-14 h-14 rounded-full flex items-center justify-center transition-all duration-200 hover:scale-105 ${isPlaying ? 'vf-play-btn-active' : ''}`}
            disabled={!canRender}
            title={isPlaying ? 'Pause' : 'Play'}
            style={{
              background: 'linear-gradient(135deg, var(--vf-brand-accent-tertiary, #ffb76b) 0%, #f59e0b 100%)',
              color: '#0f172a',
              boxShadow: isPlaying
                ? '0 0 24px rgba(255, 183, 107, 0.4), 0 8px 24px rgba(255, 183, 107, 0.25)'
                : '0 8px 20px rgba(255, 183, 107, 0.2)',
            }}
          >
            {isBuffering ? <Loader2 size={22} className="animate-spin" /> : isPlaying ? <Pause size={24} /> : <Play size={24} className="ml-0.5" />}
          </button>
          <button
            onClick={() => {
              const el = audioRef.current;
              if (!el || !duration) return;
              el.currentTime = Math.min(duration, el.currentTime + TRANSPORT_SKIP_SECONDS);
            }}
            className="p-2.5 rounded-xl text-slate-300 transition-all duration-200 hover:scale-110 hover:text-white"
            style={{ border: '1px solid rgba(255, 255, 255, 0.08)', background: 'rgba(255, 255, 255, 0.03)' }}
            title="+5s"
          >
            <SkipForward size={18} />
          </button>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-3">
          {/* Volume */}
          <div className="hidden sm:flex items-center gap-2 text-slate-400">
            <Volume2 size={16} />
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
              className="vf-audio-volume w-20 h-1 rounded-full appearance-none cursor-pointer"
              style={{ background: `linear-gradient(90deg, var(--vf-brand-accent-primary, #38e8d0) ${volume * 100}%, rgba(30, 41, 59, 0.8) ${volume * 100}%)` }}
            />
          </div>

          {/* Download */}
          {activeUrl ? (
            <button
              onClick={() => { void handleSecureDownload(); }}
              disabled={isDownloading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-100 transition-all duration-200 hover:scale-105 disabled:opacity-50"
              style={{
                border: '1px solid rgba(255, 255, 255, 0.08)',
                background: 'rgba(255, 255, 255, 0.04)',
              }}
              title="Download with watermark"
            >
              {isDownloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
              Save
            </button>
          ) : null}

          {/* Drive */}
          {canExportFinalAudio ? (
            <button
              onClick={() => { void handleSaveToDrive(); }}
              disabled={isSavingToDrive}
              className="inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-slate-100 transition-all duration-200 hover:scale-105 disabled:opacity-60"
              style={{
                border: '1px solid rgba(255, 255, 255, 0.08)',
                background: 'rgba(255, 255, 255, 0.04)',
              }}
              title="Save to Google Drive"
            >
              {isSavingToDrive ? <Loader2 size={14} className="animate-spin" /> : <GoogleDriveIcon />}
              Drive
            </button>
          ) : null}

          {/* Reset */}
          <button
            onClick={handleReset}
            className="p-2 rounded-xl text-slate-300 transition-all duration-200 hover:text-rose-400 hover:scale-110"
            style={{
              border: '1px solid rgba(255, 255, 255, 0.08)',
              background: 'rgba(255, 255, 255, 0.03)',
            }}
            title="Reset / New Generation"
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      {/* Drive Notice */}
      {driveNotice ? (
        <div className={`mt-3 flex items-center gap-1.5 text-[11px] ${driveNoticeTone === 'success' ? 'text-slate-300' : 'text-rose-300'}`}>
          {driveNoticeTone === 'success'
            ? <Check size={12} className="text-emerald-400" />
            : <AlertCircle size={12} className="text-rose-400" />}
          <span>{driveNotice}</span>
        </div>
      ) : null}
    </div>
  );
});