import { Loader2, Zap, Clock, BadgePercent } from 'lucide-react';
import type { PlanCardData, BillingCycle } from '../center/BillingCenter.types';
import type { PlanKey } from '@/shared/plans';
import type { SupportedCurrency } from '@/shared/billing/currency';
import { formatPrice } from '@/shared/billing/currency';

// ── Helpers ─────────────────────────────────────────────────────

function getEffectivePrice(plan: PlanCardData, cycle: BillingCycle): { display: number; isPromo: boolean } {
  if (cycle === 'annual' && plan.annualInrPerMonth > 0) {
    return { display: plan.annualInrPerMonth, isPromo: false };
  }
  if (cycle === 'half_yearly' && plan.halfYearlyInrPerMonth > 0) {
    return { display: plan.halfYearlyInrPerMonth, isPromo: false };
  }
  if (plan.firstCycleInr > 0 && plan.firstCycleInr !== plan.recurringInr) {
    return { display: plan.firstCycleInr, isPromo: true };
  }
  return { display: plan.recurringInr, isPromo: false };
}

function getCTALabel(plan: PlanCardData): string {
  if (plan.isCurrent) return 'Current Plan';
  return 'Get Started';
}

function fmtCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 100_000) return `${Math.round(n / 1000)}K`;
  if (n >= 1_000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

function fmtMinutes(m: number): string {
  if (m >= 120) return `${Math.round(m / 60)}h`;
  if (m >= 60) return `1h${m % 60 > 10 ? ` ${Math.round(m % 60)}min` : ''}`;
  return `${Math.round(m)}min`;
}

// ── Component ───────────────────────────────────────────────────

export interface PlanCardProps {
  plan: PlanCardData;
  currency: SupportedCurrency;
  billingCycle: BillingCycle;
  onSelect: (planKey: PlanKey) => void;
  loading?: boolean;
}

export function PlanCard({ plan, currency, billingCycle, onSelect, loading }: PlanCardProps) {
  const { display: price } = getEffectivePrice(plan, billingCycle);

  const vfDisplay = fmtCompact(plan.monthlyVf);
  const minDisplayMin = fmtMinutes(plan.approxMinutesMin);
  const minDisplayMax = fmtMinutes(plan.approxMinutesMax);

  // Compute savings badge (first month vs recurring)
  const firstMonthSavings = plan.firstCycleInr > 0 && plan.recurringInr > plan.firstCycleInr
    ? Math.round((1 - plan.firstCycleInr / plan.recurringInr) * 100)
    : 0;

  return (
    <div
      className={`lp-price-card flex flex-col text-left
        ${plan.isFeatured ? 'lp-price-card--featured' : ''}
        ${plan.isCurrent ? 'bc-plan-card--current' : ''}
        ${plan.earlyAccess && !plan.isCurrent && !plan.isFeatured ? 'bc-plan-card--early' : ''}
      `}
    >
      {/* Badge */}
      {plan.isFeatured && <span className="lp-price-card__badge">Most Popular</span>}
      {plan.isCurrent && (
        <span className="lp-price-card__badge" style={{ background: '#4ade80', color: '#0a0e17' }}>Current Plan</span>
      )}

      {/* Plan name */}
      <div className="lp-price-card__name">{plan.name}</div>

      {/* Price */}
      <div className="lp-price-card__amount">
        <span className="lp-price-card__price">{formatPrice(price, currency)}</span>
        <span className="lp-price-card__period">/mo</span>
      </div>

      {/* Offer / discount highlight row */}
      <div className="mb-2 flex min-h-[1.7rem] flex-wrap items-center justify-center gap-1.5">
        {/* First-month savings badge */}
        {firstMonthSavings > 0 && (
          <span className="bc-offer-badge bc-offer-badge--hot">
            <BadgePercent className="size-3" />
            First month {firstMonthSavings}% off
          </span>
        )}
        {/* Early access badge */}
        {plan.earlyAccess && !plan.isFeatured && (
          <span className="bc-offer-badge bc-offer-badge--early">
            <Zap className="size-3" />
            Early Access
          </span>
        )}
        {/* Featured renewal discount */}
        {plan.isFeatured && (
          <span className="bc-offer-badge bc-offer-badge--renewal">
            5% renewal discount
          </span>
        )}
      </div>

      {/* VF Credits + approx minutes */}
      <div className="lp-price-card__credits">
        <Zap className="inline size-3 align-text-top" /> {vfDisplay} VF / month
      </div>
      <div className="lp-price-card__minutes">
        <Clock className="inline size-3 align-text-top" /> ≈{minDisplayMin}–{minDisplayMax} min audio ({plan.allowedEngines.join('–')})
      </div>

      {/* Feature bullets */}
      <ul className="mb-3 mt-2 space-y-1 text-left text-xs text-slate-400">
        <li className="flex items-start gap-1.5"><span className="bc-feature-check">✓</span><span>{vfDisplay} VF / month</span></li>
        <li className="flex items-start gap-1.5"><span className="bc-feature-check">✓</span><span>{fmtCompact(plan.monthlyTextLimit)} AI text input / month</span></li>
        <li className="flex items-start gap-1.5"><span className="bc-feature-check">✓</span><span>{plan.allowedEngines.join(' + ')} engines</span></li>
        <li className="flex items-start gap-1.5"><span className="bc-feature-check">✓</span><span>{fmtCompact(plan.maxCharsPerGen)} max chars per AI generation</span></li>
        {plan.tokenPackDiscount > 0 && (
          <li className="flex items-start gap-1.5">
            <span className="bc-feature-check">✓</span>
            <span className="text-emerald-300 font-medium">{plan.tokenPackDiscount}% token pack discount</span>
          </li>
        )}
        {plan.queueLimit > 0 && (
          <li className="flex items-start gap-1.5">
            <span className="bc-feature-check">✓</span>
            <span>Queue mode — split long scripts into {plan.queueLimit} parts max</span>
          </li>
        )}
        {plan.batchLimit > 0 && (
          <li className="flex items-start gap-1.5">
            <span className="bc-feature-check">✓</span>
            <span>Batch mode — up to {plan.batchLimit} scenes at once</span>
          </li>
        )}
      </ul>

      {/* CTA Button */}
      <div className="mt-auto">
        <button
          type="button"
          disabled={plan.isCurrent || loading}
          onClick={() => onSelect(plan.key)}
          className={`lp-price-card__cta ${plan.isFeatured && !plan.isCurrent ? 'lp-btn-primary' : 'lp-btn-secondary'}`}
        >
          {loading ? (
            <span className="inline-flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Processing...
            </span>
          ) : (
            getCTALabel(plan)
          )}
        </button>
      </div>
    </div>
  );
}
