/**
 * Billing Webhook Handler — Razorpay webhook event processing.
 *
 * Razorpay is the SOLE payment provider.
 * Handles all Razorpay webhook events: payments, subscriptions, refunds.
 *
 * D1-BACKED DEDUP — webhook dedup uses D1's webhook_dedup table.
 * Two-phase dedup: INSERT as 'pending' → process → UPDATE to 'processed'.
 * D1's strong consistency prevents double processing.
 * Schema defined in src/server/d1/client.ts.
 *
 * TODO: Migrate to Drizzle ORM query syntax.
 * Schema defined in shared/schema.ts
 */

import { createLogger } from '../../../src/server/observability/logger';
import { getTursoClient } from '@/shared/db/client';
import { execute } from '@/shared/db/queries';
import { getEdgeDB } from '../../../src/server/d1/client';

const webhookLog = createLogger('billing.webhook');
import { respond, respondError } from "../../../src/server/middleware/response";
import { storeBillingReceipt } from "../../../src/server/services/r2-lifecycle";
import { getPlanConfig } from "@/shared/plans";
import { sendEmail } from "../../../src/server/email/service";
import { renderReceiptEmail, renderPaymentConfirmationEmail, renderPaymentFailedEmail } from "../../../src/server/email/templates";
import {
  asString,
  asPositiveNumber,
  asPositiveInt,
  currentIso,
  razorpayReq,
  razorpayWebhookSecret,
  verifyRazorpaySignature,
  readAccountEntitlements,
  writeAccountEntitlements,
  normalizePlanKey,
  BILLING_PLAN_ROWS,
  normalizeOpToken,
  ensureRazorpayCustomer,
} from "./billingHelpers";

