import { 
  AccountBillingSummary, 
  AccountUserProfile, 
  AccountEntitlements, 
  TtsEngineKey, 
  BillingPlanKey,
  AccountBillingProfile
} from '@services/accountService';

export const normalizePlanKey = (value: unknown): 'free' | BillingPlanKey => {
  const token = String(value || '').trim().toLowerCase();
  if (token === 'launcher' || token === 'launch') return 'launcher';
  if (token === 'starter') return 'starter';
  if (token === 'creator') return 'creator';
  if (token === 'pro') return 'pro';
  if (token === 'scale' || token === 'plus' || token === 'pro-plus' || token === 'pro_plus') return 'scale';
  return 'free';
};

export const toPlanName = (planKey: 'free' | BillingPlanKey): AccountBillingSummary['plan']['name'] => {
  if (planKey === 'launcher') return 'Launcher';
  if (planKey === 'starter') return 'Starter';
  if (planKey === 'creator') return 'Creator';
  if (planKey === 'pro') return 'Pro';
  if (planKey === 'scale') return 'Scale';
  return 'Free';
};

export const buildFallbackBillingSummary = (
  user: any,
  stats: any,
  accountProfile: AccountUserProfile | null,
  accountEntitlements: AccountEntitlements | null,
  billingSummary: AccountBillingSummary | null
): AccountBillingSummary => {
  if (billingSummary) return billingSummary;

  const planKey = normalizePlanKey(stats.planName);
  const planName = toPlanName(planKey);
  const isPaidPlan = planKey !== 'free';

  const normalizeActiveEngine = (value: unknown): TtsEngineKey => {
    const token = String(value || '').trim().toUpperCase();
    return token === 'PRIME' ? 'PRIME' : 'VECTOR';
  };

  const normalizeAllowedEngines = (value: unknown): TtsEngineKey[] => {
    if (!Array.isArray(value)) return [];
    const result: TtsEngineKey[] = [];
    for (const entry of value) {
      const normalized = normalizeActiveEngine(entry);
      if (!result.includes(normalized)) {
        result.push(normalized);
      }
    }
    return result;
  };

  return {
    profile: {
      uid: String(user.uid || '').trim(),
      userId: String(accountProfile?.userId || user.userId || '').trim() || null,
      displayName: String(accountProfile?.displayName || user.name || '').trim() || null,
      email: String(accountProfile?.email || user.email || '').trim() || null,
      billingProfile: accountProfile?.billingProfile || null,
      status: String(accountProfile?.status || '').trim() || null,
      createdAt: accountProfile?.createdAt || null,
      updatedAt: accountProfile?.updatedAt || null,
    },
    plan: {
      key: planKey,
      name: planName,
      status: isPaidPlan ? 'unavailable' : 'free_active',
      monthlyVfLimit: Math.max(0, Number(accountEntitlements?.monthly?.vfLimit || 0)),
      ttsSuccessRpm: planKey === 'scale' ? 10 : 5,
      maxCharsPerGeneration: Math.max(
        0,
        Number(accountEntitlements?.limits?.maxCharsPerGeneration || stats.limits?.maxCharsPerGeneration || 0)
      ),
      allowedEngines: Array.isArray(accountEntitlements?.limits?.allowedEngines)
        ? normalizeAllowedEngines(accountEntitlements.limits.allowedEngines)
        : Array.isArray(stats.limits?.allowedEngines)
          ? normalizeAllowedEngines(stats.limits.allowedEngines)
          : [],
      earlyAccess: Boolean(accountEntitlements?.features?.earlyAccess || stats.features?.earlyAccess),
      pricing: {
        firstCycleInr: 0,
        recurringInr: 0,
        discountPercent: 0,
      },
    },
    billing: {
      provider: 'razorpay',
      hasBillingManagement: isPaidPlan,
      stripeReady: false,
      hasPortalAccess: false,
      paymentGateway: 'razorpay',
      stripeCustomerId: null,
      subscriptionId: null,
      customerId: null,
      billingCountry: null,
      currencyMode: null,
    },
    subscription: {
      id: null,
      status: isPaidPlan ? 'unavailable' : 'inactive',
      active: false,
      cancelAtPeriodEnd: false,
      cancelAt: null,
      currentPeriodStart: null,
      currentPeriodEnd: null,
      nextBillingAt: null,
      startedAt: null,
      trialEnd: null,
      latestInvoiceId: null,
    },
    paymentMethod: null,
    invoices: [],
    warnings: [],
  };
};

