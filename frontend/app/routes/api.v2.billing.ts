import { type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
// Use Web Crypto API (available natively in Cloudflare Workers) instead of
// node:crypto, which may not work reliably in the Workers runtime under
// nodejs_compat. The web crypto subtle API is always present.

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
import { apiHandler } from "../../src/server/middleware/apiWrapper";
import { storeBillingReceipt } from "../../src/server/services/r2-lifecycle";
import { db } from "../../src/server/db/drizzleClient";
import {
  billingOperations as baseBillingOperations,
  billingWebhookEvents as baseBillingWebhookEvents,
  billingStripeCustomers as baseBillingStripeCustomers,
  billingCoupons as baseBillingCoupons,
  billingCouponRedemptions as baseBillingCouponRedemptions,
  billingWalletTransactions as baseBillingWalletTransactions,
  accountEntitlements as baseAccountEntitlements,
  userProfiles,
  users,
} from "../../src/server/db/schema";

const billingOperations = baseBillingOperations as any;
const billingWebhookEvents = baseBillingWebhookEvents as any;
const billingStripeCustomers = baseBillingStripeCustomers as any;
const billingCoupons = baseBillingCoupons as any;
const billingCouponRedemptions = baseBillingCouponRedemptions as any;
const billingWalletTransactions = baseBillingWalletTransactions as any;
const accountEntitlements = baseAccountEntitlements as any;
import { eq, and, sql } from "drizzle-orm";
import {
  SUBSCRIPTION_PLANS,
  getPlanConfig,
  BILLING_TOKEN_PACK_ROWS,
  BILLING_VC_PACK_ROWS,
  BILLING_VN_PACK_ROWS,
  BILLING_INTRODUCTORY_OFFERS,
} from "../../../shared/plans";

const BILLING_PLAN_ROWS = Object.values(SUBSCRIPTION_PLANS)
  .filter((p: any) => p.key !== "free")
  .map((p: any) => ({
    key: p.key,
    name: p.name,
    firstCycleInr: p.firstCycleInr || 0,
    recurringInr: p.recurringInr || 0,
    vfCredits: p.monthlyVfLimit || 0,
  }));

const STRIPE_API_BASE = "https://api.stripe.com/v1";
const BILLING_PROVIDER_STRIPE = "stripe";

const asString = (v: unknown): string => String(v ?? "").trim();
const asLower = (v: unknown): string => asString(v).toLowerCase();
const asUpper = (v: unknown): string => asString(v).toUpperCase();
const asNumber = (v: unknown, f = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : f;
};
const asPositiveNumber = (v: unknown, f = 0): number => Math.max(0, asNumber(v, f));
const asPositiveInt = (v: unknown, f = 0): number => Math.max(0, Math.floor(asNumber(v, f)));
const currentIso = (): string => new Date().toISOString();
const toIso = (v: unknown): string | null => {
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

const IS_DEV_MOCK = (): boolean =>
  process.env.ENVIRONMENT === "development" || process.env.NODE_ENV === "development";

const stripeKey = (): string => {
  const k = process.env.STRIPE_SECRET_KEY;
  if (!k) throw new Error("STRIPE_SECRET_KEY is missing");
  return k;
};

const stripeWebhookSecret = (): string => process.env.STRIPE_WEBHOOK_SECRET || "";

const encodeStripeForm = (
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

const stripeReq = async <T>(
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

const normalizePlanKey = (v: unknown): string => {
  const t = asLower(v);
  if (t === "starter") return "starter";
  if (t === "creator") return "creator";
  if (t === "pro") return "pro";
  if (t === "scale" || t === "plus" || t === "pro-plus" || t === "pro_plus") return "scale";
  return "free";
};

const applyPercentDiscount = (amt: number, pct: number): number =>
  pct <= 0 ? Math.max(0, Math.round(amt)) : Math.max(0, Math.round(amt * (1 - pct / 100)));

const normalizeOpToken = (v: unknown): string =>
  asString(v)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._:-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");

const readUserProfile = async (
  dbInstance: typeof db,
  uid: string
): Promise<Record<string, unknown> | null> => {
  const row = await dbInstance.select().from(userProfiles).where(eq(userProfiles.uid, uid)).get();
  return row ? (row as unknown as Record<string, unknown>) : null;
};

const readAccountEntitlements = async (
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

const writeAccountEntitlements = async (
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

const writeBillingRecord = async (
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

const atomicUpdateEntitlementsBalance = async (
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

const ensureStripeCustomer = async (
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

const summarizeSubscription = (sub: Record<string, unknown> | null) => ({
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

const summarizePaymentMethod = (pm: Record<string, unknown> | null) => {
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

const verifyStripeSignature = async (payload: string, signatureHeader: string, secret: string): Promise<boolean> => {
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

export const loader = apiHandler(async (request, user) => {
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const normalizedPath = url.pathname.replace(/\/$/, "");

  if (normalizedPath.endsWith("/v2/billing/account-summary")) {
    const profile = await readUserProfile(db, user.uid);
    const entitlements = await readAccountEntitlements(db, user.uid);
    const planKey = normalizePlanKey(entitlements.plan);
    const planMeta = getPlanConfig(planKey);
    const planRow = planKey === "free" ? null : BILLING_PLAN_ROWS.find((r) => r.key === planKey);
    const planName = planKey === "free" ? "Free" : planRow?.name || planKey;
    const stripeReady = Boolean(process.env.STRIPE_SECRET_KEY);
    const customerId = asString(entitlements.stripeCustomerId);
    const subscriptionId = asString(entitlements.subscriptionId);

    let subscription: Record<string, unknown> | null = null;
    let invoices: Array<Record<string, unknown>> = [];
    let paymentMethod: Record<string, unknown> | null = null;

    if (stripeReady && customerId) {
      const invoiceList = await stripeReq<{ data?: Array<Record<string, unknown>> }>(
        "GET",
        `/invoices?customer=${encodeURIComponent(customerId)}&limit=10`
      );
      invoices = Array.isArray(invoiceList.data) ? invoiceList.data : [];
    }
    if (stripeReady && subscriptionId) {
      subscription = await stripeReq<Record<string, unknown>>(
        "GET",
        `/subscriptions/${encodeURIComponent(subscriptionId)}`
      );
    }
    const defaultPaymentMethodId = asString((subscription?.default_payment_method as string) || "");
    if (stripeReady && defaultPaymentMethodId) {
      paymentMethod = await stripeReq<Record<string, unknown>>(
        "GET",
        `/payment_methods/${encodeURIComponent(defaultPaymentMethodId)}`
      );
    }

    return Response.json({
      generatedAt: currentIso(),
      profile: {
        uid: user.uid,
        userId: asString(profile?.user_id || profile?.userId) || null,
        displayName: asString(profile?.display_name || profile?.displayName) || null,
        email: asString(profile?.email) || user.email || null,
        billingProfile: null,
        status: asString(profile?.status) || null,
        introOfferClaimed: asPositiveInt(profile?.introOfferClaimed ?? (profile as any)?.intro_offer_claimed, 0),
        createdAt: asString(profile?.created_at || profile?.createdAt) || null,
        updatedAt: asString(profile?.updated_at || profile?.updatedAt) || null,
      },
      plan: {
        key: planKey,
        name: planName,
        status: asString(entitlements.status) || (planKey === "free" ? "free_active" : "active"),
        monthlyVfLimit: planKey === "free" ? 10_000 : planRow?.vfCredits || 10_000,
        ttsSuccessRpm: planMeta.ttsSuccessRpm,
        maxCharsPerGeneration: planMeta.maxCharsPerGen,
        allowedEngines: ["VECTOR", "PRIME"],
        earlyAccess: Boolean(entitlements.earlyAccess) || planMeta.earlyAccess,
        pricing: {
          firstCycleInr: planRow?.firstCycleInr || 0,
          recurringInr: planRow?.recurringInr || 0,
          discountPercent:
            planRow && planRow.firstCycleInr > 0
              ? Math.max(
                  0,
                  Math.round(
                    ((planRow.firstCycleInr - planRow.recurringInr) / planRow.firstCycleInr) * 100
                  )
                )
              : 0,
        },
        tokenPackDiscountPercent: asPositiveInt(entitlements.tokenPackDiscountPercent),
        vcTokenPackDiscountPercent: asPositiveInt(entitlements.vcTokenPackDiscountPercent),
      },
      billing: {
        provider: BILLING_PROVIDER_STRIPE,
        hasBillingManagement: stripeReady,
        stripeReady,
        hasPortalAccess: stripeReady && Boolean(customerId),
        paymentGateway: BILLING_PROVIDER_STRIPE,
        stripeCustomerId: customerId || null,
        subscriptionId: subscriptionId || null,
        customerId: customerId || null,
        billingCountry: asString(entitlements.billingCountry) || null,
        currencyMode: asString(entitlements.currencyMode) || null,
      },
      subscription: summarizeSubscription(subscription),
      paymentMethod: summarizePaymentMethod(paymentMethod),
      tokenPack: { discountPercent: asPositiveInt(entitlements.tokenPackDiscountPercent) },
      invoices: invoices.map((inv: Record<string, unknown>) => ({
        id: asString(inv.id),
        number: asString(inv.number) || null,
        status: asString(inv.status) || "open",
        description: asString(inv.description) || null,
        currency: asString(inv.currency || "inr").toUpperCase(),
        amountDueMinor: asPositiveInt(inv.amount_due),
        amountPaidMinor: asPositiveInt(inv.amount_paid),
        amountRemainingMinor: asPositiveInt(inv.amount_remaining),
        createdAt: toIso(inv.created),
        dueAt: toIso(inv.due_date),
        paidAt: toIso(
          inv.status_transitions && typeof inv.status_transitions === "object"
            ? (inv.status_transitions as Record<string, unknown>).paid_at
            : null
        ),
        periodStart: toIso(inv.period_start),
        periodEnd: toIso(inv.period_end),
        hostedInvoiceUrl: asString(inv.hosted_invoice_url) || null,
        invoicePdf: asString(inv.invoice_pdf) || null,
        billingReason: asString(inv.billing_reason) || null,
      })),
      warnings: stripeReady ? [] : ["Stripe billing is not configured in this environment."],
    });
  }

  return Response.json({ error: "Not Found" }, { status: 404 });
});

export const action = async (args: ActionFunctionArgs) => {
  const url = new URL(args.request.url);
  const normalizedPath = url.pathname.replace(/\/$/, "");

  // 1. Webhook - Bypass Auth
  if (normalizedPath.endsWith("/v2/billing/webhook")) {
    const handler = apiHandler(async (request, _user, _params, ctx) => {
      const rawBody = await request.clone().text();
      const signatureHeader = request.headers.get("stripe-signature") || "";
      const secret = stripeWebhookSecret();

      const isProd =
        process.env.NODE_ENV === "production" || process.env.ENVIRONMENT === "production";
      if (isProd && !secret) {
        console.error(
          "[Webhook Error] STRIPE_WEBHOOK_SECRET is missing in production environment!"
        );
        return Response.json({ error: "Webhook secret configuration error." }, { status: 500 });
      }

      if (secret) {
        // SECURITY: Always verify signature if a secret is configured,
        // regardless of environment. This is the production-safe behavior.
        if (!(await verifyStripeSignature(rawBody, signatureHeader, secret))) {
          return Response.json({ error: "Invalid Stripe webhook signature." }, { status: 400 });
        }
      } else {
        // No secret configured — reject the request. We do NOT fall through
        // to unverified processing, even in development.
        console.error("[Webhook Error] STRIPE_WEBHOOK_SECRET is not configured.");
        return Response.json({ error: "Stripe webhook config required." }, { status: 503 });
      }

      const event = JSON.parse(rawBody || "{}") as {
        id?: string;
        type?: string;
        data?: { object?: Record<string, unknown> };
      };
      const eventId = asString(event.id);

      if (eventId) {
        const existingRow = await db
          .select({ id: billingWebhookEvents.id })
          .from(billingWebhookEvents)
          .where(eq(billingWebhookEvents.id, eventId))
          .get();
        if (!existingRow) {
          const now = currentIso();
          await writeBillingRecord(
            db,
            "billing_webhook_events",
            "id",
            eventId,
            { id: eventId, type: asString(event.type), createdAt: now },
            now
          );
        }
      }

      const object = event.data?.object || {};
      if (event.type === "checkout.session.completed") {
        const metadata =
          object.metadata && typeof object.metadata === "object"
            ? (object.metadata as Record<string, unknown>)
            : {};
        const uid = asString(metadata.uid || object.client_reference_id);
        const kind = asString(metadata.billingKind);

        if (uid) {
          if (kind === "subscription") {
            const subscriptionId = asString(object.subscription);
            const customerId = asString(object.customer);
            if (subscriptionId && customerId) {
              const subscription = await stripeReq<Record<string, unknown>>(
                "GET",
                `/subscriptions/${encodeURIComponent(subscriptionId)}`
              );
              const planKey = normalizePlanKey(
                asString(metadata.planKey) ||
                  (subscription.metadata && typeof subscription.metadata === "object"
                    ? asString((subscription.metadata as Record<string, unknown>).planKey)
                    : "free")
              );
              const planRow = planKey === "free" ? null : BILLING_PLAN_ROWS.find((r) => r.key === planKey);
              const now = currentIso();
              const current = await readAccountEntitlements(db, uid);
              await writeAccountEntitlements(
                db,
                uid,
                {
                  ...current,
                  uid,
                  plan: planRow?.name || "Free",
                  status: asString(subscription.status) || "active",
                  monthlyVfLimit: planKey === "free" ? 10_000 : planRow?.vfCredits || 10_000,
                  stripeCustomerId: customerId,
                  subscriptionId,
                  earlyAccess: getPlanConfig(planKey).earlyAccess || false,
                  updatedAt: now,
                },
                now
              );

              const pConf = getPlanConfig(planKey);
              await db
                .update(userProfiles)
                .set({
                  plan: pConf.name,
                  ttsRpm: pConf.ttsSuccessRpm,
                  monthlyTextLimit: pConf.monthlyTextLimit,
                  updatedAt: new Date(),
                })
                .where(eq(userProfiles.uid, uid))
                .run();
            }
          } else if (kind === "token-pack") {
            const now = currentIso();
            const current = await readAccountEntitlements(db, uid);
            const currentPaidVf = asPositiveNumber(current?.paidVfBalance);
            const nextPaidVf = currentPaidVf + asPositiveNumber(metadata.packVf);
            await writeAccountEntitlements(
              db,
              uid,
              { ...current, uid, paidVfBalance: nextPaidVf, updatedAt: now },
              now
            );
            const packKey = asString(metadata.packKey);
            const isIntro = BILLING_INTRODUCTORY_OFFERS.some((r) => r.key === packKey);
            if (isIntro) {
              await db.update(userProfiles).set({ introOfferClaimed: 1, updatedAt: new Date() }).where(eq(userProfiles.uid, uid)).run();
            }
          } else if (kind === "vc-token-pack") {
            const credited = asPositiveNumber(metadata.packVc);
            await atomicUpdateEntitlementsBalance(db, uid, {
              vcPaidBalance: credited,
              vcSpendableBalance: credited,
            });
          } else if (kind === "vn-token-pack") {
            await atomicUpdateEntitlementsBalance(db, uid, {
              vnBalance: asPositiveNumber(metadata.packVn),
            });
          }

          // Store billing receipt in R2 for compliance/audit
          const env = (ctx as any)?.env ?? {};
          const sessionId = asString(object.id);
          if (sessionId) {
            storeBillingReceipt(env, uid, sessionId, {
              eventId: asString(event.id),
              type: event.type,
              kind,
              billingKind: kind,
              sessionId,
              uid,
              amountTotal: object.amount_total,
              currency: object.currency,
              customer: object.customer,
              customerEmail: object.customer_email || object.customer_details?.email,
              metadata,
              createdAt: currentIso(),
            }).catch((err: unknown) => {
              console.error('[Billing] Failed to store receipt in R2:', (err as Error).message);
            });
          }
        }
      } else if (
        event.type === "customer.subscription.updated" ||
        event.type === "customer.subscription.deleted"
      ) {
        const metadata =
          object.metadata && typeof object.metadata === "object"
            ? (object.metadata as Record<string, unknown>)
            : {};
        const uid = asString(metadata.uid);
        if (uid) {
          const planKey = normalizePlanKey(asString(metadata.planKey));
          const planRow = planKey === "free" ? null : BILLING_PLAN_ROWS.find((r) => r.key === planKey);
          const now = currentIso();
          const current = await readAccountEntitlements(db, uid);
          await writeAccountEntitlements(
            db,
            uid,
            {
              ...current,
              uid,
              plan: planRow?.name || "Free",
              status: asString(object.status) || (planKey === "free" ? "free_active" : "active"),
              monthlyVfLimit: planKey === "free" ? 10_000 : planRow?.vfCredits || 10_000,
              stripeCustomerId: asString(object.customer) || asString(current?.stripeCustomerId),
              subscriptionId: asString(object.id) || asString(current?.subscriptionId),
              earlyAccess: getPlanConfig(planKey).earlyAccess || false,
              updatedAt: now,
            },
            now
          );

          const pConf = getPlanConfig(
            event.type === "customer.subscription.deleted" ? "free" : planKey
          );
          await db
            .update(userProfiles)
            .set({
              plan: pConf.name,
              ttsRpm: pConf.ttsSuccessRpm,
              monthlyTextLimit: pConf.monthlyTextLimit,
              updatedAt: new Date(),
            })
            .where(eq(userProfiles.uid, uid))
            .run();
        }
      } else if (event.type === "charge.refunded" || event.type === "charge.dispute.created") {
        const metadata =
          object.metadata && typeof object.metadata === "object"
            ? (object.metadata as Record<string, unknown>)
            : {};
        const uid = asString(metadata.uid);
        const kind = asString(metadata.billingKind);

        if (uid) {
          const now = currentIso();
          const current = await readAccountEntitlements(db, uid);

          if (kind === "token-pack") {
            const refundedVf = asPositiveNumber(metadata.packVf);
            const nextPaidVf = Math.max(0, asPositiveNumber(current?.paidVfBalance) - refundedVf);
            await writeAccountEntitlements(
              db,
              uid,
              { ...current, uid, paidVfBalance: nextPaidVf, updatedAt: now },
              now
            );
          } else if (kind === "vc-token-pack") {
            const refundedVc = asPositiveNumber(metadata.packVc);
            const nextVcPaid = Math.max(0, asPositiveNumber(current?.vcPaidBalance) - refundedVc);
            const nextVcSpendable = Math.max(
              0,
              asPositiveNumber(current?.vcSpendableBalance) - refundedVc
            );
            await writeAccountEntitlements(
              db,
              uid,
              {
                ...current,
                uid,
                vcPaidBalance: nextVcPaid,
                vcSpendableBalance: nextVcSpendable,
                updatedAt: now,
              },
              now
            );
          } else if (kind === "vn-token-pack") {
            const refundedVn = asPositiveNumber(metadata.packVn);
            const nextVn = Math.max(0, asPositiveNumber(current?.vnBalance) - refundedVn);
            await writeAccountEntitlements(
              db,
              uid,
              { ...current, uid, vnBalance: nextVn, updatedAt: now },
              now
            );
          }
        }
      }

      return Response.json({ ok: true });
    }, { bypassAuth: true });
    return handler(args);
  }

  // 2. All other endpoints - Require Authentication
  const handler = apiHandler(async (request, user) => {
    if (!user) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    // A. /checkout-session
    if (normalizedPath.endsWith("/v2/billing/checkout-session")) {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const planKey = normalizePlanKey(body.plan);
      if (planKey === "free") {
        return Response.json({ error: "Unknown billing plan." }, { status: 400 });
      }
      const plan = BILLING_PLAN_ROWS.find((r) => r.key === planKey);
      if (!plan) {
        return Response.json({ error: "Unknown billing plan." }, { status: 400 });
      }

      const customer = await ensureStripeCustomer(db, { uid: user.uid, email: user.email });
      const session = await stripeReq<{ id: string; url: string }>("POST", "/checkout/sessions", {
        idempotencyKey: asString(request.headers.get("idempotency-key")) || undefined,
        form: {
          mode: "subscription",
          customer,
          success_url: asString(body.successUrl),
          cancel_url: asString(body.cancelUrl),
          client_reference_id: user.uid,
          allow_promotion_codes: "true",
          metadata: {
            uid: user.uid,
            planKey,
            requestedCouponCode: asString(body.couponCode),
            billingKind: "subscription",
          },
          subscription_data: {
            metadata: {
              uid: user.uid,
              userId: asString(user.uid),
              planKey,
              billingKind: "subscription",
            },
          },
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: "inr",
                unit_amount: Math.round(plan.firstCycleInr * 100),
                recurring: { interval: "month" },
                product_data: {
                  name: `V FLOW AI ${plan.name}`,
                  metadata: { uid: user.uid, planKey, billingKind: "subscription" },
                },
              },
            },
          ],
        },
      });

      return Response.json({
        provider: BILLING_PROVIDER_STRIPE,
        kind: "redirect",
        redirectUrl: asString(session.url),
        sessionId: asString(session.id),
      });
    }

    // B. /portal-session
    if (normalizedPath.endsWith("/v2/billing/portal-session")) {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const customer = await ensureStripeCustomer(db, { uid: user.uid, email: user.email });
      const portalConfig = process.env.STRIPE_BILLING_PORTAL_CONFIGURATION_ID || "";
      const session = await stripeReq<{ url: string }>("POST", "/billing_portal/sessions", {
        form: {
          customer,
          return_url: asString(body.returnUrl),
          ...(portalConfig ? { configuration: portalConfig } : {}),
        },
      });

      return Response.json({ ok: true, provider: BILLING_PROVIDER_STRIPE, url: asString(session.url) });
    }

    // C. /subscription/cancel
    if (normalizedPath.endsWith("/v2/billing/subscription/cancel")) {
      const entitlements = await readAccountEntitlements(db, user.uid);
      const subscriptionId = asString(entitlements.subscriptionId);
      if (!subscriptionId) {
        return Response.json({ error: "No active subscription found." }, { status: 400 });
      }

      const subscription = await stripeReq<Record<string, unknown>>(
        "POST",
        `/subscriptions/${encodeURIComponent(subscriptionId)}`,
        { form: { cancel_at_period_end: "true" } }
      );
      const planKey = normalizePlanKey(entitlements.plan);
      const planRow = planKey === "free" ? null : BILLING_PLAN_ROWS.find((r) => r.key === planKey);
      const now = currentIso();
      const current = await readAccountEntitlements(db, user.uid);
      await writeAccountEntitlements(
        db,
        user.uid,
        {
          ...current,
          uid: user.uid,
          plan: asString(entitlements.plan) || "Free",
          status: asString(subscription.status) || "active",
          monthlyVfLimit: planKey === "free" ? 10_000 : planRow?.vfCredits || 10_000,
          stripeCustomerId: asString(entitlements.stripeCustomerId) || null,
          subscriptionId,
          earlyAccess: getPlanConfig(planKey).earlyAccess || false,
          updatedAt: now,
        },
        now
      );

      return Response.json({
        ok: true,
        provider: BILLING_PROVIDER_STRIPE,
        message: "Subscription cancel scheduled.",
      });
    }

    // D. /subscription/resume
    if (normalizedPath.endsWith("/v2/billing/subscription/resume")) {
      const entitlements = await readAccountEntitlements(db, user.uid);
      const subscriptionId = asString(entitlements.subscriptionId);
      if (!subscriptionId) {
        return Response.json({ error: "No active subscription found." }, { status: 400 });
      }

      const subscription = await stripeReq<Record<string, unknown>>(
        "POST",
        `/subscriptions/${encodeURIComponent(subscriptionId)}`,
        { form: { cancel_at_period_end: "false" } }
      );
      const planKey = normalizePlanKey(entitlements.plan);
      const planRow = planKey === "free" ? null : BILLING_PLAN_ROWS.find((r) => r.key === planKey);
      const now = currentIso();
      const current = await readAccountEntitlements(db, user.uid);
      await writeAccountEntitlements(
        db,
        user.uid,
        {
          ...current,
          uid: user.uid,
          plan: asString(entitlements.plan) || "Free",
          status: asString(subscription.status) || "active",
          monthlyVfLimit: planKey === "free" ? 10_000 : planRow?.vfCredits || 10_000,
          stripeCustomerId: asString(entitlements.stripeCustomerId) || null,
          subscriptionId,
          earlyAccess: getPlanConfig(planKey).earlyAccess || false,
          updatedAt: now,
        },
        now
      );

      return Response.json({ ok: true, provider: BILLING_PROVIDER_STRIPE, message: "Subscription resumed." });
    }

    // E. /coupons/redeem
    if (normalizedPath.endsWith("/v2/billing/coupons/redeem")) {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const code = asUpper(body.code);
      if (!code) {
        return Response.json({ error: "Coupon code is required." }, { status: 400 });
      }

      const now = currentIso();
      let creditedVf = 0;
      let updatedEntitlements: Record<string, unknown> = {};

      try {
        await db.transaction(async (tx) => {
          const couponRow = await tx
            .select({ payloadJson: billingCoupons.payloadJson })
            .from(billingCoupons)
            .where(eq(billingCoupons.code, code))
            .get();
          const coupon = couponRow?.payloadJson
            ? (JSON.parse(couponRow.payloadJson) as Record<string, unknown>)
            : null;
          if (!coupon || Object.keys(coupon).length === 0) {
            throw new Error("Coupon not found.");
          }

          creditedVf = asPositiveInt(coupon.creditVf || coupon.creditedVf);
          if (!creditedVf) {
            throw new Error("Coupon has no redeemable value.");
          }
          if (coupon.active === false) {
            throw new Error("Coupon is inactive.");
          }

          const maxUses = asPositiveInt(coupon.maxUses || coupon.max_uses, 0);
          const usageCount = asPositiveInt(coupon.usageCount || coupon.usage_count, 0);
          if (maxUses > 0 && usageCount >= maxUses) {
            throw new Error("Coupon usage limit reached.");
          }

          const redemptionId = `${code}::${user.uid}::wallet`;
          const existingRedemptionRow = await tx
            .select({ redemptionId: billingCouponRedemptions.redemptionId })
            .from(billingCouponRedemptions)
            .where(eq(billingCouponRedemptions.redemptionId, redemptionId))
            .get();
          if (existingRedemptionRow) {
            throw new Error("ALREADY_REDEEMED");
          }

          // Update coupon usage count
          const updatedCoupon = {
            ...coupon,
            usageCount: usageCount + 1,
            usage_count: usageCount + 1,
            updatedAt: now,
          };
          await tx
            .update(billingCoupons)
            .set({
              payloadJson: JSON.stringify(updatedCoupon),
              updatedAt: now,
            })
            .where(eq(billingCoupons.code, code))
            .run();

          await atomicUpdateEntitlementsBalance(tx as any, user.uid, {
            paidVfBalance: creditedVf,
          });
          await writeBillingRecord(
            tx as any,
            "billing_coupon_redemptions",
            "redemption_id",
            redemptionId,
            {
              id: redemptionId,
              couponId: code,
              uid: user.uid,
              code,
              creditedVf,
              channel: "wallet",
              status: "redeemed",
              createdAt: now,
            },
            now
          );
          const transactionId = `coupon_wallet_${code}_${user.uid}`;
          await writeBillingRecord(
            tx as any,
            "billing_wallet_transactions",
            "transaction_id",
            transactionId,
            {
              uid: user.uid,
              kind: "credit",
              bucket: "paidVF",
              amount: creditedVf,
              reason: "coupon_redeem",
              metadata: { couponId: code, code, channel: "wallet" },
              createdAt: now,
            },
            now
          );

          updatedEntitlements = await readAccountEntitlements(tx as any, user.uid);
        });
      } catch (error: any) {
        if (error.message === "ALREADY_REDEEMED") {
          return Response.json({ error: "Coupon already redeemed by this user." }, { status: 409 });
        }
        if (error.message === "Coupon not found.") {
          return Response.json({ error: error.message }, { status: 404 });
        }
        return Response.json({ error: error.message || "Redemption failed." }, { status: 400 });
      }

      return Response.json({ ok: true, creditedVf, entitlements: updatedEntitlements });
    }

    // F. /wallet/vc/convert
    if (normalizedPath.endsWith("/v2/billing/wallet/vc/convert")) {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const rate = Number(process.env.VF_VC_CONVERSION_RATE || 0);
      if (rate <= 0) {
        return Response.json({ error: "VC conversion config required." }, { status: 503 });
      }

      const vfAmount = asPositiveNumber(body.vfAmount);
      if (vfAmount <= 0) {
        return Response.json({ error: "vfAmount is required." }, { status: 400 });
      }

      let vcCredited = 0;
      let updatedEntitlements: Record<string, unknown> = {};

      try {
        await db.transaction(async (tx) => {
          vcCredited = vfAmount * rate;
          const now = currentIso();

          // Atomic update with check for sufficient balance
          const result = await tx
            .update(accountEntitlements)
            .set({
              payloadJson: sql`json_set(
                json_set(
                  json_set(
                    COALESCE(${accountEntitlements.payloadJson}, '{}'),
                    '$.paidVfBalance',
                    json_extract(${accountEntitlements.payloadJson}, '$.paidVfBalance') - ${vfAmount}
                  ),
                  '$.vcPaidBalance',
                  COALESCE(json_extract(${accountEntitlements.payloadJson}, '$.vcPaidBalance'), 0) + ${vcCredited}
                ),
                '$.vcSpendableBalance',
                COALESCE(json_extract(${accountEntitlements.payloadJson}, '$.vcSpendableBalance'), 0) + ${vcCredited}
              )`,
              updatedAt: now,
            })
            .where(
              and(
                eq(accountEntitlements.uid, user.uid),
                sql`CAST(COALESCE(json_extract(${accountEntitlements.payloadJson}, '$.paidVfBalance'), 0) AS REAL) >= ${vfAmount}`
              )
            )
            .run();

          if (result.rowsAffected === 0) {
            throw new Error("Insufficient paid VF balance or account not found.");
          }

          const walletTransactionId = `vf_to_vc_${normalizeOpToken(user.uid)}_${Date.now()}`;
          await writeBillingRecord(
            tx as any,
            "billing_wallet_transactions",
            "transaction_id",
            walletTransactionId,
            {
              uid: user.uid,
              kind: "conversion",
              bucket: "vcPaid",
              amount: vcCredited,
              metadata: { vfDebited: vfAmount, rate },
              createdAt: now,
            },
            now
          );

          updatedEntitlements = await readAccountEntitlements(tx as any, user.uid);
        });
      } catch (error: any) {
        return Response.json({ error: error.message || "Transaction failed." }, { status: 400 });
      }

      return Response.json({ ok: true, vfDebited: vfAmount, vcCredited, entitlements: updatedEntitlements });
    }

    // G. /token-pack/checkout-session
    if (normalizedPath.endsWith("/v2/billing/token-pack/checkout-session")) {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      let pack = BILLING_TOKEN_PACK_ROWS.find((r) => r.key === asString(body.pack));
      let isIntro = false;
      if (!pack) {
        pack = BILLING_INTRODUCTORY_OFFERS.find((r) => r.key === asString(body.pack));
        if (pack) {
          isIntro = true;
          // Check if user already claimed intro offer
          const profile = await db.select({ introOfferClaimed: userProfiles.introOfferClaimed })
            .from(userProfiles)
            .where(eq(userProfiles.uid, user.uid))
            .get();
          if (profile?.introOfferClaimed === 1) {
            return Response.json({ error: 'Introductory offer already claimed.' }, { status: 400 });
          }
        }
      }
      if (!pack) {
        return Response.json({ error: "Unknown token pack." }, { status: 400 });
      }

      const entitlements = await readAccountEntitlements(db, user.uid);
      const discountPercent = asPositiveInt(entitlements.tokenPackDiscountPercent, 0);
      const finalAmountInr = applyPercentDiscount(pack.priceInr, discountPercent);

      const customer = await ensureStripeCustomer(db, { uid: user.uid, email: user.email });
      const session = await stripeReq<{ id: string; url: string }>("POST", "/checkout/sessions", {
        idempotencyKey: asString(request.headers.get("idempotency-key")) || undefined,
        form: {
          mode: "payment",
          customer,
          success_url: asString(body.successUrl),
          cancel_url: asString(body.cancelUrl),
          client_reference_id: user.uid,
          metadata: {
            uid: user.uid,
            billingKind: "token-pack",
            packKey: pack.key,
            packVf: pack.vf,
            standardAmountInr: pack.priceInr,
            finalAmountInr,
            discountPercent,
          },
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: "inr",
                unit_amount: Math.round(finalAmountInr * 100),
                product_data: {
                  name: `V FLOW AI ${pack.label} Token Pack`,
                  metadata: {
                    uid: user.uid,
                    billingKind: "token-pack",
                    packKey: pack.key,
                    packVf: pack.vf,
                  },
                },
              },
            },
          ],
        },
      });

      // In dev mock mode: immediately credit VF balance
      if (IS_DEV_MOCK()) {
        await atomicUpdateEntitlementsBalance(db, user.uid, {
          paidVfBalance: pack.vf,
        });
        if (isIntro) {
          await db.update(userProfiles).set({ introOfferClaimed: 1, updatedAt: new Date() }).where(eq(userProfiles.uid, user.uid)).run();
        }
      }

      return Response.json({
        provider: BILLING_PROVIDER_STRIPE,
        kind: "redirect",
        redirectUrl: asString(session.url),
        sessionId: asString(session.id),
        packKey: pack.key,
        packVf: pack.vf,
        standardAmountInr: pack.priceInr,
        finalAmountInr,
        discountPercent,
      });
    }

    // H. /vn-token-pack/checkout-session
    if (normalizedPath.endsWith("/v2/billing/vn-token-pack/checkout-session")) {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const pack = BILLING_VN_PACK_ROWS.find((r) => r.key === asString(body.pack));
      if (!pack) {
        return Response.json({ error: "Unknown VN pack." }, { status: 400 });
      }

      const customer = await ensureStripeCustomer(db, { uid: user.uid, email: user.email });
      const session = await stripeReq<{ id: string; url: string }>("POST", "/checkout/sessions", {
        idempotencyKey: asString(request.headers.get("idempotency-key")) || undefined,
        form: {
          mode: "payment",
          customer,
          success_url: asString(body.successUrl),
          cancel_url: asString(body.cancelUrl),
          client_reference_id: user.uid,
          metadata: {
            uid: user.uid,
            billingKind: "vn-token-pack",
            packKey: pack.key,
            packVn: pack.vn,
            standardAmountInr: pack.priceInr,
            finalAmountInr: pack.priceInr,
            discountPercent: 0,
          },
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: "inr",
                unit_amount: Math.round(pack.priceInr * 100),
                product_data: {
                  name: `V FLOW AI ${pack.label} VN Pack`,
                  metadata: {
                    uid: user.uid,
                    billingKind: "vn-token-pack",
                    packKey: pack.key,
                    packVn: pack.vn,
                  },
                },
              },
            },
          ],
        },
      });

      return Response.json({
        provider: BILLING_PROVIDER_STRIPE,
        kind: "redirect",
        redirectUrl: asString(session.url),
        sessionId: asString(session.id),
        packKey: pack.key,
        standardAmountInr: pack.priceInr,
        finalAmountInr: pack.priceInr,
        discountPercent: 0,
      });
    }

    // I. /vc-token-pack/checkout-session
    if (normalizedPath.endsWith("/v2/billing/vc-token-pack/checkout-session")) {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const pack = BILLING_VC_PACK_ROWS.find((r) => r.key === asString(body.pack));
      if (!pack) {
        return Response.json({ error: "Unknown VC pack." }, { status: 400 });
      }

      const entitlements = await readAccountEntitlements(db, user.uid);
      const discountPercent = asPositiveInt(entitlements.vcTokenPackDiscountPercent, 0);
      const finalAmountInr = applyPercentDiscount(pack.priceInr, discountPercent);

      const customer = await ensureStripeCustomer(db, { uid: user.uid, email: user.email });
      const session = await stripeReq<{ id: string; url: string }>("POST", "/checkout/sessions", {
        idempotencyKey: asString(request.headers.get("idempotency-key")) || undefined,
        form: {
          mode: "payment",
          customer,
          success_url: asString(body.successUrl),
          cancel_url: asString(body.cancelUrl),
          client_reference_id: user.uid,
          metadata: {
            uid: user.uid,
            billingKind: "vc-token-pack",
            packKey: pack.key,
            packVc: pack.vc,
            standardAmountInr: pack.priceInr,
            finalAmountInr,
            discountPercent,
          },
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: "inr",
                unit_amount: Math.round(finalAmountInr * 100),
                product_data: {
                  name: `V FLOW AI ${pack.label} VC Pack`,
                  metadata: {
                    uid: user.uid,
                    billingKind: "vc-token-pack",
                    packKey: pack.key,
                    packVc: pack.vc,
                  },
                },
              },
            },
          ],
        },
      });

      return Response.json({
        provider: BILLING_PROVIDER_STRIPE,
        kind: "redirect",
        redirectUrl: asString(session.url),
        sessionId: asString(session.id),
        packKey: pack.key,
        packVc: pack.vc,
        standardAmountInr: pack.priceInr,
        finalAmountInr,
        discountPercent,
      });
    }

    return Response.json({ error: "Not Found" }, { status: 404 });
  });

  return handler(args);
};
