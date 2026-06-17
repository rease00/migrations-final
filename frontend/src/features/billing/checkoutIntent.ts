import type { AuthRouteMode } from '../../app/navigation';
import { resolveSafeInternalNextPath } from '../../app/navigation';
import type { BillingPlanKey, TokenPackKey } from '@services/accountService';

import type { BillingVcPackCatalogKey } from './catalog';
import { STORAGE_KEYS } from '../../shared/storage/keys';
import { readStorageJson, removeStorageKey, writeStorageJson } from '../../shared/storage/localStore';

export const BILLING_CHECKOUT_INTENT_TTL_MS = 60 * 60 * 1000;
export const BILLING_CHECKOUT_RESUME_PATH = '/billing';

export type BillingCheckoutKind = 'subscription' | 'token-pack' | 'vc-token-pack';

export type BillingCheckoutSelection =
  | {
      planKey: BillingPlanKey;
      couponCode?: string;
    }
  | {
      packKey: TokenPackKey;
    }
  | {
      vcPackKey: BillingVcPackCatalogKey;
    };

export interface BillingCheckoutIntent {
  kind: BillingCheckoutKind;
  selection: BillingCheckoutSelection;
  authMode: AuthRouteMode;
  resumePath: string;
  createdAt: number;
  expiresAt: number;
  /** Razorpay order ID returned by the server after order creation.
   *  Used to redirect to Razorpay's payment page / checkout modal. */
  razorpayOrderId?: string;
}

export interface BillingCheckoutIntentDraft {
  kind: BillingCheckoutKind;
  selection: BillingCheckoutSelection;
  authMode: AuthRouteMode;
  resumePath?: string | null;
  createdAt?: number;
  ttlMs?: number;
}

const VALID_BILLING_PLAN_KEYS = new Set<BillingPlanKey>(['launcher', 'starter', 'creator', 'pro', 'scale']);
const VALID_TOKEN_PACK_KEYS = new Set<TokenPackKey>(['micro', 'standard', 'mega', 'ultra', 'pack1', 'pack2', 'pack3', 'pack4', 'pack5', 'pack6', 'primev2_pack1', 'primev2_pack2', 'primev2_pack3', 'primev2_pack4', 'primev2_pack5', 'primev2_pack6']);
const VALID_VC_PACK_KEYS = new Set<BillingVcPackCatalogKey>(['starter', 'standard', 'growth', 'pro', 'scale']);

const isAuthRouteMode = (value: unknown): value is AuthRouteMode => value === 'login' || value === 'signup';

