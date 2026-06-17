/**
 * Billing Webhook Handler — Stripe webhook event processing.
 * Extracted from api.v2.billing.ts for better maintainability.
 *
 * TODO: Migrate to Drizzle ORM query syntax.
 * Schema defined in shared/schema.ts
 */

import { safeJsonParse } from "../../../src/shared/utils/safeJson";
import { getTursoClient } from '@/shared/db/client';
import { queryRow, execute } from '@/shared/db/queries';
import { respond, respondError } from "../../../src/server/middleware/response";
import { storeBillingReceipt } from "../../../src/server/services/r2-lifecycle";
import { getPlanConfig } from "@/shared/plans";
import { sendEmail } from "../../../src/server/email/service";
import { renderReceiptEmail, renderPaymentConfirmationEmail } from "../../../src/server/email/templates";
import {
  asString,
  asPositiveNumber,
  asPositiveInt,
  currentIso,
  stripeReq,
  stripeWebhookSecret,
  verifyStripeSignature,
  readAccountEntitlements,
  writeAccountEntitlements,
  writeBillingRecord,
  atomicUpdateEntitlementsBalance,
  normalizePlanKey,
  BILLING_PLAN_ROWS,
  BILLING_INTRODUCTORY_OFFERS,
} from "./billingHelpers";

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

  const isProd =
    (env || {}).ENVIRONMENT === "production";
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
  const eventType = asString(event.type);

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
    // If no row was inserted, this event was already processed
    if (result.changes === 0) {
      return respond({ deduplicated: true });
    }
  }

  const object = event.data?.object || {};

  try {
    switch (eventType) {
      case "checkout.session.completed":
        return await handleCheckoutSessionCompleted(object, eventId, event, ctx);

      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        return await handleSubscriptionChanged(object, event);

      case "charge.refunded":
        // Refund → credit wallet (add tokens back)
        return await handleChargeRefunded(object);

      case "charge.dispute.created":
        // Dispute → debit wallet (remove disputed tokens)
        return await handleChargeDispute(object);

      case "invoice.payment_failed":
        return await handleInvoicePaymentFailed(object, ctx);

      case "invoice.payment_succeeded":
        return await handleInvoicePaymentSucceeded(object, ctx);

      default:
        return respond({});
    }
  } catch (err) {
    console.error(`[Webhook] Error processing ${eventType}:`, err);
    // SECURITY: Never expose internal error details — return sanitized generic message
    return respond({});
  }
}

