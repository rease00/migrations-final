/**
 * V-Flow AI — Subscription Plan Configuration
 *
 * SINGLE SOURCE OF TRUTH for all subscription plans and their limits.
 * All consumers must import from this file. Any change to plan configuration
 * should be made here and only here.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Type definitions
// ─────────────────────────────────────────────────────────────────────────────

import type { ManagedTtsEngine } from '@/shared/engines';

export type PlanKey = 'free' | 'starter' | 'creator' | 'pro' | 'creator_pro' | 'business';
export type PlanEngine = ManagedTtsEngine;
export type PlanStatus = 'free_active' | 'active' | 'admin' | 'paused';

export interface PlanConfig {
  /** Stable plan key used in API responses, DB columns, and Razorpay metadata. */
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
  /** Annual billing price per month in INR (15% off recurring). 0 if annual not available. */
  annualInrPerMonth: number;
  /** Half-yearly billing price per month in INR (10% off recurring). 0 if not available. */
  halfYearlyInrPerMonth: number;
  /** TTS requests per minute (success path). */
  ttsSuccessRpm: number;
  /** Maximum characters per single TTS generation. */
  maxCharsPerGen: number;
  /** Engines available on this plan. */
  allowedEngines: readonly PlanEngine[];
  /** Discount percent on VF token packs. */
  tokenPackDiscountPercent: number;
  /** Discount percent on annual token packs. */
  annualTokenPackDiscountPercent: number;
  /** Whether this plan has early-access features. */
  earlyAccess: boolean;
  /** Maximum queue items for long-text splitting. 0 = not available. */
  queueLimit: number;
  /** Maximum batch size for bulk generation. 0 = not available. */
  batchLimit: number;
  /** Plan status string. */
  status: PlanStatus;
}

// ─────────────────────────────────────────────────────────────────────────────
// Plan catalog — single source of truth
// ─────────────────────────────────────────────────────────────────────────────

export const SUBSCRIPTION_PLANS: Readonly<Record<PlanKey, PlanConfig>> = Object.freeze({
  free: {
    key: 'free',
    name: 'Free',
    monthlyVfLimit: 1_000,
    monthlyTextLimit: 0,
    firstCycleInr: 0,
    recurringInr: 0,
    annualInrPerMonth: 0,
    halfYearlyInrPerMonth: 0,
    ttsSuccessRpm: 10,
    maxCharsPerGen: 8_000,
    allowedEngines: ['VECTOR'] as const,
    tokenPackDiscountPercent: 0,
    annualTokenPackDiscountPercent: 0,
    earlyAccess: false,
    queueLimit: 0,
    batchLimit: 0,
    status: 'free_active',
  },
  starter: {
    key: 'starter',
    name: 'Starter',
    monthlyVfLimit: 75_000,
    monthlyTextLimit: 225_000,
    firstCycleInr: 249,
    recurringInr: 450,
    annualInrPerMonth: 0,
    halfYearlyInrPerMonth: 405,
    ttsSuccessRpm: 10,
    maxCharsPerGen: 20_000,
    allowedEngines: ['VECTOR', 'PRIME'] as const,
    tokenPackDiscountPercent: 5,
    annualTokenPackDiscountPercent: 0,
    earlyAccess: false,
    queueLimit: 5,
    batchLimit: 0,
    status: 'active',
  },
  creator: {
    key: 'creator',
    name: 'Creator',
    monthlyVfLimit: 225_000,
    monthlyTextLimit: 625_000,
    firstCycleInr: 1499,
    recurringInr: 1424,
    annualInrPerMonth: 1274,
    halfYearlyInrPerMonth: 1282,
    ttsSuccessRpm: 10,
    maxCharsPerGen: 20_000,
    allowedEngines: ['VECTOR', 'PRIME', 'NOVA'] as const,
    tokenPackDiscountPercent: 5,
    annualTokenPackDiscountPercent: 15,
    earlyAccess: false,
    queueLimit: 7,
    batchLimit: 0,
    status: 'active',
  },
  pro: {
    key: 'pro',
    name: 'Pro',
    monthlyVfLimit: 500_000,
    monthlyTextLimit: 1_025_000,
    firstCycleInr: 2999,
    recurringInr: 2849,
    annualInrPerMonth: 2549,
    halfYearlyInrPerMonth: 2564,
    ttsSuccessRpm: 10,
    maxCharsPerGen: 20_000,
    allowedEngines: ['VECTOR', 'PRIME', 'NOVA'] as const,
    tokenPackDiscountPercent: 10,
    annualTokenPackDiscountPercent: 15,
    earlyAccess: false,
    queueLimit: 10,
    batchLimit: 5,
    status: 'active',
  },
  creator_pro: {
    key: 'creator_pro',
    name: 'Creator Pro',
    monthlyVfLimit: 850_000,
    monthlyTextLimit: 2_025_000,
    firstCycleInr: 4999,
    recurringInr: 4749,
    annualInrPerMonth: 4249,
    halfYearlyInrPerMonth: 4274,
    ttsSuccessRpm: 10,
    maxCharsPerGen: 25_000,
    allowedEngines: ['VECTOR', 'PRIME', 'NOVA'] as const,
    tokenPackDiscountPercent: 10,
    annualTokenPackDiscountPercent: 15,
    earlyAccess: true,
    queueLimit: 12,
    batchLimit: 10,
    status: 'active',
  },
  business: {
    key: 'business',
    name: 'Business',
    monthlyVfLimit: 2_000_000,
    monthlyTextLimit: 5_035_000,
    firstCycleInr: 14_999,
    recurringInr: 14_999,
    annualInrPerMonth: 12_749,
    halfYearlyInrPerMonth: 13_499,
    ttsSuccessRpm: 10,
    maxCharsPerGen: 35_000,
    allowedEngines: ['VECTOR', 'PRIME', 'NOVA'] as const,
    tokenPackDiscountPercent: 15,
    annualTokenPackDiscountPercent: 15,
    earlyAccess: true,
    queueLimit: 15,
    batchLimit: 15,
    status: 'active',
  },
});