export const EMPTY_ACCOUNT_BILLING_PROFILE: Required<Record<keyof AccountBillingProfile, string>> = {
  companyName: '',
  billingEmail: '',
  phone: '',
  taxId: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  state: '',
  postalCode: '',
  country: '',
  bankAccountNumber: '',
  bankIfsc: '',
  bankBeneficiaryName: '',
};

export const normalizeBillingProfileDraft = (
  value: AccountBillingProfile | null | undefined,
  fallbackEmail = ''
): typeof EMPTY_ACCOUNT_BILLING_PROFILE => ({
  companyName: String(value?.companyName || '').trim(),
  billingEmail: String(value?.billingEmail || fallbackEmail || '').trim(),
  phone: String(value?.phone || '').trim(),
  taxId: String(value?.taxId || '').trim(),
  addressLine1: String(value?.addressLine1 || '').trim(),
  addressLine2: String(value?.addressLine2 || '').trim(),
  city: String(value?.city || '').trim(),
  state: String(value?.state || '').trim(),
  postalCode: String(value?.postalCode || '').trim(),
  country: String(value?.country || '').trim(),
  bankAccountNumber: String(value?.bankAccountNumber || '').trim(),
  bankIfsc: String(value?.bankIfsc || '').trim(),
  bankBeneficiaryName: String(value?.bankBeneficiaryName || '').trim(),
});

export const serializeBillingProfileDraft = (value: typeof EMPTY_ACCOUNT_BILLING_PROFILE): string => JSON.stringify(value);

export const toBillingProfilePayload = (value: typeof EMPTY_ACCOUNT_BILLING_PROFILE): AccountBillingProfile | null => {
  const entries = Object.entries(value).map(([key, raw]) => [key, String(raw ?? '').trim()] as const);
  const payload = Object.fromEntries(entries.filter((entry) => entry[1].length > 0)) as AccountBillingProfile;
  return Object.keys(payload).length > 0 ? payload : null;
};

export const BILLING_PROFILE_FIELDS = [
  { key: 'companyName', label: 'Company Name', type: 'text', placeholder: 'Acme Corp' },
  { key: 'billingEmail', label: 'Billing Email', type: 'email', autoComplete: 'email', placeholder: 'billing@example.com' },
  { key: 'taxId', label: 'Tax ID / VAT', type: 'text', placeholder: 'US123456789' },
  { key: 'addressLine1', label: 'Address Line 1', type: 'text', placeholder: '123 Main St', fullWidth: true },
  { key: 'addressLine2', label: 'Address Line 2', type: 'text', placeholder: 'Suite 100', fullWidth: true },
  { key: 'city', label: 'City', type: 'text', placeholder: 'San Francisco' },
  { key: 'state', label: 'State / Province', type: 'text', placeholder: 'CA' },
  { key: 'postalCode', label: 'Postal Code', type: 'text', placeholder: '94105' },
  { key: 'country', label: 'Country', type: 'text', placeholder: 'US' },
  { key: 'bankAccountNumber', label: 'Bank Account Number', type: 'text', placeholder: 'XXXXXXXXXXXX', hidden: true },
  { key: 'bankIfsc', label: 'Bank IFSC Code', type: 'text', placeholder: 'XXXX0000000', hidden: true },
  { key: 'bankBeneficiaryName', label: 'Bank Beneficiary Name', type: 'text', placeholder: 'Full Name', hidden: true },
];
