/**
 * Billing Catalog — SINGLE SOURCE OF TRUTH
 *
 * All plan, token-pack, and VC-pack data is derived from shared/plans.ts.
 * Do NOT add independent price data here — import from @/shared/plans instead.
 *
 * Previously this file had its own duplicate values that diverged from shared/plans.ts
 * (e.g. launcher firstCycleInr was 129 instead of 139, starter vfCredits was 65000 instead of 75000).
 * These have been consolidated. All consumers must import from this file.
 */

import {
  SUBSCRIPTION_PLANS,
  BILLING_TOKEN_PACK_ROWS as SHARED_TOKEN_PACKS,
  BILLING_VC_PACK_ROWS as SHARED_VC_PACKS,
  getAllPlanConfigs,
  type PlanKey,
  type TokenPackKey,
  type VcTokenPackKey as BillingVcPackKeyType,
} from '@/shared/plans';

export type BillingPlanKey = PlanKey;
export type BillingTokenPackKey = TokenPackKey;
export type BillingVcPackCatalogKey = BillingVcPackKeyType;

export interface BillingPlanCatalogRow {
  key: BillingPlanKey;
  name: string;
  firstCycleInr: number;
  recurringInr: number;
  vfCredits: number;
  /** Razorpay plan ID for subscription-based recurring billing. */
  razorpayPlanId?: string;
}

export interface BillingTokenPackCatalogRow {
  key: BillingTokenPackKey;
  label: string;
  vf: number;
  priceInr: number;
  benefitPercent?: number;
  /** Minimum plan key required to purchase this pack. Omit for all plans. */
  minPlan?: BillingPlanKey;
}

export interface BillingVcPackCatalogRow {
  key: BillingVcPackCatalogKey;
  label: string;
  vc: number;
  priceInr: number;
}

// Plan rows derived from the single source of truth in shared/plans.ts.
export const BILLING_PLAN_ROWS: readonly BillingPlanCatalogRow[] = getAllPlanConfigs()
  .filter((plan) => plan.key !== 'free')
  .map((plan) => ({
    key: plan.key,
    name: plan.name,
    firstCycleInr: plan.firstCycleInr,
    recurringInr: plan.recurringInr,
    vfCredits: plan.monthlyVfLimit,
    // Razorpay plan IDs follow the pattern: plan_<key>_<recurringInr>
    // These are created via Razorpay Dashboard → Plans or the Razorpay Plans API.
    // Update with actual Razorpay plan IDs once created in the Razorpay dashboard.
    razorpayPlanId: plan.recurringInr > 0 ? `plan_${plan.key}_${plan.recurringInr}` : undefined,
  }));

// Token packs — re-exported from shared/plans.ts.
export const BILLING_TOKEN_PACK_ROWS: readonly BillingTokenPackCatalogRow[] = SHARED_TOKEN_PACKS.map((row) => ({
  key: row.key,
  label: row.label,
  vf: row.vf,
  priceInr: row.priceInr,
  benefitPercent: row.benefitPercent,
  ...(row.minPlan ? { minPlan: row.minPlan as BillingPlanKey } : {}),
}));

export const BILLING_VC_PACK_ROWS: readonly BillingVcPackCatalogRow[] = SHARED_VC_PACKS.map((row) => ({
  key: row.key,
  label: row.label,
  vc: row.vc,
  priceInr: row.priceInr,
}));

export const BILLING_PLAN_KEYS = BILLING_PLAN_ROWS.map((row) => row.key);
export const BILLING_TOKEN_PACK_KEYS = BILLING_TOKEN_PACK_ROWS.map((row) => row.key);
export const BILLING_VC_PACK_KEYS = BILLING_VC_PACK_ROWS.map((row) => row.key);
