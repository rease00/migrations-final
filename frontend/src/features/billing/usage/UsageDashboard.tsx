/**
 * UsageDashboard.tsx — Main usage display with VF credit + VC minute
 * progress bars, low-balance alerts, and monthly activity placeholders.
 */

import { Zap, Mic, TrendingUp, AlertTriangle, ArrowRight } from 'lucide-react';
import type { BillingWalletSummary } from '../center/BillingCenter.types';
import type { SupportedCurrency } from '@/shared/billing/currency';
import { formatNumber } from '@/shared/billing/currency';

// ── Props ────────────────────────────────────────────────────────

interface UsageDashboardProps {
  wallet: BillingWalletSummary;
  currency: SupportedCurrency;
}

// ── Helpers ──────────────────────────────────────────────────────

function pct(used: number, limit: number): number {
  if (limit <= 0) return 0;
  return Math.min(100, Math.round((used / limit) * 100));
}

// ── Component ────────────────────────────────────────────────────

export function UsageDashboard({ wallet, currency }: UsageDashboardProps) {
  const vfTotal = wallet.freeLimit + wallet.paidVf;
  const vfRemaining = wallet.freeRemaining + wallet.paidVf;
  const vfUsedPct = pct(vfTotal - vfRemaining, vfTotal);

  const vcRemaining = wallet.vcSpendable;
  const vcUsedPct = pct(wallet.vcLimit - vcRemaining, wallet.vcLimit);

  const lowVf = vfTotal > 0 && vfRemaining < vfTotal * 0.1;
  const lowVc = wallet.vcLimit > 0 && vcRemaining < wallet.vcLimit * 0.1;

  return (
    <div className="space-y-6">
      {/* ── Balance Alert Banner ─────────────────────────────── */}
      {(lowVf || lowVc) && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            {lowVf && '⚠️ Low on VF Credits'}
            {lowVf && lowVc && ' — '}
            {lowVc && '⚠️ Low on VC Minutes'}
          </span>
          <a
            href="#vf-topup"
            className="ml-auto flex items-center gap-1 font-medium text-amber-200 underline-offset-2 hover:underline"
          >
            Top Up Now <ArrowRight className="h-3.5 w-3.5" />
          </a>
        </div>
      )}

      {/* ── Overview Cards ───────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* VF Credits Card */}
        <div className="rounded-xl border border-slate-700/50 bg-slate-900/60 p-5">
          <div className="mb-4 flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15">
              <Zap className="h-4 w-4 text-cyan-400" />
            </div>
            <h3 className="text-sm font-medium text-slate-200">Voice Flow Credits</h3>
          </div>

          {/* Progress bar */}
          <div className="mb-3 h-3 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-cyan-400 transition-all duration-500"
              style={{ width: `${100 - vfUsedPct}%` }}
            />
          </div>

          <p className="text-lg font-semibold text-white">
            {formatNumber(vfRemaining)}{' '}
            <span className="text-sm font-normal text-slate-400">
              of {formatNumber(vfTotal)} remaining
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {formatNumber(wallet.freeRemaining)} free
            {wallet.paidVf > 0 && <> · {formatNumber(wallet.paidVf)} paid</>}
          </p>
        </div>

        {/* VC Minutes Card */}
        <div className="rounded-xl border border-slate-700/50 bg-slate-900/60 p-5">
          <div className="mb-4 flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/15">
              <Mic className="h-4 w-4 text-violet-400" />
            </div>
            <h3 className="text-sm font-medium text-slate-200">Voice Clone Minutes</h3>
          </div>

          {/* Progress bar */}
          <div className="mb-3 h-3 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-violet-500 to-violet-400 transition-all duration-500"
              style={{ width: `${100 - vcUsedPct}%` }}
            />
          </div>

          <p className="text-lg font-semibold text-white">
            {formatNumber(vcRemaining)}{' '}
            <span className="text-sm font-normal text-slate-400">
              of {formatNumber(wallet.vcLimit)} min remaining
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Voice clone generation quota
          </p>
        </div>
      </div>

      {/* ── Monthly Activity (Placeholder) ───────────────────── */}
      <div className="rounded-xl border border-slate-700/50 bg-slate-900/60 p-5">
        <div className="mb-4 flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-slate-400" />
          <h3 className="text-sm font-medium text-slate-200">This Month&apos;s Activity</h3>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div className="rounded-lg bg-slate-800/50 p-4 text-center">
            <p className="text-2xl font-bold text-white">—</p>
            <p className="mt-1 text-xs text-slate-500">Generations</p>
          </div>
          <div className="rounded-lg bg-slate-800/50 p-4 text-center">
            <p className="text-2xl font-bold text-white">—</p>
            <p className="mt-1 text-xs text-slate-500">Characters Processed</p>
          </div>
          <div className="rounded-lg bg-slate-800/50 p-4 text-center">
            <p className="text-2xl font-bold text-white">—</p>
            <p className="mt-1 text-xs text-slate-500">Avg VF / Generation</p>
          </div>
        </div>
      </div>
    </div>
  );
}