async function handleCheckoutSessionCompleted(
  object: Record<string, unknown>,
  eventId: string | undefined,
  event: { id?: string; type?: string },
  ctx: { waitUntil: (promise: Promise<unknown>) => void } | undefined,
): Promise<Response> {
  const db = getTursoClient();
  const metadata =
    object.metadata && typeof object.metadata === "object"
      ? (object.metadata as Record<string, unknown>)
      : {};
  const uid = asString(metadata.uid || object.client_reference_id);
  const kind = asString(metadata.billingKind);

  if (!uid) return respond({});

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
      await db.execute({
        sql: 'UPDATE user_profiles SET plan = ?, tts_rpm = ?, monthly_text_limit = ?, updated_at = ? WHERE uid = ?',
        args: [pConf.name, pConf.ttsSuccessRpm, pConf.monthlyTextLimit, currentIso(), uid]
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
      now
    );
    const packKey = asString(metadata.packKey);
    const isIntro = BILLING_INTRODUCTORY_OFFERS.some((r) => r.key === packKey);
    if (isIntro) {
      await db.execute({
        sql: 'UPDATE user_profiles SET intro_offer_claimed = 1, updated_at = ? WHERE uid = ?',
        args: [currentIso(), uid]
      });
    }
  } else if (kind === "vc-token-pack") {
    const credited = asPositiveNumber(metadata.packVc);
    await atomicUpdateEntitlementsBalance(db, uid, {
      vcPaidBalance: credited,
      vcSpendableBalance: credited,
    });
  }

  // Auto-verify KYC on successful payment
  if (uid) {
    try {
      await db.execute({
        sql: "UPDATE user_profiles SET kyc_status = 'verified', updated_at = ? WHERE uid = ? AND kyc_status = 'none'",
        args: [currentIso(), uid],
      });
    } catch (e) {
      console.error('[KYC] Failed to auto-verify:', e);
    }
  }

  // Store billing receipt in R2 for compliance/audit
  const sessionId = asString(object.id);
  if (sessionId) {
    const receipt = {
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
    };

    const emailChain = (): Promise<void> => {
      // Get user email from receipt data or fetch from DB
      const userEmail = asString(receipt.customerEmail) || '';
      if (!userEmail) return Promise.resolve();

      const amountTotal = asPositiveNumber(receipt.amountTotal);
      const amountFormatted = `${String(receipt.currency || '').toUpperCase()} ${(amountTotal / 100).toFixed(2)}`;
      const customerName = asString(
        (object.customer_details as Record<string, unknown> | undefined)?.name
          || (object.customer_details as Record<string, unknown> | undefined)?.email
          || 'Valued Customer'
      );

      // ── 1. Send payment confirmation (quick thank-you email) ──
      const planName = kind === 'subscription'
        ? asString(metadata.planName || metadata.planKey || 'Subscription')
        : kind === 'token-pack'
        ? asString(metadata.packKey || 'Token Pack')
        : kind === 'vc-token-pack'
        ? asString(metadata.packKey || 'VC Token Pack')
        : 'Purchase';
      const { subject: confirmSubject, html: confirmHtml } = renderPaymentConfirmationEmail({
        transactionId: sessionId,
        uid,
        userEmail,
        userName: customerName,
        amount: amountTotal / 100,
        currency: String(receipt.currency || 'INR').toUpperCase(),
        amountFormatted,
        paymentMethod: asString((object.payment_method_details as Record<string, unknown> | undefined)?.type || 'card'),
        paymentGateway: 'Stripe',
        status: 'completed',
        createdAt: String(receipt.createdAt),
        createdAtFormatted: new Date().toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
        description: planName,
        receiptUrl: `/app/account?tab=billing`,
      });
      sendEmail({
        to: userEmail,
        subject: confirmSubject,
        html: confirmHtml,
        category: 'billing:payment_confirmation',
        uid,
      });

      // ── 2. Send detailed receipt as BCC/separate email ──
      const { subject: receiptSubject, html: receiptHtml } = renderReceiptEmail({
        receiptId: sessionId,
        uid,
        userEmail,
        userName: customerName,
        planName,
        amount: amountTotal / 100,
        currency: String(receipt.currency || 'INR').toUpperCase(),
        amountFormatted,
        paymentMethod: asString((object.payment_method_details as Record<string, unknown> | undefined)?.type || 'card'),
        paymentGateway: 'Stripe',
        status: 'completed',
        createdAt: String(receipt.createdAt),
        createdAtFormatted: new Date().toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
        items: [{ description: planName, amount: amountTotal / 100 }],
        receiptUrl: `/app/account?tab=billing`,
      });
      sendEmail({
        to: userEmail,
        subject: receiptSubject,
        html: receiptHtml,
        category: 'billing:receipt',
        uid,
      });
      return Promise.resolve();
    };

    const billingPromise = storeBillingReceipt({}, uid, sessionId, receipt)
      .then(() => emailChain())
      .catch((err: unknown) => {
        console.error('[Billing] Failed to store receipt in R2:', (err as Error).message);
      });

    if (ctx?.waitUntil) {
      ctx.waitUntil(billingPromise);
    }
  }

  return respond({});
}

async function handleSubscriptionChanged(
  object: Record<string, unknown>,
  event: { type?: string },
): Promise<Response> {
  const db = getTursoClient();
  const metadata =
    object.metadata && typeof object.metadata === "object"
      ? (object.metadata as Record<string, unknown>)
      : {};
  const uid = asString(metadata.uid);
  if (!uid) return respond({});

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
  await db.execute({
    sql: 'UPDATE user_profiles SET plan = ?, tts_rpm = ?, monthly_text_limit = ?, updated_at = ? WHERE uid = ?',
    args: [pConf.name, pConf.ttsSuccessRpm, pConf.monthlyTextLimit, currentIso(), uid]
  });

  return respond({});
}

/**
 * Handle charge.refunded — CREDIT the user's wallet (add tokens back).
 * For token-packs and VC-packs, the original VF/VC balance is restored.
 * For subscriptions, proportional VF is credited based on refund amount.
 */
