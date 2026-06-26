/**
 * Dunning Service — Subscription payment failure management
 *
 * Handles the dunning process when recurring payments fail.
 * Supports Razorpay's subscription retry mechanism via:
 *   - Razorpay sends `subscription.payment_failed` webhook event
 *   - The dunning service uses Razorpay's `callback_url` / `callback_method`
 *     for retry handling
 *   - Tracks dunning attempts in the billing_dunning_events table
 *   - Escalates to subscription suspension after max attempts
 *
 * ═══════════════════════════════════════════════════════════════════════
 * Dunning Cycle (Razorpay):
 * 1. subscription.payment_failed webhook received
 * 2. Razorpay auto-retries (built-in) on days 3, 6, 9
 * 3. On each failure: send dunning email, increment attempt counter
 * 4. After MAX_DUNNING_ATTEMPTS (3): suspend subscription
 * 5. On suspension: Razorpay `subscription.activated` webhook restores
 * ═══════════════════════════════════════════════════════════════════════
 *
 * Razorpay Subscription Retry API:
 *   PATCH /v1/subscriptions/:sub_id
 *   Body: { "callback_url": "...", "callback_method": "post", "charge_at": <unix> }
 *   This allows re-attempting payment at a specific time.
 * ═══════════════════════════════════════════════════════════════════════
 */

import type { Client } from "@libsql/client/web";
import { currentIso, asString, asPositiveInt } from "../../../../app/routes/helpers/billingHelpers";

export interface DunningEvent {
  uid: string;
  subscriptionId: string;
  invoiceId: string;
  attemptCount: number;
  amountDue: number;
  currency: string;
  userEmail: string;
  userName: string;
  /** Razorpay subscription ID (sub_XXXX) for retry API calls. */
  razorpaySubscriptionId?: string;
  /** Razorpay payment ID (pay_XXXX) for the failed attempt. */
  razorpayPaymentId?: string;
}

export interface DunningResult {
  action: "email_sent" | "suspended" | "skipped" | "razorpay_retry_scheduled";
  detail: string;
  /** Next retry timestamp (Unix seconds) for Razorpay retry. */
  nextRetryAt?: number;
}

const MAX_DUNNING_ATTEMPTS = 3;
const DUNNING_INTERVAL_DAYS = 3;

/**
 * Schedule a Razorpay subscription retry via the Razorpay API.
 * Updates the subscription's charge_at to retry at the next interval.
 */
