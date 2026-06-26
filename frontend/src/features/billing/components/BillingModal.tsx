import React, { useMemo, useCallback, useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useOptionalUser } from '@/features/auth/context/UserContext';
import { BillingCenter } from '../center';
import type { BillingWalletSummary } from '../center';

interface BillingModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function BillingModal({ isOpen, onClose }: BillingModalProps) {
  const userCtx = useOptionalUser();

  const walletSummary: BillingWalletSummary | null = useMemo(() => {
    if (!userCtx?.stats?.wallet) return null;
    const w = userCtx.stats.wallet;
    const limits = userCtx.stats.limits;
    return {
      spendableVf: Math.max(0, Number(w.spendableNowByEngine?.VECTOR || w.spendableNowByEngine?.PRIME || 0)),
      freeRemaining: Math.max(0, Number(w.monthlyFreeRemaining || 0)),
      freeLimit: Math.max(0, Number(w.monthlyFreeLimit || 1000)),
      paidVf: Math.max(0, Number(w.paidVfBalance || 0)),
      vcSpendable: Math.max(0, Number(w.vcSpendableBalance || 0)),
      vcLimit: Math.max(0, Number((w.vcFreeBalance || 0) + (w.vcGrantedBalance || 0) + (w.vcPaidBalance || 0))),
      planKey: (userCtx.stats.planName || 'free').toLowerCase() as any,
      planName: userCtx.stats.planName || 'Free',
      hasUnlimitedAccess: Boolean(userCtx.hasUnlimitedAccess),
      tokenPackDiscountPercent: limits?.tokenPackDiscountPercent || 0,
      vcTokenPackDiscountPercent: limits?.vcTokenPackDiscountPercent || 0,
    };
  }, [userCtx?.stats?.wallet, userCtx?.stats?.planName, userCtx?.stats?.limits, userCtx?.hasUnlimitedAccess]);

  const handleRefreshEntitlements = useCallback(async () => {
    if (userCtx?.refreshEntitlements) {
      await userCtx.refreshEntitlements();
    }
  }, [userCtx]);

  // Accessibility: focus management, Escape handler, focus trap, restore on close.
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    previouslyFocusedRef.current = document.activeElement as HTMLElement | null;
    // Slight delay to allow AnimatePresence to mount the dialog before focusing.
    const focusTimer = window.setTimeout(() => closeButtonRef.current?.focus(), 50);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0]!;
        const last = focusable[focusable.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      previouslyFocusedRef.current?.focus?.();
    };
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 md:p-6 select-none pointer-events-auto">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 cursor-pointer"
          />

          {/* Modal body */}
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="billing-modal-title"
            initial={{ opacity: 0, scale: 0.97, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 20 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-5xl h-[min(88dvh,820px)] bg-[color:var(--vf-surface)] border border-[color:var(--vf-border)]/40 rounded-[2rem] shadow-[0_40px_96px_rgba(0,0,0,0.9)] overflow-hidden z-10 flex flex-col"
          >
            <h2 id="billing-modal-title" className="sr-only">
              Billing and subscription
            </h2>
            {/* Holographic top sheen */}
            <div className="absolute top-0 left-10 right-10 h-1px bg-gradient-to-r from-cyan-500/0 via-cyan-400/50 to-indigo-500/0 z-20 pointer-events-none" />

            {/* Header Close button */}
            <button
              ref={closeButtonRef}
              onClick={onClose}
              aria-label="Close billing"
              className="absolute top-4 right-4 md:top-6 md:right-6 p-2.5 rounded-full border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] text-slate-400 hover:text-white hover:bg-[color:var(--vf-surface)] hover:scale-110 active:scale-95 transition-all z-50 shadow-[0_8px_20px_rgba(0,0,0,0.3)] duration-200"
            >
              <X className="h-4.5 w-4.5" aria-hidden="true" />
            </button>

            {/* Billing content container */}
            <div className="flex-1 overflow-y-auto min-h-0 bg-[color:var(--vf-bg)] select-text">
              <BillingCenter
                mode="app"
                isAuthenticated={Boolean(userCtx?.isAuthenticated)}
                wallet={walletSummary}
                onBackToWorkspace={onClose}
                onRefreshEntitlements={handleRefreshEntitlements}
              />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
