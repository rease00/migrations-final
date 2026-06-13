/** Billing API Routes. Webhook -> ./helpers/billingWebhook.ts. Helpers -> ./helpers/billingHelpers.ts. */
import { type ActionFunctionArgs } from "react-router";
import { eq, and, sql } from "drizzle-orm";
import { safeJsonParse } from "../../src/shared/utils/safeJson";
import { apiHandler } from "../../src/server/middleware/apiWrapper";
import { db } from "../../src/server/db/drizzleClient";
import { userProfiles } from "../../src/server/db/schema";
import { getPlanConfig, BILLING_TOKEN_PACK_ROWS, BILLING_VC_PACK_ROWS } from "../../../shared/plans";
import {
  asString, asUpper, asPositiveNumber, asPositiveInt, currentIso, toIso, stripeReq,
  readAccountEntitlements, writeAccountEntitlements, writeBillingRecord,
  atomicUpdateEntitlementsBalance, ensureStripeCustomer,
  summarizeSubscription, summarizePaymentMethod, normalizePlanKey,
  applyPercentDiscount, normalizeOpToken, BILLING_PROVIDER_STRIPE,
  BILLING_PLAN_ROWS, BILLING_INTRODUCTORY_OFFERS, accountEntitlements,
  billingCoupons, billingCouponRedemptions, IS_DEV_MOCK, readUserProfile,
} from "./helpers/billingHelpers";
import { handleStripeWebhook } from "./helpers/billingWebhook";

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
        allowedEngines: ["VECTOR", "PRIME", "PRIME_V2"],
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

    // 1. Webhook - Bypass Auth (handled by billingWebhook.ts)
  if (normalizedPath.endsWith("/v2/billing/webhook")) {
    const handler = apiHandler(async (request, _user, _params, ctx) => {
      return handleStripeWebhook(request, ctx);
    }, { bypassAuth: true });
    return handler(args);
  }

  // 2. All other endpoints - Require Authentication// 2. All other endpoints - Require Authentication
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
            ? (safeJsonParse(couponRow.payloadJson, {}) as Record<string, unknown>)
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
          await db.update(userProfiles).set({ introOfferClaimed: 1, updatedAt: new Date().toISOString() }).where(eq(userProfiles.uid, user.uid)).run();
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

