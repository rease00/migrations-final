/**
 * Billing API Routes (REST API only)
 *
 * ═══════════════════════════════════════════════════════════════════════
 * SOLE PAYMENT PROVIDER: Razorpay
 * Stripe has been fully removed.
 * ═══════════════════════════════════════════════════════════════════════
 *
 * Webhook handler:    ./helpers/billingWebhook.ts
 * Shared helpers:     ./helpers/billingHelpers.ts
 */
import { type ActionFunctionArgs } from "react-router";
import { safeJsonParse } from "../../src/shared/utils/safeJson";
import { apiHandler } from "../../src/server/middleware/apiWrapper";
import { respond, respondError, ErrorCode } from "../../src/server/middleware/response";
import { createLogger } from "../../src/server/observability/logger";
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
  readAccountEntitlements,
  writeAccountEntitlements,
  writeBillingRecord,
  atomicUpdateEntitlementsBalance,
  normalizePlanKey,
  applyPercentDiscount,
  normalizeOpToken,
  BILLING_PROVIDER_RAZORPAY,
  BILLING_PLAN_ROWS,
  IS_DEV_MOCK,
  readUserProfile,
} from "./helpers/billingHelpers";

// Razorpay subscription helpers (dynamic import to avoid circular deps)
const razorpay = () => import("./helpers/razorpayHelpers");
import { isBillingCheckoutLocked } from "@/shared/billing/checkoutLock";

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
import { decryptPII } from '../../src/server/auth/encryption';

// ── KYC masking helpers ──────────────────────────────────────────────
const maskVpa = (vpa: string): string => {
  if (!vpa || vpa.length < 3) return '***';
  const [local, domain] = vpa.split('@');
  if (!local || !domain) return '***@***';
  return `${local[0]}***@${domain}`;
};

const maskPhone = (phone: string | null | undefined): string | null => {
  if (!phone || phone.length < 4) return phone || null;
  return phone.slice(0, -4).replace(/\d/g, '*') + phone.slice(-4);
};

const maskName = (name: string): string => {
  if (!name || name.length < 2) return '***';
  return name[0] + '*'.repeat(name.length - 2) + name[name.length - 1];
};

