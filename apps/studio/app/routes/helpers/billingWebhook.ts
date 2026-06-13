/**
 * Billing Webhook Handler — Stripe webhook event processing.
 * Extracted from api.v2.billing.ts for better maintainability.
 */

import { eq } from "drizzle-orm";
import { safeJsonParse } from "../../../src/shared/utils/safeJson";
import { db } from "../../../src/server/db/drizzleClient";
import { storeBillingReceipt } from "../../../src/server/services/r2-lifecycle";
import { userProfiles } from "../../../src/server/db/schema";
import { getPlanConfig } from "../../../../../shared/plans";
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
  billingWebhookEvents,
} from "./billingHelpers";

/**
 * Handle an incoming Stripe webhook event.
 * Verifies the HMAC signature, deduplicates by event ID,
 * and processes the relevant event type.
 */
export async function handleStripeWebhook(
  request: Request,
  ctx: any,
): Promise<Response> {
  const rawBody = await request.clone().text();
  const signatureHeader = request.headers.get("stripe-signature") || "";
  const secret = stripeWebhookSecret();

  const isProd =
    process.env.NODE_ENV === "production" || process.env.ENVIRONMENT === "production";
  if (isProd && !secret) {
    console.error("[Webhook Error] STRIPE_WEBHOOK_SECRET is missing in production environment!");
    return Response.json({ error: "Webhook secret configuration error." }, { status: 500 });
  }

  if (secret) {
    if (!(await verifyStripeSignature(rawBody, signatureHeader, secret))) {
      return Response.json({ error: "Invalid Stripe webhook signature." }, { status: 400 });
    }
  } else {
    console.error("[Webhook Error] STRIPE_WEBHOOK_SECRET is not configured.");
    return Response.json({ error: "Stripe webhook config required." }, { status: 503 });
  }

  const event = safeJsonParse<{
    id?: string;
    type?: string;
    data?: { object?: Record<string, unknown> };
  }>(rawBody, {});
  const eventId = asString(event.id);

  // Deduplicate: skip if we've already processed this event ID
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

  // ── checkout.session.completed ─────────────────────────────────
  if (event.type === "checkout.session.completed") {
    return handleCheckoutSessionCompleted(object, eventId, event, ctx);
  }

  // ── customer.subscription.updated / deleted ─────────────────────
  if (
    event.type === "customer.subscription.updated" ||
    event.type === "customer.subscription.deleted"
  ) {
    return handleSubscriptionChanged(object, event);
  }

  // ── charge.refunded / charge.dispute.created ────────────────────
  if (event.type === "charge.refunded" || event.type === "charge.dispute.created") {
    return handleChargeDispute(object);
  }

  return Response.json({ ok: true });
}

async function handleCheckoutSessionCompleted(
  object: Record<string, unknown>,
  eventId: string | undefined,
  event: { id?: string; type?: string },
  ctx: { waitUntil: (promise: Promise<unknown>) => void } | undefined,
): Promise<Response> {
  const metadata =
    object.metadata && typeof object.metadata === "object"
      ? (object.metadata as Record<string, unknown>)
      : {};
  const uid = asString(metadata.uid || object.client_reference_id);
  const kind = asString(metadata.billingKind);

  if (!uid) return Response.json({ ok: true });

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
          updatedAt: currentIso(),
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
      await db.update(userProfiles).set({ introOfferClaimed: 1, updatedAt: currentIso() }).where(eq(userProfiles.uid, uid)).run();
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
      {},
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
      }
    ).catch((err: unknown) => {
      console.error('[Billing] Failed to store receipt in R2:', (err as Error).message);
    });
  }

  return Response.json({ ok: true });
}

async function handleSubscriptionChanged(
  object: Record<string, unknown>,
  event: { type?: string },
): Promise<Response> {
  const metadata =
    object.metadata && typeof object.metadata === "object"
      ? (object.metadata as Record<string, unknown>)
      : {};
  const uid = asString(metadata.uid);
  if (!uid) return Response.json({ ok: true });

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
      updatedAt: currentIso(),
    })
    .where(eq(userProfiles.uid, uid))
    .run();

  return Response.json({ ok: true });
}

async function handleChargeDispute(
  object: Record<string, unknown>,
): Promise<Response> {
  const metadata =
    object.metadata && typeof object.metadata === "object"
      ? (object.metadata as Record<string, unknown>)
      : {};
  const uid = asString(metadata.uid);
  const kind = asString(metadata.billingKind);
  if (!uid) return Response.json({ ok: true });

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
  }

  return Response.json({ ok: true });
}
