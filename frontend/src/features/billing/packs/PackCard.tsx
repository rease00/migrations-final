/**
 * PackCard — Reusable pack card for VF token packs and VC packs.
 *
 * Displays amount, price, cost-per-unit, benefit badge, and a select button.
 * Follows the same design language as PlanCard in ../plans/.
 */

import { Check } from 'lucide-react';
import type { PackCardData } from '../center/BillingCenter.types';
import type { SupportedCurrency } from '@/shared/billing/currency';
import { formatPrice, formatNumber } from '@/shared/billing/currency';
import { cn } from '@/ui/cn';

// ── Badge Color Map ─────────────────────────────────────────────

const BADGE_STYLES: Record<string, string> = {
  'Best Value': 'bg-cyan-500/15 text-cyan-400',
  'Popular': 'bg-amber-500/15 text-amber-400',
  'Most Credits': 'bg-violet-500/15 text-violet-400',
  'Starter': 'bg-emerald-500/15 text-emerald-400',
  'Scale': 'bg-rose-500/15 text-rose-400',
};

function badgeStyle(text?: string): string {
  if (!text) return '';
  return BADGE_STYLES[text] ?? 'bg-slate-500/15 text-slate-400';
}

// ── Types ───────────────────────────────────────────────────────

export interface PackCardProps {
  pack: PackCardData;
  currency: SupportedCurrency;
  onSelect: (key: string) => void;
  isSelected?: boolean;
}

// ── Component ───────────────────────────────────────────────────

export function PackCard({ pack, currency, onSelect, isSelected }: PackCardProps) {
  const selected = isSelected ?? pack.isSelected;
  const costPerUnit =
    pack.costPerUnit ??
    (pack.amount > 0 ? pack.priceInr / pack.amount : 0);

  /** Human-readable amount: "65,000 VF" or "500 Min" */
  const amountDisplay = `${formatNumber(pack.amount)} ${pack.unitLabel === 'Minutes' ? 'Min' : pack.unitLabel}`;

  /** Cost per unit string: "₹0.0077/VF" or "₹2.00/min" */
  const unitShort = pack.unitLabel === 'Minutes' ? 'min' : pack.unitLabel;
  const costDisplay = pack.amount > 0
    ? `${formatPrice(costPerUnit, currency)}/${unitShort}`
    : '';

  return (
    <div
      className={`bc-pack-card flex flex-col ${selected ? 'bc-pack-card--selected' : ''}`}
      onClick={() => onSelect(pack.key)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(pack.key); } }}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
    >
      {/* Badge */}
      {pack.badge && (
        <span
          className={cn(
            'mb-3 inline-flex w-fit items-center rounded-full px-2.5 py-0.5 text-xs font-semibold',
            badgeStyle(pack.badge),
          )}
        >
          {pack.badge}
        </span>
      )}

      {/* Label */}
      <p className="text-sm font-medium text-slate-400">{pack.label}</p>

      {/* Amount */}
      <p className="mt-1 text-2xl font-bold text-white">{amountDisplay}</p>

      {/* Price */}
      <p className="mt-2 text-lg font-semibold text-white">
        {formatPrice(pack.priceInr, currency)}
      </p>

      {/* Cost per unit */}
      {costDisplay && (
        <p className="mt-0.5 text-xs text-slate-500">{costDisplay}</p>
      )}

      {/* Benefit badge */}
      {(pack.benefitPercent ?? 0) > 0 && (
        <span className="mt-3 inline-flex w-fit items-center rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-400">
          Save {pack.benefitPercent}%
        </span>
      )}

      {/* Spacer pushes button to bottom */}
      <div className="flex-1" />

      {/* Select button */}
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onSelect(pack.key); }}
        className={`mt-4 ${selected ? 'bc-btn-secondary' : 'bc-btn-secondary'}`}
      >
        {selected ? '✓ Selected' : 'Select'}
      </button>
    </div>
  );
}
