"use client";

import { motion, AnimatePresence } from "framer-motion";
import { GlassPanel } from "@/ui/GlassPanel";
import { cn } from "@/ui/cn";
import { spring } from "@/ui/motion";
import {
  Play, Pause, ListMusic, Sparkles, Loader2,
} from "lucide-react";
import { useRef, useState, useEffect } from "react";

type DockStatus = "idle" | "generating" | "playing" | "paused" | "error";

interface GenerationDockProps {
  status: DockStatus;
  progress: number;
  audioUrl: string | null;
  queueLength: number;
  onGenerate: () => void;
  onPlay: () => void;
  onPause: () => void;
  onStop: () => void;
  onDownload: () => void;
  onOpenQueue: () => void;
  disabled?: boolean;
  errorMessage?: string | undefined;
  currentTime?: number;
  duration?: number;
  onSeek?: (time: number) => void;
  onSaveToDrive?: () => void;
  isInline?: boolean;
  driveNotice?: string;
  driveNoticeTone?: "success" | "error";
  isSavingToDrive?: boolean;
  isDownloading?: boolean;
  // snap-control props (passed from parent but not rendered here — handled above in editor)
  charCount?: number;
  maxChars?: number;
  isQueueEnabled?: boolean;
  onToggleQueue?: () => void;
  queueToggleDisabled?: boolean;
  isMultiSpeakerEnabled?: boolean;
  onToggleMultiSpeaker?: () => void;
}

const STATUS_LABELS: Record<DockStatus, string> = {
  idle: "Workspace Ready",
  generating: "Synthesizing AI Speech…",
  playing: "Playing Audio",
  paused: "Paused",
  error: "Error",
};

const STATUS_COLORS: Record<DockStatus, string> = {
  idle: "bg-slate-500/60",
  generating: "bg-cyan-400 animate-ping",
  playing: "bg-emerald-400 animate-pulse",
  paused: "bg-amber-400/80",
  error: "bg-rose-500",
};

