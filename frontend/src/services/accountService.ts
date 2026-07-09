import { authFetch } from './authHttpClient';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { parseResponseError, readJsonOrThrow } from '@/shared/api/httpClient';
import { requestJson } from '@/shared/api/httpClient';
import { resolveApiBaseUrl } from '@/shared/api/config';
import { primeLoginRoutingAfterAccountBootstrap } from './backendRoutingService';
import { HistoryItem } from '@/types';

const ACCOUNT_BILLING_API_BASE = '/api/v2';

const toBaseUrl = (input?: string): string => {
  if (typeof input === 'string' && input.trim()) {
    return resolveApiBaseUrl(input);
  }
  return ACCOUNT_BILLING_API_BASE;
};

const BILLING_IDEMPOTENCY_STORAGE_PREFIX = 'vf_billing_checkout_idempotency_v1';

const normalizeBillingIdempotencyToken = (value: string): string =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._:-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

const resolveBillingIdempotencyActor = (): string => {
  const uid = useAuthStore.getState().user.uid;
  if (uid) return `uid:${uid}`;
  return 'uid:anonymous';
};

const resolveBillingIdempotencyStorageKey = (operation: string, subject: string, extra?: string): string => {
  const parts = [
    normalizeBillingIdempotencyToken(operation) || 'billing',
    normalizeBillingIdempotencyToken(resolveBillingIdempotencyActor()) || 'uid:anonymous',
    normalizeBillingIdempotencyToken(subject) || 'subject',
  ];
  const extraToken = normalizeBillingIdempotencyToken(extra || '');
  if (extraToken) {
    parts.push(extraToken);
  }
  return `${BILLING_IDEMPOTENCY_STORAGE_PREFIX}:${parts.join(':')}`;
};

const readPersistedBillingIdempotencyKey = (storageKey: string): string => {
  if (typeof localStorage === 'undefined') return '';
  try {
    return String(localStorage.getItem(storageKey) || '').trim();
  } catch {
    return '';
  }
};

const writePersistedBillingIdempotencyKey = (storageKey: string, value: string): void => {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(storageKey, value);
  } catch {
    // no-op
  }
};

const clearPersistedBillingIdempotencyKey = (storageKey: string): void => {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(storageKey);
  } catch {
    // no-op
  }
};

const makeBillingIdempotencyKey = (operation: string, subject: string, extra?: string): string => {
  const parts = [
    'vf',
    normalizeBillingIdempotencyToken(operation) || 'billing',
    normalizeBillingIdempotencyToken(resolveBillingIdempotencyActor()) || 'uid:anonymous',
    normalizeBillingIdempotencyToken(subject) || 'subject',
  ];
  const extraToken = normalizeBillingIdempotencyToken(extra || '');
  if (extraToken) {
    parts.push(extraToken);
  }
  const semanticKey = parts.join(':');
  const storageKey = resolveBillingIdempotencyStorageKey(operation, subject, extra);
  const persistedKey = readPersistedBillingIdempotencyKey(storageKey);
  if (persistedKey) {
    return persistedKey;
  }
  writePersistedBillingIdempotencyKey(storageKey, semanticKey);
  return semanticKey;
};

export type BillingPlanName = 'Free' | 'Starter' | 'Creator' | 'Pro' | 'Creator Pro' | 'Business';
export type BillingPlanKey = 'starter' | 'creator' | 'pro' | 'creator_pro' | 'business';
export type TokenPackKey = 'pack1' | 'pack2' | 'pack3' | 'pack4' | 'pack5' | 'pack6' | 'pack7';
export type BillingVcPackKey = 'starter' | 'standard' | 'growth' | 'pro' | 'scale';
export type TtsEngineKey = 'VECTOR' | 'PRIME' | 'NOVA';

export interface AccountBillingProfile {
  companyName?: string | null;
  billingEmail?: string | null;
  phone?: string | null;
  taxId?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
  /** Bank account number - stored encrypted at rest. */
  bankAccountNumber?: string | null;
  /** Bank IFSC code - stored encrypted at rest. */
  bankIfsc?: string | null;
  /** Bank beneficiary name - stored encrypted at rest. */
  bankBeneficiaryName?: string | null;
}

