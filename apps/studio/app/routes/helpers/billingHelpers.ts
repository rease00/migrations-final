/**
 * Billing Helpers — shared utility functions for all billing API routes
 * including the webhook handler. Extracted from the 1300-line api.v2.billing.ts
 * to reduce file size and improve testability.
 */

import { eq, sql } from "drizzle-orm";
import { db } from "../../../src/server/db/drizzleClient";
import {
  billingOperations as baseBillingOperations,
  billingWebhookEvents as baseBillingWebhookEvents,
  billingStripeCustomers as baseBillingStripeCustomers,
  billingCoupons as baseBillingCoupons,
  billingCouponRedemptions as baseBillingCouponRedemptions,
  billingWalletTransactions as baseBillingWalletTransactions,
  accountEntitlements as baseAccountEntitlements,
  userProfiles,
} from "../../../src/server/db/schema";
import {
  SUBSCRIPTION_PLANS,
  getPlanConfig,
  BILLING_INTRODUCTORY_OFFERS as _BILLING_INTRODUCTORY_OFFERS,
} from "../../../../../shared/plans";
export const BILLING_INTRODUCTORY_OFFERS = _BILLING_INTRODUCTORY_OFFERS;

// ── Schema (cast to any for JSON-blob tables) ──────────────────────────

export const billingOperations = baseBillingOperations as any;
export const billingWebhookEvents = baseBillingWebhookEvents as any;
export const billingStripeCustomers = baseBillingStripeCustomers as any;
export const billingCoupons = baseBillingCoupons as any;
export const billingCouponRedemptions = baseBillingCouponRedemptions as any;
export const billingWalletTransactions = baseBillingWalletTransactions as any;
export const accountEntitlements = baseAccountEntitlements as any;

// ── Constants ──────────────────────────────────────────────────────────

export const BILLING_PLAN_ROWS = Object.values(SUBSCRIPTION_PLANS)
  .filter((p: any) => p.key !== "free")
  .map((p: any) => ({
    key: p.key,
    name: p.name,
    firstCycleInr: p.firstCycleInr || 0,
    recurringInr: p.recurringInr || 0,
    vfCredits: p.monthlyVfLimit || 0,
  }));

export const STRIPE_API_BASE = "https://api.stripe.com/v1";
export const BILLING_PROVIDER_STRIPE = "stripe";

// ── Type Coercion Helpers ──────────────────────────────────────────────

export const asString = (v: unknown): string => String(v ?? "").trim();
export const asLower = (v: unknown): string => asString(v).toLowerCase();
export const asUpper = (v: unknown): string => asString(v).toUpperCase();
export const asNumber = (v: unknown, f = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : f;
};
export const asPositiveNumber = (v: unknown, f = 0): number => Math.max(0, asNumber(v, f));
export const asPositiveInt = (v: unknown, f = 0): number => Math.max(0, Math.floor(asNumber(v, f)));
export const currentIso = (): string => new Date().toISOString();

export const toIso = (v: unknown): string | null => {
  if (!v) return null;
  if (typeof v === "string") return v.trim() || null;
  if (typeof v === "number" && Number.isFinite(v)) return new Date(v * 1000).toISOString();
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "object") {
    const sec = Number((v as { seconds?: number }).seconds);
    if (Number.isFinite(sec) && sec > 0) return new Date(sec * 1000).toISOString();
  }
  return null;
};

export const IS_DEV_MOCK = (): boolean =>
  process.env.ENVIRONMENT === "development" || process.env.NODE_ENV === "development";

// ── Stripe API ─────────────────────────────────────────────────────────

export const stripeKey = (): string => {
  const k = process.env.STRIPE_SECRET_KEY;
  if (!k) throw new Error("STRIPE_SECRET_KEY is missing");
  return k;
};

export const stripeWebhookSecret = (): string => process.env.STRIPE_WEBHOOK_SECRET || "";

export const encodeStripeForm = (
  v: unknown,
  prefix?: string,
  target: URLSearchParams = new URLSearchParams()
): URLSearchParams => {
  if (v === undefined || v === null) {
    if (prefix) target.append(prefix, "");
    return target;
  }
  if (Array.isArray(v)) {
    v.forEach((item, i) =>
      encodeStripeForm(item, prefix ? `${prefix}[${i}]` : String(i), target)
    );
    return target;
  }
  if (typeof v === "object") {
    Object.entries(v as Record<string, unknown>).forEach(([k, n]) =>
      encodeStripeForm(n, prefix ? `${prefix}[${k}]` : k, target)
    );
    return target;
  }
  if (prefix) target.append(prefix, String(v));
  return target;
};