const normalizeNumber = (value: unknown, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const normalizeSelection = (kind: BillingCheckoutKind, selection: BillingCheckoutSelection | null | undefined): BillingCheckoutSelection | null => {
  if (!selection || typeof selection !== 'object') return null;
  if (kind === 'subscription') {
    const planKey = String((selection as { planKey?: unknown }).planKey || '').trim() as BillingPlanKey;
    if (!VALID_BILLING_PLAN_KEYS.has(planKey)) return null;
    const couponCode = String((selection as { couponCode?: unknown }).couponCode || '').trim();
    return couponCode ? { planKey, couponCode } : { planKey };
  }

  const packKey = String((selection as { packKey?: unknown }).packKey || '').trim() as TokenPackKey;
  if (kind === 'token-pack') {
    if (!VALID_TOKEN_PACK_KEYS.has(packKey)) return null;
    return { packKey };
  }

  const vcPackKey = String((selection as { vcPackKey?: unknown }).vcPackKey || '').trim() as BillingVcPackCatalogKey;
  if (kind === 'vc-token-pack') {
    if (!VALID_VC_PACK_KEYS.has(vcPackKey)) return null;
    return { vcPackKey };
  }

  return null;
};

const normalizeIntent = (value: unknown, now = Date.now()): BillingCheckoutIntent | null => {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<BillingCheckoutIntent> & {
    kind?: unknown;
    selection?: BillingCheckoutSelection | null;
    authMode?: unknown;
    resumePath?: unknown;
    createdAt?: unknown;
    expiresAt?: unknown;
    razorpayOrderId?: unknown;
  };
  const kind = raw.kind === 'subscription' || raw.kind === 'token-pack' || raw.kind === 'vc-token-pack' ? raw.kind : null;
  if (!kind) return null;
  const authMode = isAuthRouteMode(raw.authMode) ? raw.authMode : null;
  if (!authMode) return null;
  const selection = normalizeSelection(kind, raw.selection);
  if (!selection) return null;
  const createdAt = normalizeNumber(raw.createdAt, now);
  const ttlMs = Math.max(1, normalizeNumber(Number(raw.expiresAt) - createdAt, BILLING_CHECKOUT_INTENT_TTL_MS));
  const expiresAt = normalizeNumber(raw.expiresAt, createdAt + ttlMs);
  const resumePath = resolveSafeInternalNextPath(raw.resumePath as string | null | undefined, BILLING_CHECKOUT_RESUME_PATH);
  if (!resumePath) return null;
  const razorpayOrderId = typeof raw.razorpayOrderId === 'string' && raw.razorpayOrderId.trim().length > 0
    ? raw.razorpayOrderId.trim()
    : undefined;

  return {
    kind,
    selection,
    authMode,
    resumePath,
    createdAt,
    expiresAt,
    ...(razorpayOrderId ? { razorpayOrderId } : {}),
  };
};

export const isBillingCheckoutIntentExpired = (intent: BillingCheckoutIntent, now = Date.now()): boolean => {
  return normalizeNumber(intent?.expiresAt, 0) <= normalizeNumber(now, Date.now());
};

export const createBillingCheckoutIntent = (
  draft: BillingCheckoutIntentDraft,
  now = Date.now()
): BillingCheckoutIntent | null => {
  const kind = draft.kind === 'subscription' || draft.kind === 'token-pack' || draft.kind === 'vc-token-pack' ? draft.kind : null;
  if (!kind) return null;
  const authMode = isAuthRouteMode(draft.authMode) ? draft.authMode : null;
  if (!authMode) return null;
  const selection = normalizeSelection(kind, draft.selection);
  if (!selection) return null;
  const createdAt = normalizeNumber(draft.createdAt, now);
  const ttlMs = Math.max(1, normalizeNumber(draft.ttlMs, BILLING_CHECKOUT_INTENT_TTL_MS));
  const expiresAt = createdAt + ttlMs;
  const resumePath = resolveSafeInternalNextPath(draft.resumePath, BILLING_CHECKOUT_RESUME_PATH);
  if (!resumePath) return null;
  // razorpayOrderId is NOT set at draft time — it's assigned server-side
  // after Razorpay order creation. The intent stored in localStorage gets
  // updated with razorpayOrderId by the checkout flow after the server
  // returns the order ID.
  return {
    kind,
    selection,
    authMode,
    resumePath,
    createdAt,
    expiresAt,
  };
};

export const readBillingCheckoutIntent = (now = Date.now()): BillingCheckoutIntent | null => {
  const stored = readStorageJson<unknown>(STORAGE_KEYS.checkoutIntent);
  const intent = normalizeIntent(stored, now);
  if (!intent) {
    removeStorageKey(STORAGE_KEYS.checkoutIntent);
    return null;
  }
  if (isBillingCheckoutIntentExpired(intent, now)) {
    removeStorageKey(STORAGE_KEYS.checkoutIntent);
    return null;
  }
  return intent;
};

export const writeBillingCheckoutIntent = (draft: BillingCheckoutIntentDraft, now = Date.now()): BillingCheckoutIntent | null => {
  const intent = createBillingCheckoutIntent(draft, now);
  if (!intent) return null;
  writeStorageJson(STORAGE_KEYS.checkoutIntent, intent);
  return intent;
};

export const consumeBillingCheckoutIntent = (now = Date.now()): BillingCheckoutIntent | null => {
  const intent = readBillingCheckoutIntent(now);
  if (!intent) return null;
  removeStorageKey(STORAGE_KEYS.checkoutIntent);
  return intent;
};

export const clearBillingCheckoutIntent = (): void => {
  removeStorageKey(STORAGE_KEYS.checkoutIntent);
};
