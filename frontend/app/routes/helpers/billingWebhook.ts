/**
 * Billing Webhook Handler — Razorpay webhook event processing.
 *
 * Stripe has been fully removed. Razorpay is the SOLE payment provider.
 * Handles all Razorpay webhook events: payments, subscriptions, refunds.
 *
 * TODO: Migrate to Drizzle ORM query syntax.
 * Schema defined in shared/schema.ts
 */

import { getTursoClient } from '@/shared/db/client';
import { execute } from '@/shared/db/queries';
import { respond, respondError } from "../../../src/server/middleware/response";
import { storeBillingReceipt } from "../../../src/server/services/r2-lifecycle";
import { getPlanConfig } from "@/shared/plans";
import { sendEmail } from "../../../src/server/email/service";
import { renderReceiptEmail, renderPaymentConfirmationEmail } from "../../../src/server/email/templates";
import { safeJsonParse } from "../../../src/shared/utils/safeJson";
import {
  asString,
  asPositiveNumber,
  asPositiveInt,
  currentIso,
  razorpayReq,
  razorpayWebhookSecret,
  verifyRazorpaySignature,
  stripeReq,
  stripeWebhookSecret,
  verifyStripeSignature,
  resolveEnv,
  readAccountEntitlements,
  writeAccountEntitlements,
  writeBillingRecord,
  atomicUpdateEntitlementsBalance,
  normalizePlanKey,
  BILLING_PLAN_ROWS,
  BILLING_INTRODUCTORY_OFFERS,
} from "./billingHelpers";

/**
 * Handle an incoming Razorpay webhook event.
 * Verifies the HMAC SHA256 signature, deduplicates by event ID,
 * and processes all relevant Razorpay event types.
 */
export async function handleRazorpayWebhook(
  request: Request,
  ctx: { waitUntil?: (p: Promise<unknown>) => void },
  env?: Record<string, string | undefined>,
): Promise<Response> {
  const rawBody = await request.clone().text();
  const signature = request.headers.get("x-razorpay-signature") || "";
  const secret = razorpayWebhookSecret(env);

  // Verify signature in production
  if (secret) {
    const isValid = await verifyRazorpaySignature(rawBody, signature, secret);
    if (!isValid) {
      return respondError("Invalid Razorpay webhook signature.", 400);
    }
  } else {
    console.warn("[Webhook] RAZORPAY_WEBHOOK_SECRET not configured — skipping signature verification");
  }

  let event: Record<string, unknown>;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return respondError("Invalid JSON payload.", 400);
  }

  const eventId = asString(event.id);
  const eventType = asString(event.event);

  // Deduplicate: atomically insert event ID; skip if already processed
  if (eventId) {
    const db = getTursoClient();
    const now = currentIso();
    const result = await execute(
      db,
      `INSERT INTO billing_webhook_events (id, type, payload_json, created_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO NOTHING`,
      [eventId, eventType, rawBody, now]
    );
    if (result.changes === 0) {
      return respond({ deduplicated: true });
    }
  }

  try {
    switch (eventType) {
      // ── Payment Events ──────────────────────────────────────────
      case "payment.captured":
        return await handlePaymentCaptured(event, ctx);

      case "payment.failed":
        return await handlePaymentFailed(event);

      case "payment.refunded":
        return await handlePaymentRefunded(event);

      // ── Subscription Events ─────────────────────────────────────
      case "subscription.activated":
        return await handleSubscriptionActivated(event);

      case "subscription.charged":
        return await handleSubscriptionCharged(event, ctx);

      case "subscription.cancelled":
        return await handleSubscriptionCancelled(event);

      case "subscription.completed":
        return await handleSubscriptionCompleted(event);

      case "subscription.paused":
        return await handleSubscriptionPaused(event);

      case "subscription.resumed":
        return await handleSubscriptionResumed(event);

      case "subscription.updated":
        return await handleSubscriptionUpdated(event);

      // ── Default ─────────────────────────────────────────────────
      default:
        return respond({});
    }
  } catch (err) {
    console.error(`[Webhook] Error processing ${eventType}:`, err);
    return respond({});
  }
}

/**
 * Handle payment.captured — payment successfully completed.
 * Credits tokens for token-packs / VC-packs, activates subscription.
 */
