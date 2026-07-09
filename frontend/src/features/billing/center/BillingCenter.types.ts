/**
 * BillingCenter.types.ts — Shared type definitions for the unified billing center.
 *
 * All sub-components import from here for consistent type usage.
 */

import type { PlanKey, TokenPackKey, VcTokenPackKey } from '@/shared/plans';
import type { SupportedCurrency } from '@/shared/billing/currency';

// ── Tab Navigation ──────────────────────────────────────────────

export type BillingCenterTab = 'plans' | 'vf-topup' | 'vc-topup';

export interface BillingTabMeta {
  id: BillingCenterTab;
  label: string;
  icon: string; // lucide icon name
  shortLabel: string; // for mobile
}

export const BILLING_CENTER_TABS: readonly BillingTabMeta[] = [
  { id: 'plans', label: 'Plans', icon: 'CreditCard', shortLabel: 'Plans' },
  { id: 'vf-topup', label: 'VF Top-Ups', icon: 'Zap', shortLabel: 'Credits' },
  { id: 'vc-topup', label: 'Voice Clone', icon: 'Mic', shortLabel: 'VC' },
] as const;

// ── Billing Mode ────────────────────────────────────────────────

export type BillingCenterMode = 'public' | 'app';

// ── Wallet Summary ──────────────────────────────────────────────

export interface BillingWalletSummary {
  /** VF credits available to spend right now (free + paid combined). */
  spendableVf: number;
  /** Monthly free VF remaining this billing period. */
  freeRemaining: number;
  /** Monthly free VF limit for the current plan. */
  freeLimit: number;
  /** Purchased VF credits from token packs. */
  paidVf: number;
  /** Voice clone minutes available. */
  vcSpendable: number;
  /** Voice clone minutes limit. */
  vcLimit: number;
  /** Text characters used this billing period (across all AI features). */
  textCharsUsed?: number;
  /** Monthly text character limit for the current plan. */
  textCharsLimit?: number;
  /** Remaining text characters this billing period. */
  textCharsRemaining?: number;
  /** Current plan key. */
  planKey: PlanKey;
  /** Plan display name. */
  planName: string;
  /** Whether the plan has unlimited access (admin). */
  hasUnlimitedAccess?: boolean;
  /** When the current subscription renews (ISO date). */
  renewsAt?: string;
  /** When the token pack VF credits expire (ISO date). */
  packVfExpiresAt?: string;
  /** When the VC pack credits expire (ISO date). */
  packVcExpiresAt?: string;
  /** Token pack discount % from the plan. */
  tokenPackDiscountPercent?: number;
}

// ── Billing Cycle Toggle ────────────────────────────────────────

export type BillingCycle = 'monthly' | 'half_yearly' | 'annual';

// ── Plan Card ───────────────────────────────────────────────────

export interface PlanCardData {
  key: PlanKey;
  name: string;
  /** Monthly VF credits. 0 for free. */
  monthlyVf: number;
  /** Monthly text character limit. */
  monthlyTextLimit: number;
  /** Max characters per single TTS generation. */
  maxCharsPerGen: number;
  /** Approximate audio minutes per month on the cheapest engine (VECTOR). */
  approxMinutesMin: number;
  /** Approximate audio minutes per month on the most expensive engine (NOVA). */
  approxMinutesMax: number;
  /** First billing cycle price in INR. */
  firstCycleInr: number;
  /** Recurring monthly price in INR. */
  recurringInr: number;
  /** Annual price per month in INR (0 if no annual). */
  annualInrPerMonth: number;
  /** Half-yearly price per month in INR (0 if no half-yearly). */
  halfYearlyInrPerMonth: number;
  /** Engines available on this plan. */
  allowedEngines: readonly string[];
  /** Token pack discount percent. */
  tokenPackDiscount: number;
  /** Whether this plan has early-access features. */
  earlyAccess: boolean;
  /** Whether this plan has priority generation queue. */
  queueLimit: number;
  /** Maximum batch size for bulk generation. */
  batchLimit: number;
  /** Whether this is the user's current plan. */
  isCurrent?: boolean;
  /** Whether this is the recommended/featured plan. */
  isFeatured?: boolean;
  /** Badge text (e.g., "First Month ₹249"). */
  badge?: string;
}

// ── Pack Card ───────────────────────────────────────────────────

export interface PackCardData {
  key: string;
  label: string;
  /** VF credits (for token packs) or minutes (for VC packs). */
  amount: number;
  /** Price in INR. */
  priceInr: number;
  /** Cost per unit in INR (for transparency). */
  costPerUnit?: number;
  /** Badge text (e.g., "Best Value", "Heavy Users"). */
  badge?: string;
  /** Unit label: "VF" or "Minutes". */
  unitLabel: string;
  /** Whether this is the currently selected pack. */
  isSelected?: boolean;
}

// ── Usage Data ──────────────────────────────────────────────────

export interface UsageEngineData {
  engine: string;
  /** Characters per VF credit. */
  charsPerVf: number;
  /** VF cost per character. */
  vfPerChar: number;
  /** Display color. */
  color: string;
}

export interface UsagePeriodData {
  label: string;
  /** VF credits consumed. */
  vfUsed: number;
  /** VF limit for the period. */
  vfLimit: number;
  /** VC minutes consumed. */
  vcUsed: number;
  /** VC minutes limit. */
  vcLimit: number;
}

// ── Invoice Row ─────────────────────────────────────────────────

export interface InvoiceRowData {
  id: string;
  /** ISO date string. */
  date: string;
  /** Description of the charge. */
  description: string;
  /** Amount in paise (INR cents). */
  amountPaise: number;
  /** Currency code. */
  currency: string;
  /** Payment status. */
  status: 'paid' | 'pending' | 'failed' | 'refunded';
  /** Razorpay invoice ID (for download). */
  razorpayInvoiceId?: string;
}

// ── Currency Toggle ─────────────────────────────────────────────

export interface CurrencyToggleProps {
  /** Current currency mode. */
  currency: SupportedCurrency;
  /** Callback when currency is toggled. */
  onChange: (currency: SupportedCurrency) => void;
  /** Whether the toggle is in compact mode. */
  compact?: boolean;
}
