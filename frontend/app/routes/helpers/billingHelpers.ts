// ═══════════════════════════════════════════════════════════════════════════
// SOLE PAYMENT PROVIDER: Razorpay
// Stripe has been fully removed. All billing flows use Razorpay exclusively.
// ═══════════════════════════════════════════════════════════════════════════

import type { Client } from "@libsql/client/web";
import { getTursoClient } from "@/shared/db/client";
import {
  SUBSCRIPTION_PLANS,
  getPlanConfig,
  BILLING_INTRODUCTORY_OFFERS as _BILLING_INTRODUCTORY_OFFERS,
} from "@/shared/plans";
export const BILLING_INTRODUCTORY_OFFERS = _BILLING_INTRODUCTORY_OFFERS;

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

export const RAZORPAY_API_BASE = "https://api.razorpay.com/v1";
export const BILLING_PROVIDER_RAZORPAY = "razorpay";

// ── Type Coercion Helpers ──────────────────────────────────────────────

export const asString = (v: unknown): string => String(v ?? "").trim();
export const asLower = (v: unknown): string => asString(v).toLowerCase();
export const asUpper = (v: unknown): string => asString(v).toUpperCase();
export const asNumber = (v: unknown, f = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : f;
};
export const asPositiveNumber = (v: unknown, f = 0): number =>
  Math.max(0, asNumber(v, f));
export const asPositiveInt = (v: unknown, f = 0): number =>
  Math.max(0, Math.floor(asNumber(v, f)));
export const currentIso = (): string => new Date().toISOString();

export const toIso = (v: unknown): string | null => {
  if (!v) return null;
  if (typeof v === "string") return v.trim() || null;
  if (typeof v === "number" && Number.isFinite(v))
    return new Date(v * 1000).toISOString();
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "object") {
    const sec = Number((v as { seconds?: number }).seconds);
    if (Number.isFinite(sec) && sec > 0)
      return new Date(sec * 1000).toISOString();
  }
  return null;
};

export const IS_DEV_MOCK = (env?: Record<string, string | undefined>): boolean => {
  const e = resolveEnv(env);
  return e.ENVIRONMENT === "development" || e.NODE_ENV === "development";
};

// ── Razorpay API ──────────────────────────────────────────────────────

/**
 * Resolve env bindings, preferring explicit `env` over `process.env`.
 * In Cloudflare Workers, `process.env` is NOT available — all secrets
 * must come from `ctx.env` bindings. This helper ensures both paths work.
 */
export const resolveEnv = (env?: Record<string, string | undefined>): Record<string, string | undefined> =>
  env || (typeof process !== 'undefined' ? (process.env as Record<string, string | undefined>) : {});

export const razorpayKeyId = (env?: Record<string, string | undefined>): string => {
  const e = resolveEnv(env);
  const k = String(e.RAZORPAY_KEY_ID || '').trim();
  if (!k) throw new Error("RAZORPAY_KEY_ID is missing. Set RAZORPAY_KEY_ID in your environment variables.");
  return k;
};

export const razorpayKeySecret = (env?: Record<string, string | undefined>): string => {
  const e = resolveEnv(env);
  const k = String(e.RAZORPAY_KEY_SECRET || '').trim();
  if (!k) throw new Error("RAZORPAY_KEY_SECRET is missing. Set RAZORPAY_KEY_SECRET in your environment variables.");
  return k;
};

export const razorpayWebhookSecret = (env?: Record<string, string | undefined>): string => {
  const e = resolveEnv(env);
  return String(e.RAZORPAY_WEBHOOK_SECRET || '').trim();
};

/**
 * Get Razorpay plan ID mapping from env vars.
 * Format: JSON object with planKey→planId mappings, e.g.:
 *   {"launcher":"plan_xxxx","starter":"plan_xxxx","creator":"plan_xxxx","pro":"plan_xxxx","scale":"plan_xxxx"}
 */
export const razorpayPlanIdMap = (env?: Record<string, string | undefined>): Record<string, string> => {
  const e = resolveEnv(env);
  const raw = String(e.RAZORPAY_PLAN_IDS || '{}').trim();
  try {
    return JSON.parse(raw) as Record<string, string>;
  } catch {
    return {};
  }
};