async function handlePaymentCaptured(
  event: Record<string, unknown>,
  ctx: { waitUntil?: (p: Promise<unknown>) => void },
): Promise<Response> {
  const db = getTursoClient();
  const payment = (event.payload as any)?.payment?.entity || {};
  const notes = payment.notes || {};
  const uid = asString(notes.uid);
  const kind = asString(notes.billingKind);
  const orderId = asString(payment.order_id || event.id);

  if (!uid) return respond({});

  const now = currentIso();

  if (kind === "subscription") {
    // Subscription payment — entitlements are updated by subscription.charged event
    // Just ensure the subscription is active
    const subscriptionId = asString(notes.subscriptionId || payment.subscription_id);
    if (subscriptionId) {
      const current = await readAccountEntitlements(db, uid);
      await writeAccountEntitlements(db, uid, {
        ...current,
        uid,
        status: "active",
        subscriptionId,
        updatedAt: now,
      }, now);
    }
  } else if (kind === "token-pack") {
    const packVf = asPositiveNumber(notes.packVf);
    if (packVf > 0) {
      const current = await readAccountEntitlements(db, uid);
      const nextPaidVf = asPositiveNumber(current?.paidVfBalance) + packVf;
      await writeAccountEntitlements(db, uid, {
        ...current, uid, paidVfBalance: nextPaidVf, updatedAt: now,
      }, now);
    }
    const packKey = asString(notes.packKey);
    if (packKey && BILLING_INTRODUCTORY_OFFERS.some((r) => r.key === packKey)) {
      await db.execute({
        sql: "UPDATE user_profiles SET intro_offer_claimed = 1, updated_at = ? WHERE uid = ?",
        args: [now, uid],
      });
    }
  } else if (kind === "vc-token-pack") {
    const packVc = asPositiveNumber(notes.packVc);
    if (packVc > 0) {
      await atomicUpdateEntitlementsBalance(db, uid, {
        vcPaidBalance: packVc,
        vcSpendableBalance: packVc,
      });
    }
  }

  // Auto-verify KYC
  try {
    await db.execute({
      sql: "UPDATE user_profiles SET kyc_status = 'verified', updated_at = ? WHERE uid = ? AND kyc_status = 'none'",
      args: [now, uid],
    });
  } catch (e) {
    console.error('[KYC] Auto-verify failed:', e);
  }

  // Store receipt + send email
  const amountPaid = asPositiveNumber(payment.amount) / 100;
  const userEmail = asString(payment.email || notes.email);

  if (orderId) {
    const receipt = {
      eventId: asString(event.id),
      type: "payment.captured",
      kind,
      billingKind: kind,
      sessionId: orderId,
      uid,
      amountTotal: amountPaid,
      currency: "INR",
      customer: asString(payment.contact),
      customerEmail: userEmail,
      metadata: { ...notes, paymentId: payment.id },
      createdAt: now,
    };

    const emailPromise = (async () => {
      if (!userEmail) return;
      const planName = kind === "subscription"
        ? asString(notes.planKey || "Subscription")
        : asString(notes.packKey || "Purchase");

      const amountFormatted = `₹${amountPaid.toFixed(2)}`;
      const customerName = asString(notes.name || userEmail || "Valued Customer");

      // 1. Payment confirmation
      const { subject: cSub, html: cHtml } = renderPaymentConfirmationEmail({
        transactionId: orderId,
        uid, userEmail, userName: customerName,
        amount: amountPaid, currency: "INR", amountFormatted,
        paymentMethod: asString(payment.method || "card"),
        paymentGateway: "Razorpay", status: "completed",
        createdAt: now,
        createdAtFormatted: new Date().toLocaleDateString("en-IN", {
          year: "numeric", month: "long", day: "numeric",
        }),
        description: planName,
        receiptUrl: "/app/account?tab=billing",
      });
      await sendEmail({ to: userEmail, subject: cSub, html: cHtml, category: "billing:payment_confirmation", uid });

      // 2. Detailed receipt
      const { subject: rSub, html: rHtml } = renderReceiptEmail({
        receiptId: orderId, uid, userEmail, userName: customerName,
        planName, amount: amountPaid, currency: "INR", amountFormatted,
        paymentMethod: asString(payment.method || "card"),
        paymentGateway: "Razorpay", status: "completed",
        createdAt: now,
        createdAtFormatted: new Date().toLocaleDateString("en-IN", {
          year: "numeric", month: "long", day: "numeric",
        }),
        items: [{ description: planName, amount: amountPaid }],
        receiptUrl: "/app/account?tab=billing",
      });
      await sendEmail({ to: userEmail, subject: rSub, html: rHtml, category: "billing:receipt", uid });
    })();

    const billingPromise = storeBillingReceipt(env || {}, uid, orderId, receipt)
      .then(() => emailPromise)
      .catch((err: unknown) => {
        console.error('[Billing] Receipt storage failed:', (err as Error).message);
      });

    if (ctx?.waitUntil) {
      ctx.waitUntil(billingPromise);
    }
  }

  return respond({});
}