export const loader = apiHandler(async (request, user, _params, ctx) => {
  if (!user) {
    return respondError("Unauthorized", 401, undefined, ErrorCode.AUTH_ERROR);
  }
  const db = getTursoClient();

  const url = new URL(request.url);
  const normalizedPath = url.pathname.replace(/\/$/, "");

  // ── GET /v2/billing/kyc-records — user's own KYC payment identity records ──
  if (normalizedPath.endsWith("/v2/billing/kyc-records")) {
    const records = await db.execute({
      sql: `SELECT id, payment_id, method, email, phone, amount_paise, billing_kind, order_id, method_details_enc, created_at
            FROM kyc_records WHERE uid = ? ORDER BY created_at DESC LIMIT 50`,
      args: [user.uid],
    });

    const kycProfile = await db.execute({
      sql: "SELECT kyc_status FROM user_profiles WHERE uid = ? LIMIT 1",
      args: [user.uid],
    });
    const kycStatus = (kycProfile.rows[0] as any)?.kyc_status || 'none';

    const decryptedRecords = await Promise.all(
      records.rows.map(async (row: any) => {
        let methodDetails: Record<string, string> = {};
        try {
          const decrypted = await decryptPII(row.method_details_enc);
          if (decrypted) methodDetails = JSON.parse(decrypted);
        } catch { /* encrypted data may be corrupted — skip */ }

        // Mask sensitive details for user-facing view
        const masked = { ...methodDetails };
        if (masked.vpa) masked.vpa = maskVpa(masked.vpa);
        if (masked.last4) masked.last4 = `****${masked.last4}`;
        if (masked.cardholderName) masked.cardholderName = maskName(masked.cardholderName);

        return {
          id: row.id,
          paymentId: row.payment_id,
          method: row.method,
          email: row.email,
          phone: maskPhone(row.phone),
          amountInr: (row.amount_paise || 0) / 100,
          methodDetails: masked,
          billingKind: row.billing_kind,
          createdAt: row.created_at ? new Date(Number(row.created_at)).toISOString() : null,
        };
      }),
    );

    return respond({ records: decryptedRecords, kycStatus });
  }

  // ── GET /v2/billing/admin/kyc-records/:uid — admin view of any user's KYC records ──
  const kycAdminMatch = normalizedPath.match(/\/v2\/billing\/admin\/kyc-records\/([^\/]+)$/);
  if (kycAdminMatch) {
    // Verify admin
    const isAdmin = await db.execute({
      sql: "SELECT is_admin FROM user_profiles WHERE uid = ? LIMIT 1",
      args: [user.uid],
    });
    if (!(isAdmin.rows[0] as any)?.is_admin) {
      return respondError("Forbidden", 403, undefined, ErrorCode.AUTH_ERROR);
    }

    const targetUid = kycAdminMatch[1]!;
    const records = await db.execute({
      sql: `SELECT id, payment_id, method, email, phone, amount_paise, billing_kind, order_id, method_details_enc, created_at
            FROM kyc_records WHERE uid = ? ORDER BY created_at DESC LIMIT 100`,
      args: [targetUid],
    });

    const kycProfile = await db.execute({
      sql: "SELECT kyc_status, kyc_name, kyc_phone, kyc_payment_method FROM user_profiles WHERE uid = ? LIMIT 1",
      args: [targetUid],
    });
    const profile = kycProfile.rows[0] as any;

    const decryptedRecords = await Promise.all(
      records.rows.map(async (row: any) => {
        let methodDetails: Record<string, string> = {};
        try {
          const decrypted = await decryptPII(row.method_details_enc);
          if (decrypted) methodDetails = JSON.parse(decrypted);
        } catch { /* skip */ }

        return {
          id: row.id,
          paymentId: row.payment_id,
          method: row.method,
          email: row.email,
          phone: row.phone,  // unmasked for admin
          amountInr: (row.amount_paise || 0) / 100,
          methodDetails,     // unmasked for admin
          billingKind: row.billing_kind,
          orderId: row.order_id,
          createdAt: row.created_at ? new Date(Number(row.created_at)).toISOString() : null,
        };
      }),
    );

    return respond({
      records: decryptedRecords,
      kycStatus: profile?.kyc_status || 'none',
      kycName: profile?.kyc_name || null,
      kycPhone: profile?.kyc_phone || null,
      kycPaymentMethod: profile?.kyc_payment_method || null,
    });
  }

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
    const subscriptionId = asString(entitlements.subscriptionId);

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
          planKey === "free" ? (getPlanConfig(planKey).monthlyVfLimit || 1_000) : (planRow?.vfCredits || getPlanConfig(planKey).monthlyVfLimit),
        maxCharsPerGeneration: planMeta.maxCharsPerGen,
        allowedEngines: planMeta.allowedEngines,
        earlyAccess: Boolean(entitlements.earlyAccess) || planMeta.earlyAccess,
        pricing: {
          firstCycleInr: planRow?.firstCycleInr || 0,
          recurringInr: planRow?.recurringInr || 0,
          discountPercent:
            planRow && planRow.firstCycleInr > 0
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
      },
      billing: {
        provider: "razorpay",
        hasBillingManagement: Boolean(subscriptionId),
        hasPortalAccess: false,
        paymentGateway: "razorpay",
        subscriptionId: subscriptionId || null,
        customerId: null,
        billingCountry: asString(entitlements.billingCountry) || null,
        currencyMode: asString(entitlements.currencyMode) || null,
      },
      subscription: null,
      paymentMethod: null,
      tokenPack: {
        discountPercent: asPositiveInt(entitlements.tokenPackDiscountPercent),
      },
      invoices: [],
      warnings: [],
    });
  }

  return respondError("Not Found", 404, undefined, ErrorCode.NOT_FOUND);
}, {});

