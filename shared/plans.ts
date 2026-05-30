export interface PlanConfig {
  key: string;
  name: string;
  monthlyVfLimit: number;
  monthlyTextLimit: number;
  ttsRpm: number;
  maxCharsPerGen: number;
  allowedEngines: string[];
  firstCycleInr?: number;
  recurringInr?: number;
  tokenPackDiscount?: number;
  vcTokenPackDiscount?: number;
  annualTokenPackDiscount?: number;
  earlyAccess: boolean;
}

export const SUBSCRIPTION_PLANS: Record<string, PlanConfig> & {
  free: PlanConfig;
  starter: PlanConfig;
  creator: PlanConfig;
  pro: PlanConfig;
  scale: PlanConfig;
} = {
  free: {
    key: 'free',
    name: 'Free',
    monthlyVfLimit: 0, // No recurring monthly free
    monthlyTextLimit: 100_000,
    ttsRpm: 15,
    maxCharsPerGen: 8_000,
    allowedEngines: ['VECTOR', 'PRIME'],
    earlyAccess: false,
  },
  starter: {
    key: 'starter',
    name: 'Starter',
    monthlyVfLimit: 75_000,
    monthlyTextLimit: 1_000_000,
    ttsRpm: 15,
    maxCharsPerGen: 10_000,
    allowedEngines: ['VECTOR'],
    firstCycleInr: 450,
    recurringInr: 428,
    tokenPackDiscount: 5,
    earlyAccess: false,
  },
  creator: {
    key: 'creator',
    name: 'Creator',
    monthlyVfLimit: 225_000,
    monthlyTextLimit: 1_000_000,
    ttsRpm: 15,
    maxCharsPerGen: 10_000,
    allowedEngines: ['VECTOR'],
    firstCycleInr: 1499,
    recurringInr: 1424,
    tokenPackDiscount: 5,
    earlyAccess: false,
  },
  pro: {
    key: 'pro',
    name: 'Pro',
    monthlyVfLimit: 500_000,
    monthlyTextLimit: 5_000_000,
    ttsRpm: 15,
    maxCharsPerGen: 10_000,
    allowedEngines: ['VECTOR'],
    firstCycleInr: 2999,
    recurringInr: 2699,
    tokenPackDiscount: 10,
    vcTokenPackDiscount: 5,
    annualTokenPackDiscount: 15,
    earlyAccess: false,
  },
  scale: {
    key: 'scale',
    name: 'Scale',
    monthlyVfLimit: 850_000,
    monthlyTextLimit: 5_000_000,
    ttsRpm: 15,
    maxCharsPerGen: 15_000,
    allowedEngines: ['VECTOR'],
    firstCycleInr: 4500,
    recurringInr: 3825,
    tokenPackDiscount: 10,
    vcTokenPackDiscount: 5,
    annualTokenPackDiscount: 15,
    earlyAccess: true,
  },
};

export function normalizePlanKey(value: unknown): string {
  const raw = String(value ?? '').trim().toLowerCase();
  if (raw === 'starter') return 'starter';
  if (raw === 'creator') return 'creator';
  if (raw === 'pro') return 'pro';
  if (raw === 'scale' || raw === 'plus' || raw === 'pro_plus' || raw === 'pro-plus') return 'scale';
  return 'free';
}

export function getPlanConfig(planKey: string): PlanConfig {
  const normalized = normalizePlanKey(planKey);
  return (SUBSCRIPTION_PLANS[normalized] || SUBSCRIPTION_PLANS.free) as any;
}

export const ENGINE_VF_RATES: Record<string, number> = {
  VECTOR: 1,
  PRIME: 1.5,
};

export interface BillingTokenPackCatalogRow {
  key: string;
  label: string;
  vf: number;
  priceInr: number;
  benefitPercent?: number;
  engine: string;
  validityMonths: number;
}

export interface BillingVcPackCatalogRow {
  key: string;
  label: string;
  vc: number;
  priceInr: number;
}

export interface BillingVnPackCatalogRow {
  key: string;
  label: string;
  vn: number;
  priceInr: number;
  benefitPercent?: number;
}

export const BILLING_TOKEN_PACK_ROWS: readonly BillingTokenPackCatalogRow[] = [
  { key: 'pack1', label: 'Pack 1', vf: 7000, priceInr: 49,    engine: 'VECTOR', validityMonths: 3, benefitPercent: 0 },
  { key: 'pack2', label: 'Pack 2', vf: 26000, priceInr: 179,   engine: 'VECTOR', validityMonths: 3, benefitPercent: 2 },
  { key: 'pack3', label: 'Pack 3', vf: 118000, priceInr: 799,  engine: 'VECTOR', validityMonths: 3, benefitPercent: 3 },
  { key: 'pack4', label: 'Pack 4', vf: 525000, priceInr: 3499, engine: 'VECTOR', validityMonths: 3, benefitPercent: 5 },
  { key: 'pack5', label: 'Pack 5', vf: 1200000, priceInr: 4999,engine: 'VECTOR', validityMonths: 3, benefitPercent: 40 },
  { key: 'pack6', label: 'Pack 6', vf: 2500000, priceInr: 9999,engine: 'VECTOR', validityMonths: 3, benefitPercent: 43 },
] as const;

export const BILLING_INTRODUCTORY_OFFERS: readonly BillingTokenPackCatalogRow[] = [
  { key: 'intro_50', label: 'Welcome Offer', vf: 30000, priceInr: 50, engine: 'VECTOR', validityMonths: 3, benefitPercent: 0 },
] as const;

export const BILLING_VC_PACK_ROWS: readonly BillingVcPackCatalogRow[] = [
  { key: 'starter', label: 'Starter', vc: 55, priceInr: 110 },
  { key: 'standard', label: 'Standard', vc: 200, priceInr: 400 },
  { key: 'growth', label: 'Growth', vc: 500, priceInr: 1000 },
  { key: 'pro', label: 'Pro', vc: 1500, priceInr: 3000 },
  { key: 'scale', label: 'Scale', vc: 2600, priceInr: 5000 },
] as const;

export const BILLING_VN_PACK_ROWS: readonly BillingVnPackCatalogRow[] = [
  { key: 'vn_micro', label: 'Micro', vn: 500, priceInr: 50, benefitPercent: 0 },
  { key: 'vn_standard', label: 'Standard', vn: 2000, priceInr: 200, benefitPercent: 0 },
  { key: 'vn_mega', label: 'Mega', vn: 5000, priceInr: 500, benefitPercent: 0 },
  { key: 'vn_ultra', label: 'Ultra', vn: 15000, priceInr: 1500, benefitPercent: 0 },
] as const;