/**
 * Handle payment.failed — log and send dunning email.
 */
async function handlePaymentFailed(
  event: Record<string, unknown>,
): Promise<Response> {
  const payment = (event.payload as any)?.payment?.entity || {};
  const notes = payment.notes || {};
  const uid = asString(notes.uid);
  if (!uid) return respond({});

  const db = getTursoClient();
  const now = currentIso();
  const current = await readAccountEntitlements(db, uid);
  await writeAccountEntitlements(db, uid, {
    ...current, uid, status: "past_due", updatedAt: now,
  }, now);

  console.warn(`[Razorpay] Payment failed for uid=${uid}:`, payment.id);

  return respond({});
}

/**
 * Handle payment.refunded — credit tokens back to user.
 */
async function handlePaymentRefunded(
  event: Record<string, unknown>,
): Promise<Response> {
  const payment = (event.payload as any)?.payment?.entity || {};
  const notes = payment.notes || {};
  const uid = asString(notes.uid);
  const kind = asString(notes.billingKind);
  if (!uid) return respond({});

  const db = getTursoClient();
  const now = currentIso();
  const current = await readAccountEntitlements(db, uid);

  if (kind === "token-pack") {
    const packVf = asPositiveNumber(notes.packVf);
    if (packVf > 0) {
      const nextPaidVf = asPositiveNumber(current?.paidVfBalance) + packVf;
      await writeAccountEntitlements(db, uid, { ...current, uid, paidVfBalance: nextPaidVf, updatedAt: now }, now);
    }
  } else if (kind === "vc-token-pack") {
    const packVc = asPositiveNumber(notes.packVc);
    if (packVc > 0) {
      await atomicUpdateEntitlementsBalance(db, uid, {
        vcPaidBalance: packVc,
        vcSpendableBalance: packVc,
      });
    }
  }

  return respond({});
}

/**
 * Handle subscription.activated — new subscription started.
 */
async function handleSubscriptionActivated(
  event: Record<string, unknown>,
): Promise<Response> {
  const db = getTursoClient();
  const sub = (event.payload as any)?.subscription?.entity || {};
  const notes = sub.notes || {};
  const uid = asString(notes.uid);
  if (!uid) return respond({});

  const planKey = normalizePlanKey(asString(notes.planKey));
  const planRow = planKey === "free" ? null : BILLING_PLAN_ROWS.find((r) => r.key === planKey);
  const now = currentIso();
  const current = await readAccountEntitlements(db, uid);
  await writeAccountEntitlements(db, uid, {
    ...current,
    uid,
    plan: planRow?.name || "Free",
    status: "active",
    monthlyVfLimit: planKey === "free" ? 10_000 : planRow?.vfCredits || 10_000,
    subscriptionId: asString(sub.id) || asString(current?.subscriptionId),
    earlyAccess: getPlanConfig(planKey).earlyAccess || false,
    updatedAt: now,
  }, now);

  const pConf = getPlanConfig(planKey);
  await db.execute({
    sql: "UPDATE user_profiles SET plan = ?, tts_rpm = ?, monthly_text_limit = ?, updated_at = ? WHERE uid = ?",
    args: [pConf.name, pConf.ttsSuccessRpm, pConf.monthlyTextLimit, now, uid],
  });

  return respond({});
}

/**
 * Handle subscription.charged — recurring charge collected.
 * Updates entitlements and sends receipt.
 */
