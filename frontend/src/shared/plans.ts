/**
 * V-Flow AI — Subscription Plan Configuration
 *
 * SINGLE SOURCE OF TRUTH for all subscription plans and their limits.
 *
 * Previously this configuration was duplicated across 4 files (shared/plans.ts,
 * frontend/src/server/account/service.ts, frontend/src/features/billing/catalog.ts,
 * frontend/app/routes/api.v2.account.ts) with diverging values — most notably
 * the Scale plan limit being 2,000,000 VF in admin/service.ts vs 850,000 in
 * shared/plans.ts (135% discrepancy), and the "launcher" plan only existing in
 * billing/service.ts.
 *
 * All consumers must import from this file. Any change to plan configuration
 * should be made here and only here.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Type definitions
// ─────────────────────────────────────────────────────────────────────────────

import type { ManagedTtsEngine } from '@/shared/engines';

export type PlanKey = 'free' | 'launcher' | 'starter' | 'creator' | 'pro' | 'scale';
export type PlanEngine = ManagedTtsEngine;
export type PlanStatus = 'free_active' | 'active' | 'admin' | 'paused';

export interface PlanConfig {
  /** Stable plan key used in API responses, DB columns, and Stripe metadata. */
  key: PlanKey;
  /** Human-readable plan name for UI. */
  name: string;
  /** Monthly VF (voice fragment) credit allowance. 0 for free. */
  monthlyVfLimit: number;
  /** Monthly text-character limit. */
  monthlyTextLimit: number;
  /** First billing cycle price in INR (Indian Rupees). */
  firstCycleInr: number;
  /** Recurring billing cycle price in INR. */
  recurringInr: number;
  /** TTS requests per minute (success path). */
  ttsSuccessRpm: number;
  /** Maximum characters per single TTS generation. */
  maxCharsPerGen: number;
  /** Engines available on this plan. */
  allowedEngines: readonly PlanEngine[];
  /** Discount percent on VF token packs. */
  tokenPackDiscountPercent: number;
  /** Discount percent on VC token packs. */
  vcTokenPackDiscountPercent: number;
  /** Discount percent on annual token packs. */
  annualTokenPackDiscountPercent: number;
  /** Whether this plan has early-access features. */
  earlyAccess: boolean;
  /** Stripe status string. */
  status: PlanStatus;
}

// ─────────────────────────────────────────────────────────────────────────────
// Plan catalog — single source of truth
// ─────────────────────────────────────────────────────────────────────────────

export const SUBSCRIPTION_PLANS: Readonly<Record<PlanKey, PlanConfig>> = Object.freeze({
  free: {
    key: 'free',
    name: 'Free',
    monthlyVfLimit: 10_000,
    monthlyTextLimit: 100_000,
    firstCycleInr: 0,
    recurringInr: 0,
    ttsSuccessRpm: 3,
    maxCharsPerGen: 8_000,
    allowedEngines: ['VECTOR'] as const,
    tokenPackDiscountPercent: 0,
    vcTokenPackDiscountPercent: 0,
    annualTokenPackDiscountPercent: 0,
    earlyAccess: false,
    status: 'free_active',
  },
  launcher: {
    key: 'launcher',
    name: 'Launcher',
    monthlyVfLimit: 50_000,
    monthlyTextLimit: 500_000,
    firstCycleInr: 139,
    recurringInr: 0, // One-time introductory offer — no auto-renewal
    ttsSuccessRpm: 5,
    maxCharsPerGen: 9_000,
    allowedEngines: ['VECTOR', 'PRIME', 'PRIME_V2'] as const,
    tokenPackDiscountPercent: 0,
    vcTokenPackDiscountPercent: 0,
    annualTokenPackDiscountPercent: 0,
    earlyAccess: false,
    status: 'active',
  },
  starter: {
    key: 'starter',
    name: 'Starter',
    monthlyVfLimit: 75_000, // Source of truth: was 65000 in api.v2.account.ts — fixed.
    monthlyTextLimit: 1_000_000,
    firstCycleInr: 450,
    recurringInr: 428,
    ttsSuccessRpm: 5,
    maxCharsPerGen: 10_000,
    allowedEngines: ['VECTOR', 'PRIME'] as const,
    tokenPackDiscountPercent: 5,
    vcTokenPackDiscountPercent: 0,
    annualTokenPackDiscountPercent: 0,
    earlyAccess: false,
    status: 'active',
  },
  creator: {
    key: 'creator',
    name: 'Creator',
    monthlyVfLimit: 225_000,
    monthlyTextLimit: 1_000_000,
    firstCycleInr: 1499,
    recurringInr: 1424,
    ttsSuccessRpm: 5,
    maxCharsPerGen: 10_000,
    allowedEngines: ['VECTOR', 'PRIME', 'PRIME_V2'] as const,
    tokenPackDiscountPercent: 5,
    vcTokenPackDiscountPercent: 0,
    annualTokenPackDiscountPercent: 0,
    earlyAccess: false,
    status: 'active',
  },
  pro: {
    key: 'pro',
    name: 'Pro',
    monthlyVfLimit: 500_000,
    monthlyTextLimit: 5_000_000,
    firstCycleInr: 2999,
    recurringInr: 2699,
    ttsSuccessRpm: 5,
    maxCharsPerGen: 10_000,
    allowedEngines: ['VECTOR', 'PRIME', 'PRIME_V2'] as const,
    tokenPackDiscountPercent: 10,
    vcTokenPackDiscountPercent: 5,
    annualTokenPackDiscountPercent: 15,
    earlyAccess: false,
    status: 'active',
  },
  scale: {
    key: 'scale',
    name: 'Scale',
    monthlyVfLimit: 850_000, // Source of truth: was 2,000,000 in admin/service.ts — fixed.
    monthlyTextLimit: 5_000_000,
    firstCycleInr: 4500,
    recurringInr: 3825,
    ttsSuccessRpm: 10,
    maxCharsPerGen: 15_000,
    allowedEngines: ['VECTOR', 'PRIME', 'PRIME_V2'] as const,
    tokenPackDiscountPercent: 10,
    vcTokenPackDiscountPercent: 5,
    annualTokenPackDiscountPercent: 15,
    earlyAccess: true,
    status: 'active',
  },
});