export interface AccountEntitlements {
  uid: string;
  plan: BillingPlanName;
  status: string;
  monthly: {
    vfLimit: number;
    vfUsed: number;
    vcUsed?: number;
    monthlyFreeVfUsed?: number;
    vfRemaining: number;
    generationCount: number;
    periodKey: string;
    windowStartUtc: string;
    windowEndUtc: string;
    byEngine: Record<string, { chars: number; vf: number }>;
  };
  daily: {
    generationUsed: number;
    vfUsed: number;
    vcUsed?: number;
    periodKey: string;
    windowStartUtc: string;
    windowEndUtc: string;
    byEngine: Record<string, { chars: number; vf: number }>;
  };
  billing: {
    subscriptionId?: string | null;
    currencyMode?: string;
    billingCountry?: string | null;
  };
  limits: {
    vfRates: Record<TtsEngineKey, number>;
    monthlyPlanCaps: Record<string, number>;
    maxCharsPerGeneration: number;
    allowedEngines: TtsEngineKey[];
    tokenPackDiscountPercent?: number;
  };
  features: {
    earlyAccess: boolean;
  };
  wallet?: {
    monthlyFreeRemaining: number;
    monthlyFreeLimit: number;
    vffBalance: number;
    paidVfBalance: number;
    vcFreeBalance?: number;
    vcGrantedBalance?: number;
    vcPaidBalance?: number;
    vcSpendableBalance?: number;
    vcMonthKey?: string;
    spendableNowByEngine: Record<TtsEngineKey, number>;
    vffMonthKey?: string;
    /** ISO date string of when purchased pack VF credits expire. */
    packVfExpiresAt?: string;
    /** ISO date string of when purchased VC pack credits expire. */
    packVcExpiresAt?: string;
  };
}

export interface AccountBillingPlanSummary {
  key: 'free' | BillingPlanKey;
  name: BillingPlanName;
  status: string;
  monthlyVfLimit: number;
  maxCharsPerGeneration: number;
  allowedEngines: TtsEngineKey[];
  earlyAccess: boolean;
  pricing: {
    firstCycleInr: number;
    recurringInr: number;
    discountPercent: number;
  };
  tokenPackDiscountPercent?: number | undefined;
  // launcherOfferConsumed removed — launcher plan no longer offered
}

export interface AccountInvoiceSummary {
  id: string;
  number?: string | null;
  status: string;
  description?: string | null;
  currency: string;
  amountDueMinor: number;
  amountPaidMinor: number;
  amountRemainingMinor: number;
  createdAt?: string | null;
  dueAt?: string | null;
  paidAt?: string | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  hostedInvoiceUrl?: string | null;
  invoicePdf?: string | null;
  billingReason?: string | null;
}

export interface AccountBillingSummary {
  generatedAt?: string | undefined;
  profile: {
    uid: string;
    userId?: string | null | undefined;
    displayName?: string | null | undefined;
    email?: string | null | undefined;
    billingProfile?: AccountBillingProfile | null | undefined;
    status?: string | null | undefined;
    createdAt?: string | null | undefined;
    updatedAt?: string | null | undefined;
  };
  plan: AccountBillingPlanSummary;
  billing: {
    provider?: string | null | undefined;
    hasBillingManagement?: boolean | undefined;
    hasPortalAccess?: boolean | undefined;
    paymentGateway?: string | null | undefined;
    subscriptionId?: string | null | undefined;
    customerId?: string | null | undefined;
    billingCountry?: string | null | undefined;
    currencyMode?: string | null | undefined;
  };
  subscription: {
    id?: string | null | undefined;
    status: string;
    active: boolean;
    cancelAtPeriodEnd: boolean;
    cancelAt?: string | null | undefined;
    currentPeriodStart?: string | null | undefined;
    currentPeriodEnd?: string | null | undefined;
    nextBillingAt?: string | null | undefined;
    startedAt?: string | null | undefined;
    trialEnd?: string | null | undefined;
    latestInvoiceId?: string | null | undefined;
  };
  paymentMethod?: {
    id?: string | null | undefined;
    brand?: string | null | undefined;
    last4?: string | null | undefined;
    funding?: string | null | undefined;
    expMonth?: number | null | undefined;
    expYear?: number | null | undefined;
  } | null;
  tokenPack?: {
    discountPercent?: number | undefined;
  } | null;
  invoices: AccountInvoiceSummary[];
  warnings: string[];
}