async function scheduleRazorpayRetry(
  razorpaySubscriptionId: string,
  chargeAt: number,
  env?: Record<string, string | undefined>,
): Promise<void> {
  const keySecret = (env || (typeof process !== 'undefined' ? process.env : {}))?.RAZORPAY_KEY_SECRET;
  const keyId = (env || (typeof process !== 'undefined' ? process.env : {}))?.RAZORPAY_KEY_ID;
  if (!keySecret || !keyId) {
    // Silently fall back — Razorpay auto-retry is built-in
    return;
  }
  const auth = btoa(`${keyId}:${keySecret}`);
  await fetch(`https://api.razorpay.com/v1/subscriptions/${encodeURIComponent(razorpaySubscriptionId)}`, {
    method: 'PATCH',
    headers: {
      authorization: `Basic ${auth}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      charge_at: chargeAt,
      callback_url: 'https://v-flow.ai/app/account?tab=billing',
      callback_method: 'get',
    }),
  });
}

/**
 * Process a dunning event for a failed payment.
 * Sends the appropriate email based on attempt count and schedules Razorpay retry.
 */
export async function processDunning(
  db: Client,
  event: DunningEvent,
  env?: Record<string, string | undefined>,
): Promise<DunningResult> {
  const { uid, subscriptionId, invoiceId, attemptCount, amountDue, userEmail, userName, razorpaySubscriptionId, razorpayPaymentId } = event;

  if (!userEmail) {
    return { action: "skipped", detail: "No email address available" };
  }

  if (attemptCount >= MAX_DUNNING_ATTEMPTS) {
    // Final attempt reached — mark subscription for suspension
    await db.execute({
      sql: `UPDATE account_entitlements SET
        payload_json = json_set(COALESCE(payload_json, '{}'), '$.status', 'suspended'),
        updated_at = ?
      WHERE uid = ?`,
      args: [currentIso(), uid],
    });

    // Track the dunning record in billing_dunning_events
    try {
      await db.execute({
        sql: `INSERT INTO billing_dunning_events (uid, subscription_id, attempt_count, payload_json, created_at)
        VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
        args: [
          uid,
          subscriptionId,
          attemptCount,
          JSON.stringify({
            uid,
            subscriptionId,
            invoiceId,
            attemptCount,
            amountDue,
            currency: event.currency || 'INR',
            action: 'suspended',
            razorpaySubscriptionId: razorpaySubscriptionId || null,
            razorpayPaymentId: razorpayPaymentId || null,
          }),
          currentIso(),
        ],
      });
    } catch {
      // billing_dunning_events table may not yet exist
    }

    return { action: "suspended", detail: `Subscription suspended after ${attemptCount} failed attempts` };
  }

  // Schedule Razorpay retry if we have a subscription ID
  let retryScheduled = false;
  if (razorpaySubscriptionId) {
    const nextRetryAt = Math.floor(Date.now() / 1000) + DUNNING_INTERVAL_DAYS * 86400;
    try {
      await scheduleRazorpayRetry(razorpaySubscriptionId, nextRetryAt, env);
      retryScheduled = true;
    } catch {
      // Razorpay has built-in auto-retry; this is best-effort
    }
  }

  // Track dunning attempt in billing_dunning_events
  try {
    await db.execute({
      sql: `INSERT INTO billing_dunning_events (uid, subscription_id, attempt_count, payload_json, created_at)
      VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
      args: [
      uid,
      subscriptionId,
      attemptCount,
      JSON.stringify({
        uid,
        subscriptionId,
        invoiceId,
        attemptCount,
        amountDue,
        currency: event.currency || 'INR',
        action: 'email_sent',
        retryScheduled,
        razorpaySubscriptionId: razorpaySubscriptionId || null,
        razorpayPaymentId: razorpayPaymentId || null,
      }),
      currentIso(),
    ],
  });
  } catch {
    // billing_dunning_events table may not yet exist
  }

  // Send dunning email
  const daysUntilNext = DUNNING_INTERVAL_DAYS * attemptCount;
  const htmlContent = `
    <h2>Payment Failed — Action Required</h2>
    <p>Hi ${userName},</p>
    <p>Your recent payment for V-Flow AI could not be processed.</p>
    <p><strong>Invoice:</strong> ${invoiceId}</p>
    <p><strong>Amount Due:</strong> ${event.currency} ${(amountDue / 100).toFixed(2)}</p>
    <p><strong>Attempt:</strong> ${attemptCount} of ${MAX_DUNNING_ATTEMPTS}</p>
    <p>Please update your payment method to continue using V-Flow AI without interruption.</p>
    <p><a href="/app/account?tab=billing" style="display:inline-block;padding:12px 24px;background:#6366f1;color:#fff;text-decoration:none;border-radius:8px;">Update Payment Method</a></p>
  `;

  const { sendEmail } = await import("../../email/service");
  await sendEmail({
    to: userEmail,
    subject: attemptCount >= MAX_DUNNING_ATTEMPTS - 1
      ? `Final Notice: Payment Failed — Update Your Payment Method`
      : `Payment Failed — Update Your Payment Method`,
    html: htmlContent,
    category: "billing:payment_failed",
    uid,
  });

  const detail = retryScheduled
    ? `Dunning email sent (attempt ${attemptCount}/${MAX_DUNNING_ATTEMPTS}), Razorpay retry scheduled`
    : `Dunning email sent (attempt ${attemptCount}/${MAX_DUNNING_ATTEMPTS})`;

  return {
    action: retryScheduled ? "razorpay_retry_scheduled" : "email_sent",
    detail,
  };
}