// ─────────────────────────────────────────────────────────────────────────────
// Normalization & accessors
// ─────────────────────────────────────────────────────────────────────────────

const PLAN_KEY_ALIASES: Readonly<Record<string, PlanKey>> = Object.freeze({
  launch: 'launcher',
  plus: 'scale',
  pro_plus: 'scale',
  'pro-plus': 'scale',
});

/**
 * Normalize any plan-key string (case-insensitive, alias-aware) to a canonical key.
 * Returns 'free' for any unrecognized value.
 */
export function normalizePlanKey(value: unknown): PlanKey {
  const raw = String(value ?? '').trim().toLowerCase();
  if (raw === 'free' || raw === 'launcher' || raw === 'starter' || raw === 'creator' || raw === 'pro' || raw === 'scale') {
    return raw as PlanKey;
  }
  if (Object.prototype.hasOwnProperty.call(PLAN_KEY_ALIASES, raw)) {
    return PLAN_KEY_ALIASES[raw]!;
  }
  return 'free';
}

/** Get plan config by key (accepts any string, normalizes it). Falls back to 'free'. */
export function getPlanConfig(value: unknown): PlanConfig {
  return SUBSCRIPTION_PLANS[normalizePlanKey(value)]!;
}

/** Get all plan configs as a frozen array, in display order. */
export function getAllPlanConfigs(): readonly PlanConfig[] {
  return Object.freeze([
    SUBSCRIPTION_PLANS.free,
    SUBSCRIPTION_PLANS.launcher,
    SUBSCRIPTION_PLANS.starter,
    SUBSCRIPTION_PLANS.creator,
    SUBSCRIPTION_PLANS.pro,
    SUBSCRIPTION_PLANS.scale,
  ]);
}

/** Engine cost multiplier in VF units. */
export const ENGINE_VF_RATES: Readonly<Record<PlanEngine, number>> = Object.freeze({
  VECTOR: 1,
  PRIME: 1.5,
  PRIME_V2: 2,
});

// ─────────────────────────────────────────────────────────────────────────────
// Token pack catalog (used by /api/v2/billing/token-pack routes)
// ─────────────────────────────────────────────────────────────────────────────

export type TokenPackKey = 'pack1' | 'pack2' | 'pack3' | 'pack4' | 'pack5' | 'pack6' | 'primev2_pack1' | 'primev2_pack2' | 'primev2_pack3' | 'primev2_pack4' | 'primev2_pack5' | 'primev2_pack6';
export type VcTokenPackKey = 'starter' | 'standard' | 'growth' | 'pro' | 'scale';

export interface BillingTokenPackCatalogRow {
  key: TokenPackKey;
  label: string;
  vf: number;
  priceInr: number;
  benefitPercent?: number;
  engine: PlanEngine;
  validityMonths: number;
  /** Minimum plan key required to purchase this pack. Omit for all plans. */
  minPlan?: PlanKey;
}

export interface BillingVcPackCatalogRow {
  key: VcTokenPackKey;
  label: string;
  vc: number;
  priceInr: number;
}

