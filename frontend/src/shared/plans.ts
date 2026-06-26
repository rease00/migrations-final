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

export type PlanKey = 'free' | 'starter' | 'creator' | 'pro' | 'scale';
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
    monthlyVfLimit: 0,
    monthlyTextLimit: 0,
    firstCycleInr: 0,
    recurringInr: 0,
    annualInrPerMonth: 0,
    ttsSuccessRpm: 3,
    maxCharsPerGen: 8_000,
    allowedEngines: ['VECTOR'] as const,
    tokenPackDiscountPercent: 0,
    vcTokenPackDiscountPercent: 0,
    annualTokenPackDiscountPercent: 0,
    earlyAccess: false,
    status: 'free_active',
  },
  starter: {
    key: 'starter',
    name: 'Starter',
    monthlyVfLimit: 75_000,
    monthlyTextLimit: 1_000_000,
    firstCycleInr: 249,
    recurringInr: 450,
    annualInrPerMonth: 0,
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
    annualInrPerMonth: 1274,
    ttsSuccessRpm: 5,
    maxCharsPerGen: 10_000,
    allowedEngines: ['VECTOR', 'PRIME', 'PRIME_V2'] as const,
    tokenPackDiscountPercent: 5,
    vcTokenPackDiscountPercent: 0,
    annualTokenPackDiscountPercent: 15,
    earlyAccess: false,
    status: 'active',
  },
  pro: {
    key: 'pro',
    name: 'Pro',
    monthlyVfLimit: 500_000,
    monthlyTextLimit: 5_000_000,
    firstCycleInr: 2999,
    recurringInr: 2849,
    annualInrPerMonth: 2549,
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
    monthlyVfLimit: 850_000,
    monthlyTextLimit: 5_000_000,
    firstCycleInr: 4999,
    recurringInr: 4749,
    annualInrPerMonth: 4249,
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
  if (raw === 'free' || raw === 'starter' || raw === 'creator' || raw === 'pro' || raw === 'scale') {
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

export type TokenPackKey = 'pack1' | 'pack2' | 'pack3' | 'pack4' | 'pack5' | 'pack6';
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
  { key: 'pack1', label: 'Mini',       vf: 5_000,    priceInr: 49,   engine: 'VECTOR', validityMonths: 2, benefitPercent: 0  },
  { key: 'pack2', label: 'Starter',    vf: 18_000,   priceInr: 149,  engine: 'VECTOR', validityMonths: 2, benefitPercent: 2  },
  { key: 'pack3', label: 'Boost',      vf: 65_000,   priceInr: 499,  engine: 'VECTOR', validityMonths: 2, benefitPercent: 3  },
  { key: 'pack4', label: 'Power',      vf: 140_000,  priceInr: 999,  engine: 'VECTOR', validityMonths: 2, benefitPercent: 5  },
  { key: 'pack5', label: 'Pro Pack',   vf: 350_000,  priceInr: 2499, engine: 'VECTOR', validityMonths: 2, benefitPercent: 10 },
  { key: 'pack6', label: 'Scale Pack', vf: 750_000,  priceInr: 4999, engine: 'VECTOR', validityMonths: 2, benefitPercent: 15 },
]);

export const BILLING_INTRODUCTORY_OFFERS: readonly BillingTokenPackCatalogRow[] = Object.freeze([]);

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

/** Sign-up bonus: free VF credits awarded on new account creation. */
export const SIGNUP_BONUS_VF = 1000;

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