export interface RazorpayCheckoutOptions {
  key?: string;
  order_id?: string;
  subscription_id?: string;
  amount?: number;
  currency?: string;
  name?: string;
  description?: string;
  image?: string;
  prefill?: Record<string, string>;
  notes?: Record<string, string>;
  theme?: { color?: string };
  modal?: Record<string, unknown>;
  retry?: Record<string, unknown>;
  config?: Record<string, unknown>;
  readonly [key: string]: any;
}

export interface BillingCheckoutLaunch {
  provider: string;
  kind: 'checkout' | 'subscription' | 'redirect';
  redirectUrl?: string | undefined;
  checkoutOptions?: RazorpayCheckoutOptions | null | undefined;
  subscriptionOptions?: RazorpayCheckoutOptions | null | undefined;
  sessionId?: string | undefined;
  packKey?: TokenPackKey | BillingVcPackKey | undefined;
  packVf?: number | undefined;
  packVc?: number | undefined;
  standardAmountInr?: number | undefined;
  finalAmountInr?: number | undefined;
  discountPercent?: number | undefined;
}

export interface BillingSubscriptionActionResult {
  ok?: boolean;
  provider?: string;
  summary?: AccountBillingSummary | null;
  subscription?: AccountBillingSummary['subscription'] | null;
  message?: string | null;
}

export interface BillingPortalSession {
  ok?: boolean;
  provider?: string | null;
  url: string;
}

export const ACCOUNT_DELETE_CONFIRM_PHRASE = 'DELETE_MY_ACCOUNT';

export interface AccountUserProfile {
  uid: string;
  userId: string;
  displayName?: string | undefined;
  email?: string | undefined;
  billingProfile?: AccountBillingProfile | null | undefined;
  status?: string | undefined;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
}

export interface SupportConversation {
  conversationId: string;
  uid: string;
  userId: string;
  status: 'open' | 'ai_answered' | 'needs_human' | 'resolved' | string;
  priority: 'green' | 'yellow' | 'red' | string;
  lastMessageAt?: string | undefined;
  assignedTo?: string | undefined;
  updatedAt?: string | undefined;
}

export interface SupportMessage {
  messageId: string;
  conversationId: string;
  fromType: 'user' | 'ai' | 'agent' | string;
  uid?: string | undefined;
  userId?: string | undefined;
  text: string;
  createdAt?: string | undefined;
}

interface GenerationHistoryResponse {
  ok: boolean;
  limit?: number;
  count?: number;
  items?: HistoryItem[];
}

export const fetchAccountEntitlements = async (baseUrl?: string): Promise<AccountEntitlements> => {
  const payload = await readJsonOrThrow<{ entitlements: AccountEntitlements }>(
    await authFetch(`${toBaseUrl(baseUrl)}/account/entitlements`, undefined, { requireAuth: true })
  );
  return payload?.entitlements as AccountEntitlements;
};

export const fetchAccountProfile = async (
  baseUrl?: string,
  options?: { signal?: AbortSignal }
): Promise<{ profile: AccountUserProfile; requiredUserId: boolean; suggestedUserId?: string }> => {
  const payload = await readJsonOrThrow<{ profile: AccountUserProfile; requiredUserId?: boolean; suggestedUserId?: string }>(
    await authFetch(
      `${toBaseUrl(baseUrl)}/account/profile`,
      options?.signal ? { signal: options.signal } : undefined,
      { requireAuth: true, ...(options?.signal ? { signal: options.signal } : {}) }
    )
  );
  return {
    profile: payload.profile,
    requiredUserId: Boolean(payload.requiredUserId),
    ...(payload.suggestedUserId ? { suggestedUserId: payload.suggestedUserId } : {}),
  };
};