export function GenerationDock({
  status,
  progress,
  audioUrl,
  queueLength,
  onGenerate,
  onPlay,
  onPause,
  onStop,
  onDownload,
  onOpenQueue,
  disabled = false,
  errorMessage,
  currentTime: propCurrentTime,
  duration: propDuration,
  onSeek,
  onSaveToDrive,
  isInline,
  driveNotice,
  driveNoticeTone,
  isSavingToDrive,
  isDownloading: propIsDownloading,
  charCount,
  maxChars,
  isQueueEnabled,
  onToggleQueue,
  queueToggleDisabled,
  isMultiSpeakerEnabled,
  onToggleMultiSpeaker,
}: GenerationDockProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [localCurrentTime, setLocalCurrentTime] = useState(0);
  const [localDuration, setLocalDuration] = useState(0);
  const [volume, setVolume] = useState(80);
  const [isMuted, setIsMuted] = useState(false);

  const currentTime = propCurrentTime !== undefined ? propCurrentTime : localCurrentTime;
  const duration = propDuration !== undefined ? propDuration : localDuration;
  const hasAudio = !!audioUrl;
  const isActivePlayback = status === "playing" || status === "paused";

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume / 100;
    }
  }, [volume, isMuted]);

  useEffect(() => {
    if (!audioRef.current) return;
    if (status === "playing") {
      audioRef.current.play().catch((err) => console.error("Audio play failed:", err));
    } else if (status === "paused" || status === "idle") {
      audioRef.current.pause();
    }
  }, [status, audioUrl]);

  // ── Main action button (always Gen, shows loading while generating) ──────────────────
  const ActionButton = () => {
    const baseBtnClass = "group relative h-9 shrink-0 rounded-full px-5 text-[11px] font-black uppercase tracking-[0.08em] flex items-center gap-1.5 transition-all duration-200 transform active:scale-95 border select-none cursor-pointer";
    
    if (status === "generating") {
      return (
        <button
          type="button"
          onClick={onStop}
          title="Cancel generation"
          className={cn(
            baseBtnClass,
            "bg-rose-500/10 hover:bg-rose-500/18 text-rose-400 border-rose-500/30 shadow-[0_0_12px_rgba(239,68,68,0.15)] hover:border-rose-500/40"
          )}
        >
          <Loader2 className="h-3.5 w-3.5 text-rose-400 animate-spin" />
          <span>Gen</span>
        </button>
      );
    }
    
    return (
      <button
        type="button"
        onClick={onGenerate}
        disabled={disabled}
        title="Generate audio"
        className={cn(
          baseBtnClass,
          "bg-white/[0.03] text-slate-300 border-white/10 hover:bg-white/[0.06] hover:text-white hover:border-white/15",
          "disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none"
        )}
      >
        <Sparkles className="h-3.5 w-3.5 text-slate-400 group-hover:text-white group-hover:animate-pulse" />
        <span>Gen</span>
      </button>
    );
  };

  return (
    <div
      data-testid="studio-generate-dock"
      className="w-full shrink-0 relative z-10 bg-transparent border-t-0 shadow-none px-3 md:px-6 py-2 transition-all duration-300 animate-in fade-in duration-300"
    >
      <div className="max-w-5xl mx-auto w-full flex items-center gap-3.5 bg-slate-950/70 border border-white/[0.08] backdrop-blur-2xl rounded-2xl shadow-[0_12px_36px_rgba(0,0,0,0.65),inset_0_1px_1px_rgba(255,255,255,0.05),0_0_24px_rgba(6,182,212,0.04)] px-4.5 py-3">
        
        {/* Left: Distinct Pill Primary Control Button */}
        <ActionButton />

        {/* Right: Unified wide capsule with glowing border */}
        <div className="flex-1 flex items-center gap-3 md:gap-4 bg-slate-950/50 border border-[#3bd6c6]/20 shadow-[0_0_15px_rgba(59,214,198,0.06),inset_0_1px_1px_rgba(255,255,255,0.04)] rounded-full px-4.5 py-2.5 min-w-0">
          
          {/* Status block: indicator dot + bold status label (only if no audio loaded/available) */}
          {!hasAudio && (
            <div className="flex items-center gap-2 shrink-0 select-none">
              <span className="relative flex h-2 w-2 shrink-0">
                <span className={cn("absolute inset-0 rounded-full animate-ping opacity-60", STATUS_COLORS[status])} />
                <span className={cn("relative inline-flex rounded-full h-2 w-2", STATUS_COLORS[status])} />
              </span>
              <span className="uppercase text-[10px] tracking-[0.08em] font-black font-sans text-slate-200">
                {status === "error" ? (errorMessage || "Generation failed") : STATUS_LABELS[status]}
              </span>
            </div>
          )}

          {/* Symmetrical Play/Pause button inside the capsule */}
          {hasAudio && (
            <button
              type="button"
              onClick={status === "playing" ? onPause : onPlay}
              className="w-7 h-7 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-950 flex items-center justify-center transition-all shadow-[0_0_8px_rgba(59,214,198,0.4)] shrink-0 active:scale-90"
              title={status === "playing" ? "Pause" : "Play"}
            >
              {status === "playing" ? (
                <Pause className="h-3 w-3 fill-slate-950 text-slate-950" />
              ) : (
                <Play className="ml-0.5 h-3 w-3 fill-slate-950 text-slate-950" />
              )}
            </button>
          )}

          {/* Symmetrical Time Indicator Badge (Left of track) */}
          {hasAudio && duration > 0 && (
            <span className="hidden md:inline font-mono text-[9px] font-bold text-slate-500 tabular-nums shrink-0">
              {formatTime(currentTime)}
            </span>
          )}

          {/* Symmetrical timeline seek track progress fill */}
          <div 
            className="flex-1 relative h-2.5 rounded-full bg-white/[0.04] border border-white/[0.03] cursor-pointer flex items-center group/track"
            onClick={(e) => {
              if (!onSeek || duration <= 0) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const clickX = e.clientX - rect.left;
              const width = rect.width;
              const percentage = Math.max(0, Math.min(1, clickX / width));
              onSeek(percentage * duration);
            }}
          >
            {/* Background track fill */}
            <div className="absolute inset-y-0.5 left-0.5 right-0.5 rounded-full overflow-hidden bg-black/20 pointer-events-none">
              <motion.div
                className={cn(
                  "h-full rounded-full",
                  status === "generating"
                    ? "bg-gradient-to-r from-cyan-400 via-blue-400 to-indigo-500 shadow-[0_0_8px_rgba(6,182,212,0.6)]"
                    : status === "error"
                      ? "bg-gradient-to-r from-rose-500 to-red-600"
                      : "bg-gradient-to-r from-[#3bd6c6] to-blue-500 shadow-[0_0_8px_rgba(59,214,198,0.35)]",
                )}
                initial={{ width: "0%" }}
                animate={{
                  width: `${status === "generating" ? Math.max(progress, 5) : hasAudio && duration > 0 ? (currentTime / duration) * 100 : 0}%`
                }}
                transition={spring.layout}
              />
              {status === "generating" && (
                <motion.div
                  className="absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                  animate={{ x: ["-6rem", "100vw"] }}
                  transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
                />
              )}
            </div>

            {/* Glowing seek knob cursor thumb */}
            {!disabled && (status === "generating" || (hasAudio && duration > 0)) && (
              <motion.div
                className="absolute w-3.5 h-3.5 -ml-1.75 rounded-full bg-white border border-cyan-400 shadow-[0_0_8px_#22d3ee,0_0_12px_#3bd6c6] pointer-events-none z-20 flex items-center justify-center cursor-grab active:cursor-grabbing"
                animate={{
                  left: `${status === "generating" ? Math.max(progress, 5) : duration > 0 ? (currentTime / duration) * 100 : 0}%`
                }}
                transition={spring.layout}
              >
                <div className="w-1.5 h-1.5 bg-cyan-500 rounded-full" />
              </motion.div>
            )}
          </div>

          {/* Symmetrical Time Indicator Badge (Right of track) */}
          {hasAudio && duration > 0 && (
            <span className="hidden md:inline font-mono text-[9px] font-bold text-slate-500 tabular-nums shrink-0">
              {formatTime(duration)}
            </span>
          )}

          {/* Symmetrical compact display badge on smaller screens */}
          {hasAudio && duration > 0 && (
            <span className="md:hidden font-mono text-[9.5px] font-semibold text-cyan-400 bg-cyan-500/10 border border-cyan-500/20 px-1.5 py-0.5 rounded-md tabular-nums shrink-0">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          )}

          {/* Symmetrical list button grouped inside the capsule right-aligned */}
          <div className="flex items-center shrink-0">
            {/* Circular list history button */}
            <button
              type="button"
              onClick={onOpenQueue}
              title="Open history"
              className={cn(
                "h-7 w-7 rounded-lg flex items-center justify-center transition-all duration-200 border transform active:scale-95 cursor-pointer",
                queueLength > 0
                  ? "border-cyan-500/30 bg-cyan-500/10 text-cyan-300 shadow-[0_0_8px_rgba(6,182,212,0.25)]"
                  : "border-white/[0.08] bg-white/[0.04] text-slate-400 hover:text-white hover:bg-white/[0.08]"
              )}
            >
              <ListMusic className="h-3.5 w-3.5 shrink-0" />
            </button>
          </div>

        </div>
      </div>

      {/* Hidden audio element */}
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          onTimeUpdate={() => {
            if (audioRef.current) setLocalCurrentTime(audioRef.current.currentTime);
          }}
          onLoadedMetadata={() => {
            if (audioRef.current) setLocalDuration(audioRef.current.duration);
          }}
          onEnded={onPause}
        />
      )}
    </div>
  );
}
