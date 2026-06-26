/**
 * PackSummary — Selected pack detail + checkout CTA.
 *
 * Shows below the pack grid once a pack is selected.
 * Displays pricing breakdown, discount, and a gradient checkout button.
 */

import { Check, Loader2, ShoppingCart } from 'lucide-react';
import type { PackCardData } from '../center/BillingCenter.types';
import type { SupportedCurrency } from '@/shared/billing/currency';
import { formatPrice, formatNumber } from '@/shared/billing/currency';

// ── Types ───────────────────────────────────────────────────────

export interface PackSummaryProps {
  pack: PackCardData;
  currency: SupportedCurrency;
  discountPercent?: number;
  onCheckout: (key: string) => void;
  loading?: boolean;
}

// ── Component ───────────────────────────────────────────────────

export function PackSummary({
  pack,
  currency,
  discountPercent = 0,
  onCheckout,
  loading = false,
}: PackSummaryProps) {
  const unitShort = pack.unitLabel === 'Minutes' ? 'min' : pack.unitLabel;
  const amountDisplay = `${formatNumber(pack.amount)} ${unitShort}`;
  const hasDiscount = discountPercent > 0;
  const finalPrice = hasDiscount
    ? pack.priceInr * (1 - discountPercent / 100)
    : pack.priceInr;

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
      {/* Main row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        {/* Left: pack info */}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-slate-400">{pack.label}</p>
          <p className="mt-0.5 text-xl font-bold text-white">{amountDisplay}</p>
        </div>

        {/* Middle: price breakdown */}
        <div className="flex items-baseline gap-3">
          {hasDiscount && (
            <span className="text-sm text-slate-500 line-through">
              {formatPrice(pack.priceInr, currency)}
            </span>
          )}
          {hasDiscount && (
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-400">
              -{discountPercent}%
            </span>
          )}
          <span className="text-2xl font-bold text-white">
            {formatPrice(finalPrice, currency)}
          </span>
        </div>

        {/* Right: checkout button */}
        <button
          type="button"
          onClick={() => onCheckout(pack.key)}
          disabled={loading}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-cyan-500/20 transition-all hover:shadow-cyan-500/30 disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Starting…
            </>
          ) : (
            <>
              <ShoppingCart className="h-4 w-4" />
              Checkout
            </>
          )}
        </button>
      </div>

      {/* Benefit row */}
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-white/5 pt-3">
        {BENEFITS.map((text) => (
          <span key={text} className="flex items-center gap-1.5 text-xs text-slate-400">
            <Check className="h-3.5 w-3.5 text-emerald-400" />
            {text}
          </span>
        ))}
      </div>
    </div>
  );
}

// ── Constants ───────────────────────────────────────────────────

const BENEFITS = [
  'No subscription required',
  'Instant credit',
  'Valid for 2 months',
] as const;
