/**
 * RecentPurchases — Collapsible list of recent pack purchases.
 *
 * Collapsed by default. When expanded, shows the last 5 purchases
 * with date, pack name, amount, price, and status badge.
 */

import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { SupportedCurrency } from '@/shared/billing/currency';
import { formatPrice, formatNumber } from '@/shared/billing/currency';
import { cn } from '@/ui/cn';

// ── Types ───────────────────────────────────────────────────────

export interface RecentPurchase {
  /** ISO date string. */
  date: string;
  packLabel: string;
  /** VF or minutes amount. */
  amount: number;
  /** Price in paise (INR cents). */
  pricePaise: number;
  status: 'completed' | 'pending' | 'failed';
}

export interface RecentPurchasesProps {
  purchases: RecentPurchase[];
  /** "VF" or "min" — displayed after the amount. */
  unitLabel: string;
  currency: SupportedCurrency;
}

// ── Status Badge ────────────────────────────────────────────────

const STATUS_STYLES: Record<RecentPurchase['status'], string> = {
  completed: 'bg-emerald-500/15 text-emerald-400',
  pending: 'bg-amber-500/15 text-amber-400',
  failed: 'bg-rose-500/15 text-rose-400',
};

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

// ── Component ───────────────────────────────────────────────────

export function RecentPurchases({ purchases, unitLabel, currency }: RecentPurchasesProps) {
  const [expanded, setExpanded] = useState(false);
  const visible = purchases.slice(0, 5);

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.02]">
      {/* Header / toggle */}
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between px-5 py-3.5 text-left"
      >
        <span className="text-sm font-semibold text-slate-200">Recent Purchases</span>
        {expanded ? (
          <ChevronDown className="h-4 w-4 text-slate-400" />
        ) : (
          <ChevronRight className="h-4 w-4 text-slate-400" />
        )}
      </button>

      {/* Body */}
      {expanded && (
        <div className="max-h-64 overflow-y-auto border-t border-white/5 px-5 pb-4 pt-3">
          {visible.length === 0 ? (
            <p className="py-4 text-center text-sm text-slate-500">
              No purchases yet — buy a pack to get started
            </p>
          ) : (
            <ul className="space-y-2">
              {visible.map((p, i) => (
                <li
                  key={`${p.date}-${i}`}
                  className="flex items-center justify-between gap-3 rounded-lg bg-white/[0.03] px-3 py-2 text-sm"
                >
                  <span className="shrink-0 text-slate-400">{formatDate(p.date)}</span>
                  <span className="min-w-0 truncate font-medium text-slate-200">
                    {p.packLabel}
                  </span>
                  <span className="shrink-0 text-slate-300">
                    {formatNumber(p.amount)} {unitLabel}
                  </span>
                  <span className="shrink-0 font-semibold text-white">
                    {formatPrice(p.pricePaise / 100, currency)}
                  </span>
                  <span
                    className={cn(
                      'shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold capitalize',
                      STATUS_STYLES[p.status],
                    )}
                  >
                    {p.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
