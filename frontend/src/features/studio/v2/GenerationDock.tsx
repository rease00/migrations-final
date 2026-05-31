"use client";

import { motion, AnimatePresence } from "framer-motion";
import { GlassPanel } from "@/ui/GlassPanel";
import { cn } from "@/ui/cn";
import { spring } from "@/ui/motion";
import {
  Play, Pause, ListMusic, Sparkles, Loader2, ChevronUp, ChevronDown,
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
  isExpanded?: boolean;
  onToggleExpand?: () => void;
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
  generating: "bg-[color:var(--vf-accent-primary)] animate-ping",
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
  isExpanded,
  onToggleExpand,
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
          disabled
            ? "bg-[color:var(--vf-surface-soft)]/30 text-[color:var(--vf-text-muted)]/40 border-[color:var(--vf-border)]/30 opacity-40 cursor-not-allowed shadow-none"
            : "bg-gradient-to-r from-[color:var(--vf-accent-primary)]/20 via-[color:var(--vf-accent-secondary)]/15 to-[color:var(--vf-accent-primary)]/10 text-[color:var(--vf-accent-primary)] border-[color:var(--vf-accent-primary)]/35 shadow-[0_0_14px_var(--vf-accent-primary-glow)] hover:border-[color:var(--vf-accent-primary)]/60 hover:shadow-[0_0_20px_var(--vf-accent-primary-glow)]"
        )}
      >
        <Sparkles className={cn("h-3.5 w-3.5", disabled ? "text-[color:var(--vf-text-muted)]/40" : "text-[color:var(--vf-accent-primary)] group-hover:animate-pulse")} />
        <span>Gen</span>
      </button>
    );
  };

  return (
    <div
      data-testid="studio-generate-dock"
      className="w-full shrink-0 relative z-20 bg-transparent border-t-0 shadow-none px-3 md:px-6 py-2 transition-all duration-300 animate-in fade-in duration-300"
    >
      <div 
        className="max-w-5xl mx-auto w-full flex items-center gap-3.5 bg-[color:var(--vf-surface)]/50 border border-[color:var(--vf-border)]/45 backdrop-blur-3xl rounded-2xl shadow-[0_12px_36px_rgba(0,0,0,0.15),inset_0_1px_1px_rgba(255,255,255,0.05)] px-4.5 py-3 transition-all duration-300"
        style={{
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.08), 0 0 16px var(--vf-accent-primary-glow), inset 0 1px 0 rgba(255, 255, 255, 0.04)',
        }}
      >
        
        {/* Left: Distinct Pill Primary Control Button */}
        <ActionButton />

        {/* Right: Unified wide capsule with glowing border */}
        <div className="flex-1 flex items-center gap-3 md:gap-4 bg-[color:var(--vf-surface-soft)]/40 border border-[color:var(--vf-border)]/40 shadow-[0_4px_16px_rgba(0,0,0,0.06),inset_0_1px_1px_rgba(255,255,255,0.04)] rounded-full px-4.5 py-2.5 min-w-0">
          
          {/* Status block: indicator dot + bold status label (only if no audio loaded/available) */}
          {!hasAudio && (
            <div className="flex items-center gap-2 shrink-0 select-none">
              <span className="relative flex h-2 w-2 shrink-0">
                <span className={cn("absolute inset-0 rounded-full animate-ping opacity-60", STATUS_COLORS[status])} />
                <span className={cn("relative inline-flex rounded-full h-2 w-2", STATUS_COLORS[status])} />
              </span>
              <span className="uppercase text-[10px] tracking-[0.08em] font-black font-sans text-[color:var(--vf-text)]">
                {status === "error" ? (errorMessage || "Generation failed") : STATUS_LABELS[status]}
              </span>
            </div>
          )}

          {/* Symmetrical Play/Pause button inside the capsule */}
          {hasAudio && (
            <button
              type="button"
              onClick={status === "playing" ? onPause : onPlay}
              className="w-7 h-7 rounded-full bg-[color:var(--vf-accent-primary)] hover:brightness-110 hover:scale-105 active:scale-95 text-white flex items-center justify-center transition-all shadow-[0_0_8px_var(--vf-accent-primary-glow)] shrink-0 cursor-pointer"
              title={status === "playing" ? "Pause" : "Play"}
            >
              {status === "playing" ? (
                <Pause className="h-3 w-3 fill-white text-white" />
              ) : (
                <Play className="ml-0.5 h-3 w-3 fill-white text-white" />
              )}
            </button>
          )}

          {/* Symmetrical Time Indicator Badge (Left of track) */}
          {hasAudio && duration > 0 && (
            <span className="hidden md:inline font-mono text-[9px] font-bold text-[color:var(--vf-text-muted)] tabular-nums shrink-0">
              {formatTime(currentTime)}
            </span>
          )}

          {/* Symmetrical timeline seek track progress fill */}
          <div 
            className="flex-1 relative h-2 rounded-full bg-[color:var(--vf-surface-soft)] border border-[color:var(--vf-border)]/45 cursor-pointer flex items-center group/track transition-all duration-300 hover:h-2.5"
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
            <div className="absolute inset-y-0.5 left-0.5 right-0.5 rounded-full overflow-hidden bg-black/10 pointer-events-none">
              <motion.div
                className={cn(
                  "h-full rounded-full",
                  status === "generating"
                    ? "bg-gradient-to-r from-[color:var(--vf-accent-primary)] via-[color:var(--vf-accent-secondary)] to-[color:var(--vf-accent-tertiary)]"
                    : status === "error"
                      ? "bg-gradient-to-r from-rose-500 to-red-600"
                      : "bg-gradient-to-r from-[color:var(--vf-accent-primary)] to-[color:var(--vf-accent-secondary)]",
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
                className="absolute w-3 h-3 -ml-1.5 rounded-full bg-white border border-[color:var(--vf-accent-primary)] shadow-[0_0_8px_var(--vf-accent-primary-glow)] pointer-events-none z-20 flex items-center justify-center cursor-grab active:cursor-grabbing group-hover/track:scale-115 transition-transform duration-200"
                animate={{
                  left: `${status === "generating" ? Math.max(progress, 5) : duration > 0 ? (currentTime / duration) * 100 : 0}%`
                }}
                transition={spring.layout}
              >
                <div className="w-1.5 h-1.5 bg-[color:var(--vf-accent-primary)] rounded-full" />
              </motion.div>
            )}
          </div>

          {/* Symmetrical Time Indicator Badge (Right of track) */}
          {hasAudio && duration > 0 && (
            <span className="hidden md:inline font-mono text-[9px] font-bold text-[color:var(--vf-text-muted)] tabular-nums shrink-0">
              {formatTime(duration)}
            </span>
          )}

          {/* Symmetrical compact display badge on smaller screens */}
          {hasAudio && duration > 0 && (
            <span className="md:hidden font-mono text-[9.5px] font-semibold text-[color:var(--vf-accent-primary)] bg-[color:var(--vf-accent-primary-soft)]/10 border border-[color:var(--vf-accent-primary)]/20 px-1.5 py-0.5 rounded-md tabular-nums shrink-0">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          )}

          {/* Controls buttons grouped inside the capsule right-aligned */}
          <div className="flex items-center shrink-0 gap-1.5">
            {/* Circular list history button */}
            <button
              type="button"
              onClick={onOpenQueue}
              title="Open history"
              className={cn(
                "h-7 w-7 rounded-lg flex items-center justify-center transition-all duration-200 border transform active:scale-95 cursor-pointer",
                queueLength > 0
                  ? "border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)]/10 text-[color:var(--vf-accent-primary)] shadow-sm"
                  : "border-[color:var(--vf-border)]/50 bg-[color:var(--vf-surface-soft)]/50 text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] hover:bg-[color:var(--vf-surface)]/50"
              )}
            >
              <ListMusic className="h-3.5 w-3.5 shrink-0" />
            </button>

            {/* Symmetrical Expand/Collapse detailed visual audio player toggle */}
            {(hasAudio || status === "generating") && onToggleExpand && (
              <button
                type="button"
                onClick={onToggleExpand}
                title={isExpanded ? "Collapse detailed visualizer" : "Expand detailed visualizer"}
                className={cn(
                  "h-7 w-7 rounded-lg flex items-center justify-center transition-all duration-300 border transform active:scale-95 cursor-pointer",
                  isExpanded
                    ? "border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)]/10 text-[color:var(--vf-accent-primary)] shadow-[0_0_8px_var(--vf-accent-primary-glow)]"
                    : "border-[color:var(--vf-border)]/50 bg-[color:var(--vf-surface-soft)]/50 text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] hover:bg-[color:var(--vf-surface)]/50"
                )}
              >
                {isExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-current" />
                ) : (
                  <ChevronUp className="h-3.5 w-3.5 shrink-0 text-[color:var(--vf-text-muted)]" />
                )}
              </button>
            )}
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
