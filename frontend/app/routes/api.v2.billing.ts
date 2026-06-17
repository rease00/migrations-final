/**
 * Billing API Routes (REST API only — webhooks moved to dedicated handler)
 *
 * ═══════════════════════════════════════════════════════════════════════
 * ACTIVE PAYMENT PROVIDER: Stripe (primary)
 *
 * Razorpay is "in development — NOT active". Razorpay endpoints are kept
 * for reference during migration and will be removed after Razorpay
 * integration is fully verified.
 *
 * Stripe webhooks are handled by the DEDICATED endpoint at:
 *   POST /api/webhook/stripe
 *
 * That file has its OWN loader/action that ONLY handles webhook events,
 * verifies Stripe signature, deduplicates by event ID, and returns 200
 * quickly before processing async.
 *
 * ═══════════════════════════════════════════════════════════════════════
 *
 * Webhook forwarding: ./helpers/billingWebhook.ts
 * Shared helpers:     ./helpers/billingHelpers.ts
 */
import { type ActionFunctionArgs } from "react-router";
import { safeJsonParse } from "../../src/shared/utils/safeJson";
import { apiHandler } from "../../src/server/middleware/apiWrapper";
import { respond, respondError } from "../../src/server/middleware/response";
import { getTursoClient } from "@/shared/db/client";
import {
  getPlanConfig,
  BILLING_TOKEN_PACK_ROWS,
  BILLING_VC_PACK_ROWS,
} from "@/shared/plans";
import {
  asString,
  asUpper,
  asPositiveInt,
  currentIso,
  toIso,
  stripeReq,
  readAccountEntitlements,
  writeAccountEntitlements,
  writeBillingRecord,
  atomicUpdateEntitlementsBalance,
  ensureStripeCustomer,
  summarizeSubscription,
  summarizePaymentMethod,
  normalizePlanKey,
  applyPercentDiscount,
  normalizeOpToken,
  BILLING_PROVIDER_STRIPE,
  BILLING_PLAN_ROWS,
  BILLING_INTRODUCTORY_OFFERS,
  IS_DEV_MOCK,
  readUserProfile,
} from "./helpers/billingHelpers";
import { isBillingCheckoutLocked } from "@/shared/billing/checkoutLock";
import { handleStripeWebhook } from "./helpers/billingWebhook";
import { z } from "zod";
import { calculateTotalWithFee } from "@/shared/billing/fees";
import {
  CheckoutSessionSchema,
  CouponRedeemSchema,
  PortalSessionSchema,
  TokenPackCheckoutSchema,
  VcTokenPackCheckoutSchema,
  WalletConvertSchema,
  parseJsonBody,
} from "../../src/server/validation/requestSchemas";