// ─────────────────────────────────────────────────────────────────────────────
// Normalization & accessors
// ─────────────────────────────────────────────────────────────────────────────

const PLAN_KEY_ALIASES: Readonly<Record<string, PlanKey>> = Object.freeze({
  plus: 'creator_pro',
  pro_plus: 'creator_pro',
  'pro-plus': 'creator_pro',
  scale: 'creator_pro',
  enterprise: 'business',
});

/**
 * Normalize any plan-key string (case-insensitive, alias-aware) to a canonical key.
 * Returns 'free' for any unrecognized value.
 */
export function normalizePlanKey(value: unknown): PlanKey {
  const raw = String(value ?? '').trim().toLowerCase();
  if (raw === 'free' || raw === 'starter' || raw === 'creator' || raw === 'pro' || raw === 'creator_pro' || raw === 'business') {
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
    SUBSCRIPTION_PLANS.starter,
    SUBSCRIPTION_PLANS.creator,
    SUBSCRIPTION_PLANS.pro,
    SUBSCRIPTION_PLANS.creator_pro,
    SUBSCRIPTION_PLANS.business,
  ]);
}

/** Engine cost multiplier in VF units. */
export const ENGINE_VF_RATES: Readonly<Record<PlanEngine, number>> = Object.freeze({
  VECTOR: 1,
  PRIME: 1.5,
  NOVA: 2,
});

// ─────────────────────────────────────────────────────────────────────────────
// Token pack catalog (used by /api/v2/billing/token-pack routes)
// ─────────────────────────────────────────────────────────────────────────────

export type TokenPackKey = 'pack1' | 'pack2' | 'pack3' | 'pack4' | 'pack5' | 'pack6' | 'pack7';
export type VcTokenPackKey = 'starter' | 'standard' | 'growth' | 'pro' | 'scale';

export interface BillingTokenPackCatalogRow {
  key: TokenPackKey;
  label: string;
  vf: number;
  priceInr: number;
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
  { key: 'pack1', label: 'Lite',         vf: 5_000,    priceInr: 54,    engine: 'VECTOR', validityMonths: 2  },
  { key: 'pack2', label: 'Essential',    vf: 18_000,   priceInr: 164,   engine: 'VECTOR', validityMonths: 2  },
  { key: 'pack3', label: 'Booster',      vf: 65_000,   priceInr: 549,   engine: 'VECTOR', validityMonths: 2  },
  { key: 'pack4', label: 'Power',        vf: 140_000,  priceInr: 1_099, engine: 'VECTOR', validityMonths: 2  },
  { key: 'pack5', label: 'Professional', vf: 350_000,  priceInr: 2_749, engine: 'VECTOR', validityMonths: 2  },
  { key: 'pack6', label: 'Premium',      vf: 750_000,  priceInr: 5_499, engine: 'VECTOR', validityMonths: 2  },
  { key: 'pack7', label: 'Ultimate',     vf: 1_500_000, priceInr: 10_449, engine: 'VECTOR', validityMonths: 2  },
]);

export const BILLING_VC_PACK_ROWS: readonly BillingVcPackCatalogRow[] = Object.freeze([
  { key: 'starter',  label: 'Starter',  vc: 55,   priceInr: 121  },
  { key: 'standard', label: 'Standard', vc: 200,  priceInr: 440  },
  { key: 'growth',   label: 'Growth',   vc: 500,  priceInr: 1_100 },
  { key: 'pro',      label: 'Pro',      vc: 1500, priceInr: 3_300 },
  { key: 'scale',    label: 'Scale',    vc: 2600, priceInr: 5_500 },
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