export const stripeReq = async <T>(
  method: "GET" | "POST",
  path: string,
  opts: { form?: Record<string, unknown>; idempotencyKey?: string } = {}
): Promise<T> => {
  const secret = stripeKey();
  const h = new Headers({ Authorization: `Bearer ${secret}` });
  let body: string | undefined;
  if (method === "POST") {
    h.set("Content-Type", "application/x-www-form-urlencoded");
    body = encodeStripeForm(opts.form || {}).toString();
  }
  if (opts.idempotencyKey) h.set("Idempotency-Key", opts.idempotencyKey);
  const res = await fetch(`${STRIPE_API_BASE}${path}`, {
    method,
    headers: h,
    ...(body !== undefined ? { body } : {}),
  });
  const p = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      asString((p as { error?: { message?: string } }).error?.message) || "Stripe request failed."
    );
  }
  return p as T;
};

// ── Plan & Token Helpers ───────────────────────────────────────────────

export const normalizePlanKey = (v: unknown): string => {
  const t = asLower(v);
  if (t === "starter") return "starter";
  if (t === "creator") return "creator";
  if (t === "pro") return "pro";
  if (t === "scale" || t === "plus" || t === "pro-plus" || t === "pro_plus") return "scale";
  return "free";
};

export const applyPercentDiscount = (amt: number, pct: number): number =>
  pct <= 0 ? Math.max(0, Math.round(amt)) : Math.max(0, Math.round(amt * (1 - pct / 100)));

export const normalizeOpToken = (v: unknown): string =>
  asString(v)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._:-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");

// ── DB Entitlement Helpers ─────────────────────────────────────────────

export const readUserProfile = async (
  dbInstance: typeof db,
  uid: string
): Promise<Record<string, unknown> | null> => {
  const row = await dbInstance.select().from(userProfiles).where(eq(userProfiles.uid, uid)).get();
  return row ? (row as unknown as Record<string, unknown>) : null;
};

export const readAccountEntitlements = async (
  dbInstance: typeof db,
  uid: string
): Promise<Record<string, unknown>> => {
  const row = await dbInstance
    .select({ payloadJson: accountEntitlements.payloadJson })
    .from(accountEntitlements)
    .where(eq(accountEntitlements.uid, uid))
    .get();
  if (!row?.payloadJson) return {};
  try {
    return JSON.parse(row.payloadJson) as Record<string, unknown>;
  } catch {
    return {};
  }
};

export const writeAccountEntitlements = async (
  dbInstance: typeof db,
  uid: string,
  payload: Record<string, unknown>,
  ts?: string
): Promise<void> => {
  const now = ts || currentIso();
  await dbInstance
    .insert(accountEntitlements)
    .values({
      uid,
      payloadJson: JSON.stringify(payload),
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: accountEntitlements.uid,
      set: {
        payloadJson: JSON.stringify(payload),
        updatedAt: now,
      },
    })
    .run();
};

export const writeBillingRecord = async (
  dbInstance: typeof db,
  table:
    | "billing_webhook_events"
    | "billing_stripe_customers"
    | "billing_coupons"
    | "billing_coupon_redemptions"
    | "billing_wallet_transactions",
  keyCol: string,
  keyVal: string,
  payload: Record<string, unknown>,
  ts?: string
): Promise<void> => {
  const now = ts || currentIso();
  const tables: Record<string, { insert: any; target: any }> = {
    billing_webhook_events: { insert: billingWebhookEvents, target: billingWebhookEvents.id },
    billing_stripe_customers: {
      insert: billingStripeCustomers,
      target: billingStripeCustomers.customerId,
    },
    billing_coupons: { insert: billingCoupons, target: billingCoupons.code },
    billing_coupon_redemptions: {
      insert: billingCouponRedemptions,
      target: billingCouponRedemptions.redemptionId,
    },
    billing_wallet_transactions: {
      insert: billingWalletTransactions,
      target: billingWalletTransactions.transactionId,
    },
  };
  const t = tables[table];
  if (!t) throw new Error(`Unknown billing table: ${table}`);
  await (dbInstance.insert(t.insert) as any)
    .values({
      [keyCol === "id"
        ? "id"
        : keyCol === "customer_id"
        ? "customerId"
        : keyCol === "code"
        ? "code"
        : keyCol === "redemption_id"
        ? "redemptionId"
        : keyCol === "transaction_id"
        ? "transactionId"
        : keyCol]: keyVal,
      payloadJson: JSON.stringify(payload),
      ...(table === "billing_webhook_events" ? { createdAt: now } : { updatedAt: now }),
    })
    .onConflictDoUpdate({
      target: t.target,
      set: {
        payloadJson: JSON.stringify(payload),
        ...(table === "billing_webhook_events" ? {} : { updatedAt: now }),
      },
    })
    .run();
};

export const atomicUpdateEntitlementsBalance = async (
  dbInstance: typeof db,
  uid: string,
  updates: Record<string, number>
): Promise<void> => {
  const now = currentIso();
  let setClause = accountEntitlements.payloadJson;
  for (const [field, delta] of Object.entries(updates)) {
    setClause = sql`json_set(
      COALESCE(${setClause}, '{}'),
      '$.${sql.raw(field)}',
      COALESCE(json_extract(${accountEntitlements.payloadJson}, '$.${sql.raw(field)}'), 0) + ${delta}
    )`;
  }
  await dbInstance
    .update(accountEntitlements)
    .set({
      payloadJson: setClause,
      updatedAt: now,
    })
    .where(eq(accountEntitlements.uid, uid))
    .run();
};

