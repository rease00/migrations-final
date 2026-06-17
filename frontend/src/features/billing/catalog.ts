/**
 * Billing Catalog — features-layer re-exports
 *
 * ═══════════════════════════════════════════════════════════════════════
 * CONSOLIDATED: This file now re-exports from shared/billing/catalog.ts.
 * Previously it had its own duplicate plan data that diverged from the
 * source of truth (shared/plans.ts). All imports should use the shared
 * version directly. This file is kept for backward compatibility.
 *
 * TODO: Update all import paths to shared/billing/catalog.ts,
 * then delete this file.
 * ═══════════════════════════════════════════════════════════════════════
 */

export {
  BILLING_PLAN_ROWS,
  BILLING_TOKEN_PACK_ROWS,
  BILLING_VC_PACK_ROWS,
  BILLING_PLAN_KEYS,
  BILLING_TOKEN_PACK_KEYS,
  BILLING_VC_PACK_KEYS,
} from '@/shared/billing/catalog';

export type {
  BillingPlanCatalogRow,
  BillingTokenPackCatalogRow,
  BillingVcPackCatalogRow,
  BillingVcPackCatalogKey,
} from '@/shared/billing/catalog';