export const bootstrapAccountProfile = async (baseUrl?: string): Promise<AccountUserProfile> => {
  const payload = await readJsonOrThrow<{ profile: AccountUserProfile }>(
    await authFetch(
      `${toBaseUrl(baseUrl)}/account/profile/bootstrap`,
      { method: 'POST' },
      { requireAuth: true }
    )
  );
  void primeLoginRoutingAfterAccountBootstrap({ baseUrl: toBaseUrl(baseUrl) }).catch(() => undefined);
  return payload.profile;
};

export const upsertAccountProfile = async (
  input: { userId?: string; displayName?: string; billingProfile?: AccountBillingProfile | null },
  baseUrl?: string
): Promise<AccountUserProfile> => {
  const payload = await readJsonOrThrow<{ profile: AccountUserProfile }>(
    await authFetch(
      `${toBaseUrl(baseUrl)}/account/profile`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      },
      { requireAuth: true }
    )
  );
  return payload.profile;
};

export const createBillingPortalSession = async (
  baseUrl?: string,
  input?: { returnUrl?: string }
): Promise<BillingPortalSession> => {
  const payload = await readJsonOrThrow<{ ok?: boolean; provider?: string | null; url?: string }>(
    await authFetch(
      `${toBaseUrl(baseUrl)}/billing/portal-session`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ returnUrl: input?.returnUrl }),
      },
      { requireAuth: true }
    )
  );
  const url = String(payload?.url || '').trim();
  if (!url) {
    throw new Error('Billing portal URL is missing.');
  }
  return {
    url,
    ...(typeof payload?.ok === 'boolean' ? { ok: payload.ok } : {}),
    ...(payload?.provider !== undefined ? { provider: payload.provider ?? null } : {}),
  };
};

export const deleteAccount = async (
  baseUrl?: string,
  confirmPhrase: string = ACCOUNT_DELETE_CONFIRM_PHRASE
): Promise<void> => {
  const response = await authFetch(
    `${toBaseUrl(baseUrl)}/account/delete`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmPhrase: String(confirmPhrase || '').trim() }),
    },
    { requireAuth: true }
  );
  if (!response.ok) {
    throw await parseResponseError(response);
  }
};

/**
 * GDPR Art. 20: Right to Data Portability — Trigger a JSON download
 * of all user data from the server export endpoint.
 */