async function handleSubscriptionCharged(
  event: Record<string, unknown>,
  ctx: { waitUntil?: (p: Promise<unknown>) => void },
): Promise<Response> {
  const db = getTursoClient();
  const sub = (event.payload as any)?.subscription?.entity || {};
  const notes = sub.notes || {};
  const uid = asString(notes.uid);
  if (!uid) return respond({});

  const now = currentIso();
  const current = await readAccountEntitlements(db, uid);
  const planKey = normalizePlanKey(asString(notes.planKey));
  const planRow = planKey === "free" ? null : BILLING_PLAN_ROWS.find((r) => r.key === planKey);

  // Ensure status is active
  await writeAccountEntitlements(db, uid, {
    ...current,
    uid,
    status: "active",
    plan: planRow?.name || asString(current?.plan) || "Free",
    updatedAt: now,
  }, now);

  // Send receipt email
  const profile = await db.execute({
    sql: "SELECT email, display_name FROM user_profiles WHERE uid = ? LIMIT 1",
    args: [uid],
  });
  const row = profile.rows[0] as { email?: string; display_name?: string } | undefined;
  const userEmail = asString(row?.email || "");
  if (userEmail && ctx?.waitUntil) {
    ctx.waitUntil(
      (async () => {
        const amountPaid = asPositiveNumber(sub.count || 0) > 0
          ? (planRow?.recurringInr || 0)
          : 0;
        const { subject, html } = renderReceiptEmail({
          receiptId: asString(sub.id || ""),
          uid, userEmail, userName: asString(row?.display_name || "Valued Customer"),
          planName: planRow?.name || "Subscription",
          amount: amountPaid, currency: "INR",
          amountFormatted: `₹${amountPaid.toFixed(2)}`,
          paymentMethod: "razorpay",
          paymentGateway: "Razorpay", status: "paid",
          createdAt: now,
          createdAtFormatted: new Date().toLocaleDateString("en-IN", {
            year: "numeric", month: "long", day: "numeric",
          }),
          items: [{ description: `${planRow?.name || "Subscription"} - Recurring Charge`, amount: amountPaid }],
          receiptUrl: "/app/account?tab=billing",
        });
        await sendEmail({ to: userEmail, subject, html, category: "billing:receipt", uid });
      })(),
    );
  }

  return respond({});
}

/**
 * Handle subscription.cancelled — subscription cancelled.
 */
async function handleSubscriptionCancelled(
  event: Record<string, unknown>,
): Promise<Response> {
  const db = getTursoClient();
  const sub = (event.payload as any)?.subscription?.entity || {};
  const notes = sub.notes || {};
  const uid = asString(notes.uid);
  if (!uid) return respond({});

  const now = currentIso();
  const current = await readAccountEntitlements(db, uid);

  // If the subscription has no remaining charges, downgrade to free
  const remainingCount = asPositiveInt(sub.remaining_count);
  const status = remainingCount === 0 ? "cancelled" : "active";

  await writeAccountEntitlements(db, uid, {
    ...current,
    uid,
    status,
    updatedAt: now,
  }, now);

  if (remainingCount === 0) {
    const pConf = getPlanConfig("free");
    await db.execute({
      sql: "UPDATE user_profiles SET plan = ?, tts_rpm = ?, monthly_text_limit = ?, updated_at = ? WHERE uid = ?",
      args: [pConf.name, pConf.ttsSuccessRpm, pConf.monthlyTextLimit, now, uid],
    });
  }

  return respond({});
}

/**
 * Handle subscription.completed — all billing cycles finished.
 */
async function handleSubscriptionCompleted(
  event: Record<string, unknown>,
): Promise<Response> {
  const db = getTursoClient();
  const sub = (event.payload as any)?.subscription?.entity || {};
  const notes = sub.notes || {};
  const uid = asString(notes.uid);
  if (!uid) return respond({});

  const now = currentIso();
  const current = await readAccountEntitlements(db, uid);
  await writeAccountEntitlements(db, uid, {
    ...current, uid, status: "completed", updatedAt: now,
  }, now);

  const pConf = getPlanConfig("free");
  await db.execute({
    sql: "UPDATE user_profiles SET plan = ?, tts_rpm = ?, monthly_text_limit = ?, updated_at = ? WHERE uid = ?",
    args: [pConf.name, pConf.ttsSuccessRpm, pConf.monthlyTextLimit, now, uid],
  });

  return respond({});
}

/**
 * Handle subscription.paused — billing paused by user or system.
 */
async function handleSubscriptionPaused(
  event: Record<string, unknown>,
): Promise<Response> {
  const db = getTursoClient();
  const sub = (event.payload as any)?.subscription?.entity || {};
  const notes = sub.notes || {};
  const uid = asString(notes.uid);
  if (!uid) return respond({});

  const now = currentIso();
  const current = await readAccountEntitlements(db, uid);
  await writeAccountEntitlements(db, uid, {
    ...current, uid, status: "paused", updatedAt: now,
  }, now);

  return respond({});
}

/**
 * Handle subscription.resumed — billing resumed.
 */