import { walletCredit, walletDebit } from "../../../src/server/services/billing/walletService";
import { encryptPII } from '../../../src/server/auth/encryption';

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

  if (!secret) {
    webhookLog.error('webhook_secret_missing', { message: 'RAZORPAY_WEBHOOK_SECRET not configured — rejecting webhook' });
    return respondError("Webhook configuration error.", 500);
  }

  const isValid = await verifyRazorpaySignature(rawBody, signature, secret);
  if (!isValid) {
    return respondError("Invalid Razorpay webhook signature.", 400);
  }

  let event: Record<string, unknown>;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return respondError("Invalid JSON payload.", 400);
  }

  const eventId = asString(event.id);
  const eventType = asString(event.event);

  // Deduplicate via D1 — strong consistency, two-phase (pending → processed)
  const dedupDb = env ? getEdgeDB(env as any) : null;
  if (eventId && dedupDb) {
    const now = Math.floor(Date.now() / 1000);
    const result = await dedupDb.prepare(
      `INSERT INTO webhook_dedup (event_id, event_type, status, source, processed_at)
       VALUES (?, ?, 'pending', 'razorpay', unixepoch())
       ON CONFLICT(event_id) DO NOTHING`
    ).bind(eventId, eventType).run();

    if (result.meta.changes === 0 || (result.meta.changes ?? 0) === 0) {
      // Event already exists — check if processed
      const existing = await dedupDb.prepare(
        "SELECT status FROM webhook_dedup WHERE event_id = ?"
      ).bind(eventId).first<{ status: string }>();
      if (existing?.status === "processed") {
        return respond({ deduplicated: true });
      }
      // pending/failed → retry: update and continue
      await dedupDb.prepare(
        "UPDATE webhook_dedup SET processed_at = unixepoch() WHERE event_id = ?"
      ).bind(eventId).run();
    }
  }

  try {
    let resp: Response;
    switch (eventType) {
      // ── Payment Events ──────────────────────────────────────────
      case "payment.captured":
        resp = await handlePaymentCaptured(event, ctx, env); break;

      case "payment.failed":
        resp = await handlePaymentFailed(event); break;

      case "payment.refunded":
        resp = await handlePaymentRefunded(event); break;

      // ── Invoice Events ─────────────────────────────────────────
      case "invoice.paid":
        resp = await handleInvoicePaid(event); break;

      // ── Subscription Events ─────────────────────────────────────
      case "subscription.activated":
        resp = await handleSubscriptionActivated(event); break;

      case "subscription.charged":
        resp = await handleSubscriptionCharged(event, ctx, env); break;

      case "subscription.cancelled":
        resp = await handleSubscriptionCancelled(event); break;

      // Merged handler for paused/resumed/updated/completed
      case "subscription.paused":
      case "subscription.resumed":
      case "subscription.updated":
      case "subscription.completed":
        resp = await handleSubscriptionStatusChange(eventType, event); break;

      // ── Default ─────────────────────────────────────────────────
      default:
        resp = respond({});
    }

    // Mark event as processed in D1 after successful handling
    if (eventId && env) {
      ctx?.waitUntil?.(Promise.resolve().then(async () => {
        try {
          const dedupDb = getEdgeDB(env as any);
          await dedupDb.prepare(
            "UPDATE webhook_dedup SET status = 'processed' WHERE event_id = ?"
          ).bind(eventId).run();
        } catch (e) {
          webhookLog.error('mark_processed_failed', { eventId, error: String(e) });
        }
      }));
    }
    return resp;
  } catch (err) {
    webhookLog.error('webhook_processing_error', { eventType, error: String(err) });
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
  env?: Record<string, string | undefined>,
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
      await walletCredit(db, {
        uid,
        bucket: "paidVF",
        amount: packVf,
        reason: "Purchase: Token Pack",
        idempotencyKey: asString(payment.id),
      });

      const current = await readAccountEntitlements(db, uid);
      // Track 2-month validity for pack credits
      const packExpiresAt = new Date(Date.now() + 2 * 30 * 24 * 60 * 60 * 1000).toISOString();
      const existingPackVfExpiresAt = asString(current?.packVfExpiresAt);
      // Extend expiry if new pack expires later than existing credits
      const nextPackVfExpiresAt = existingPackVfExpiresAt && existingPackVfExpiresAt > packExpiresAt
        ? existingPackVfExpiresAt
        : packExpiresAt;

      await writeAccountEntitlements(db, uid, {
        ...current, uid,
        packVfExpiresAt: nextPackVfExpiresAt,
        updatedAt: now,
      }, now);
    }
  } else if (kind === "vc-token-pack") {
    const packVc = asPositiveNumber(notes.packVc);
    if (packVc > 0) {
      const paymentIdStr = asString(payment.id) || "unknown_payment";
      await walletCredit(db, {
        uid,
        bucket: "vcPaid",
        amount: packVc,
        reason: "Purchase: VC Token Pack (Paid Bucket)",
        idempotencyKey: paymentIdStr + "_paid",
      });
      await walletCredit(db, {
        uid,
        bucket: "vcSpendable",
        amount: packVc,
        reason: "Purchase: VC Token Pack (Spendable Bucket)",
        idempotencyKey: paymentIdStr + "_spendable",
      });

      // Track 2-month validity for VC pack credits
      const current = await readAccountEntitlements(db, uid);
      const packExpiresAt = new Date(Date.now() + 2 * 30 * 24 * 60 * 60 * 1000).toISOString();
      const existingPackVcExpiresAt = asString(current?.packVcExpiresAt);
      const nextPackVcExpiresAt = existingPackVcExpiresAt && existingPackVcExpiresAt > packExpiresAt
        ? existingPackVcExpiresAt
        : packExpiresAt;

      await writeAccountEntitlements(db, uid, {
        ...current,
        uid,
        packVcExpiresAt: nextPackVcExpiresAt,
        updatedAt: now,
      }, now);
    }
  }

  // ── KYC: Extract method-specific details, encrypt, and store as historical record ──
  try {
    const kycEmail = asString(payment.email);
    const kycPhone = asString(payment.contact);
    const kycMethod = asString(payment.method);
    const paymentIdStr = asString(payment.id);
    const kycId = `kyc_${paymentIdStr}`;

    // Extract method-specific details from the Razorpay payment entity
    let methodDetails: Record<string, string> = {};
    const card = (payment as any).card;
    const acquirerData = (payment as any).acquirer_data;

    switch (kycMethod) {
      case 'upi':
        methodDetails = {
          vpa: asString(payment.vpa || (payment as any).upi?.vpa),
          rrn: asString(acquirerData?.rrn),
        };
        break;
      case 'card':
        methodDetails = {
          last4: asString(card?.last4),
          network: asString(card?.network),
          type: asString(card?.type),
          issuer: asString(card?.issuer),
          cardholderName: asString(card?.name),
        };
        break;
      case 'netbanking':
        methodDetails = {
          bank: asString(payment.bank),
          bankTxnId: asString(acquirerData?.bank_transaction_id),
        };
        break;
      case 'wallet':
        methodDetails = {
          wallet: asString(payment.wallet),
        };
        break;
    }

    // Encrypt method-specific details before storage
    const methodDetailsEnc = await encryptPII(JSON.stringify(methodDetails)) || '';

    // Insert append-only KYC record (idempotent — ON CONFLICT DO NOTHING)
    await db.execute({
      sql: `INSERT INTO kyc_records (id, uid, payment_id, method, email, phone, amount_paise, billing_kind, order_id, method_details_enc, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO NOTHING`,
      args: [
        kycId,
        uid,
        paymentIdStr,
        kycMethod,
        kycEmail,
        kycPhone,
        asPositiveNumber(payment.amount),
        kind,
        orderId,
        methodDetailsEnc,
        Date.now(),
      ],
    });

    // Mark user as KYC verified on first purchase (don't overwrite existing verified status)
    // Fix: store actual cardholder name for cards, email for other methods
    const kycName = kycMethod === 'card' ? asString(card?.name) || kycEmail : kycEmail;
    await db.execute({
      sql: `UPDATE user_profiles
            SET kyc_status = 'verified',
                kyc_name = COALESCE(kyc_name, ?),
                kyc_phone = COALESCE(kyc_phone, ?),
                kyc_payment_method = ?,
                updated_at = ?
            WHERE uid = ? AND kyc_status = 'none'`,
      args: [kycName, kycPhone, kycMethod, now, uid],
    });
  } catch (e) {
    webhookLog.error('kyc_record_insert_failed', { error: String(e) });
  }

  // ── Insert billing_invoices record ──
  const invoiceId = `inv_${kind}_${orderId}_${Date.now()}`;
  const paymentId = asString(payment.id);
  const amountPaise = asPositiveNumber(payment.amount); // Razorpay sends in paise
  const receiptUrl = asString(payment.receipt || payment.invoice_id || "");

  await db.execute({
    sql: `INSERT INTO billing_invoices (id, uid, subscription_id, order_id, payment_id, amount, currency, status, billing_kind, plan_key, receipt_url, metadata_json, paid_at, created_at)
          VALUES (?, ?, ?, ?, ?, ?, 'INR', 'paid', ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO NOTHING`,
    args: [
      invoiceId,
      uid,
      kind === "subscription" ? asString(notes.subscriptionId) : null,
      orderId,
      paymentId,
      amountPaise,
      kind,
      kind === "subscription" ? asString(notes.planKey) : asString(notes.packKey),
      receiptUrl,
      JSON.stringify({ ...notes, paymentMethod: payment.method }),
      now,  // paid_at
      now,  // created_at
    ],
  });

  // Store receipt + send email
  const amountPaid = asPositiveNumber(payment.amount) / 100;
  const userEmail = asString(payment.email || notes.email);

  // ── Razorpay native invoice (best-effort) ──
  const invoiceCtx = ctx;
  if (userEmail) {
    const rzInvoiceCall = (async () => {
      try {
        const { createRazorpayInvoice: createInv } = await import("./razorpayHelpers");

        // Get or create Razorpay customer
        let customerId: string | undefined;
        try {
          customerId = await ensureRazorpayCustomer(db, { uid, email: userEmail }, env);
        } catch {
          // best-effort — continue without customer ID
        }

        const planName = kind === "subscription"
          ? asString(notes.planKey || "Subscription")
          : asString(notes.packKey || "Purchase");

        const amountPaise = asPositiveNumber(payment.amount);
        await createInv({
          invoiceId,
          customerId,
          email: userEmail,
          lineItems: [
            {
              name: `V-Flow AI — ${planName}`,
              amount: Math.round(amountPaise),
              quantity: 1,
              description: kind === "subscription" ? "Subscription Plan" : kind === "token-pack" ? "VF Token Pack" : "VC Token Pack",
            },
          ],
          notes: {
            uid,
            invoiceId,
            planKey: kind === "subscription" ? asString(notes.planKey) : "",
            packKey: kind !== "subscription" ? asString(notes.packKey) : "",
            billingKind: kind,
          },
          env,
        });
        webhookLog.info('razorpay_invoice_created', { invoiceId, uid, kind });
      } catch (err) {
        // Invoices are best-effort — never fail the webhook
        webhookLog.warn('razorpay_invoice_failed', { invoiceId, uid, kind, error: String(err) });
      }
    })();
    if (invoiceCtx?.waitUntil) {
      invoiceCtx.waitUntil(rzInvoiceCall);
    }
  }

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

    const billingPromise = storeBillingReceipt(env, uid, orderId, receipt)
      .then(() => emailPromise)
      .catch((err: unknown) => {
        webhookLog.error('receipt_storage_failed', { error: (err as Error).message });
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

  webhookLog.warn('payment_failed', { uid, paymentId: payment.id });

  // ── Send payment failed email (best-effort) ──
  const userEmail = asString(payment.email || notes.email);
  if (userEmail) {
    const emailPromise = (async () => {
      try {
        const amountPaise = asPositiveNumber(payment.amount);
        const amountInr = amountPaise > 0 ? amountPaise / 100 : 0;
        const amountFormatted = `₹${amountInr.toFixed(2)}`;
        const description = asString(notes.billingKind || 'payment');
        const customerName = asString(notes.name || userEmail || 'Valued Customer');

        const { subject, html } = renderPaymentFailedEmail({
          transactionId: asString(payment.id) || 'unknown',
          uid,
          userEmail,
          userName: customerName,
          amount: amountInr,
          currency: 'INR',
          amountFormatted,
          description,
          paymentMethod: asString(payment.method || 'card'),
          paymentGateway: 'Razorpay',
          status: 'failed',
          createdAt: currentIso(),
          createdAtFormatted: new Date().toLocaleDateString('en-IN', {
            year: 'numeric', month: 'long', day: 'numeric',
          }),
          receiptUrl: '/app/account?tab=billing',
        });
        await sendEmail({ to: userEmail, subject, html, category: 'billing:payment_failed', uid });
      } catch (err) {
        webhookLog.warn('payment_failed_email_error', { uid, paymentId: payment.id, error: String(err) });
      }
    })();
    if (typeof (globalThis as any).waitUntil === 'function') {
      (globalThis as any).waitUntil(emailPromise);
    } else {
      emailPromise.catch(() => {});
    }
  }

  return respond({});
}

/**Credit-First token deduction on refund.
 *
 * POLICY: When a token-pack or VC-pack is refunded via Razorpay (e.g., initiated
 * through Razorpay dashboard or API), the corresponding tokens are DEDUCTED from
 * the user's balance. This prevents the user from getting both money back AND
 * keeping the tokens (double-benefit).
 *
 * Credit-First Approach:
 * - Token-pack refund → DEDUCT paidVfBalance (user loses tokens)
 * - VC token-pack refund → DEDUCT vcPaidBalance + vcSpendableBalance
 * - Subscription refund → Downgrade to Free plan
 * - Wallet transaction recorded via Drizzle-schema-compliant payloadJson field
 * - Email notification sent to the user
 *
 * For non-Razorpay-initiated refund requests (user support tickets), use the
 * credit-first refund decision flow in refundService.ts which issues VF credits
 * instead of cash refunds unless legally mandated.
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
  const userEmail = asString(payment.email || notes.email);

  if (kind === "token-pack") {
    const packVf = asPositiveNumber(notes.packVf);
    if (packVf > 0) {
      // DEDUCT tokens (user gets money back → loses tokens)
      try {
        await walletDebit(db, {
          uid,
          bucket: "paidVF",
          amount: packVf,
          reason: `Token-pack refund deduction: ${packVf} VF (payment ${payment.id})`,
          metadata: { paymentId: payment.id, eventId: event.id, billingKind: kind, notes },
        });
      } catch (err) {
        webhookLog.error('refund_debit_failed', { uid, amount: packVf, error: String(err) });
      }
    }
  } else if (kind === "vc-token-pack") {
    const packVc = asPositiveNumber(notes.packVc);
    if (packVc > 0) {
      // DEDUCT VC tokens
      try {
        await walletDebit(db, {
          uid,
          bucket: "vcPaid",
          amount: packVc,
          reason: `VC Token-pack refund deduction (paid bucket): ${packVc} (payment ${payment.id})`,
          metadata: { paymentId: payment.id, eventId: event.id, billingKind: kind },
        });
        await walletDebit(db, {
          uid,
          bucket: "vcSpendable",
          amount: packVc,
          reason: `VC Token-pack refund deduction (spendable bucket): ${packVc} (payment ${payment.id})`,
          metadata: { paymentId: payment.id, eventId: event.id, billingKind: kind },
        });
      } catch (err) {
        webhookLog.error('refund_vc_debit_failed', { uid, amount: packVc, error: String(err) });
      }
    }
  } else if (kind === "subscription") {
    // Subscription refund: downgrade plan
    const currentEnt = await readAccountEntitlements(db, uid);
    await writeAccountEntitlements(db, uid, {
      ...currentEnt,
      uid,
      plan: "Free",
      status: "free_active",
      monthlyVfLimit: 0,
      subscriptionId: null,
      updatedAt: now,
    }, now);
  }

  // Send refund notification email if we have user email
  if (userEmail) {
    const description = kind === "token-pack" ? "VF Credits" : kind === "vc-token-pack" ? "VC Minutes" : "Subscription";
    const notificationPromise = (async () => {
      try {
        const sub = `V-Flow AI — Refund processed for ${description}`;
        const html = `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;padding:24px;">
          <h2 style="color:#1a1a2e;">Refund Processed</h2>
          <p style="color:#4a4a6a;line-height:1.6;">Your refund for <strong>${description}</strong> (payment: ${payment.id}) has been processed.</p>
          <p style="color:#4a4a6a;line-height:1.6;">Any tokens associated with this purchase have been deducted from your account balance.</p>
          <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0;" />
          <p style="color:#94a3b8;font-size:12px;">V-Flow AI — Credit-First Refund Policy</p>
        </div>`;
        await sendEmail({ to: userEmail, subject: sub, html, category: "billing:refund_notification", uid });
      } catch {
        webhookLog.warn('refund_email_failed', { uid, paymentId: payment.id });
      }
    })();
    if (typeof (globalThis as any).waitUntil === 'function') {
      (globalThis as any).waitUntil(notificationPromise);
    } else {
      notificationPromise.catch(() => {});
    }
  }

  return respond({});
}

/**
 * Handle invoice.paid — Razorpay native invoice has been paid.
 * Stores/confirms the Razorpay invoice ID in billing_invoices table.
 */
async function handleInvoicePaid(
  event: Record<string, unknown>,
): Promise<Response> {
  const invoice = (event.payload as any)?.invoice?.entity || {};
  const notes = invoice.notes || {};
  const uid = asString(notes.uid);
  const razorpayInvoiceId = asString(invoice.id);

  if (!uid || !razorpayInvoiceId) return respond({});

  const db = getTursoClient();
  const now = currentIso();
  const localInvoiceId = asString(notes.invoiceId) || razorpayInvoiceId;

  // Upsert billing_invoices record with the Razorpay invoice ID
  await db.execute({
    sql: `INSERT INTO billing_invoices (id, uid, order_id, payment_id, amount, currency, status, billing_kind, plan_key, metadata_json, paid_at, created_at)
          VALUES (?, ?, ?, ?, ?, 'INR', 'paid', ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            status = 'paid',
            paid_at = ?,
            metadata_json = json_set(COALESCE(metadata_json, '{}'), '$.razorpayInvoiceId', ?)`,
    args: [
      localInvoiceId,
      uid,
      asString(invoice.order_id) || null,
      asString(invoice.payment_id) || null,
      asPositiveInt(invoice.amount, 0),
      asString(notes.billingKind) || 'invoice',
      asString(notes.planKey || notes.packKey) || null,
      JSON.stringify({ razorpayInvoiceId, eventId: asString(event.id), source: 'invoice.paid' }),
      now,
      now,
      now,
      razorpayInvoiceId,
    ],
  });

  webhookLog.info('invoice_paid', { uid, razorpayInvoiceId, localInvoiceId });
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
  env?: Record<string, string | undefined>,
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

  // Renew credits for the new billing cycle
  const vfCredits = planRow?.vfCredits || 10_000;
  await db.execute({
    sql: `INSERT INTO wallets (uid, vff_balance, monthly_free_remaining, updated_at, created_at)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(uid) DO UPDATE SET
          vff_balance = ?,
          monthly_free_remaining = ?,
          updated_at = ?`,
    args: [uid, vfCredits, vfCredits, now, now, vfCredits, vfCredits, now],
  });

  // ── Insert billing_invoices record for recurring charge ──
  const subEntity = (event.payload as any)?.subscription?.entity || {};
  const invoiceId = `inv_sub_${asString(sub.id)}_${Date.now()}`;
  const amountInr = planRow?.recurringInr || 0;

  await db.execute({
    sql: `INSERT INTO billing_invoices (id, uid, subscription_id, order_id, payment_id, amount, currency, status, billing_kind, plan_key, receipt_url, metadata_json, paid_at, created_at)
          VALUES (?, ?, ?, ?, ?, ?, 'INR', 'paid', 'subscription', ?, NULL, ?, ?, ?)
          ON CONFLICT(id) DO NOTHING`,
    args: [
      invoiceId,
      uid,
      asString(sub.id),
      null,  // order_id — subscription charges don't have separate orders
      asString(subEntity.payment_id) || null,
      Math.round(amountInr * 100),  // store in paise
      planKey,
      JSON.stringify({ planKey, paidCount: subEntity.paid_count }),
      now,
      now,
    ],
  });

  // ── Razorpay native invoice for recurring charge (best-effort) ──
  const profilePromise = db.execute({
    sql: "SELECT email, display_name FROM user_profiles WHERE uid = ? LIMIT 1",
    args: [uid],
  });
  const profileRow = (await profilePromise).rows[0] as { email?: string; display_name?: string } | undefined;
  const userEmail = asString(profileRow?.email || "");
  if (userEmail) {
    const rzInvoiceCall = (async () => {
      try {
        const { createRazorpayInvoice: createInv } = await import("./razorpayHelpers");

        let customerId: string | undefined;
        try {
          customerId = await ensureRazorpayCustomer(db, { uid, email: userEmail }, env);
        } catch {
          // best-effort
        }

        await createInv({
          invoiceId,
          customerId,
          email: userEmail,
          lineItems: [
            {
              name: `V-Flow AI — ${planRow?.name || "Subscription"} — Recurring Charge`,
              amount: Math.round(amountInr * 100),
              quantity: 1,
              description: `Subscription renewal — ${planKey}`,
            },
          ],
          notes: {
            uid,
            invoiceId,
            planKey,
            billingKind: "subscription",
          },
          env,
        });
        webhookLog.info('razorpay_invoice_created', { invoiceId, uid, kind: 'subscription' });
      } catch (err) {
        webhookLog.warn('razorpay_invoice_failed', { invoiceId, uid, kind: 'subscription', error: String(err) });
      }
    })();
    if (ctx?.waitUntil) {
      ctx.waitUntil(rzInvoiceCall);
    }
  }

  // Send receipt email (userEmail already fetched above)
  const userName = asString(profileRow?.display_name || "Valued Customer");
  if (userEmail && ctx?.waitUntil) {
    ctx.waitUntil(
      (async () => {
        const amountPaid = asPositiveNumber(sub.count || 0) > 0
          ? (planRow?.recurringInr || 0)
          : 0;
        const { subject, html } = renderReceiptEmail({
          receiptId: asString(sub.id || ""),
          uid, userEmail, userName,
          planName: planRow?.name || "Subscription",
          amount: amountPaid, currency: "INR",
          amountFormatted: `₹${amountPaid.toFixed(2)}`,
          paymentMethod: "razorpay",
          paymentGateway: "Razorpay", status: "completed",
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
/**
 * Handle subscription status changes — merged handler for paused/resumed/updated/completed.
 */
async function handleSubscriptionStatusChange(
  eventType: string,
  event: Record<string, unknown>,
): Promise<Response> {
  const db = getTursoClient();
  const sub = (event.payload as any)?.subscription?.entity || {};
  const notes = sub.notes || {};
  const uid = asString(notes.uid);
  if (!uid) return respond({});

  const now = currentIso();
  const current = await readAccountEntitlements(db, uid);

  // Map event type to status string
  let status: string;
  let downgradeToFree = false;
  if (eventType === "subscription.completed") {
    status = "completed";
    downgradeToFree = true;
  } else if (eventType === "subscription.paused") {
    status = "paused";
    // Freeze credits
    const walletRow = await db.execute({
      sql: `SELECT vff_balance, monthly_free_remaining FROM wallets WHERE uid = ?`,
      args: [uid]
    });
    const vff = asPositiveNumber(walletRow.rows[0]?.vff_balance);
    const monthly = asPositiveNumber(walletRow.rows[0]?.monthly_free_remaining);
    
    current.frozenVff = vff;
    current.frozenMonthlyRemaining = monthly;
    
    await db.execute({
      sql: `UPDATE wallets SET vff_balance = 0, monthly_free_remaining = 0, updated_at = ? WHERE uid = ?`,
      args: [now, uid]
    });
  } else if (eventType === "subscription.resumed") {
    status = "active";
    // Restore credits
    const frozenVff = asPositiveNumber(current?.frozenVff);
    const frozenMonthly = asPositiveNumber(current?.frozenMonthlyRemaining);
    if (frozenVff > 0 || frozenMonthly > 0) {
      await db.execute({
        sql: `UPDATE wallets SET vff_balance = vff_balance + ?, monthly_free_remaining = monthly_free_remaining + ?, updated_at = ? WHERE uid = ?`,
        args: [frozenVff, frozenMonthly, now, uid]
      });
      current.frozenVff = 0;
      current.frozenMonthlyRemaining = 0;
    }
  } else {
    // subscription.updated
    status = asString(sub.status) || asString(current?.status) || "active";
  }

  await writeAccountEntitlements(db, uid, {
    ...current,
    uid,
    status,
    subscriptionId: eventType === "subscription.updated"
      ? (asString(sub.id) || asString(current?.subscriptionId))
      : asString(current?.subscriptionId),
    updatedAt: now,
  }, now);

  if (downgradeToFree) {
    const pConf = getPlanConfig("free");
    await db.execute({
      sql: "UPDATE user_profiles SET plan = ?, tts_rpm = ?, monthly_text_limit = ?, updated_at = ? WHERE uid = ?",
      args: [pConf.name, pConf.ttsSuccessRpm, pConf.monthlyTextLimit, now, uid],
    });
  }

  return respond({});
}