/** Generic Razorpay API request with Basic auth. */
export const razorpayReq = async <T>(
  method: string,
  path: string,
  body?: Record<string, unknown>,
  env?: Record<string, string | undefined>,
): Promise<T> => {
  const key = razorpayKeyId(env);
  const secret = razorpayKeySecret(env);
  const auth = btoa(`${key}:${secret}`);

  const headers: Record<string, string> = {
    Authorization: `Basic ${auth}`,
    "Content-Type": "application/json",
  };

  const res = await fetch(`${RAZORPAY_API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      asString((data as { error?: { description?: string } })?.error?.description) ||
        `Razorpay API error (${res.status})`
    );
  }
  return data as T;
};

// ── Plan & Token Helpers ───────────────────────────────────────────────

export const normalizePlanKey = (v: unknown): string => {
  const t = asLower(v);
  if (t === "launcher") return "launcher";
  if (t === "starter") return "starter";
  if (t === "creator") return "creator";
  if (t === "pro") return "pro";
  if (t === "scale" || t === "plus" || t === "pro-plus" || t === "pro_plus")
    return "scale";
  return "free";
};

export const applyPercentDiscount = (amt: number, pct: number): number =>
  pct <= 0
    ? Math.max(0, Math.round(amt))
    : Math.max(0, Math.round(amt * (1 - pct / 100)));

export const normalizeOpToken = (v: unknown): string =>
  asString(v)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._:-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");

// ── DB Entitlement Helpers ─────────────────────────────────────────────

export const readUserProfile = async (
  dbInstance: Client,
  uid: string,
): Promise<Record<string, unknown> | null> => {
  const result = await dbInstance.execute({
    sql: "SELECT uid, email, display_name, photo_url, is_admin, role, status, plan, user_id, version, kyc_status, tts_rpm, monthly_text_limit, ui_theme, show_scrollbars, intro_offer_claimed, created_at, updated_at FROM user_profiles WHERE uid = ? LIMIT 1",
    args: [uid],
  });
  const row = result.rows[0] as Record<string, unknown> | undefined;
  return row || null;
};

export const readAccountEntitlements = async (
  dbInstance: Client,
  uid: string,
): Promise<Record<string, unknown>> => {
  const result = await dbInstance.execute({
    sql: "SELECT payload_json FROM account_entitlements WHERE uid = ? LIMIT 1",
    args: [uid],
  });
  const row = result.rows[0] as { payload_json?: string } | undefined;
  if (!row?.payload_json) return {};
  try {
    return JSON.parse(row.payload_json) as Record<string, unknown>;
  } catch {
    return {};
  }
};

export const writeAccountEntitlements = async (
  dbInstance: Client,
  uid: string,
  payload: Record<string, unknown>,
  ts?: string,
): Promise<void> => {
  const now = ts || currentIso();
  await dbInstance.execute({
    sql: `INSERT INTO account_entitlements (uid, payload_json, updated_at)
          VALUES (?, ?, ?)
          ON CONFLICT(uid) DO UPDATE SET payload_json = ?, updated_at = ?`,
    args: [uid, JSON.stringify(payload), now, JSON.stringify(payload), now],
  });
};

const BILLING_TABLES: Record<
  string,
  { sqlTable: string; keyCol: string; hasUpdatedAt: boolean }
> = {
  billing_webhook_events: {
    sqlTable: "billing_webhook_events",
    keyCol: "id",
    hasUpdatedAt: false,
  },
  billing_stripe_customers: {
    sqlTable: "billing_stripe_customers",
    keyCol: "customer_id",
    hasUpdatedAt: true,
  },
  billing_coupons: {
    sqlTable: "billing_coupons",
    keyCol: "code",
    hasUpdatedAt: true,
  },
  billing_coupon_redemptions: {
    sqlTable: "billing_coupon_redemptions",
    keyCol: "redemption_id",
    hasUpdatedAt: true,
  },
  billing_wallet_transactions: {
    sqlTable: "billing_wallet_transactions",
    keyCol: "transaction_id",
    hasUpdatedAt: true,
  },
};

export const writeBillingRecord = async (
  dbInstance: Client,
  table:
    | "billing_webhook_events"
    | "billing_stripe_customers"
    | "billing_coupons"
    | "billing_coupon_redemptions"
    | "billing_wallet_transactions",
  keyCol: string,
  keyVal: string,
  payload: Record<string, unknown>,
  ts?: string,
): Promise<void> => {
  const now = ts || currentIso();
  const t = BILLING_TABLES[table];
  if (!t) throw new Error(`Unknown billing table: ${table}`);

  const keyField =
    keyCol === "id"
      ? "id"
      : keyCol === "customer_id"
        ? "customer_id"
        : keyCol === "code"
          ? "code"
          : keyCol === "redemption_id"
            ? "redemption_id"
            : keyCol === "transaction_id"
              ? "transaction_id"
              : keyCol;

  const cols = t.hasUpdatedAt
    ? `(${keyField}, payload_json, updated_at)`
    : `(${keyField}, payload_json, created_at)`;
  const vals = t.hasUpdatedAt
    ? `VALUES (?, ?, ?) ON CONFLICT(${t.keyCol}) DO UPDATE SET payload_json = ?, updated_at = ?`
    : `VALUES (?, ?, ?) ON CONFLICT(${t.keyCol}) DO UPDATE SET payload_json = ?`;

  const args = t.hasUpdatedAt
    ? [keyVal, JSON.stringify(payload), now, JSON.stringify(payload), now]
    : [keyVal, JSON.stringify(payload), now, JSON.stringify(payload)];

  await dbInstance.execute({
    sql: `INSERT INTO ${t.sqlTable} ${cols} ${vals}`,
    args,
  });
};

export const atomicUpdateEntitlementsBalance = async (
  dbInstance: Client,
  uid: string,
  updates: Record<string, number>,
): Promise<void> => {
  const now = currentIso();
  const setParts: string[] = [];
  const args: unknown[] = [];

  for (const [field, delta] of Object.entries(updates)) {
    const setExpr = `json_set(
      COALESCE(payload_json, '{}'),
      '$.${field}',
      CAST(COALESCE(json_extract(payload_json, '$.${field}'), 0) AS REAL) + ?
    )`;
    setParts.push(`payload_json = ${setExpr}`);
    args.push(delta);
  }

  setParts.push("updated_at = ?");
  args.push(now);
  args.push(uid);

  await dbInstance.execute({
    sql: `UPDATE account_entitlements SET ${setParts.join(", ")} WHERE uid = ?`,
    args: args as any[],
  });
};

export const ensureRazorpayCustomer = async (
  dbInstance: Client,
  user: { uid: string; email: string },
  env?: Record<string, string | undefined>,
): Promise<string> => {
  const entitlements = await readAccountEntitlements(dbInstance, user.uid);
  const existing = asString(entitlements.razorpayCustomerId);
  if (existing) return existing;

  const profile = await readUserProfile(dbInstance, user.uid);
  const created = await razorpayReq<{ id: string }>(
    "POST",
    "/customers",
    {
      name: asString(
        profile?.display_name ||
          profile?.displayName ||
          profile?.user_id ||
          user.uid,
      ),
      email: user.email || undefined,
      contact: asString(profile?.phone || ""),
      notes: { uid: user.uid, userId: asString(profile?.user_id || "") },
    },
    env,
  );

  const now = currentIso();
  const current = await readAccountEntitlements(dbInstance, user.uid);
  await writeAccountEntitlements(
    dbInstance,
    user.uid,
    { ...current, razorpayCustomerId: created.id, uid: user.uid, updatedAt: now },
    now,
  );
  return created.id;
};

// ── Razorpay Signature Verification ───────────────────────────────────

/** Convert hex string to Uint8Array */
const hexToBytes = (hex: string): Uint8Array => {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
};

/**
 * Verify Razorpay webhook signature using HMAC SHA256.
 * Razorpay sends `x-razorpay-signature` header with the HMAC hex digest
 * computed over the raw request body using the webhook secret.
 */
export const verifyRazorpaySignature = async (
  body: string,
  signature: string,
  secret: string,
): Promise<boolean> => {
  if (!signature || !secret) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const sigBin = hexToBytes(signature);
  return crypto.subtle.verify("HMAC", key, sigBin, enc.encode(body));
};

// ── Razorpay Response Summarizers ─────────────────────────────────────

export const summarizeRazorpaySubscription = (sub: Record<string, unknown> | null) => ({
  id: asString(sub?.id) || null,
  status: asString(sub?.status) || "inactive",
  active: ["active", "authenticated", "created"].includes(asLower(sub?.status)),
  cancelAtPeriodEnd: sub?.status === "cancelled",
  currentPeriodStart: null,
  currentPeriodEnd: sub?.ended_at ? toIso(sub?.ended_at) : null,
  nextBillingAt: sub?.charge_at ? toIso(sub?.charge_at) : null,
  startedAt: sub?.created_at ? toIso(sub?.created_at) : null,
  trialEnd: sub?.trial_end ? toIso(sub?.trial_end) : null,
  planId: asString(sub?.plan_id) || null,
  totalCount: asPositiveInt(sub?.total_count),
  paidCount: asPositiveInt(sub?.paid_count),
  remainingCount: asPositiveInt(sub?.remaining_count),
  shortUrl: asString(sub?.short_url) || null,
});

export const summarizeRazorpayPayment = (payment: Record<string, unknown> | null) => {
  if (!payment) return null;
  return {
    id: asString(payment.id) || null,
    status: asString(payment.status) || null,
    method: asString(payment.method) || null,
    amount: asPositiveNumber(payment.amount) / 100,
    currency: asString(payment.currency || "INR").toUpperCase(),
    email: asString(payment.email) || null,
    contact: asString(payment.contact) || null,
    orderId: asString(payment.order_id) || null,
    invoiceId: asString(payment.invoice_id) || null,
    description: asString(payment.description) || null,
    cardId: asString(payment.card_id) || null,
    bank: asString(payment.bank) || null,
    vpa: asString(payment.vpa) || null,
    fee: asPositiveNumber(payment.fee) / 100,
    tax: asPositiveNumber(payment.tax) / 100,
    createdAt: payment.created_at ? toIso(payment.created_at) : null,
  };
};

// ── Stripe API (coexists with Razorpay during migration) ──────────────────

export const STRIPE_API_BASE = "https://api.stripe.com/v1";
export const BILLING_PROVIDER_STRIPE = "stripe";

export const stripeKey = (env?: Record<string, string | undefined>): string => {
  const e = resolveEnv(env);
  const k = String(e.STRIPE_SECRET_KEY || '').trim();
  if (!k) throw new Error("STRIPE_SECRET_KEY is missing. Set STRIPE_SECRET_KEY in your environment variables.");
  return k;
};

export const stripeWebhookSecret = (env?: Record<string, string | undefined>): string => {
  const e = resolveEnv(env);
  return String(e.STRIPE_WEBHOOK_SECRET || '').trim();
};

export const encodeStripeForm = (
  v: unknown,
  prefix?: string,
  target: URLSearchParams = new URLSearchParams(),
): URLSearchParams => {
  if (v === undefined || v === null) {
    if (prefix) target.append(prefix, "");
    return target;
  }
  if (Array.isArray(v)) {
    v.forEach((item, i) =>
      encodeStripeForm(item, prefix ? `${prefix}[${i}]` : String(i), target),
    );
    return target;
  }
  if (typeof v === "object") {
    Object.entries(v as Record<string, unknown>).forEach(([k, n]) =>
      encodeStripeForm(n, prefix ? `${prefix}[${k}]` : k, target),
    );
    return target;
  }
  if (prefix) target.append(prefix, String(v));
  return target;
};

export const stripeReq = async <T>(
  method: "GET" | "POST",
  path: string,
  opts: { form?: Record<string, unknown>; idempotencyKey?: string } = {},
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
      asString((p as { error?: { message?: string } }).error?.message) || "Stripe request failed.",
    );
  }
  return p as T;
};

export const ensureStripeCustomer = async (
  dbInstance: Client,
  user: { uid: string; email: string },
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
        profile?.display_name || profile?.displayName || profile?.user_id || user.uid,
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
    now,
  );
  await writeBillingRecord(dbInstance, "billing_stripe_customers", "customer_id", created.id, { uid: user.uid }, now);
  return created.id;
};

// ── Stripe Signature Verification ──────────────────────────────────────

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
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
};

export const verifyStripeSignature = async (
  payload: string,
  signatureHeader: string,
  secret: string,
): Promise<boolean> => {
  const fields = Object.fromEntries(
    signatureHeader.split(",").map((e) => {
      const [k, ...v] = e.split("=");
      return [k, v.join("=")];
    }),
  );
  const timestamp = asString(fields.t);
  const signature = asString(fields.v1);
  if (!timestamp || !signature) return false;
  const timestampMs = Number(timestamp) * 1000;
  if (Number.isFinite(timestampMs)) {
    const ageMs = Date.now() - timestampMs;
    if (ageMs > 5 * 60 * 1000 || ageMs < -5 * 60 * 1000) return false;
  }
  const signedPayload = `${timestamp}.${payload}`;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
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