export const ensureStripeCustomer = async (
  dbInstance: typeof db,
  user: { uid: string; email: string }
): Promise<string> => {
  const entitlements = await readAccountEntitlements(dbInstance, user.uid);
  const existing = asString(entitlements.stripeCustomerId);
  if (existing) return existing;

  const profile = await readUserProfile(dbInstance, user.uid);
  const created = await stripeReq<{ id: string }>("POST", "/customers", {
    idempotencyKey: `stripe-customer:${normalizeOpToken(user.uid)}`,
    form: {
      email: user.email || undefined,
      name: asString(
        profile?.display_name || profile?.displayName || profile?.user_id || user.uid
      ),
      metadata: { uid: user.uid, userId: asString(profile?.user_id || "") },
    },
  });

  const now = currentIso();
  const current = await readAccountEntitlements(dbInstance, user.uid);
  await writeAccountEntitlements(
    dbInstance,
    user.uid,
    { ...current, stripeCustomerId: created.id, uid: user.uid, updatedAt: now },
    now
  );
  await writeBillingRecord(dbInstance, "billing_stripe_customers", "customer_id", created.id, { uid: user.uid }, now);
  return created.id;
};

// ── Stripe Signature Verification ──────────────────────────────────────

/**
 * Constant-time comparison using Web Crypto SubtleCrypto. Available in
 * Cloudflare Workers without the nodejs_compat flag.
 */
const constantTimeEqual = async (a: string, b: string): Promise<boolean> => {
  if (a.length !== b.length) return false;
  const enc = new TextEncoder();
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    const ab1 = await subtle.importKey('raw', enc.encode(a), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const ab2 = await subtle.importKey('raw', enc.encode(b), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig1 = new Uint8Array(await subtle.sign('HMAC', ab1, enc.encode(a)));
    const sig2 = new Uint8Array(await subtle.sign('HMAC', ab2, enc.encode(b)));
    let result = 0;
    for (let i = 0; i < sig1.length; i++) {
      result |= (sig1[i]! ^ sig2[i]!);
    }
    return result === 0;
  }
  // Fallback: pure-JS constant-time comparison.
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
};

export const verifyStripeSignature = async (payload: string, signatureHeader: string, secret: string): Promise<boolean> => {
  const fields = Object.fromEntries(
    signatureHeader.split(",").map((e) => {
      const [k, ...v] = e.split("=");
      return [k, v.join("=")];
    })
  );
  const timestamp = asString(fields.t);
  const signature = asString(fields.v1);
  if (!timestamp || !signature) return false;
  // Reject timestamps older than 5 minutes to prevent replay attacks.
  const timestampMs = Number(timestamp) * 1000;
  if (Number.isFinite(timestampMs)) {
    const ageMs = Date.now() - timestampMs;
    if (ageMs > 5 * 60 * 1000 || ageMs < -5 * 60 * 1000) return false;
  }
  const signedPayload = `${timestamp}.${payload}`;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const signatureBytes = await crypto.subtle.sign('HMAC', key, enc.encode(signedPayload));
  const expected = Array.from(new Uint8Array(signatureBytes))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
  try {
    return await constantTimeEqual(signature, expected);
  } catch {
    return false;
  }
};

// ── Stripe Response Summarizers ────────────────────────────────────────

export const summarizeSubscription = (sub: Record<string, unknown> | null) => ({
  id: asString(sub?.id) || null,
  status: asString(sub?.status) || "inactive",
  active: ["trialing", "active", "past_due"].includes(asLower(sub?.status)),
  cancelAtPeriodEnd: Boolean(sub?.cancel_at_period_end),
  cancelAt: toIso(sub?.cancel_at),
  currentPeriodStart: toIso(sub?.current_period_start),
  currentPeriodEnd: toIso(sub?.current_period_end),
  nextBillingAt: toIso(sub?.current_period_end),
  startedAt: toIso(sub?.start_date),
  trialEnd: toIso(sub?.trial_end),
  latestInvoiceId: asString(sub?.latest_invoice) || null,
});

export const summarizePaymentMethod = (pm: Record<string, unknown> | null) => {
  if (!pm) return null;
  const card = pm.card && typeof pm.card === "object" ? (pm.card as Record<string, unknown>) : {};
  return {
    id: asString(pm.id) || null,
    brand: asString(card.brand) || null,
    last4: asString(card.last4) || null,
    funding: asString(card.funding) || null,
    expMonth: asPositiveInt(card.exp_month) || null,
    expYear: asPositiveInt(card.exp_year) || null,
  };
};
