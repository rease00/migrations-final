import type { PlanCardData, BillingCycle } from '../center/BillingCenter.types';
import type { PlanKey } from '@/shared/plans';
import type { SupportedCurrency } from '@/shared/billing/currency';
import { PlanCard } from './PlanCard';

// ── Types ───────────────────────────────────────────────────────

export interface PlanGridProps {
  plans: PlanCardData[];
  currency: SupportedCurrency;
  billingCycle: BillingCycle;
  onSelect: (planKey: PlanKey) => void;
  loading?: boolean;
}

// ── Component ───────────────────────────────────────────────────

export function PlanGrid({ plans, currency, billingCycle, onSelect, loading }: PlanGridProps) {
  return (
    <div className="bc-pricing-grid">
      {plans.map((plan) => (
        <div
          key={plan.key}
          className={plan.isFeatured ? 'z-10' : ''}
        >
          <PlanCard
            plan={plan}
            currency={currency}
            billingCycle={billingCycle}
            onSelect={onSelect}
            loading={loading}
          />
        </div>
      ))}
    </div>
  );
}