export const loader = apiHandler(async (request, user, _params, ctx) => {
  if (!user) {
    return respondError("Unauthorized", 401, undefined, ErrorCode.AUTH_ERROR);
  }
  const db = getTursoClient();

  const url = new URL(request.url);
  const normalizedPath = url.pathname.replace(/\/$/, "");

  if (normalizedPath.endsWith("/v2/billing/account-summary")) {
    const [profile, entitlements] = await Promise.all([
      readUserProfile(db, user.uid),
      readAccountEntitlements(db, user.uid),
    ]);
    const planKey = normalizePlanKey(entitlements.plan);
    const planMeta = getPlanConfig(planKey);
    const planRow =
      planKey === "free"
        ? null
        : BILLING_PLAN_ROWS.find((r) => r.key === planKey);
    const planName = planKey === "free" ? "Free" : planRow?.name || planKey;
    // Stripe is the active primary provider — STRIPE_SECRET_KEY presence gates readiness.
    const stripeReady = Boolean(
      (ctx.env as Record<string, unknown>).STRIPE_SECRET_KEY,
    );
    const customerId = asString(entitlements.stripeCustomerId);
    const subscriptionId = asString(entitlements.subscriptionId);

    let subscription: Record<string, unknown> | null = null;
    let invoices: Array<Record<string, unknown>> = [];
    let paymentMethod: Record<string, unknown> | null = null;

    // FIXNEW-20: Parallelize invoices + subscription calls (600-1200ms → ~300-500ms)
    if (stripeReady && (customerId || subscriptionId)) {
      const [invoiceResult, subResult] = await Promise.all([
        customerId
          ? stripeReq<{ data?: Array<Record<string, unknown>> }>(
              "GET",
              `/invoices?customer=${encodeURIComponent(customerId)}&limit=10`,
            )
          : Promise.resolve(null),
        subscriptionId
          ? stripeReq<Record<string, unknown>>(
              "GET",
              `/subscriptions/${encodeURIComponent(subscriptionId)}`,
            )
          : Promise.resolve(null),
      ]);
      invoices = invoiceResult?.data
        ? Array.isArray(invoiceResult.data)
          ? invoiceResult.data
          : []
        : [];
      subscription = subResult;
    }
    // Payment method depends on subscription result (needs default_payment_method)
    const defaultPaymentMethodId = asString(
      (subscription?.default_payment_method as string) || "",
    );
    if (stripeReady && defaultPaymentMethodId) {
      paymentMethod = await stripeReq<Record<string, unknown>>(
        "GET",
        `/payment_methods/${encodeURIComponent(defaultPaymentMethodId)}`,
      );
    }

    return respond({
      generatedAt: currentIso(),
      profile: {
        uid: user.uid,
        userId: asString(profile?.user_id || profile?.userId) || null,
        displayName:
          asString(profile?.display_name || profile?.displayName) || null,
        email: asString(profile?.email) || user.email || null,
        billingProfile: null,
        status: asString(profile?.status) || null,
        introOfferClaimed: asPositiveInt(
          profile?.introOfferClaimed ?? (profile as any)?.intro_offer_claimed,
          0,
        ),
        createdAt: asString(profile?.created_at || profile?.createdAt) || null,
        updatedAt: asString(profile?.updated_at || profile?.updatedAt) || null,
      },
      plan: {
        key: planKey,
        name: planName,
        status:
          asString(entitlements.status) ||
          (planKey === "free" ? "free_active" : "active"),
        monthlyVfLimit:
          planKey === "free" ? 10_000 : planRow?.vfCredits || 10_000,
        ttsSuccessRpm: planMeta.ttsSuccessRpm,
        maxCharsPerGeneration: planMeta.maxCharsPerGen,
        allowedEngines: planMeta.allowedEngines,
        earlyAccess: Boolean(entitlements.earlyAccess) || planMeta.earlyAccess,
        pricing: {
          firstCycleInr: planRow?.firstCycleInr || 0,
          recurringInr: planRow?.recurringInr || 0,
          discountPercent:
            planRow && planRow.firstCycleInr > 0 && planRow.key !== "launcher"
              ? Math.max(
                  0,
                  Math.round(
                    ((planRow.firstCycleInr - planRow.recurringInr) /
                      Math.max(planRow.firstCycleInr, 1)) *
                      100,
                  ),
                )
              : 0,
        },
        tokenPackDiscountPercent: asPositiveInt(
          entitlements.tokenPackDiscountPercent,
        ),
        vcTokenPackDiscountPercent: asPositiveInt(
          entitlements.vcTokenPackDiscountPercent,
        ),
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
      tokenPack: {
        discountPercent: asPositiveInt(entitlements.tokenPackDiscountPercent),
      },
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
            : null,
        ),
        periodStart: toIso(inv.period_start),
        periodEnd: toIso(inv.period_end),
        hostedInvoiceUrl: asString(inv.hosted_invoice_url) || null,
        invoicePdf: asString(inv.invoice_pdf) || null,
        billingReason: asString(inv.billing_reason) || null,
      })),
      warnings: stripeReady
        ? []
        : ["Stripe billing is not configured in this environment."],
    });
  }

  return respondError("Not Found", 404, undefined, ErrorCode.NOT_FOUND);
}, { rateLimitType: "api" });

