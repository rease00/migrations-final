
import { motion, useReducedMotion } from "motion/react";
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
  idle: "bg-slate-500/40",
  generating: "bg-[color:var(--vf-accent-primary)]",
  playing: "bg-emerald-400",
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
  const shouldReduceMotion = useReducedMotion() ?? false;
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
    const baseBtnClass = "group relative h-8 shrink-0 rounded-lg px-4 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all duration-150 border select-none cursor-pointer";
    
    if (status === "generating") {
      return (
        <button
          type="button"
          onClick={onStop}
          title="Cancel generation"
          className={cn(
            baseBtnClass,
            "bg-rose-500/10 text-rose-400 border-rose-500/25 hover:bg-rose-500/18"
          )}
        >
          <Loader2 className="h-3.5 w-3.5 text-rose-400 animate-spin" aria-hidden="true" />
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
            ? "bg-[color:var(--vf-surface-soft)]/30 text-[color:var(--vf-text-muted)]/40 border-[color:var(--vf-border)]/30 opacity-40 cursor-not-allowed"
            : "bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)] border-[color:var(--vf-accent-primary)]/30 hover:bg-[color:var(--vf-accent-primary-soft)]/70"
        )}
      >
        <Sparkles className={cn("h-3.5 w-3.5", disabled ? "text-[color:var(--vf-text-muted)]/40" : "text-[color:var(--vf-accent-primary)]")} aria-hidden="true" />
        <span>Gen</span>
      </button>
    );
  };

  return (
    <div
      data-testid="studio-generate-dock"
      className="w-full shrink-0 relative z-20 bg-transparent border-t-0 shadow-none px-3 md:px-6 py-2 transition-all duration-300"
    >
      <div 
        className="max-w-5xl mx-auto w-full flex items-center gap-3 bg-[color:var(--vf-surface)]/40 border border-[color:var(--vf-border)]/40 rounded-xl px-4 py-2.5 transition-all duration-200"
      >
        
        {/* Left: Distinct Pill Primary Control Button */}
        <ActionButton />

        {/* Right: Unified wide capsule with glowing border */}
        <div className="flex-1 flex items-center gap-3 md:gap-4 bg-[color:var(--vf-surface-soft)]/40 border border-[color:var(--vf-border)]/40 shadow-[0_4px_16px_rgba(0,0,0,0.06),inset_0_1px_1px_rgba(255,255,255,0.04)] rounded-full px-4.5 py-2.5 min-w-0">
          
          {/* Status block: indicator dot + bold status label (only if no audio loaded/available) */}
          {!hasAudio && (
            <div className="flex items-center gap-2 shrink-0 select-none">
              <span className={cn("inline-flex rounded-full h-2 w-2 shrink-0", STATUS_COLORS[status])} />
              <span className="uppercase text-xs tracking-[0.08em] font-black font-sans text-[color:var(--vf-text)]">
                {status === "error" ? (errorMessage || "Generation failed") : STATUS_LABELS[status]}
              </span>
            </div>
          )}

          {/* Symmetrical Play/Pause button inside the capsule */}
          {hasAudio && (
            <button
              type="button"
              onClick={status === "playing" ? onPause : onPlay}
              className="w-7 h-7 rounded-full bg-[color:var(--vf-accent-primary)] hover:brightness-110 active:scale-95 text-white flex items-center justify-center transition-all shrink-0 cursor-pointer"
              title={status === "playing" ? "Pause" : "Play"}
            >
              {status === "playing" ? (
                <Pause className="h-3 w-3 fill-white text-white" aria-hidden="true" />
              ) : (
                <Play className="ml-0.5 h-3 w-3 fill-white text-white" aria-hidden="true" />
              )}
            </button>
          )}

          {/* Symmetrical Time Indicator Badge (Left of track) */}
          {hasAudio && duration > 0 && (
            <span className="hidden md:inline font-mono text-xs font-bold text-[color:var(--vf-text-muted)] tabular-nums shrink-0">
              {formatTime(currentTime)}
            </span>
          )}

          {/* Symmetrical timeline seek track progress fill */}
          <div 
            className="flex-1 relative h-1.5 rounded-full bg-[color:var(--vf-surface-soft)] cursor-pointer flex items-center group/track transition-all duration-200 hover:h-2"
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
                key="dock-progress-fill"
                className={cn(
                  "h-full rounded-full",
                  status === "generating"
                    ? "bg-gradient-to-r from-[color:var(--vf-accent-primary)] to-[color:var(--vf-accent-secondary)]"
                    : status === "error"
                      ? "bg-rose-500/80"
                      : "bg-gradient-to-r from-[color:var(--vf-accent-primary)] to-[color:var(--vf-accent-secondary)]",
                )}
                initial={{ width: "0%" }}
                animate={{
                  width: `${status === "generating" ? Math.max(progress, 5) : hasAudio && duration > 0 ? (currentTime / duration) * 100 : 0}%`
                }}
                transition={shouldReduceMotion ? { duration: 0 } : spring.layout}
              />
            </div>

            {/* Glowing seek knob cursor thumb */}
            {!disabled && (status === "generating" || (hasAudio && duration > 0)) && (
              <motion.div
                className="absolute w-2.5 h-2.5 -ml-1.25 rounded-full bg-white border border-[color:var(--vf-accent-primary)] pointer-events-none z-20"
                animate={{
                  left: `${status === "generating" ? Math.max(progress, 5) : duration > 0 ? (currentTime / duration) * 100 : 0}%`
                }}
                transition={shouldReduceMotion ? { duration: 0 } : spring.layout}
              />
            )}
          </div>

          {/* Symmetrical Time Indicator Badge (Right of track) */}
          {hasAudio && duration > 0 && (
            <span className="hidden md:inline font-mono text-xs font-bold text-[color:var(--vf-text-muted)] tabular-nums shrink-0">
              {formatTime(duration)}
            </span>
          )}

          {/* Symmetrical compact display badge on smaller screens */}
          {hasAudio && duration > 0 && (
            <span className="md:hidden font-mono text-xs font-semibold text-[color:var(--vf-text-muted)] tabular-nums shrink-0">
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
                "h-7 w-7 rounded-lg flex items-center justify-center transition-all duration-150 border cursor-pointer",
                queueLength > 0
                  ? "border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)]/10 text-[color:var(--vf-accent-primary)]"
                  : "border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)]/30 text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] hover:bg-[color:var(--vf-surface)]/40"
              )}
            >
              <ListMusic className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>

            {/* Symmetrical Expand/Collapse detailed visual audio player toggle */}
            {(hasAudio || status === "generating") && onToggleExpand && (
              <button
                type="button"
                onClick={onToggleExpand}
                title={isExpanded ? "Collapse detailed visualizer" : "Expand detailed visualizer"}
                className={cn(
                  "h-7 w-7 rounded-lg flex items-center justify-center transition-all duration-150 border cursor-pointer",
                  isExpanded
                    ? "border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)]/10 text-[color:var(--vf-accent-primary)]"
                    : "border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)]/30 text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] hover:bg-[color:var(--vf-surface)]/40"
                )}
              >
                {isExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-current" aria-hidden="true" />
                ) : (
                  <ChevronUp className="h-3.5 w-3.5 shrink-0 text-[color:var(--vf-text-muted)]" aria-hidden="true" />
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