async function handleSubscriptionResumed(
  event: Record<string, unknown>,
): Promise<Response> {
  const db = getTursoClient();
  const sub = (event.payload as any)?.subscription?.entity || {};
  const notes = sub.notes || {};
  const uid = asString(notes.uid);
  if (!uid) return respond({});

  const now = currentIso();
  const current = await readAccountEntitlements(db, uid);
  await writeAccountEntitlements(db, uid, {
    ...current, uid, status: "active", updatedAt: now,
  }, now);

  return respond({});
}

/**
 * Handle subscription.updated — subscription attributes changed.
 */
async function handleSubscriptionUpdated(
  event: Record<string, unknown>,
): Promise<Response> {
  const db = getTursoClient();
  const sub = (event.payload as any)?.subscription?.entity || {};
  const notes = sub.notes || {};
  const uid = asString(notes.uid);
  if (!uid) return respond({});

  const now = currentIso();
  const current = await readAccountEntitlements(db, uid);
  await writeAccountEntitlements(db, uid, {
    ...current,
    uid,
    status: asString(sub.status) || asString(current?.status) || "active",
    subscriptionId: asString(sub.id) || asString(current?.subscriptionId),
    updatedAt: now,
  }, now);

  return respond({});
}

// ═══════════════════════════════════════════════════════════════════════════
// STRIPE WEBHOOK HANDLER — coexists with Razorpay during migration
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Handle an incoming Stripe webhook event.
 * Verifies the HMAC signature, deduplicates by event ID,
 * and processes the relevant event type.
 */
export async function handleStripeWebhook(
  request: Request,
  ctx: { waitUntil?: (p: Promise<unknown>) => void },
  env?: Record<string, string | undefined>,
): Promise<Response> {
  const rawBody = await request.clone().text();
  const signatureHeader = request.headers.get("stripe-signature") || "";
  const secret = stripeWebhookSecret(env);

  const e = resolveEnv(env);
  const isProd = e.ENVIRONMENT === "production" || e.NODE_ENV === "production";
  if (isProd && !secret) {
    console.error("[Webhook Error] STRIPE_WEBHOOK_SECRET is missing in production environment!");
    return respondError("Webhook secret configuration error.", 500);
  }

  if (secret) {
    if (!(await verifyStripeSignature(rawBody, signatureHeader, secret))) {
      return respondError("Invalid Stripe webhook signature.", 400);
    }
  } else {
    console.error("[Webhook Error] STRIPE_WEBHOOK_SECRET is not configured.");
    return respondError("Stripe webhook config required.", 503);
  }

  const event = safeJsonParse<{
    id?: string;
    type?: string;
    data?: { object?: Record<string, unknown> };
  }>(rawBody, {});
  const eventId = asString(event.id);
  const db = getTursoClient();

  // Deduplicate: skip if we've already processed this event ID
  if (eventId) {
    const existing = await db.execute({
      sql: "SELECT id FROM billing_webhook_events WHERE id = ? LIMIT 1",
      args: [eventId],
    });
    if (existing.rows.length === 0) {
      const now = currentIso();
      await writeBillingRecord(
        db,
        "billing_webhook_events",
        "id",
        eventId,
        { id: eventId, type: asString(event.type), createdAt: now },
        now,
      );
    }
  }

  const object = event.data?.object || {};

  // ── checkout.session.completed ─────────────────────────────────
  if (event.type === "checkout.session.completed") {
    return handleCheckoutSessionCompleted(object, eventId, event, ctx, env);
  }

  // ── customer.subscription.updated / deleted ─────────────────────
  if (
    event.type === "customer.subscription.updated" ||
    event.type === "customer.subscription.deleted"
  ) {
    return handleSubscriptionChanged(object, event, env);
  }

  // ── charge.refunded / charge.dispute.created ────────────────────
  if (event.type === "charge.refunded" || event.type === "charge.dispute.created") {
    return handleChargeDispute(object, env);
  }

  return respond({ ok: true });
}

