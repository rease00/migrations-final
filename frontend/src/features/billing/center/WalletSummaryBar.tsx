/**
 * WalletSummaryBar — Sticky top bar showing wallet balances, plan status, and currency toggle.
 *
 * Always visible at the top of the BillingCenter. Shows VF credits, VC minutes,
 * current plan, and renewal info. Includes the currency toggle.
 */

import React, { useMemo } from 'react';
import {
  Zap,
  Mic,
  CreditCard,
  Calendar,
  AlertTriangle,
  RefreshCw,
  ArrowLeft,
} from 'lucide-react';
import type { BillingWalletSummary, BillingCenterMode } from './BillingCenter.types';
import { CurrencyToggle } from './CurrencyToggle';
import type { SupportedCurrency } from '@/shared/billing/currency';
import { formatPrice } from '@/shared/billing/currency';

interface WalletSummaryBarProps {
  wallet: BillingWalletSummary;
  mode: BillingCenterMode;
  currency: SupportedCurrency;
  onCurrencyChange: (c: SupportedCurrency) => void;
  onBackToWorkspace?: () => void;
}

/** Format a number with locale-aware separators. */
function fmt(n: number): string {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.max(0, n));
}

/** Format an ISO date to a short display string. */
function fmtDate(iso: string | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
}

/** Compute percentage used (0–100). */
function pct(used: number, limit: number): number {
  if (limit <= 0) return 0;
  return Math.min(100, Math.round(((limit - used) / limit) * 100));
}

/** Check if a date is within 7 days from now. */
function isExpiringSoon(iso: string | undefined): boolean {
  if (!iso) return false;
  const ms = new Date(iso).getTime() - Date.now();
  return ms > 0 && ms < 7 * 24 * 60 * 60 * 1000;
}

export function WalletSummaryBar({
  wallet,
  mode,
  currency,
  onCurrencyChange,
  onBackToWorkspace,
}: WalletSummaryBarProps) {
  const vfPercent = useMemo(
    () => pct(wallet.freeRemaining + wallet.paidVf, wallet.freeLimit + wallet.paidVf),
    [wallet],
  );
  const vcPercent = useMemo(
    () => pct(wallet.vcSpendable, wallet.vcLimit),
    [wallet],
  );

  const vfLow = wallet.freeRemaining + wallet.paidVf < (wallet.freeLimit + wallet.paidVf) * 0.1;
  const vcLow = wallet.vcSpendable < wallet.vcLimit * 0.1;
  const vfExpiring = isExpiringSoon(wallet.packVfExpiresAt);
  const vcExpiring = isExpiringSoon(wallet.packVcExpiresAt);

  return (
    <div className="bc-wallet-bar">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-3">
        {/* Back button (app mode only) */}
        {mode === 'app' && onBackToWorkspace && (
          <button
            type="button"
            onClick={onBackToWorkspace}
            aria-label="Back to workspace"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 text-slate-400 hover:border-white/20 hover:bg-white/5 hover:text-white transition-colors shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
        )}

        {/* VF Credits */}
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400">
            <Zap className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-500">VF Credits</div>
            <div className="flex items-baseline gap-1">
              <span className={`text-sm font-bold ${vfLow ? 'text-amber-400' : 'text-white'}`}>
                {fmt(wallet.freeRemaining + wallet.paidVf)}
              </span>
              {wallet.freeLimit > 0 && (
                <span className="text-[10px] text-slate-500">/ {fmt(wallet.freeLimit)}</span>
              )}
            </div>
          </div>
          {/* Progress bar */}
          {wallet.freeLimit > 0 && (
            <div className="hidden sm:block w-16">
              <div className="h-1.5 rounded-full bg-white/5">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    vfLow ? 'bg-amber-500' : 'bg-cyan-500'
                  }`}
                  style={{ width: `${100 - vfPercent}%` }}
                />
              </div>
            </div>
          )}
          {vfLow && (
            <AlertTriangle className="h-3.5 w-3.5 text-amber-500 animate-pulse" />
          )}
        </div>

        {/* Divider */}
        <div className="hidden md:block h-8 w-px bg-white/10" />

        {/* VC Minutes */}
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/10 text-violet-400">
            <Mic className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-500">Voice Clone</div>
            <div className="flex items-baseline gap-1">
              <span className={`text-sm font-bold ${vcLow ? 'text-violet-400' : 'text-white'}`}>
                {fmt(wallet.vcSpendable)}
              </span>
              <span className="text-[10px] text-slate-500">min</span>
            </div>
          </div>
          {wallet.vcLimit > 0 && (
            <div className="hidden sm:block w-16">
              <div className="h-1.5 rounded-full bg-white/5">
                <div
                  className="h-full rounded-full bg-violet-500 transition-all duration-500"
                  style={{ width: `${100 - vcPercent}%` }}
                />
              </div>
            </div>
          )}
          {vcLow && wallet.vcLimit > 0 && (
            <AlertTriangle className="h-3.5 w-3.5 text-violet-500 animate-pulse" />
          )}
        </div>

        {/* Divider */}
        <div className="hidden md:block h-8 w-px bg-white/10" />

        {/* Plan Status */}
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-400">
            <CreditCard className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-500">Plan</div>
            <div className="text-sm font-bold text-white">{wallet.planName}</div>
          </div>
        </div>

        {/* Renewal info */}
        {wallet.renewsAt && (
          <div className="hidden lg:flex items-center gap-1 text-xs text-slate-400">
            <Calendar className="h-3 w-3" />
            <span>Renews {fmtDate(wallet.renewsAt)}</span>
          </div>
        )}

        {/* Expiry badges */}
        {vfExpiring && (
          <span className="hidden lg:inline-flex items-center rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-400 border border-amber-500/20">
            Pack credits expiring soon
          </span>
        )}

        {/* Spacer + Currency Toggle */}
        <div className="ml-auto flex items-center gap-2">
          <CurrencyToggle currency={currency} onChange={onCurrencyChange} compact />
        </div>
      </div>
    </div>
  );
}
