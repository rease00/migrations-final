import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { SUBSCRIPTION_PLANS, getAllPlanConfigs, type PlanKey } from '@/shared/plans';
import type { SupportedCurrency } from '@/shared/billing/currency';
import type { BillingCycle } from '../center/BillingCenter.types';
import { formatPrice, formatVfCredits } from '@/shared/billing/currency';

// ── Types ───────────────────────────────────────────────────────

export interface FeatureComparisonProps {
  currency: SupportedCurrency;
  billingCycle: BillingCycle;
}

// ── Row definitions ─────────────────────────────────────────────

interface ComparisonRow {
  label: string;
  getValue: (key: PlanKey) => string;
}

function buildRows(billingCycle: BillingCycle, currency: SupportedCurrency): ComparisonRow[] {
  const plans = getAllPlanConfigs();
  return [
    {
      label: 'VF Credits/mo',
      getValue: (k) => formatVfCredits(SUBSCRIPTION_PLANS[k].monthlyVfLimit),
    },
    {
      label: 'AI Text Input/mo',
      getValue: (k) => {
        const v = SUBSCRIPTION_PLANS[k].monthlyTextLimit;
        return v > 0 ? formatVfCredits(v) : '—';
      },
    },
    {
      label: 'Engines',
      getValue: (k) => SUBSCRIPTION_PLANS[k].allowedEngines.join(', '),
    },
    {
      label: 'Max Chars/Gen',
      getValue: (k) => formatVfCredits(SUBSCRIPTION_PLANS[k].maxCharsPerGen),
    },
    {
      label: 'Token Pack Disc.',
      getValue: (k) => {
        const v = SUBSCRIPTION_PLANS[k].tokenPackDiscountPercent;
        return v > 0 ? `${v}%` : '—';
      },
    },
    {
      label: 'Annual Disc.',
      getValue: (k) => {
        const v = SUBSCRIPTION_PLANS[k].annualTokenPackDiscountPercent;
        return v > 0 ? `${v}%` : '—';
      },
    },
    {
      label: 'Queue Split Limit',
      getValue: (k) => {
        const v = SUBSCRIPTION_PLANS[k].queueLimit;
        return v > 0 ? `${v} parts` : '—';
      },
    },
    {
      label: 'Batch Limit',
      getValue: (k) => {
        const v = SUBSCRIPTION_PLANS[k].batchLimit;
        return v > 0 ? `${v} scenes` : '—';
      },
    },
    {
      label: 'Price',
      getValue: (k) => {
        const plan = SUBSCRIPTION_PLANS[k];
        if (plan.recurringInr === 0 && plan.firstCycleInr === 0) return 'Free';
        if (billingCycle === 'annual' && plan.annualInrPerMonth > 0) {
          return `${formatPrice(plan.annualInrPerMonth, currency)}/mo`;
        }
        if (billingCycle === 'half_yearly' && plan.halfYearlyInrPerMonth > 0) {
          return `${formatPrice(plan.halfYearlyInrPerMonth, currency)}/mo`;
        }
        if (plan.firstCycleInr > 0 && plan.firstCycleInr !== plan.recurringInr) {
          return `${formatPrice(plan.firstCycleInr, currency)} → ${formatPrice(plan.recurringInr, currency)}`;
        }
        return `${formatPrice(plan.recurringInr, currency)}/mo`;
      },
    },
  ];
}

// ── Component ───────────────────────────────────────────────────

export function FeatureComparison({ currency, billingCycle }: FeatureComparisonProps) {
  const [expanded, setExpanded] = useState(false);
  const plans = getAllPlanConfigs();
  const rows = buildRows(billingCycle, currency);

  return (
    <div className="mt-6">
      {/* Toggle */}
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-2 text-sm font-medium text-slate-400 transition-colors hover:text-white"
      >
        {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        {expanded ? 'Hide feature comparison' : 'Compare all features'}
      </button>

      {/* Table */}
      {expanded && (
        <div className="mt-4 overflow-x-auto rounded-xl border border-white/10 bg-slate-900/60">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-white/10">
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Feature
                </th>
                {plans.map((p) => (
                  <th
                    key={p.key}
                    className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wider text-slate-400"
                  >
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label} className="border-b border-white/5 last:border-0">
                  <td className="px-4 py-2.5 text-slate-300">{row.label}</td>
                  {plans.map((p) => (
                    <td key={p.key} className="px-4 py-2.5 text-center text-slate-300">
                      {row.getValue(p.key)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