async function handleChargeRefunded(
  object: Record<string, unknown>,
): Promise<Response> {
  const db = getTursoClient();
  const chargeId = asString(object.id);
  if (!chargeId) return respond({});

  // Resolve metadata via payment intent
  const paymentIntentId = asString(object.payment_intent);
  if (!paymentIntentId) return respond({});

  const paymentIntent = await stripeReq<Record<string, unknown>>(
    "GET",
    `/payment_intents/${encodeURIComponent(paymentIntentId)}`,
  ).catch(() => ({}));

  const metadata =
    paymentIntent.metadata && typeof paymentIntent.metadata === "object"
      ? (paymentIntent.metadata as Record<string, unknown>)
      : {};
  const uid = asString(metadata.uid);
  const kind = asString(metadata.billingKind);
  if (!uid) return respond({});

  const now = currentIso();
  const current = await readAccountEntitlements(db, uid);
  const refundAmount = asPositiveNumber(object.amount_refunded);
  let creditedAmount = 0;

  if (kind === "token-pack") {
    // Restore the original VF tokens
    const packVf = asPositiveNumber(metadata.packVf);
    creditedAmount = packVf;
    const nextPaidVf = asPositiveNumber(current?.paidVfBalance) + packVf;
    await writeAccountEntitlements(db, uid, { ...current, uid, paidVfBalance: nextPaidVf, updatedAt: now }, now);
  } else if (kind === "vc-token-pack") {
    // Restore the original VC tokens
    const packVc = asPositiveNumber(metadata.packVc);
    creditedAmount = packVc;
    const nextVcPaid = asPositiveNumber(current?.vcPaidBalance) + packVc;
    const nextVcSpendable = asPositiveNumber(current?.vcSpendableBalance) + packVc;
    await writeAccountEntitlements(db, uid, { ...current, uid, vcPaidBalance: nextVcPaid, vcSpendableBalance: nextVcSpendable, updatedAt: now }, now);
  } else {
    // Subscription or other refund — credit proportional VF (based on ~₹0.0043/VF = pro rate)
    if (refundAmount > 0) {
      creditedAmount = Math.round(refundAmount / 0.0043);
      const nextPaidVf = Math.max(0, asPositiveNumber(current?.paidVfBalance) + creditedAmount);
      await writeAccountEntitlements(db, uid, { ...current, uid, paidVfBalance: nextPaidVf, updatedAt: now }, now);
    }
  }

  // Log the refund → wallet credit
  if (creditedAmount > 0) {
    await writeBillingRecord(db, "billing_wallet_transactions", "transaction_id", `refund_${chargeId}_${uid}`, {
      uid,
      kind: "credit",
      bucket: kind === "vc-token-pack" ? "vcPaid" : "paidVF",
      amount: creditedAmount,
      reason: "refund",
      metadata: { chargeId, refundAmount, kind, paymentIntentId },
      createdAt: now,
    });
  }

  return respond({});
}

/**
 * Handle charge.dispute.created — REVOKE the disputed tokens from wallet.
 * This is a chargeback scenario, so we remove the tokens.
 */
async function handleChargeDispute(
  object: Record<string, unknown>,
): Promise<Response> {
  const db = getTursoClient();
  const paymentIntentId = asString(object.payment_intent);
  if (!paymentIntentId) return respond({});

  const paymentIntent = await stripeReq<Record<string, unknown>>(
    "GET",
    `/payment_intents/${encodeURIComponent(paymentIntentId)}`,
  ).catch(() => ({}));

  const metadata =
    paymentIntent.metadata && typeof paymentIntent.metadata === "object"
      ? (paymentIntent.metadata as Record<string, unknown>)
      : {};
  const uid = asString(metadata.uid);
  const kind = asString(metadata.billingKind);

  if (!uid) {
    // Try invoice → subscription fallback
    const invoiceId = asString(object.invoice);
    if (invoiceId) {
      const invoice = await stripeReq<Record<string, unknown>>(
        "GET", `/invoices/${encodeURIComponent(invoiceId)}`,
      ).catch(() => ({}));
      const subId = asString(invoice.subscription);
      if (subId) {
        const subscription = await stripeReq<Record<string, unknown>>(
          "GET", `/subscriptions/${encodeURIComponent(subId)}`,
        ).catch(() => ({}));
        const subMeta = subscription.metadata && typeof subscription.metadata === "object"
          ? (subscription.metadata as Record<string, unknown>)
          : {};
        const resolvedUid = asString(subMeta.uid);
        if (resolvedUid) {
          // Resolved via subscription metadata
          await db.execute({
            sql: "UPDATE account_entitlements SET payload_json = json_set(COALESCE(payload_json, '{}'), '$.disputed', json('true')), updated_at = ? WHERE uid = ?",
            args: [currentIso(), resolvedUid],
          });
        }
      }
    }
    return respond({});
  }

  const now = currentIso();
  const current = await readAccountEntitlements(db, uid);

  // Mark account as disputed
  await writeAccountEntitlements(db, uid, { ...current, uid, disputed: true, updatedAt: now }, now);

  // Debit tokens related to the disputed charge
  if (kind === "token-pack") {
    const disputedVf = asPositiveNumber(metadata.packVf);
    const nextPaidVf = Math.max(0, asPositiveNumber(current?.paidVfBalance) - disputedVf);
    await writeAccountEntitlements(db, uid, { ...current, uid, paidVfBalance: nextPaidVf, updatedAt: now }, now);
  } else if (kind === "vc-token-pack") {
    const disputedVc = asPositiveNumber(metadata.packVc);
    const nextVcPaid = Math.max(0, asPositiveNumber(current?.vcPaidBalance) - disputedVc);
    const nextVcSpendable = Math.max(0, asPositiveNumber(current?.vcSpendableBalance) - disputedVc);
    await writeAccountEntitlements(db, uid, { ...current, uid, vcPaidBalance: nextVcPaid, vcSpendableBalance: nextVcSpendable, updatedAt: now }, now);
  }

  return respond({});
}