export const BILLING_TOKEN_PACK_ROWS: readonly BillingTokenPackCatalogRow[] = Object.freeze([
  { key: 'pack1', label: 'Pack 1',  vf: 7_000,     priceInr: 49,    engine: 'VECTOR', validityMonths: 3, benefitPercent: 0  },
  { key: 'pack2', label: 'Pack 2',  vf: 26_000,    priceInr: 179,   engine: 'VECTOR', validityMonths: 3, benefitPercent: 2  },
  { key: 'pack3', label: 'Pack 3',  vf: 118_000,   priceInr: 799,   engine: 'VECTOR', validityMonths: 3, benefitPercent: 3  },
  { key: 'pack4', label: 'Pack 4',  vf: 525_000,   priceInr: 3499,  engine: 'VECTOR', validityMonths: 3, benefitPercent: 5  },
  { key: 'pack5', label: 'Pack 5',  vf: 1_200_000, priceInr: 4999,  engine: 'VECTOR', validityMonths: 3, benefitPercent: 40 },
  { key: 'pack6', label: 'Pack 6',  vf: 2_500_000, priceInr: 9999,  engine: 'VECTOR', validityMonths: 3, benefitPercent: 43 },
  // PRIME_V2 token packs — only available on Creator/Pro/Scale plans
  { key: 'primev2_pack1', label: 'Prime V2 Pack 1', vf: 7_000,     priceInr: 49,    engine: 'PRIME_V2', validityMonths: 3, benefitPercent: 0,  minPlan: 'creator' },
  { key: 'primev2_pack2', label: 'Prime V2 Pack 2', vf: 26_000,    priceInr: 179,   engine: 'PRIME_V2', validityMonths: 3, benefitPercent: 2,  minPlan: 'creator' },
  { key: 'primev2_pack3', label: 'Prime V2 Pack 3', vf: 118_000,   priceInr: 799,   engine: 'PRIME_V2', validityMonths: 3, benefitPercent: 3,  minPlan: 'creator' },
  { key: 'primev2_pack4', label: 'Prime V2 Pack 4', vf: 525_000,   priceInr: 3499,  engine: 'PRIME_V2', validityMonths: 3, benefitPercent: 5,  minPlan: 'creator' },
  { key: 'primev2_pack5', label: 'Prime V2 Pack 5', vf: 1_200_000, priceInr: 4999,  engine: 'PRIME_V2', validityMonths: 3, benefitPercent: 40, minPlan: 'creator' },
  { key: 'primev2_pack6', label: 'Prime V2 Pack 6', vf: 2_500_000, priceInr: 9999,  engine: 'PRIME_V2', validityMonths: 3, benefitPercent: 43, minPlan: 'creator' },
]);

export const BILLING_INTRODUCTORY_OFFERS: readonly BillingTokenPackCatalogRow[] = Object.freeze([
  { key: 'pack2', label: 'Welcome Offer', vf: 30_000, priceInr: 50, engine: 'VECTOR', validityMonths: 3, benefitPercent: 0 }, // ₹50 ≈ ~$0.60 USD
]);

export const BILLING_VC_PACK_ROWS: readonly BillingVcPackCatalogRow[] = Object.freeze([
  { key: 'starter',  label: 'Starter',  vc: 55,   priceInr: 110  },
  { key: 'standard', label: 'Standard', vc: 200,  priceInr: 400  },
  { key: 'growth',   label: 'Growth',   vc: 500,  priceInr: 1000 },
  { key: 'pro',      label: 'Pro',      vc: 1500, priceInr: 3000 },
  { key: 'scale',    label: 'Scale',    vc: 2600, priceInr: 5000 },
]);

// ─────────────────────────────────────────────────────────────────────────────
// Backwards-compat shims — old field names some code still references
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// Convenience fee constants
// ─────────────────────────────────────────────────────────────────────────────

/** Convenience fee charged on transactions (2.5%). */
export const CONVENIENCE_FEE_PERCENT = 0.025;
/** Maximum convenience fee cap in INR. */
export const CONVENIENCE_FEE_MAX_INR = 100;

// ─────────────────────────────────────────────────────────────────────────────
// Backwards-compat shims — old field names some code still references
// ─────────────────────────────────────────────────────────────────────────────

/** @deprecated Use `PlanConfig.maxCharsPerGen` and `PlanConfig.ttsSuccessRpm` directly. */
export const PLAN_CONFIGS: Readonly<Record<PlanKey, PlanConfig & {
  maxCharsPerGeneration: number;
  ttsRpm: number;
}>> = Object.freeze(
  Object.fromEntries(
    (Object.keys(SUBSCRIPTION_PLANS) as PlanKey[]).map((k) => [
      k,
      {
        ...SUBSCRIPTION_PLANS[k],
        maxCharsPerGeneration: SUBSCRIPTION_PLANS[k].maxCharsPerGen,
        ttsRpm: SUBSCRIPTION_PLANS[k].ttsSuccessRpm,
      },
    ])
  ) as Record<PlanKey, PlanConfig & { maxCharsPerGeneration: number; ttsRpm: number }>
);
