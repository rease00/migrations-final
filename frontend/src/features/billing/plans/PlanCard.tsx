import { useMemo } from 'react';
import { Loader2 } from 'lucide-react';
import type { PlanCardData, BillingCycle } from '../center/BillingCenter.types';
import type { PlanKey } from '@/shared/plans';
import type { SupportedCurrency } from '@/shared/billing/currency';
import { formatPrice } from '@/shared/billing/currency';

// ── Helpers ─────────────────────────────────────────────────────

function getEffectivePrice(plan: PlanCardData, cycle: BillingCycle): { display: number; isPromo: boolean } {
  if (cycle === 'annual' && plan.annualInrPerMonth > 0) {
    return { display: plan.annualInrPerMonth, isPromo: false };
  }
  if (plan.firstCycleInr > 0 && plan.firstCycleInr !== plan.recurringInr) {
    return { display: plan.firstCycleInr, isPromo: true };
  }
  return { display: plan.recurringInr, isPromo: false };
}

function getCTALabel(plan: PlanCardData): string {
  if (plan.isCurrent) return 'Current Plan';
  if (plan.key === 'free') return 'Sign up free';
  if (plan.key === 'starter') return 'Get Started';
  if (plan.key === 'creator') return 'Get Started';
  if (plan.key === 'pro') return 'Get Started';
  return 'Get Started';
}

function fmtCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 100_000) return `${Math.round(n / 1000)}K`;
  if (n >= 1_000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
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
  const { display: price, isPromo } = getEffectivePrice(plan, billingCycle);

  const isFree = plan.key === 'free' || (plan.recurringInr === 0 && plan.firstCycleInr === 0);
  const vfDisplay = fmtCompact(plan.monthlyVf);

  return (
    <div
      className={`lp-price-card flex flex-col text-center
        ${plan.isFeatured ? 'lp-price-card--featured' : ''}
        ${plan.isCurrent ? 'bc-plan-card--current' : ''}
        ${plan.earlyAccess && !plan.isCurrent && !plan.isFeatured ? 'bc-plan-card--early' : ''}
      `}
    >
      {/* Badge (centered above card like landing page) */}
      {plan.isFeatured && <span className="lp-price-card__badge">Most Popular</span>}
      {plan.isCurrent && (
        <span className="lp-price-card__badge" style={{ background: '#4ade80', color: '#0a0e17' }}>Current Plan</span>
      )}

      {/* Plan name */}
      <div className="lp-price-card__name">{plan.name}</div>

      {/* Price */}
      <div className="lp-price-card__amount">
        {isFree ? (
          <span className="lp-price-card__price">Free</span>
        ) : (
          <>
            <span className="lp-price-card__price">{formatPrice(price, currency)}</span>
            <span className="lp-price-card__period">/mo</span>
          </>
        )}
      </div>

      {/* Promo / badge row */}
      <div className="mb-2 flex min-h-[1.25rem] flex-wrap items-center justify-center gap-1.5">
        {plan.badge && (
          <span className="inline-flex items-center rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-400 border border-amber-500/15">
            {plan.badge}
          </span>
        )}
        {plan.isFeatured && (
          <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-400 border border-emerald-500/15">
            5% renewal discount
          </span>
        )}
      </div>

      {/* VF Credits */}
      {!isFree && <div className="lp-price-card__credits">{vfDisplay} VF / month</div>}

      {/* Feature bullets */}
      {isFree && (
        <ul className="mb-4 space-y-1 text-left text-xs text-slate-400">
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>Limited TTS (3 RPM)</span></li>
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>VECTOR engine</span></li>
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>8K chars per generation</span></li>
        </ul>
      )}
      {plan.key === 'starter' && (
        <ul className="mb-4 space-y-1 text-left text-xs text-slate-400">
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>75K VF / month</span></li>
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>1M text / month</span></li>
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>VECTOR + PRIME engines</span></li>
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>10K chars per generation</span></li>
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>5% token pack discount</span></li>
        </ul>
      )}
      {plan.key === 'creator' && (
        <ul className="mb-4 space-y-1 text-left text-xs text-slate-400">
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>225K VF / month</span></li>
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>1M text / month</span></li>
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>VECTOR + PRIME + PRIME_V2</span></li>
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>10K chars per generation</span></li>
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>5% token pack discount</span></li>
        </ul>
      )}
      {plan.key === 'pro' && (
        <ul className="mb-4 space-y-1 text-left text-xs text-slate-400">
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>500K VF / month</span></li>
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>5M text / month</span></li>
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>All engines</span></li>
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>10K chars per generation</span></li>
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>10% token pack discount</span></li>
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>5% VC pack discount</span></li>
        </ul>
      )}
      {plan.key === 'scale' && (
        <ul className="mb-4 space-y-1 text-left text-xs text-slate-400">
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>850K VF / month</span></li>
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>5M text / month</span></li>
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>All engines</span></li>
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>15K chars per generation</span></li>
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>10% token pack discount</span></li>
          <li className="flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-cyan-400">•</span><span>5% VC pack discount</span></li>
        </ul>
      )}

      {/* CTA Button */}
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
  );
}
