import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Loader2, Play, X, Waves } from 'lucide-react';

interface MorphingGenerateButtonProps {
  onClick: () => void;
  onCancel?: () => void;
  disabled?: boolean;
  isGenerating: boolean;
  progress?: number;
  stage?: string;
  className?: string;
  size?: 'default' | 'compact' | 'micro';
}

const clamp = (value: number): number => Math.max(0, Math.min(100, Math.round(value)));

export const MorphingGenerateButton: React.FC<MorphingGenerateButtonProps> = ({
  onClick,
  onCancel,
  disabled = false,
  isGenerating,
  progress = 0,
  stage = '',
  className = '',
  size = 'default',
}) => {
  const normalizedProgress = clamp(progress);
  const stageLabel = String(stage || '').trim();
  const actionDisabled = Boolean(disabled || isGenerating);
  const canCancel = Boolean(isGenerating && onCancel);
  const [cancelCoolingDown, setCancelCoolingDown] = React.useState(false);
  
  const isCompact = size === 'compact' || size === 'micro';
  const isMicro = size === 'micro';
  
  const buttonHeight = isMicro ? 'h-8' : isCompact ? 'h-10' : 'h-14';
  const buttonPadding = isMicro ? 'px-4' : isCompact ? 'px-6' : 'px-10';
  const iconSize = isMicro ? 12 : isCompact ? 14 : 18;

  const handleCancelClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!canCancel || cancelCoolingDown) return;
    setCancelCoolingDown(true);
    onCancel?.();
    setTimeout(() => setCancelCoolingDown(false), 1000);
  };

  if (isGenerating) {
    return (
      <div className={`relative group ${className}`}>
        <div
          className={`relative ${buttonHeight} ${buttonPadding} flex items-center justify-center gap-3 rounded-full border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] font-black uppercase tracking-[0.2em] text-[color:var(--vf-text)] overflow-hidden transition-all duration-500 ring-1 ring-cyan-500/50`}
        >
          {/* Animated Gradient Border (Generating State) */}
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
            className="absolute inset-[-100%] bg-[conic-gradient(from_0deg,transparent_0%,transparent_30%,#00D9FF_50%,#8B5CF6_70%,transparent_100%)] opacity-40"
          />

          {/* Progress Fill */}
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${normalizedProgress}%` }}
            className="absolute inset-y-0 left-0 bg-gradient-to-r from-cyan-500/20 to-indigo-500/20 mix-blend-overlay"
          />

          {/* Content */}
          <div className="relative z-10 flex items-center gap-3">
            <motion.div
              animate={{ scale: [1, 1.2, 1], opacity: [0.5, 1, 0.5] }}
              transition={{ duration: 1.5, repeat: Infinity }}
            >
              <Waves size={iconSize} className="text-cyan-400" />
            </motion.div>
            <span className="text-xs sm:text-xs">
              {cancelCoolingDown ? 'Stopping...' : stageLabel || 'Processing...'}
            </span>
            <span className="font-mono text-xs opacity-60">{normalizedProgress}%</span>
          </div>

          {/* Glossy Overlay */}
          <div className="absolute inset-0 bg-gradient-to-b from-white/5 to-transparent pointer-events-none" />

          {/* Cancel Trigger Anchor */}
          {onCancel && (
            <button
              onClick={handleCancelClick}
              className="absolute right-3 top-1/2 -translate-y-1/2 h-8 w-8 flex items-center justify-center rounded-full bg-slate-900/80 border border-[color:var(--vf-border)]/30 text-rose-400 hover:bg-rose-500/20 hover:text-white transition-all z-20"
              title="Cancel Generation"
            >
              {cancelCoolingDown ? <Loader2 size={14} className="animate-spin" /> : <X size={14} />}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`relative group ${className}`}>
      {/* Outer Glow Layer */}
      <AnimatePresence>
        {!disabled && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: [0.2, 0.4, 0.2] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 3, repeat: Infinity }}
            className="absolute -inset-1.5 rounded-full bg-indigo-500/20 blur-xl group-hover:bg-indigo-500/40"
          />
        )}
      </AnimatePresence>

      <motion.button
        whileHover={!disabled ? { scale: 1.03, y: -1 } : {}}
        whileTap={!disabled ? { scale: 0.97 } : {}}
        onClick={onClick}
        disabled={disabled}
        className={`relative ${buttonHeight} ${buttonPadding} flex items-center justify-center gap-3 rounded-full border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] font-black uppercase tracking-[0.2em] text-[color:var(--vf-text)] overflow-hidden transition-all duration-500 ${
          disabled ? 'cursor-not-allowed opacity-40 grayscale' : 'hover:border-white/20 shadow-[0_0_30px_rgba(0,0,0,0.4)]'
        }`}
      >
        {/* Content */}
        <div className="relative z-10 flex items-center gap-3">
          <Play size={iconSize} className="text-indigo-400 fill-indigo-400" />
          <span className={isMicro ? 'text-xs' : 'text-xs'}>Generate Audio</span>
        </div>

        {/* Glossy Overlay */}
        <div className="absolute inset-0 bg-gradient-to-b from-white/5 to-transparent pointer-events-none" />
      </motion.button>
    </div>
  );
};