export const action = async (args: ActionFunctionArgs) => {
  const url = new URL(args.request.url);
  const normalizedPath = url.pathname.replace(/\/$/, "");

  // 1. Webhooks — DEPRECATED ROUTES
  // ═════════════════════════════════════════════════════════════════════
  // Webhooks are now handled by dedicated endpoints for reliability.
  // These backward-compat routes will be removed after migration.
  //
  //   Stripe webhook:  POST /api/webhook/stripe    (api.webhook.stripe.ts)
  //   Razorpay webhook: POST /api/v2/billing/razorpay/webhook  (legacy)
  // ═════════════════════════════════════════════════════════════════════

  // 1a. Razorpay webhook (legacy — kept for Razorpay migration reference)
  if (normalizedPath.endsWith("/v2/billing/razorpay/webhook")) {
    const handler = apiHandler(
      async (request, _user, _params, ctx) => {
        const { handleRazorpayWebhook } = await import("./helpers/razorpayWebhook");
        return handleRazorpayWebhook(
          request,
          ctx,
          ctx.env as Record<string, string | undefined>,
        );
      },
      { bypassAuth: true, rateLimitType: "api" },
    );
    return handler(args);
  }

  // 1b. Stripe webhook (legacy — delegates to dedicated handler)
  //     ⚠️ Migrate Stripe Dashboard endpoint to POST /api/webhook/stripe
  if (normalizedPath.endsWith("/v2/billing/webhook")) {
    const handler = apiHandler(
      async (request, _user, _params, ctx) => {
        return handleStripeWebhook(
          request,
          ctx,
          ctx.env as Record<string, string | undefined>,
        );
      },
      { bypassAuth: true, rateLimitType: "api" },
    );
    return handler(args);
  }

  // 2. All other endpoints - Require Authentication
  const handler = apiHandler(async (request, user, _params, ctx) => {
    if (!user) {
      return respondError("Unauthorized", 401, undefined, ErrorCode.AUTH_ERROR);
    }
    const db = getTursoClient();

    // 🔒 Checkout lock — block all billing mutations when active
    if (isBillingCheckoutLocked(user.uid)) {
      return respondError("Billing checkout is temporarily paused.", 503, { errorCode: "CHECKOUT_LOCKED" }, ErrorCode.PAYMENT_REQUIRED);
    }

    // A. /checkout-session
    if (normalizedPath.endsWith("/v2/billing/checkout-session")) {
      const body = await parseJsonBody(request, CheckoutSessionSchema);
      const planKey = normalizePlanKey(body.planKey);
      if (planKey === "free") {
        return respondError("Unknown billing plan.", 400, undefined, ErrorCode.VALIDATION_ERROR);
      }
      const plan = BILLING_PLAN_ROWS.find((r) => r.key === planKey);
      if (!plan) {
        return respondError("Unknown billing plan.", 400, undefined, ErrorCode.VALIDATION_ERROR);
      }

      // Coupon stack overflow protection:
      // - Max 1 coupon per checkout (enforced by couponCode being a single string)
      // - Max 50% total discount (checked below)
      const requestedCouponCode = asString(body.couponCode);
      if (requestedCouponCode) {
        const couponResult = await db.execute({
          sql: "SELECT payload_json FROM billing_coupons WHERE code = ? LIMIT 1",
          args: [asUpper(requestedCouponCode)],
        });
        const couponRow = couponResult.rows[0] as { payload_json?: string } | undefined;
        if (couponRow?.payload_json) {
          const coupon = safeJsonParse(couponRow.payload_json, {}) as Record<string, unknown>;
          const couponDiscountPercent = asPositiveInt(coupon.discountPercent || coupon.discount_percent, 0);
          if (couponDiscountPercent >= 50) {
            return respondError("Coupon discount exceeds maximum allowed (50%).", 400, undefined, ErrorCode.VALIDATION_ERROR);
          }
        }
      }

      const customer = await ensureStripeCustomer(db, {
        uid: user.uid,
        email: user.email,
      });
      const session = await stripeReq<{ id: string; url: string }>(
        "POST",
        "/checkout/sessions",
        {
          idempotencyKey:
            asString(request.headers.get("idempotency-key")) || undefined,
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
              requestedCouponCode,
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
                    name: `V-Flow AI ${plan.name}`,
                    metadata: {
                      uid: user.uid,
                      planKey,
                      billingKind: "subscription",
                    },
                  },
                },
              },
            ],
          },
        },
      );

      return respond({
        provider: BILLING_PROVIDER_STRIPE,
        kind: "redirect",
        redirectUrl: asString(session.url),
        sessionId: asString(session.id),
      });
    }

    // B. /portal-session
    if (normalizedPath.endsWith("/v2/billing/portal-session")) {
      const body = await parseJsonBody(request, PortalSessionSchema);
      const customer = await ensureStripeCustomer(db, {
        uid: user.uid,
        email: user.email,
      });
      const portalConfig = String(
        (ctx.env as Record<string, unknown>)
          .STRIPE_BILLING_PORTAL_CONFIGURATION_ID || "",
      );
      const session = await stripeReq<{ url: string }>(
        "POST",
        "/billing_portal/sessions",
        {
          form: {
            customer,
            return_url: body.returnUrl,
            ...(portalConfig ? { configuration: portalConfig } : {}),
          },
        },
      );

      return respond({
        provider: BILLING_PROVIDER_STRIPE,
        url: asString(session.url),
      });
    }

    // C. /subscription/cancel
    if (normalizedPath.endsWith("/v2/billing/subscription/cancel")) {
      const entitlements = await readAccountEntitlements(db, user.uid);
      const subscriptionId = asString(entitlements.subscriptionId);
      if (!subscriptionId) {
        return respondError("No active subscription found.", 400, undefined, ErrorCode.NOT_FOUND);
      }

      const subscription = await stripeReq<Record<string, unknown>>(
        "POST",
        `/subscriptions/${encodeURIComponent(subscriptionId)}`,
        { form: { cancel_at_period_end: "true" } },
      );
      const planKey = normalizePlanKey(entitlements.plan);
      const planRow =
        planKey === "free"
          ? null
          : BILLING_PLAN_ROWS.find((r) => r.key === planKey);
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
          monthlyVfLimit:
            planKey === "free" ? 10_000 : planRow?.vfCredits || 10_000,
          stripeCustomerId: asString(entitlements.stripeCustomerId) || null,
          subscriptionId,
          earlyAccess: getPlanConfig(planKey).earlyAccess || false,
          updatedAt: now,
        },
        now,
      );

      return respond({
        provider: BILLING_PROVIDER_STRIPE,
        message: "Subscription cancel scheduled.",
      });
    }

    // D. /subscription/resume
    if (normalizedPath.endsWith("/v2/billing/subscription/resume")) {
      const entitlements = await readAccountEntitlements(db, user.uid);
      const subscriptionId = asString(entitlements.subscriptionId);
      if (!subscriptionId) {
        return respondError("No active subscription found.", 400, undefined, ErrorCode.NOT_FOUND);
      }

      const subscription = await stripeReq<Record<string, unknown>>(
        "POST",
        `/subscriptions/${encodeURIComponent(subscriptionId)}`,
        { form: { cancel_at_period_end: "false" } },
      );
      const planKey = normalizePlanKey(entitlements.plan);
      const planRow =
        planKey === "free"
          ? null
          : BILLING_PLAN_ROWS.find((r) => r.key === planKey);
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
          monthlyVfLimit:
            planKey === "free" ? 10_000 : planRow?.vfCredits || 10_000,
          stripeCustomerId: asString(entitlements.stripeCustomerId) || null,
          subscriptionId,
          earlyAccess: getPlanConfig(planKey).earlyAccess || false,
          updatedAt: now,
        },
        now,
      );

      return respond({
        provider: BILLING_PROVIDER_STRIPE,
        message: "Subscription resumed.",
      });
    }

    // E. /coupons/redeem
    if (normalizedPath.endsWith("/v2/billing/coupons/redeem")) {
      const body = await parseJsonBody(request, CouponRedeemSchema);
      const code = asUpper(body.code);

      const now = currentIso();
      let creditedVf = 0;
      let updatedEntitlements: Record<string, unknown> = {};

      try {
        await db.execute("BEGIN");
        const couponResult = await db.execute({
          sql: "SELECT payload_json FROM billing_coupons WHERE code = ? LIMIT 1",
          args: [code],
        });
        const couponRow = couponResult.rows[0] as { payload_json?: string } | undefined;
        const coupon = couponRow?.payload_json
          ? (safeJsonParse(couponRow.payload_json, {}) as Record<
              string,
              unknown
            >)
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
        const usageCount = asPositiveInt(
          coupon.usageCount || coupon.usage_count,
          0,
        );
        if (maxUses > 0 && usageCount >= maxUses) {
          throw new Error("Coupon usage limit reached.");
        }

        const redemptionId = `${code}::${user.uid}::wallet`;
        const existingResult = await db.execute({
          sql: "SELECT redemption_id FROM billing_coupon_redemptions WHERE redemption_id = ? LIMIT 1",
          args: [redemptionId],
        });
        if (existingResult.rows.length > 0) {
          throw new Error("ALREADY_REDEEMED");
        }

        // Update coupon usage count
        const updatedCoupon = {
          ...coupon,
          usageCount: usageCount + 1,
          usage_count: usageCount + 1,
          updatedAt: now,
        };
        await db.execute({
          sql: "UPDATE billing_coupons SET payload_json = ?, updated_at = ? WHERE code = ?",
          args: [JSON.stringify(updatedCoupon), now, code],
        });

        await atomicUpdateEntitlementsBalance(db, user.uid, {
          paidVfBalance: creditedVf,
        });
        await writeBillingRecord(
          db,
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
          now,
        );
        const transactionId = `coupon_wallet_${code}_${user.uid}`;
        await writeBillingRecord(
          db,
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
          now,
        );

        updatedEntitlements = await readAccountEntitlements(
          db,
          user.uid,
        );
        await db.execute("COMMIT");
      } catch (error: any) {
        await db.execute("ROLLBACK");
        if (error.message === "ALREADY_REDEEMED") {
          return respondError("Coupon already redeemed by this user.", 409, undefined, ErrorCode.CONFLICT);
        }
        if (error.message === "Coupon not found.") {
          return respondError(error.message, 404, undefined, ErrorCode.NOT_FOUND);
        }
        return respondError(error.message || "Redemption failed.", 400, undefined, ErrorCode.VALIDATION_ERROR);
      }

      return respond({
        creditedVf,
        entitlements: updatedEntitlements,
      });
    }

    // F. /wallet/vc/convert
    if (normalizedPath.endsWith("/v2/billing/wallet/vc/convert")) {
      const body = await parseJsonBody(request, WalletConvertSchema);
      const rate = Number(
        String((ctx.env as Record<string, unknown>).VF_VC_CONVERSION_RATE || 0),
      );
      if (rate <= 0) {
        return respondError("VC conversion config required.", 503);
      }

      const vfAmount = body.amount;

      let vcCredited = 0;
      let updatedEntitlements: Record<string, unknown> = {};

      try {
        await db.execute("BEGIN");
          vcCredited = vfAmount * rate;
          const now = currentIso();

          // Atomic update with check for sufficient balance
          const result = await db.execute({
            sql: `UPDATE account_entitlements SET
              payload_json = json_set(
                json_set(
                  json_set(
                    COALESCE(payload_json, '{}'),
                    '$.paidVfBalance',
                    json_extract(payload_json, '$.paidVfBalance') - ?
                  ),
                  '$.vcPaidBalance',
                  COALESCE(json_extract(payload_json, '$.vcPaidBalance'), 0) + ?
                ),
                '$.vcSpendableBalance',
                COALESCE(json_extract(payload_json, '$.vcSpendableBalance'), 0) + ?
              ),
              updated_at = ?
            WHERE uid = ?
              AND CAST(COALESCE(json_extract(payload_json, '$.paidVfBalance'), 0) AS REAL) >= ?`,
            args: [vfAmount, vcCredited, vcCredited, now, user.uid, vfAmount],
          });

          if (result.rowsAffected === 0) {
            throw new Error(
              "Insufficient paid VF balance or account not found.",
            );
          }

          const walletTransactionId = `vf_to_vc_${normalizeOpToken(user.uid)}_${Date.now()}`;
          await writeBillingRecord(
            db,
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
            now,
          );

          updatedEntitlements = await readAccountEntitlements(
            db,
            user.uid,
          );
        await db.execute("COMMIT");
      } catch (error: any) {
        await db.execute("ROLLBACK");
        return respondError(error.message || "Transaction failed.", 400);
      }

      return respond({
        vfDebited: vfAmount,
        vcCredited,
        entitlements: updatedEntitlements,
      });
    }

    // G. /token-pack/checkout-session
    if (normalizedPath.endsWith("/v2/billing/token-pack/checkout-session")) {
      const body = await parseJsonBody(request, TokenPackCheckoutSchema);
      let pack = BILLING_TOKEN_PACK_ROWS.find((r) => r.key === body.pack);
      let isIntro = false;
      if (!pack) {
        pack = BILLING_INTRODUCTORY_OFFERS.find(
          (r) => r.key === asString(body.pack),
        );
        if (pack) {
          isIntro = true;
          // Check if user already claimed intro offer
          const profileResult = await db.execute({
            sql: "SELECT intro_offer_claimed FROM user_profiles WHERE uid = ? LIMIT 1",
            args: [user.uid],
          });
          const profileRow = profileResult.rows[0] as { intro_offer_claimed?: number } | undefined;
          if (profileRow?.intro_offer_claimed === 1) {
            return respondError("Introductory offer already claimed.", 400);
          }
        }
      }
      if (!pack) {
        return respondError("Unknown token pack.", 400);
      }

      const entitlements = await readAccountEntitlements(db, user.uid);
      const discountPercent = asPositiveInt(
        entitlements.tokenPackDiscountPercent,
        0,
      );
      const finalAmountInr = applyPercentDiscount(
        pack.priceInr,
        discountPercent,
      );

      const customer = await ensureStripeCustomer(db, {
        uid: user.uid,
        email: user.email,
      });
      const session = await stripeReq<{ id: string; url: string }>(
        "POST",
        "/checkout/sessions",
        {
          idempotencyKey:
            asString(request.headers.get("idempotency-key")) || undefined,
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
                    name: `V-Flow AI ${pack.label} Token Pack`,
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
        },
      );

      // In dev mock mode: immediately credit VF balance (with idempotency protection)
      if (IS_DEV_MOCK(ctx.env as Record<string, string | undefined>)) {
        const mockTxnId = `mock_credit:${session.id}:${user.uid}:${pack.key}`;
        try {
          await db.execute("BEGIN");
          // Idempotency check — skip if already credited (prevents double-credit on retry)
          const existingCredit = await db.execute({
            sql: "SELECT transaction_id FROM billing_wallet_transactions WHERE transaction_id = ? LIMIT 1",
            args: [mockTxnId],
          });
          if (existingCredit.rows.length === 0) {
            await atomicUpdateEntitlementsBalance(db, user.uid, {
              paidVfBalance: pack.vf,
            });
            if (isIntro) {
              await db.execute({
                sql: "UPDATE user_profiles SET intro_offer_claimed = 1, updated_at = ? WHERE uid = ?",
                args: [new Date().toISOString(), user.uid],
              });
            }
            await writeBillingRecord(
              db,
              "billing_wallet_transactions",
              "transaction_id",
              mockTxnId,
              {
                uid: user.uid,
                kind: "mock_credit",
                bucket: "paidVF",
                amount: pack.vf,
                reason: "dev_mock_token_pack",
                metadata: { sessionId: session.id, packKey: pack.key, isIntro },
                createdAt: new Date().toISOString(),
              },
            );
          }
          await db.execute("COMMIT");
        } catch (error) {
          await db.execute("ROLLBACK");
          console.error("Dev mock credit failed (session will still return):", error);
        }
      }

      return respond({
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
      const body = await parseJsonBody(request, VcTokenPackCheckoutSchema);
      const pack = BILLING_VC_PACK_ROWS.find((r) => r.key === body.pack);
      if (!pack) {
        return respondError("Unknown VC pack.", 400);
      }

      const entitlements = await readAccountEntitlements(db, user.uid);
      const discountPercent = asPositiveInt(
        entitlements.vcTokenPackDiscountPercent,
        0,
      );
      const finalAmountInr = applyPercentDiscount(
        pack.priceInr,
        discountPercent,
      );

      const customer = await ensureStripeCustomer(db, {
        uid: user.uid,
        email: user.email,
      });
      const session = await stripeReq<{ id: string; url: string }>(
        "POST",
        "/checkout/sessions",
        {
          idempotencyKey:
            asString(request.headers.get("idempotency-key")) || undefined,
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
                    name: `V-Flow AI ${pack.label} VC Pack`,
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
        },
      );

      return respond({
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

    // J. /razorpay/create-order
    if (normalizedPath.endsWith("/v2/billing/razorpay/create-order")) {
      const body = await parseJsonBody(request, z.object({
        planKey: z.string().min(1).max(50),
        couponCode: z.string().max(50).optional(),
      }));
      const { razorpayReq } = await import("./helpers/razorpayHelpers");
      const planKey = normalizePlanKey(body.planKey);
      if (planKey === "free") return respondError("Unknown plan", 400, undefined, ErrorCode.VALIDATION_ERROR);

      const plan = BILLING_PLAN_ROWS.find((r) => r.key === planKey);
      if (!plan) return respondError("Unknown plan", 400, undefined, ErrorCode.VALIDATION_ERROR);

      const amount = Math.round(calculateTotalWithFee(plan.firstCycleInr) * 100); // in paise
      const order = await razorpayReq<{ id: string; amount: number; currency: string }>(
        "POST",
        "/orders",
        {
          amount,
          currency: "INR",
          receipt: `plan_${user.uid.slice(0, 8)}_${Date.now()}`,
          notes: {
            uid: user.uid,
            planKey,
            billingKind: "subscription",
          },
        },
        ctx.env as Record<string, string | undefined>
      );

      return respond({
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        keyId: (ctx.env as Record<string, unknown>).RAZORPAY_KEY_ID as string,
        planName: plan.name,
        customerName: user.displayName || user.email,
        customerEmail: user.email,
      });
    }

    return respondError("Not Found", 404, undefined, ErrorCode.NOT_FOUND);
  }, { rateLimitType: "api" });

  return handler(args);
};