/**
 * Handle invoice.payment_failed — send dunning email to user.
 * Marks the subscription as past_due in entitlements.
 */
async function handleInvoicePaymentFailed(
  object: Record<string, unknown>,
  ctx: { waitUntil?: (p: Promise<unknown>) => void },
): Promise<Response> {
  const db = getTursoClient();
  const subscriptionId = asString(object.subscription);
  if (!subscriptionId) return respond({});

  const subscription = await stripeReq<Record<string, unknown>>(
    "GET", `/subscriptions/${encodeURIComponent(subscriptionId)}`,
  ).catch(() => ({}));
  const metadata = subscription.metadata && typeof subscription.metadata === "object"
    ? (subscription.metadata as Record<string, unknown>)
    : {};
  const uid = asString(metadata.uid);
  if (!uid) return respond({});

  // Mark as past_due
  const now = currentIso();
  const current = await readAccountEntitlements(db, uid);
  await writeAccountEntitlements(db, uid, { ...current, uid, status: "past_due", updatedAt: now }, now);

  // Send dunning email (fire-and-forget)
  const profile = await db.execute({
    sql: "SELECT email, display_name FROM user_profiles WHERE uid = ? LIMIT 1",
    args: [uid],
  });
  const row = profile.rows[0] as { email?: string; display_name?: string } | undefined;
  const userEmail = asString(row?.email || "");
  const userName = asString(row?.display_name || "Valued Customer");

  if (userEmail && ctx?.waitUntil) {
    ctx.waitUntil(
      (async () => {
        const html = `
          <h2>Payment Failed — Action Required</h2>
          <p>Hi ${userName},</p>
          <p>Your recent payment for V-Flow AI subscription could not be processed.</p>
          <p><strong>Amount Due:</strong> ₹${(asPositiveNumber(object.amount_due) / 100).toFixed(2)}</p>
          <p><strong>Attempt Count:</strong> ${asPositiveInt(object.attempt_count)}</p>
          <p>Please update your payment method to continue using V-Flow AI without interruption.</p>
          <p><a href="/app/account?tab=billing" style="display:inline-block;padding:12px 24px;background:#6366f1;color:#fff;text-decoration:none;border-radius:8px;">Update Payment Method</a></p>
        `;
        await sendEmail({
          to: userEmail,
          subject: "Payment Failed — Update Your Payment Method",
          html,
          category: "billing:payment_failed",
          uid,
        });
      })(),
    );
  }

  return respond({});
}

/**
 * Handle invoice.payment_succeeded — send receipt/invoice email.
 */
async function handleInvoicePaymentSucceeded(
  object: Record<string, unknown>,
  ctx: { waitUntil?: (p: Promise<unknown>) => void },
): Promise<Response> {
  const subscriptionId = asString(object.subscription);
  if (!subscriptionId) return respond({});

  const subscription = await stripeReq<Record<string, unknown>>(
    "GET", `/subscriptions/${encodeURIComponent(subscriptionId)}`,
  ).catch(() => ({}));
  const metadata = subscription.metadata && typeof subscription.metadata === "object"
    ? (subscription.metadata as Record<string, unknown>)
    : {};
  const uid = asString(metadata.uid);
  if (!uid) return respond({});

  const invoiceId = asString(object.id);
  const amountPaid = asPositiveNumber(object.amount_paid);
  const userEmail = asString(object.customer_email || object.customer_name);

  if (userEmail && ctx?.waitUntil && amountPaid > 0) {
    ctx.waitUntil(
      (async () => {
        const currency = asString(object.currency || "INR").toUpperCase();
        const amountFormatted = `${currency} ${(amountPaid / 100).toFixed(2)}`;
        const { subject, html } = renderReceiptEmail({
          receiptId: invoiceId,
          uid,
          userEmail,
          userName: "Valued Customer",
          planName: asString(metadata.planKey || "Subscription"),
          amount: amountPaid / 100,
          currency,
          amountFormatted,
          paymentMethod: "card",
          paymentGateway: "Stripe",
          status: "paid",
          createdAt: String(currentIso()),
          createdAtFormatted: new Date().toLocaleDateString("en-IN", {
            year: "numeric", month: "long", day: "numeric",
          }),
          items: [{ description: `${asString(metadata.planKey || "Subscription")} - ${asString(object.number || invoiceId)}`, amount: amountPaid / 100 }],
          receiptUrl: asString(object.hosted_invoice_url) || "/app/account?tab=billing",
        });
        await sendEmail({ to: userEmail, subject, html, category: "billing:receipt", uid });
      })(),
    );
  }

  return respond({});
}
