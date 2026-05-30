'use client';

import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Coins, Sparkles, Zap, ChevronRight, AlertCircle, Info, ExternalLink } from 'lucide-react';

interface HoloCircleProps {
  hasUnlimitedAccess: boolean;
  currentEngineSpendable: number;
  monthlyFreeRemaining: number;
  monthlyFreeLimit: number;
  paidVfBalance?: number;
  vcSpendableBalance?: number | undefined;
  activeEngine: string;
  planName: string;
  onOpenBilling: () => void;
}

export const HoloCircle: React.FC<HoloCircleProps> = ({
  hasUnlimitedAccess,
  currentEngineSpendable,
  monthlyFreeRemaining,
  monthlyFreeLimit,
  paidVfBalance = 0,
  vcSpendableBalance = 0,
  activeEngine,
  planName,
  onOpenBilling,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Calculations for percentage
  const freeRemaining = Math.max(0, monthlyFreeRemaining);
  const freeLimit = Math.max(0, monthlyFreeLimit);
  const paidBalance = Math.max(0, paidVfBalance);
  const totalAvailable = Math.max(0, freeRemaining + paidBalance);
  const totalCapacity = Math.max(totalAvailable, freeLimit + paidBalance);
  
  const percentage = totalCapacity > 0 
    ? Math.max(0, Math.min(100, Math.round((totalAvailable / totalCapacity) * 100))) 
    : 0;

  // SVG configuration
  const radius = 14;
  const strokeWidth = 3;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = hasUnlimitedAccess 
    ? 0 
    : circumference - (percentage / 100) * circumference;

  // Decide colors based on percentage
  const isLow = percentage <= 20 && !hasUnlimitedAccess;
  const trackColor = "stroke-[color:var(--vf-border)]/50";
  
  const ringGradientId = "holoCircleGradient";
  const glowColor = isLow 
    ? "rgba(244, 63, 94, 0.55)" // Crimson
    : "var(--vf-accent-primary-glow)";

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div ref={containerRef} className="relative z-40 flex items-center gap-2">
      {/* Trigger button: The HoloCircle status indicator */}
      <button
        onClick={() => {
          console.log("[Antigravity] HoloCircle clicked, new isOpen:", !isOpen);
          setIsOpen(!isOpen);
        }}
        data-testid="holocircle-trigger"
        className="relative flex items-center justify-center rounded-full outline-none transition-transform hover:scale-105 active:scale-95 focus-visible:ring-2 focus-visible:ring-[color:var(--vf-accent-primary)]"
        title="View Quota & Balance Details"
        aria-expanded={isOpen}
      >
        {/* Glow backdrop ring */}
        <div 
          className="absolute inset-0 rounded-full blur-[8px] transition-all duration-500 animate-pulse"
          style={{ 
            boxShadow: `0 0 16px 2px ${glowColor}`,
            opacity: isOpen ? 0.95 : 0.45
          }}
        />

        <svg className="h-9 w-9 transform -rotate-90 select-none" viewBox="0 0 36 36">
          <defs>
            <linearGradient id={ringGradientId} x1="0%" y1="0%" x2="100%" y2="100%">
              {isLow ? (
                <>
                  <stop offset="0%" stopColor="#f43f5e" />
                  <stop offset="100%" stopColor="#fb7185" />
                </>
              ) : (
                <>
                  <stop offset="0%" stopColor="var(--vf-accent-primary)" />
                  <stop offset="50%" stopColor="var(--vf-accent-secondary)" />
                  <stop offset="100%" stopColor="var(--vf-accent-tertiary)" />
                </>
              )}
            </linearGradient>
            
            <filter id="holoGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="1.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          {/* Underlay tracking circle */}
          <circle
            cx="18"
            cy="18"
            r={radius}
            className={`${trackColor} fill-transparent`}
            strokeWidth={strokeWidth}
          />

          {/* Glowing active progress circle */}
          <motion.circle
            cx="18"
            cy="18"
            r={radius}
            className="fill-transparent"
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            stroke={`url(#${ringGradientId})`}
            filter="url(#holoGlow)"
            strokeLinecap="round"
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset }}
            transition={{ duration: 1, ease: "easeOut" }}
          />
        </svg>

        {/* Center label inside circle */}
        <div className="absolute inset-0 flex items-center justify-center font-sans">
          {hasUnlimitedAccess ? (
            <motion.span 
              initial={{ scale: 0.8 }}
              animate={{ scale: [0.95, 1.05, 0.95] }}
              transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
              className="text-[14px] font-bold bg-gradient-to-r from-amber-300 to-amber-500 bg-clip-text text-transparent"
            >
              ∞
            </motion.span>
          ) : (
            <span className={`text-[10px] font-black tracking-tighter font-mono ${isLow ? 'text-rose-400' : 'text-[color:var(--vf-accent-primary)]'} drop-shadow-[0_0_3px_var(--vf-accent-primary-glow)]`}>
              {percentage}%
            </span>
          )}
        </div>
      </button>

      {/* Floating Quota Details Card - Portaled to document.body to avoid parent container/transform clipping */}
      {typeof window !== 'undefined' && createPortal(
        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.95 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              style={{
                position: 'fixed',
                top: '56px',
                right: typeof window !== 'undefined' && window.innerWidth < 768 ? '12px' : '48px',
                zIndex: 99999,
              }}
              className="w-80 rounded-2xl p-5 text-[color:var(--vf-text)] bg-[color:var(--vf-surface-muted)]/95 border border-[color:var(--vf-border)]/50 backdrop-blur-2xl vf-glow-card shadow-[0_20px_50px_rgba(0,0,0,0.22)]"
              role="dialog"
              aria-label="Balance details"
            >
              {/* Holographic glowing top accent line */}
              <div className="absolute inset-x-8 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-[color:var(--vf-accent-primary)]/60 to-transparent animate-pulse" />

              {/* Plan Tier Header */}
              <div className="flex items-center justify-between pb-3 border-b border-[color:var(--vf-border)]/30">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-[color:var(--vf-accent-primary)]" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[color:var(--vf-accent-primary)]">Account Quota</span>
                </div>
                <span className="rounded-full bg-gradient-to-r from-[color:var(--vf-accent-primary-soft)] to-[color:var(--vf-accent-secondary-soft)] px-2.5 py-0.5 text-[9px] font-black uppercase tracking-widest text-[color:var(--vf-accent-primary)] border border-[color:var(--vf-accent-primary)]/25">
                  {planName} Plan
                </span>
              </div>

              {/* Quota Numbers */}
              <div className="py-4">
                <div className="text-[color:var(--vf-text-muted)] text-xs font-semibold">Spendable Balance</div>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="text-2xl font-black font-sans tracking-tight text-[color:var(--vf-text)]">
                    {hasUnlimitedAccess ? 'Unlimited' : currentEngineSpendable.toLocaleString()}
                  </span>
                  {!hasUnlimitedAccess && (
                    <span className="text-xs font-bold text-[color:var(--vf-text-muted)]">VF</span>
                  )}
                </div>

                {/* Progress bar split */}
                {!hasUnlimitedAccess && (
                  <div className="mt-3">
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[color:var(--vf-surface-soft)]/60 border border-[color:var(--vf-border)]/50 flex shadow-inner">
                      {/* Free Credits segment */}
                      <div 
                        className="h-full bg-gradient-to-r from-[color:var(--vf-accent-primary)] to-[color:var(--vf-accent-secondary)] transition-all duration-500 shadow-[0_0_8px_var(--vf-accent-primary-glow)]"
                        style={{ width: `${(freeRemaining / totalCapacity) * 100}%` }}
                      />
                      {/* Paid Credits segment */}
                      <div 
                        className="h-full bg-gradient-to-r from-[color:var(--vf-accent-secondary)] to-[color:var(--vf-accent-tertiary)] transition-all duration-500 shadow-[0_0_8px_var(--vf-accent-secondary-glow)]"
                        style={{ width: `${(paidBalance / totalCapacity) * 100}%` }}
                      />
                    </div>

                    {/* Quota breakdown labels */}
                    <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[color:var(--vf-border)]/30 pt-2.5">
                      <div>
                        <div className="flex items-center gap-1 text-[10px] text-[color:var(--vf-text-muted)] font-semibold">
                          <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--vf-accent-primary)]" />
                          <span>Monthly Free</span>
                        </div>
                        <div className="text-xs font-black mt-0.5 text-[color:var(--vf-text)]">
                          {freeRemaining.toLocaleString()} <span className="text-[10px] text-[color:var(--vf-text-muted)]/60">/ {freeLimit.toLocaleString()}</span>
                        </div>
                      </div>
                      <div>
                        <div className="flex items-center gap-1 text-[10px] text-[color:var(--vf-text-muted)] font-semibold">
                          <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--vf-accent-secondary)]" />
                          <span>Token Pack</span>
                        </div>
                        <div className="text-xs font-black mt-0.5 text-[color:var(--vf-text)]">
                          {paidBalance.toLocaleString()} <span className="text-[10px] text-[color:var(--vf-text-muted)]/60">VF</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Voice Cloning (VC) Balance section */}
                <div className="mt-4 pt-4 border-t border-[color:var(--vf-border)]/30">
                  <div className="text-[color:var(--vf-text-muted)] text-xs font-semibold">VC Balance</div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-2xl font-black font-sans tracking-tight text-[color:var(--vf-text)]">
                      {hasUnlimitedAccess ? 'Unlimited' : (vcSpendableBalance ?? 0).toLocaleString()}
                    </span>
                    <span className="text-xs font-bold text-[color:var(--vf-text-muted)]">VC</span>
                  </div>
                </div>
              </div>

              {/* Active Speech Engine Details */}
              <div className="rounded-xl bg-[color:var(--vf-surface)]/20 border border-[color:var(--vf-border)]/50 p-3 flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[10px] font-semibold text-[color:var(--vf-text-muted)]">
                  <span>Active TTS Engine</span>
                  <span className="flex items-center gap-1 text-[color:var(--vf-accent-primary)] font-bold">
                    <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--vf-accent-primary)] animate-pulse" />
                    Online
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Zap className="h-3.5 w-3.5 text-[color:var(--vf-accent-tertiary)]" />
                    <span className="text-xs font-black tracking-wide text-[color:var(--vf-text)]">{activeEngine}</span>
                  </div>
                  <span className="text-[9px] font-bold text-[color:var(--vf-text-muted)] bg-[color:var(--vf-surface-soft)]/50 px-1.5 py-0.5 rounded">
                    {activeEngine === 'PRIME' ? 'Premium 2.0x Rate' : 'Standard 1.0x Rate'}
                  </span>
                </div>
              </div>

              {/* Call to action button */}
              <button
                onClick={() => {
                  setIsOpen(false);
                  onOpenBilling();
                }}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[color:var(--vf-accent-primary)] to-[color:var(--vf-accent-secondary)] px-4 py-2.5 text-xs font-black text-white hover:brightness-110 active:scale-[0.98] transition-all duration-150 shadow-[0_4px_15px_var(--vf-accent-primary-glow)] hover:shadow-[0_4px_20px_var(--vf-accent-primary-glow)] border border-[color:var(--vf-accent-primary)]/20"
              >
                <span>Get More Credits</span>
                <ChevronRight size={13} className="transition-transform group-hover:translate-x-0.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
};