async function handleCheckoutSessionCompleted(
  object: Record<string, unknown>,
  _eventId: string | undefined,
  event: { id?: string; type?: string },
  ctx: { waitUntil?: (p: Promise<unknown>) => void } | undefined,
  env?: Record<string, string | undefined>,
): Promise<Response> {
  const metadata =
    object.metadata && typeof object.metadata === "object"
      ? (object.metadata as Record<string, unknown>)
      : {};
  const uid = asString(metadata.uid || object.client_reference_id);
  const kind = asString(metadata.billingKind);

  if (!uid) return respond({ ok: true });
  const db = getTursoClient();

  if (kind === "subscription") {
    const subscriptionId = asString(object.subscription);
    const customerId = asString(object.customer);
    if (subscriptionId && customerId) {
      const subscription = await stripeReq<Record<string, unknown>>(
        "GET",
        `/subscriptions/${encodeURIComponent(subscriptionId)}`,
      );
      const planKey = normalizePlanKey(
        asString(metadata.planKey) ||
          (subscription.metadata && typeof subscription.metadata === "object"
            ? asString((subscription.metadata as Record<string, unknown>).planKey)
            : "free"),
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
        now,
      );

      const pConf = getPlanConfig(planKey);
      await db.execute({
        sql: "UPDATE user_profiles SET plan = ?, tts_rpm = ?, monthly_text_limit = ?, updated_at = ? WHERE uid = ?",
        args: [pConf.name, pConf.ttsSuccessRpm, pConf.monthlyTextLimit, now, uid],
      });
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
      now,
    );
    const packKey = asString(metadata.packKey);
    if (BILLING_INTRODUCTORY_OFFERS.some((r) => r.key === packKey)) {
      await db.execute({
        sql: "UPDATE user_profiles SET intro_offer_claimed = 1, updated_at = ? WHERE uid = ?",
        args: [now, uid],
      });
    }
  } else if (kind === "vc-token-pack") {
    const credited = asPositiveNumber(metadata.packVc);
    await atomicUpdateEntitlementsBalance(db, uid, {
      vcPaidBalance: credited,
      vcSpendableBalance: credited,
    });
  }

  // Store billing receipt in R2 for compliance/audit
  const sessionId = asString(object.id);
  if (sessionId) {
    storeBillingReceipt(
      env || {},
      uid,
      sessionId,
      {
        eventId: asString(event.id),
        type: event.type,
        kind,
        billingKind: kind,
        sessionId,
        uid,
        amountTotal: object.amount_total,
        currency: object.currency,
        customer: object.customer,
        customerEmail: object.customer_email || (object.customer_details as Record<string, unknown> | undefined)?.email,
        metadata,
        createdAt: currentIso(),
      },
    ).catch((err: unknown) => {
      console.error('[Billing] Failed to store receipt in R2:', (err as Error).message);
    });
  }

  return respond({ ok: true });
}

async function handleSubscriptionChanged(
  object: Record<string, unknown>,
  event: { type?: string },
  _env?: Record<string, string | undefined>,
): Promise<Response> {
  const metadata =
    object.metadata && typeof object.metadata === "object"
      ? (object.metadata as Record<string, unknown>)
      : {};
  const uid = asString(metadata.uid);
  if (!uid) return respond({ ok: true });

  const db = getTursoClient();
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
    now,
  );

  const pConf = getPlanConfig(
    event.type === "customer.subscription.deleted" ? "free" : planKey,
  );
  await db.execute({
    sql: "UPDATE user_profiles SET plan = ?, tts_rpm = ?, monthly_text_limit = ?, updated_at = ? WHERE uid = ?",
    args: [pConf.name, pConf.ttsSuccessRpm, pConf.monthlyTextLimit, now, uid],
  });

  return respond({ ok: true });
}

async function handleChargeDispute(
  object: Record<string, unknown>,
  _env?: Record<string, string | undefined>,
): Promise<Response> {
  const metadata =
    object.metadata && typeof object.metadata === "object"
      ? (object.metadata as Record<string, unknown>)
      : {};
  const uid = asString(metadata.uid);
  const kind = asString(metadata.billingKind);
  if (!uid) return respond({ ok: true });

  const db = getTursoClient();
  const now = currentIso();
  const current = await readAccountEntitlements(db, uid);

  if (kind === "token-pack") {
    const refundedVf = asPositiveNumber(metadata.packVf);
    const nextPaidVf = Math.max(0, asPositiveNumber(current?.paidVfBalance) - refundedVf);
    await writeAccountEntitlements(
      db,
      uid,
      { ...current, uid, paidVfBalance: nextPaidVf, updatedAt: now },
      now,
    );
  } else if (kind === "vc-token-pack") {
    const refundedVc = asPositiveNumber(metadata.packVc);
    const nextVcPaid = Math.max(0, asPositiveNumber(current?.vcPaidBalance) - refundedVc);
    const nextVcSpendable = Math.max(0, asPositiveNumber(current?.vcSpendableBalance) - refundedVc);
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
      now,
    );
  }

  return respond({ ok: true });
}