export const exportAccountData = async (
  baseUrl?: string
): Promise<void> => {
  const response = await authFetch(
    `${toBaseUrl(baseUrl)}/account/export`,
    { method: 'GET' },
    { requireAuth: true }
  );
  if (!response.ok) {
    throw await parseResponseError(response);
  }
  // Trigger file download in the browser
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  // Extract filename from Content-Disposition header or use fallback
  const disposition = response.headers.get('Content-Disposition') || '';
  const filenameMatch = disposition.match(/filename="?(.+?)"?$/);
  a.download = filenameMatch?.[1] || `vflow-data-export.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

export const createCheckoutSession = async (
  plan: BillingPlanKey,
  baseUrl?: string,
  options?: { successUrl?: string; cancelUrl?: string; couponCode?: string }
): Promise<BillingCheckoutLaunch> => {
  const idempotencyKey = makeBillingIdempotencyKey('checkout', `plan:${plan}`, options?.couponCode || '');
  const payload = await requestJson<Record<string, any>>(
    '/billing/checkout-session',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        plan,
        successUrl: options?.successUrl,
        cancelUrl: options?.cancelUrl,
        couponCode: options?.couponCode,
      }),
    },
    { baseUrl: toBaseUrl(baseUrl), requireAuth: true }
  );
  return normalizeBillingCheckoutLaunch(payload, 'checkout');
};

export const cancelBillingSubscription = async (baseUrl?: string): Promise<BillingSubscriptionActionResult> => {
  const payload = await readJsonOrThrow<Record<string, any>>(await authFetch(
    `${toBaseUrl(baseUrl)}/billing/subscription/cancel`,
    {
      method: 'POST',
    },
    { requireAuth: true }
  ));
  return normalizeSubscriptionActionResult(payload);
};

export const resumeBillingSubscription = async (baseUrl?: string): Promise<BillingSubscriptionActionResult> => {
  const payload = await readJsonOrThrow<Record<string, any>>(await authFetch(
    `${toBaseUrl(baseUrl)}/billing/subscription/resume`,
    {
      method: 'POST',
    },
    { requireAuth: true }
  ));
  return normalizeSubscriptionActionResult(payload);
};

export const createBillingSubscription = async (
  planKey: string,
  baseUrl?: string,
  options?: { totalCount?: number }
): Promise<BillingSubscriptionActionResult> => {
  const payload = await readJsonOrThrow<Record<string, any>>(await authFetch(
    `${toBaseUrl(baseUrl)}/billing/subscription/create`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planKey,
        totalCount: options?.totalCount ?? 24,
      }),
    },
    { requireAuth: true }
  ));
  return normalizeSubscriptionActionResult(payload);
};

export const pauseBillingSubscription = async (baseUrl?: string): Promise<BillingSubscriptionActionResult> => {
  const payload = await readJsonOrThrow<Record<string, any>>(await authFetch(
    `${toBaseUrl(baseUrl)}/billing/subscription/pause`,
    { method: 'POST' },
    { requireAuth: true }
  ));
  return normalizeSubscriptionActionResult(payload);
};

export const fetchSubscriptionStatus = async (baseUrl?: string): Promise<BillingSubscriptionActionResult & { subscription?: Record<string, any> | null }> => {
  const payload = await readJsonOrThrow<Record<string, any>>(await authFetch(
    `${toBaseUrl(baseUrl)}/billing/subscription/status`,
    { method: 'GET' },
    { requireAuth: true }
  ));
  const result: BillingSubscriptionActionResult & { subscription?: Record<string, any> | null } = normalizeSubscriptionActionResult(payload);
  if (payload?.subscription !== undefined) {
    result.subscription = payload.subscription;
  }
  return result;
};

export const fetchAccountBillingSummary = async (baseUrl?: string): Promise<AccountBillingSummary> => {
  const payload = await readJsonOrThrow<{ summary?: AccountBillingSummary } & AccountBillingSummary>(
    await authFetch(`${toBaseUrl(baseUrl)}/billing/account-summary`, undefined, { requireAuth: true })
  );
  return (payload?.summary || payload) as AccountBillingSummary;
};

export const createTokenPackCheckoutSession = async (
  pack: TokenPackKey,
  baseUrl?: string,
  options?: { successUrl?: string; cancelUrl?: string }
): Promise<BillingCheckoutLaunch> => {
  const idempotencyKey = makeBillingIdempotencyKey('checkout', `token-pack:${pack}`);
  const payload = await requestJson<Record<string, any>>(
    '/billing/token-pack/checkout-session',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        pack,
        successUrl: options?.successUrl,
        cancelUrl: options?.cancelUrl,
      }),
    },
    { baseUrl: toBaseUrl(baseUrl), requireAuth: true }
  );
  return normalizeBillingCheckoutLaunch(
    {
      ...payload,
      pack,
    },
    'checkout'
  );
};

export const startVcTokenPackCheckout = async (
  pack: BillingVcPackKey,
  baseUrl?: string,
  options?: { successUrl?: string; cancelUrl?: string }
): Promise<BillingCheckoutLaunch> => {
  const idempotencyKey = makeBillingIdempotencyKey('checkout', `vc-token-pack:${pack}`);
  const payload = await requestJson<Record<string, any>>(
    '/billing/vc-token-pack/checkout-session',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        pack,
        successUrl: options?.successUrl,
        cancelUrl: options?.cancelUrl,
      }),
    },
    { baseUrl: toBaseUrl(baseUrl), requireAuth: true }
  );
  return normalizeBillingCheckoutLaunch(
    {
      ...payload,
      pack,
    },
    'checkout'
  );
};

export const convertVfToVc = async (
  vfAmount: number,
  baseUrl?: string
): Promise<AccountEntitlements> => {
  const storageKey = resolveBillingIdempotencyStorageKey('wallet-convert', `vf-to-vc:${vfAmount}`);
  const idempotencyKey = makeBillingIdempotencyKey('wallet-convert', `vf-to-vc:${vfAmount}`);
  const payload = await readJsonOrThrow<{ entitlements: AccountEntitlements }>(await authFetch(
      `${toBaseUrl(baseUrl)}/billing/wallet/vc/convert`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({ vfAmount, requestId: idempotencyKey, idempotencyKey }),
    },
    { requireAuth: true }
  ));
  clearPersistedBillingIdempotencyKey(storageKey);
  return payload?.entitlements as AccountEntitlements;
};

export const redeemCoupon = async (code: string, baseUrl?: string): Promise<{ creditedVf: number; entitlements: AccountEntitlements }> => {
  const payload = await readJsonOrThrow<{ creditedVf?: number; entitlements: AccountEntitlements }>(await authFetch(
      `${toBaseUrl(baseUrl)}/billing/coupons/redeem`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    },
    { requireAuth: true }
  ));
  return {
    creditedVf: Math.max(0, Number(payload?.creditedVf || 0)),
    entitlements: payload?.entitlements as AccountEntitlements,
  };
};

export const fetchGenerationHistory = async (baseUrl?: string, limit = 30): Promise<HistoryItem[]> => {
  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 30));
  const payload = await readJsonOrThrow<GenerationHistoryResponse>(
    await authFetch(`${toBaseUrl(baseUrl)}/account/generation-history?limit=${encodeURIComponent(String(safeLimit))}`, undefined, { requireAuth: true })
  );
  return Array.isArray(payload?.items) ? payload.items : [];
};

export const clearGenerationHistory = async (baseUrl?: string): Promise<void> => {
  const response = await authFetch(`${toBaseUrl(baseUrl)}/account/generation-history`, { method: 'DELETE' }, { requireAuth: true });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(detail || 'Failed to clear generation history.');
  }
};

export const postSupportMessage = async (
  input: { text: string; conversationId?: string },
  baseUrl?: string
): Promise<{ conversation: SupportConversation; messages: SupportMessage[]; aiMode?: string; aiReason?: string }> => {
  const payload = await readJsonOrThrow<{
    conversation: SupportConversation;
    messages: SupportMessage[];
    aiMode?: string;
    aiReason?: string;
  }>(
    await authFetch(
      `${toBaseUrl(baseUrl)}/account/support/messages`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      },
      { requireAuth: true }
    )
  );
  return payload;
};

export const fetchMySupportConversations = async (
  baseUrl?: string,
  limit = 100
): Promise<SupportConversation[]> => {
  const payload = await readJsonOrThrow<{ items?: SupportConversation[] }>(
    await authFetch(
      `${toBaseUrl(baseUrl)}/account/support/conversations/me?limit=${encodeURIComponent(String(limit))}`,
      undefined,
      { requireAuth: true }
    )
  );
  return Array.isArray(payload?.items) ? payload.items : [];
};

export const markSupportConversationUnresolved = async (
  conversationId: string,
  baseUrl?: string
): Promise<SupportConversation> => {
  const payload = await readJsonOrThrow<{ conversation: SupportConversation }>(
    await authFetch(
      `${toBaseUrl(baseUrl)}/account/support/conversations/${encodeURIComponent(conversationId)}/still-unresolved`,
      { method: 'POST' },
      { requireAuth: true }
    )
  );
  return payload.conversation;
};

const normalizeBillingCheckoutLaunch = (
  payload: Record<string, any>,
  fallbackKind: BillingCheckoutLaunch['kind']
): BillingCheckoutLaunch => {
  const provider = String(payload?.provider || payload?.gateway || payload?.paymentProvider || 'razorpay').trim() || 'razorpay';
  const redirectUrl = String(payload?.redirectUrl || payload?.url || payload?.checkoutUrl || '').trim();
  const rawCheckoutOptions =
    payload?.checkoutOptions ||
    payload?.razorpayCheckoutOptions ||
    payload?.razorpayOptions ||
    payload?.subscriptionOptions ||
    payload?.options ||
    null;
  const checkoutOptions = rawCheckoutOptions && typeof rawCheckoutOptions === 'object' ? (rawCheckoutOptions as RazorpayCheckoutOptions) : null;
  const rawSubscriptionOptions =
    payload?.subscriptionOptions ||
    payload?.razorpaySubscriptionOptions ||
    payload?.subscription ||
    null;
  const subscriptionOptions = rawSubscriptionOptions && typeof rawSubscriptionOptions === 'object'
    ? (rawSubscriptionOptions as RazorpayCheckoutOptions)
    : null;
  const sessionId = payload?.sessionId ? String(payload.sessionId) : undefined;
  const packKey = payload?.packKey
    ? (String(payload.packKey) as TokenPackKey | BillingVcPackKey)
    : payload?.pack
      ? (String(payload.pack) as TokenPackKey | BillingVcPackKey)
      : undefined;
  const packVf = Number.isFinite(payload?.packVf) ? Number(payload.packVf) : undefined;
  const packVc = Number.isFinite(payload?.packVc) ? Number(payload.packVc) : undefined;
  const standardAmountInr = Number.isFinite(payload?.standardAmountInr) ? Number(payload.standardAmountInr) : undefined;
  const finalAmountInr = Number.isFinite(payload?.finalAmountInr) ? Number(payload.finalAmountInr) : undefined;
  const discountPercent = Number.isFinite(payload?.discountPercent) ? Number(payload.discountPercent) : undefined;

  return {
    provider,
    kind: checkoutOptions ? fallbackKind : subscriptionOptions ? 'subscription' : 'redirect',
    ...(redirectUrl ? { redirectUrl } : {}),
    ...(checkoutOptions ? { checkoutOptions } : {}),
    ...(subscriptionOptions ? { subscriptionOptions } : {}),
    ...(sessionId ? { sessionId } : {}),
    ...(packKey ? { packKey } : {}),
    ...(packVf !== undefined ? { packVf } : {}),
    ...(packVc !== undefined ? { packVc } : {}),
    ...(standardAmountInr !== undefined ? { standardAmountInr } : {}),
    ...(finalAmountInr !== undefined ? { finalAmountInr } : {}),
    ...(discountPercent !== undefined ? { discountPercent } : {}),
  };
};

const normalizeSubscriptionActionResult = (payload: Record<string, any>): BillingSubscriptionActionResult => {
  const summary = payload?.summary && typeof payload.summary === 'object' ? payload.summary as AccountBillingSummary : null;
  const subscription = payload?.subscription && typeof payload.subscription === 'object'
    ? payload.subscription as AccountBillingSummary['subscription']
    : null;
  const result: BillingSubscriptionActionResult = {};
  if (typeof payload?.ok === 'boolean') {
    result.ok = payload.ok;
  }
  if (typeof payload?.provider === 'string') {
    result.provider = payload.provider;
  }
  if (summary) {
    result.summary = summary;
  }
  if (subscription) {
    result.subscription = subscription;
  }
  if (payload?.message) {
    result.message = String(payload.message);
  }
  return result;
};

export const fetchKycRecords = async (baseUrl?: string): Promise<{ records: any[]; kycStatus: string }> => {
  const payload = await readJsonOrThrow<any>(
    await authFetch(`${toBaseUrl(baseUrl)}/billing/kyc-records`, undefined, { requireAuth: true })
  );
  return {
    records: payload?.data?.records || [],
    kycStatus: payload?.data?.kycStatus || 'none',
  };
};