export const action = async (args: ActionFunctionArgs) => {
  const url = new URL(args.request.url);
  const normalizedPath = url.pathname.replace(/\/$/, "");

  // 1. Webhooks — consolidated handler
  // ═════════════════════════════════════════════════════════════════════
  // All webhook traffic routes to billingWebhook.ts which handles
  // Razorpay events: payments, subscriptions, refunds.
  // ═════════════════════════════════════════════════════════════════════

  // 1. Razorpay webhook — consolidated handler in billingWebhook.ts
  if (normalizedPath.endsWith("/v2/billing/razorpay/webhook") || normalizedPath.endsWith("/v2/billing/webhook")) {
    const handler = apiHandler(
      async (request, _user, _params, ctx) => {
        const { handleRazorpayWebhook } = await import("./helpers/billingWebhook");
        return handleRazorpayWebhook(
          request,
          ctx.ctx ?? { waitUntil: undefined } as { waitUntil?: (p: Promise<unknown>) => void },
          ctx.env as Record<string, string | undefined>,
        );
      },
      { bypassAuth: true },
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

    // ── Razorpay Subscription Management ─────────────────────────────
    // NOTE: These routes replace the legacy Stripe subscription routes.
    // They use the billing_subscriptions table (defined in schema.ts) and
    // razorpayHelpers for all Razorpay API interactions.

    // E1. /subscription/create — Create a new Razorpay subscription
    if (normalizedPath.endsWith("/v2/billing/subscription/create")) {
      const body = await parseJsonBody(request, z.object({
        planKey: z.string().min(1).max(50),
        totalCount: z.number().int().positive().optional().default(24),
        couponCode: z.string().max(50).optional(),
      }));
      const planKey = normalizePlanKey(body.planKey);
      if (planKey === "free") {
        return respondError("Cannot create subscription for free plan.", 400, undefined, ErrorCode.VALIDATION_ERROR);
      }
      const plan = BILLING_PLAN_ROWS.find((r) => r.key === planKey);
      if (!plan) {
        return respondError("Unknown billing plan.", 400, undefined, ErrorCode.VALIDATION_ERROR);
      }

      const rp = await razorpay();
      const now = Date.now();

      let razorpaySub: Awaited<ReturnType<typeof rp.createRazorpaySubscription>> | undefined;

      try {
        await db.execute("BEGIN");

        // Create subscription in Razorpay
        razorpaySub = await rp.createRazorpaySubscription(
          planKey,
          user.uid,
          ctx.env as Record<string, string | undefined>,
          { totalCount: body.totalCount },
        );
        const razorpaySubId = asString(razorpaySub.id);
        if (!razorpaySubId) {
          throw new Error("Razorpay did not return a subscription ID.");
        }

        // Store subscription in local billing_subscriptions table
        const shortUrl = asString(razorpaySub.short_url);
        await db.execute({
          sql: `INSERT INTO billing_subscriptions (id, uid, plan_key, status, razorpay_customer_id,
                 total_count, paid_count, failed_count, cancel_at_period_end, metadata_json, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?, ?)
               ON CONFLICT(id) DO UPDATE SET
                 plan_key = excluded.plan_key,
                 status = excluded.status,
                 updated_at = excluded.updated_at`,
          args: [
            razorpaySubId,
            user.uid,
            planKey,
            asString(razorpaySub.status) || "created",
            asString(razorpaySub.customer_id) || null,
            body.totalCount,
            JSON.stringify({ shortUrl, planName: plan.name }),
            now,
            now,
          ],
        });

        // Update account entitlements
        const current = await readAccountEntitlements(db, user.uid);
        const planConfig = getPlanConfig(planKey);
        await writeAccountEntitlements(db, user.uid, {
          ...current,
          uid: user.uid,
          plan: plan.name,
          status: "active",
          monthlyVfLimit: plan.vfCredits || planConfig.monthlyVfLimit,
          subscriptionId: razorpaySubId,
          earlyAccess: planConfig.earlyAccess || false,
          updatedAt: new Date().toISOString(),
        }, new Date().toISOString());

        await db.execute("COMMIT");
      } catch (error: any) {
        await db.execute("ROLLBACK");
        return respondError(error.message || "Failed to create subscription.", 400, undefined, ErrorCode.PAYMENT_REQUIRED);
      }

      return respond({
        provider: BILLING_PROVIDER_RAZORPAY,
        kind: "subscription",
        subscriptionId: asString(razorpaySub?.id),
        shortUrl: asString(razorpaySub?.short_url),
        status: asString(razorpaySub?.status),
      });
    }

    // E2. /subscription/cancel — Cancel a Razorpay subscription
    if (normalizedPath.endsWith("/v2/billing/subscription/cancel")) {
      // First try to find subscription in billing_subscriptions table
      const subResult = await db.execute({
        sql: "SELECT id FROM billing_subscriptions WHERE uid = ? AND status IN ('active', 'created', 'authenticated') ORDER BY created_at DESC LIMIT 1",
        args: [user.uid],
      });
      const subRow = subResult.rows[0] as { id?: string } | undefined;
      const subscriptionId = asString(subRow?.id);

      if (!subscriptionId) {
        // Fallback: check account_entitlements for legacy subscriptionId
        const entitlements = await readAccountEntitlements(db, user.uid);
        const legacyId = asString(entitlements.subscriptionId);
        if (!legacyId) {
          return respondError("No active subscription found.", 400, undefined, ErrorCode.NOT_FOUND);
        }
        // If found in legacy, use that
        try {
          const rp = await razorpay();
          await rp.cancelRazorpaySubscription(legacyId, false, ctx.env as Record<string, string | undefined>);
        } catch (err: any) {
          return respondError(err.message || "Failed to cancel subscription.", 400);
        }
        const now = currentIso();
        const current = await readAccountEntitlements(db, user.uid);
        await writeAccountEntitlements(db, user.uid, {
          ...current,
          uid: user.uid,
          status: "canceled",
          updatedAt: now,
        }, now);
        return respond({
          provider: BILLING_PROVIDER_RAZORPAY,
          message: "Subscription cancelled (legacy).",
        });
      }

      try {
        const rp = await razorpay();
        await rp.cancelRazorpaySubscription(subscriptionId, false, ctx.env as Record<string, string | undefined>);

        const now = Date.now();
        await db.execute({
          sql: "UPDATE billing_subscriptions SET status = ?, cancel_at_period_end = 1, updated_at = ? WHERE id = ?",
          args: ["cancelled", now, subscriptionId],
        });

        // Update entitlements
        const isoNow = new Date(now).toISOString();
        const current = await readAccountEntitlements(db, user.uid);
        await writeAccountEntitlements(db, user.uid, {
          ...current,
          uid: user.uid,
          status: "canceled",
          updatedAt: isoNow,
        }, isoNow);
      } catch (error: any) {
        return respondError(error.message || "Failed to cancel subscription.", 400, undefined, ErrorCode.PAYMENT_REQUIRED);
      }

      return respond({
        provider: BILLING_PROVIDER_RAZORPAY,
        message: "Subscription cancelled.",
      });
    }

    // E3. /subscription/pause — Pause a Razorpay subscription
    if (normalizedPath.endsWith("/v2/billing/subscription/pause")) {
      const subResult = await db.execute({
        sql: "SELECT id FROM billing_subscriptions WHERE uid = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1",
        args: [user.uid],
      });
      const subRow = subResult.rows[0] as { id?: string } | undefined;
      const subscriptionId = asString(subRow?.id);
      if (!subscriptionId) {
        return respondError("No active subscription found.", 400, undefined, ErrorCode.NOT_FOUND);
      }

      try {
        const rp = await razorpay();
        await rp.pauseRazorpaySubscription(subscriptionId, ctx.env as Record<string, string | undefined>);

        const now = Date.now();
        await db.execute({
          sql: "UPDATE billing_subscriptions SET status = ?, updated_at = ? WHERE id = ?",
          args: ["paused", now, subscriptionId],
        });
      } catch (error: any) {
        return respondError(error.message || "Failed to pause subscription.", 400, undefined, ErrorCode.PAYMENT_REQUIRED);
      }

      return respond({
        provider: BILLING_PROVIDER_RAZORPAY,
        message: "Subscription paused.",
      });
    }

    // E4. /subscription/resume — Resume a paused Razorpay subscription
    if (normalizedPath.endsWith("/v2/billing/subscription/resume")) {
      const subResult = await db.execute({
        sql: "SELECT id FROM billing_subscriptions WHERE uid = ? AND status = 'paused' ORDER BY created_at DESC LIMIT 1",
        args: [user.uid],
      });
      const subRow = subResult.rows[0] as { id?: string } | undefined;
      const subscriptionId = asString(subRow?.id);
      if (!subscriptionId) {
        return respondError("No paused subscription found.", 400, undefined, ErrorCode.NOT_FOUND);
      }

      try {
        const rp = await razorpay();
        await rp.resumeRazorpaySubscription(subscriptionId, ctx.env as Record<string, string | undefined>);

        const now = Date.now();
        await db.execute({
          sql: "UPDATE billing_subscriptions SET status = ?, updated_at = ? WHERE id = ?",
          args: ["active", now, subscriptionId],
        });
      } catch (error: any) {
        return respondError(error.message || "Failed to resume subscription.", 400, undefined, ErrorCode.PAYMENT_REQUIRED);
      }

      return respond({
        provider: BILLING_PROVIDER_RAZORPAY,
        message: "Subscription resumed.",
      });
    }

    // E5. /subscription/status — Get subscription status
    if (normalizedPath.endsWith("/v2/billing/subscription/status")) {
      const subResult = await db.execute({
        sql: `SELECT id, uid, plan_key, status, razorpay_customer_id,
                     current_period_start, current_period_end,
                     total_count, paid_count, failed_count,
                     cancel_at_period_end, metadata_json,
                     created_at, updated_at
              FROM billing_subscriptions
              WHERE uid = ?
              ORDER BY created_at DESC
              LIMIT 1`,
        args: [user.uid],
      });
      const subRow = subResult.rows[0] as Record<string, unknown> | undefined;

      if (!subRow) {
        // Fallback: check account_entitlements for legacy subscription
        const entitlements = await readAccountEntitlements(db, user.uid);
        const legacyId = asString(entitlements.subscriptionId);
        if (!legacyId) {
          return respond({
            provider: BILLING_PROVIDER_RAZORPAY,
            subscription: null,
          });
        }

        // Fetch from Razorpay API
        try {
          const rp = await razorpay();
          const razorpaySub = await rp.getRazorpaySubscription(legacyId, ctx.env as Record<string, string | undefined>);
          return respond({
            provider: BILLING_PROVIDER_RAZORPAY,
            subscription: {
              id: legacyId,
              status: asString(razorpaySub.status),
              planKey: asString(razorpaySub.plan_id),
              currentPeriodStart: asPositiveInt(razorpaySub.current_start),
              currentPeriodEnd: asPositiveInt(razorpaySub.current_end),
              totalCount: asPositiveInt(razorpaySub.total_count),
              paidCount: asPositiveInt(razorpaySub.paid_count),
              cancelAtPeriodEnd: asPositiveInt(razorpaySub.cancel_at_period_end),
            },
          });
        } catch {
          return respond({
            provider: BILLING_PROVIDER_RAZORPAY,
            subscription: null,
          });
        }
      }

      return respond({
        provider: BILLING_PROVIDER_RAZORPAY,
        subscription: {
          id: asString(subRow.id),
          uid: asString(subRow.uid),
          planKey: asString(subRow.plan_key),
          status: asString(subRow.status),
          razorpayCustomerId: asString(subRow.razorpay_customer_id) || null,
          currentPeriodStart: asPositiveInt(subRow.current_period_start),
          currentPeriodEnd: asPositiveInt(subRow.current_period_end),
          totalCount: asPositiveInt(subRow.total_count),
          paidCount: asPositiveInt(subRow.paid_count),
          failedCount: asPositiveInt(subRow.failed_count),
          cancelAtPeriodEnd: asPositiveInt(subRow.cancel_at_period_end),
          createdAt: asPositiveInt(subRow.created_at),
          updatedAt: asPositiveInt(subRow.updated_at),
        },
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
      const { razorpayReq } = await import("./helpers/razorpayHelpers");

      const pack = BILLING_TOKEN_PACK_ROWS.find((r) => r.key === body.pack);
      if (!pack) return respondError("Unknown token pack", 400, undefined, ErrorCode.VALIDATION_ERROR);

      const amount = Math.round(calculateTotalWithFee(pack.priceInr) * 100); // in paise
      const order = await razorpayReq<{ id: string; amount: number; currency: string }>(
        "POST",
        "/orders",
        {
          amount,
          currency: "INR",
          receipt: `tp_${user.uid.slice(0, 8)}_${Date.now()}`,
          notes: {
            uid: user.uid,
            packKey: pack.key,
            packVf: pack.vf,
            billingKind: "token-pack",
          },
        },
        ctx.env as Record<string, string | undefined>
      );

      return respond({
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        keyId: (ctx.env as Record<string, unknown>).RAZORPAY_KEY_ID as string,
        packKey: pack.key,
        packLabel: pack.label,
        customerName: user.displayName || user.email,
        customerEmail: user.email,
      });
    }

    // I. /vc-token-pack/checkout-session — Razorpay one-time order
    if (normalizedPath.endsWith("/v2/billing/vc-token-pack/checkout-session")) {
      const body = await parseJsonBody(request, VcTokenPackCheckoutSchema);
      const { razorpayReq } = await import("./helpers/razorpayHelpers");

      const pack = BILLING_VC_PACK_ROWS.find((r) => r.key === body.pack);
      if (!pack) return respondError("Unknown VC token pack", 400, undefined, ErrorCode.VALIDATION_ERROR);

      const amount = Math.round(calculateTotalWithFee(pack.priceInr) * 100); // in paise
      const order = await razorpayReq<{ id: string; amount: number; currency: string }>(
        "POST",
        "/orders",
        {
          amount,
          currency: "INR",
          receipt: `vc_${user.uid.slice(0, 8)}_${Date.now()}`,
          notes: {
            uid: user.uid,
            packKey: pack.key,
            packVc: pack.vc,
            billingKind: "vc-token-pack",
          },
        },
        ctx.env as Record<string, string | undefined>
      );

      return respond({
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        keyId: (ctx.env as Record<string, unknown>).RAZORPAY_KEY_ID as string,
        packKey: pack.key,
        packLabel: pack.label,
        customerName: user.displayName || user.email,
        customerEmail: user.email,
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

    // K. /refund/request — Credit-first refund request intake
    // ═══════════════════════════════════════════════════════════════════
    // This endpoint classifies the refund request and applies the
    // credit-first resolution (VF credits, not cash) per policy.
    // Cash refunds (Razorpay API) are used ONLY for EU 14-day withdrawal
    // or other legally-mandated refunds.
    // ═══════════════════════════════════════════════════════════════════
    if (normalizedPath.endsWith("/v2/billing/refund/request")) {
      const body = await parseJsonBody(request, z.object({
        paymentId: z.string().min(1),
        reason: z.string().min(1).max(2000),
        notes: z.string().max(2000).optional(),
      }));

      const { classifyRefundRequest, executeRefundDecision, getRefundPolicySummary } = await import(
        "../../src/server/services/billing/refundService"
      );

      // Look up the payment from billing_invoices
      const invoiceResult = await db.execute({
        sql: "SELECT * FROM billing_invoices WHERE payment_id = ? AND uid = ? LIMIT 1",
        args: [body.paymentId, user.uid],
      });
      const invoice = invoiceResult.rows[0] as Record<string, unknown> | undefined;

      if (!invoice) {
        return respondError("Payment not found for this account.", 404, undefined, ErrorCode.NOT_FOUND);
      }

      const paidAtStr = asString(invoice.paid_at);
      const paidAt = paidAtStr ? new Date(paidAtStr) : new Date();
      const daysSincePurchase = Math.max(0, Math.floor((Date.now() - paidAt.getTime()) / (1000 * 60 * 60 * 24)));

      const refundInput = {
        requestId: `refund_req_${normalizeOpToken(user.uid)}_${Date.now()}`,
        uid: user.uid,
        paymentId: body.paymentId,
        amountPaise: asPositiveInt(invoice.amount, 0),
        billingKind: asString(invoice.billing_kind),
        packKey: asString(invoice.plan_key),
        userReason: body.reason,
        userNotes: body.notes,
        paidAt: paidAtStr,
        daysSincePurchase,
      };

      const decision = classifyRefundRequest(refundInput);

      // If the decision is policy decline, return explanation without executing
      if (decision.resolution === "policy_decline") {
        return respond({
          decision: {
            category: decision.category,
            resolution: decision.resolution,
            explanation: decision.explanation,
            userMessage: decision.userMessage,
          },
          policy: getRefundPolicySummary(),
        });
      }

      // Execute the refund decision
      const result = await executeRefundDecision(db, decision, refundInput, ctx.env as Record<string, string | undefined>);

      if (!result.ok) {
        return respondError(result.message, 500);
      }

      return respond({
        decision: {
          category: decision.category,
          resolution: decision.resolution,
          explanation: decision.explanation,
          userMessage: decision.userMessage,
          vfCreditAmount: decision.vfCreditAmount,
          requiresRazorpayRefund: decision.requiresRazorpayRefund,
        },
        result: result.message,
        policy: getRefundPolicySummary(),
      });
    }

    return respondError("Not Found", 404, undefined, ErrorCode.NOT_FOUND);
  }, {});

  return handler(args);
};
