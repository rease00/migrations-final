import type { BillingPlanKey, BillingVcPackKey, TokenPackKey } from '@services/accountService';
import { SUBSCRIPTION_PLANS, BILLING_TOKEN_PACK_ROWS as SHARED_TOKEN_PACKS, BILLING_VC_PACK_ROWS as SHARED_VC_PACKS, getAllPlanConfigs } from '../../../../../packages/shared/plans';


export interface BillingPlanCatalogRow {
  key: BillingPlanKey;
  name: string;
  firstCycleInr: number;
  recurringInr: number;
  vfCredits: number;
}

export interface BillingTokenPackCatalogRow {
  key: TokenPackKey;
  label: string;
  vf: number;
  priceInr: number;
  benefitPercent?: number;
}

export interface BillingVcPackCatalogRow {
  key: BillingVcPackCatalogKey;
  label: string;
  vc: number;
  priceInr: number;
}

export type BillingVcPackCatalogKey = BillingVcPackKey;

// Plan rows derived from the single source of truth in shared/plans.ts.
// Previously this catalog had its own duplicate values (e.g. starter vfCredits: 65000)
// that conflicted with SUBSCRIPTION_PLANS.starter.monthlyVfLimit (75000).
export const BILLING_PLAN_ROWS: readonly BillingPlanCatalogRow[] = getAllPlanConfigs()
  .filter((plan) => plan.key !== 'free')
  .map((plan) => ({
    key: plan.key as BillingPlanKey,
    name: plan.name,
    firstCycleInr: plan.firstCycleInr,
    recurringInr: plan.recurringInr,
    vfCredits: plan.monthlyVfLimit,
  }));

// Token packs — re-exported from shared/plans.ts for legacy compatibility.
export const BILLING_TOKEN_PACK_ROWS: readonly BillingTokenPackCatalogRow[] = SHARED_TOKEN_PACKS.map((row) => ({
  key: row.key as unknown as TokenPackKey,
  label: row.label,
  vf: row.vf,
  priceInr: row.priceInr,
  benefitPercent: row.benefitPercent,
}));

export const BILLING_VC_PACK_ROWS: readonly BillingVcPackCatalogRow[] = SHARED_VC_PACKS.map((row) => ({
  key: row.key as unknown as BillingVcPackCatalogKey,
  label: row.label,
  vc: row.vc,
  priceInr: row.priceInr,
}));

export const BILLING_PLAN_KEYS = BILLING_PLAN_ROWS.map((row) => row.key) as BillingPlanKey[];
export const BILLING_TOKEN_PACK_KEYS = BILLING_TOKEN_PACK_ROWS.map((row) => row.key) as TokenPackKey[];
export const BILLING_VC_PACK_KEYS = BILLING_VC_PACK_ROWS.map((row) => row.key) as BillingVcPackCatalogKey[];
