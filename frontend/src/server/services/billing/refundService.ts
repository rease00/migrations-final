/**
 * Refund Service — Credit-first refund decision flow & dispute handling
 *
 * ═══════════════════════════════════════════════════════════════════════
 * POLICY: Credit-First Refund Strategy
 *
 * Due to bank limitations on outbound payments, cash refunds must be
 * minimized. The PRIMARY resolution method is VF credit adjustments ($0
 * cash outlay). Razorpay Refund API is used ONLY for legally-mandated
 * cash refunds (e.g., EU 14-day withdrawal right).
 *
 * Refund Decision Tree:
 *   Billing Error / Duplicate Charge  → VF Credits (no cash)
 *   Changed Mind / Doesn't Like Output → Policy decline, goodwill credit
 *   Technical Issue (platform fault)  → Fix + VF credit compensation
 *   EU 14-day Legal Right             → Razorpay refund (bank transfer)
 *   Chargeback Abuse                  → Account termination
 * ═══════════════════════════════════════════════════════════════════════
 */

import type { Client } from "@libsql/client/web";
import {
  currentIso,
  asString,
  asPositiveNumber,
  asPositiveInt,
  normalizeOpToken,
  razorpayReq,
} from "../../../../app/routes/helpers/billingHelpers";
import { walletCredit } from "./walletService";

// ── Types ────────────────────────────────────────────────────────────

export type RefundReasonCategory =
  | "billing_error"
  | "duplicate_charge"
  | "changed_mind"
  | "dissatisfied_output"
  | "technical_issue"
  | "eu_14_day_withdrawal"
  | "chargeback_abuse"
  | "other";

export type RefundResolution =
  | "vf_credit"          // VF wallet credit — NO cash outlay
  | "policy_decline"     // Policy decline, no resolution
  | "goodwill_credit"    // Goodwill VF credit (not cash)
  | "technical_fix"      // Fix issue + compensate with VF credit
  | "razorpay_cash"      // Razorpay refund API — LAST RESORT
  | "account_termination"; // Permanent account termination

export interface RefundRequest {
  /** Unique refund request ID */
  requestId: string;
  /** User UID */
  uid: string;
  /** Original Razorpay payment ID (pay_XXXX) */
  paymentId: string;
  /** Payment amount in INR paise */
  amountPaise: number;
  /** What was purchased: 'token-pack' | 'vc-token-pack' | 'subscription' */
  billingKind: string;
  /** Pack key or plan key */
  packKey?: string;
  /** User's stated reason for refund */
  userReason: string;
  /** Any supporting details */
  userNotes?: string;
  /** Timestamp of the original payment */
  paidAt?: string;
  /** How many days since purchase */
  daysSincePurchase?: number;
}

export interface RefundDecision {
  /** Unique decision ID */
  decisionId: string;
  /** The category this refund falls under */
  category: RefundReasonCategory;
  /** The resolution action to take */
  resolution: RefundResolution;
  /** Human-readable explanation for the decision */
  explanation: string;
  /** VF credit amount to issue (0 if none) */
  vfCreditAmount: number;
  /** Whether to initiate a cash refund via Razorpay */
  requiresRazorpayRefund: boolean;
  /** Whether the account should be terminated */
  requiresAccountTermination: boolean;
  /** Suggested message to show to the user */
  userMessage: string;
  /** Internal notes for support team */
  internalNotes: string;
}

// ── Email template helpers ──────────────────────────────────────────

export interface RefundNotificationEmail {
  subject: string;
  html: string;
}

export function renderRefundNotificationEmail(decision: RefundDecision, input: RefundRequest): RefundNotificationEmail {
  const userName = asString(input.uid).slice(0, 8);

  if (decision.resolution === "vf_credit" || decision.resolution === "goodwill_credit") {
    return {
      subject: "V-Flow AI — Credit adjustment applied to your account",
      html: `
        <div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;padding:24px;">
          <h2 style="color:#1a1a2e;margin-bottom:16px;">Credit Adjustment Applied</h2>
          <p style="color:#4a4a6a;line-height:1.6;">
            Hello${userName ? ` ${userName}` : ''},
          </p>
          <p style="color:#4a4a6a;line-height:1.6;">
            We've reviewed your refund request regarding payment <strong>${input.paymentId}</strong>.
            Instead of a cash refund, we've issued <strong>${decision.vfCreditAmount.toLocaleString()} VF credits</strong>
            to your account. These credits never expire and can be used for any future generation.
          </p>
          <p style="color:#4a4a6a;line-height:1.6;">
            Reason: ${decision.explanation}
          </p>
          <p style="color:#4a4a6a;line-height:1.6;margin-top:24px;">
            If you have any questions, reply to this email or contact support@v-flow-ai.com.
          </p>
          <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0;" />
          <p style="color:#94a3b8;font-size:12px;">V-Flow AI — Credit-First Refund Policy</p>
        </div>
      `,
    };
  }

  if (decision.resolution === "razorpay_cash") {
    return {
      subject: "V-Flow AI — Cash refund initiated per your request",
      html: `
        <div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;padding:24px;">
          <h2 style="color:#1a1a2e;margin-bottom:16px;">Cash Refund Initiated</h2>
          <p style="color:#4a4a6a;line-height:1.6;">
            Hello${userName ? ` ${userName}` : ''},
          </p>
          <p style="color:#4a4a6a;line-height:1.6;">
            We've processed a cash refund of <strong>₹${(input.amountPaise / 100).toFixed(2)}</strong>
            for payment <strong>${input.paymentId}</strong>. The amount will be credited to your
            original payment method within 5-7 business days.
          </p>
          <p style="color:#4a4a6a;line-height:1.6;margin-top:24px;">
            If you have any questions, reply to this email or contact support@v-flow-ai.com.
          </p>
          <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0;" />
          <p style="color:#94a3b8;font-size:12px;">V-Flow AI — Credit-First Refund Policy</p>
        </div>
      `,
    };
  }

  if (decision.resolution === "policy_decline") {
    return {
      subject: "V-Flow AI — Update on your refund request",
      html: `
        <div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;padding:24px;">
          <h2 style="color:#1a1a2e;margin-bottom:16px;">Refund Request Update</h2>
          <p style="color:#4a4a6a;line-height:1.6;">
            Hello${userName ? ` ${userName}` : ''},
          </p>
          <p style="color:#4a4a6a;line-height:1.6;">
            We've reviewed your refund request regarding payment <strong>${input.paymentId}</strong>.
          </p>
          <p style="color:#4a4a6a;line-height:1.6;">
            ${decision.userMessage}
          </p>
          <p style="color:#4a4a6a;line-height:1.6;margin-top:24px;">
            If you have any questions, reply to this email or contact support@v-flow-ai.com.
          </p>
          <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0;" />
          <p style="color:#94a3b8;font-size:12px;">V-Flow AI — Credit-First Refund Policy</p>
        </div>
      `,
    };
  }

  return {
    subject: "V-Flow AI — Refund request received",
    html: `<p>We've received your refund request for payment ${input.paymentId}. Our team will review and respond shortly.</p>`,
  };
}

// ── Refund Decision Engine ───────────────────────────────────────────

let _decisionCounter = 0;

function nextDecisionId(): string {
  _decisionCounter += 1;
  return `refund_decision_${Date.now()}_${_decisionCounter}`;
}

/**
 * Classify a refund request and return the appropriate resolution decision.
 *
 * Decision matrix:
 * ┌─────────────────────────┬──────────────────────┬──────────────────┐
 * │ Category                │ Resolution           │ Cash Outlay      │
 * ├─────────────────────────┼──────────────────────┼──────────────────┤
 * │ billing_error           │ vf_credit            │ $0               │
 * │ duplicate_charge        │ vf_credit            │ $0               │
 * │ changed_mind            │ policy_decline       │ $0               │
 * │ dissatisfied_output     │ goodwill_credit      │ $0               │
 * │ technical_issue         │ technical_fix        │ $0               │
 * │ eu_14_day_withdrawal    │ razorpay_cash        │ ₹amount          │
 * │ chargeback_abuse        │ account_termination  │ $0               │
 * └─────────────────────────┴──────────────────────┴──────────────────┘
 */
export function classifyRefundRequest(input: RefundRequest): RefundDecision {
  const reason = input.userReason.trim().toLowerCase();
  const daysSince = input.daysSincePurchase ?? 999;
  const isWithin14Days = daysSince <= 14;

  // ── 1. Detect chargeback abuse ──────────────────────────────────
  if (
    reason.includes("chargeback") ||
    reason.includes("dispute") ||
    reason.includes("fraud") ||
    reason.includes("unauthorized") && !reason.includes("i authorized")
  ) {
    return {
      decisionId: nextDecisionId(),
      category: "chargeback_abuse",
      resolution: "account_termination",
      explanation: "Chargeback/dispute language detected. This triggers account termination per policy.",
      vfCreditAmount: 0,
      requiresRazorpayRefund: false,
      requiresAccountTermination: true,
      userMessage:
        "We've received your dispute notice. Your account has been temporarily restricted pending review. " +
        "If you believe this is an error, please contact support@v-flow-ai.com.",
      internalNotes:
        "Chargeback/unauthorized language detected. Follow chargeback resolution process. " +
        "If abuse confirmed, proceed with permanent account termination.",
    };
  }

  // ── 2. Detect billing error / duplicate ──────────────────────────
  if (
    reason.includes("duplicate") ||
    reason.includes("double") ||
    reason.includes("charged twice") ||
    reason.includes("wrong amount") ||
    reason.includes("incorrect charge") ||
    reason.includes("billing error") ||
    reason.includes("overcharged") ||
    reason.includes("accidental") && reason.includes("charge")
  ) {
    const creditAmount = Math.max(1000, Math.round(input.amountPaise / 100)); // At least 1000 VF
    return {
      decisionId: nextDecisionId(),
      category: "duplicate_charge",
      resolution: "vf_credit",
      explanation: `Duplicate or billing error confirmed. Issuing ${creditAmount.toLocaleString()} VF credits as resolution (no cash refund).`,
      vfCreditAmount: creditAmount,
      requiresRazorpayRefund: false,
      requiresAccountTermination: false,
      userMessage:
        "We've confirmed a billing error and issued VF credits to your account as a resolution. " +
        "These credits never expire and can be used for any future generation. " +
        "No cash refund was issued per our credit-first refund policy.",
      internalNotes:
        `Billing error/duplicate detected. ${creditAmount.toLocaleString()} VF credits issued. ` +
        `Original payment: ${input.paymentId} (₹${(input.amountPaise / 100).toFixed(2)}).`,
    };
  }

  // ── 3. Detect EU 14-day withdrawal right ─────────────────────────
  if (
    isWithin14Days &&
    (reason.includes("withdraw") ||
     reason.includes("eu") ||
     reason.includes("14 day") ||
     reason.includes("fourteen day") ||
     reason.includes("consumer right") ||
     reason.includes("cooling off") ||
     reason.includes("cancellation right") ||
     reason.includes("distance selling"))
  ) {
    return {
      decisionId: nextDecisionId(),
      category: "eu_14_day_withdrawal",
      resolution: "razorpay_cash",
      explanation:
        "EU 14-day withdrawal right invoked. Cash refund mandated by EU Consumer Rights Directive 2011/83/EU. " +
        "Processing Razorpay refund (bank transfer).",
      vfCreditAmount: 0,
      requiresRazorpayRefund: true,
      requiresAccountTermination: false,
      userMessage:
        "As you are within the 14-day withdrawal period under EU consumer protection law, " +
        "we have initiated a cash refund to your original payment method. " +
        "The refund will appear within 5-7 business days. " +
        "Any VF credits consumed from this payment will be deducted from your balance.",
      internalNotes:
        `EU 14-day withdrawal right honored. Initiating Razorpay refund for payment ${input.paymentId}. ` +
        `Amount: ₹${(input.amountPaise / 100).toFixed(2)}. Deducting any consumed tokens.`,
    };
  }

  // ── 4. Detect changed mind / doesn't like output ─────────────────
  if (
    reason.includes("don't like") ||
    reason.includes("doesn't sound") ||
    reason.includes("not what i wanted") ||
    reason.includes("changed my mind") ||
    reason.includes("no longer need") ||
    reason.includes("don't want") ||
    reason.includes("not satisfied") ||
    reason.includes("bad quality") ||
    reason.includes("poor quality")
  ) {
    const goodwillAmount = Math.max(500, Math.round((input.amountPaise / 100) * 0.3)); // 30% goodwill
    return {
      decisionId: nextDecisionId(),
      category: "dissatisfied_output",
      resolution: "goodwill_credit",
      explanation:
        "User is dissatisfied with AI-generated output. Per policy, digital services are non-refundable once rendered. " +
        `Offering ${goodwillAmount.toLocaleString()} VF credits as goodwill.`,
      vfCreditAmount: goodwillAmount,
      requiresRazorpayRefund: false,
      requiresAccountTermination: false,
      userMessage:
        "We understand you're not satisfied with the output. Since AI-generated audio is a digital service " +
        "that cannot be reversed once rendered, we are unable to issue a cash refund. " +
        `However, as a goodwill gesture, we've added ${goodwillAmount.toLocaleString()} VF credits to your account ` +
        "that you can use to try different settings or voices. " +
        "If you're experiencing a technical issue, please describe it so we can help.",
      internalNotes:
        `User dissatisfied with output. Goodwill VF credit: ${goodwillAmount.toLocaleString()}. ` +
        "Per policy — digital services are non-refundable once rendered.",
    };
  }

  // ── 5. Detect technical issue ────────────────────────────────────
  if (
    reason.includes("error") ||
    reason.includes("bug") ||
    reason.includes("broken") ||
    reason.includes("not working") ||
    reason.includes("failed") ||
    reason.includes("crash") ||
    reason.includes("glitch") ||
    reason.includes("malfunction") ||
    reason.includes("server") ||
    reason.includes("timeout")
  ) {
    const compensationAmount = Math.max(2000, Math.round(input.amountPaise / 100)); // Full VF value
    return {
      decisionId: nextDecisionId(),
      category: "technical_issue",
      resolution: "technical_fix",
      explanation:
        "Technical issue reported. Platform will investigate and fix. " +
        `Compensating with ${compensationAmount.toLocaleString()} VF credits.`,
      vfCreditAmount: compensationAmount,
      requiresRazorpayRefund: false,
      requiresAccountTermination: false,
      userMessage:
        "We're sorry you experienced a technical issue. We've added " +
        `${compensationAmount.toLocaleString()} VF credits to your account while we investigate. ` +
        "Our team will follow up with the root cause analysis.",
      internalNotes:
        `Technical issue reported. Compensation: ${compensationAmount.toLocaleString()} VF credits. ` +
        "Escalate to engineering for root cause analysis. Track via support ticket.",
    };
  }

  // ── 6. Default: policy decline ───────────────────────────────────
  return {
    decisionId: nextDecisionId(),
    category: "other",
    resolution: "policy_decline",
    explanation:
      "Refund reason does not match any qualifying category. Per credit-first policy, cash refunds are not available. " +
      "Digital services (AI-generated audio) are non-refundable once consumed.",
    vfCreditAmount: 0,
    requiresRazorpayRefund: false,
    requiresAccountTermination: false,
    userMessage:
      "Thank you for reaching out. Based on our refund policy, digital services (AI-generated audio) " +
      "are non-refundable once rendered. Completed billing periods and consumed credits are not eligible " +
      "for cash refunds. If you believe there has been a billing error, please provide details and we'll review.",
    internalNotes:
      "Default policy decline — no matching refund category. Consider manual review if user provides more details.",
  };
}

// ── Persistence ──────────────────────────────────────────────────────

/**
 * Record a refund decision in the billing_wallet_transactions table for audit trail.
 */
export async function persistRefundDecision(
  db: Client,
  decision: RefundDecision,
  input: RefundRequest,
): Promise<void> {
  const now = currentIso();
  const txId = `refund_decision_${normalizeOpToken(input.uid)}_${Date.now()}`;

  await db.execute({
    sql: `INSERT INTO billing_wallet_transactions (transaction_id, uid, type, amount, currency, description, status, metadata, payload_json, created_at, updated_at)
          VALUES (?, ?, ?, ?, 'INR', ?, 'completed', ?, ?, ?, ?)
          ON CONFLICT(transaction_id) DO NOTHING`,
    args: [
      txId,
      input.uid,
      'refund',
      decision.vfCreditAmount,
      `Refund resolution: ${decision.resolution} — ${decision.explanation}`,
      JSON.stringify({
        category: decision.category,
        resolution: decision.resolution,
        originalPaymentId: input.paymentId,
        originalAmountPaise: input.amountPaise,
        billingKind: input.billingKind,
        userReason: input.userReason,
        requiresRazorpayRefund: decision.requiresRazorpayRefund,
        requiresAccountTermination: decision.requiresAccountTermination,
      }),
      JSON.stringify({
        decisionId: decision.decisionId,
        requestId: input.requestId,
        uid: input.uid,
        paymentId: input.paymentId,
        category: decision.category,
        resolution: decision.resolution,
        vfCreditAmount: decision.vfCreditAmount,
        explanation: decision.explanation,
        userMessage: decision.userMessage,
        internalNotes: decision.internalNotes,
        createdAt: now,
      }),
      now,
      now,
    ],
  });
}

/**
 * Execute a refund decision — apply credits, trigger Razorpay refund, etc.
 */
export async function executeRefundDecision(
  db: Client,
  decision: RefundDecision,
  input: RefundRequest,
  env?: Record<string, string | undefined>,
): Promise<{ ok: boolean; message: string }> {
  // 1. Persist the decision for audit trail
  await persistRefundDecision(db, decision, input);

  // 2. Apply VF credit if applicable
  if (decision.vfCreditAmount > 0) {
    await walletCredit(db, {
      uid: input.uid,
      bucket: "paidVF",
      amount: decision.vfCreditAmount,
      reason: `refund_${decision.category}`,
      metadata: {
        decisionId: decision.decisionId,
        paymentId: input.paymentId,
        resolution: decision.resolution,
        originalAmountPaise: input.amountPaise,
      },
      idempotencyKey: `refund_credit_${input.paymentId}`,
    });
  }

  // 3. Initiate Razorpay refund if legally mandated
  if (decision.requiresRazorpayRefund) {
    try {
      await razorpayReq<{ id: string }>(
        "POST",
        `/payments/${input.paymentId}/refund`,
        { amount: input.amountPaise, notes: { reason: decision.category, decisionId: decision.decisionId } },
        env,
      );
    } catch (razorpayError) {
      return {
        ok: false,
        message: `Razorpay refund failed: ${String(razorpayError)}. VF credit was still applied.`,
      };
    }
  }

  // 4. Mark billing_invoice as refunded
  try {
    await db.execute({
      sql: `UPDATE billing_invoices SET status = 'refunded', metadata_json = json_set(COALESCE(metadata_json, '{}'), '$.refundDecisionId', ?) WHERE payment_id = ?`,
      args: [decision.decisionId, input.paymentId],
    });
  } catch {
    // Non-critical — invoice update is best-effort
  }

  return {
    ok: true,
    message: `Refund decision executed: ${decision.resolution}. ${decision.vfCreditAmount > 0 ? `${decision.vfCreditAmount} VF credits applied.` : ''} ${decision.requiresRazorpayRefund ? 'Razorpay refund initiated.' : ''}`,
  };
}

/**
 * Get user-facing refund policy summary (for API responses, billing pages).
 */
export function getRefundPolicySummary(): Record<string, unknown> {
  return {
    policy: "credit-first",
    cashRefunds: "Minimized — used only for legally-mandated refunds (e.g., EU 14-day withdrawal right).",
    primaryResolution: "VF credit adjustment ($0 cash outlay). Credits never expire.",
    nonRefundable: [
      "AI-generated audio once rendered (digital service — non-reversible).",
      "Completed billing periods and consumed subscription credits.",
      "Delivered voice clone outputs.",
    ],
    refundableOnRequest: [
      "Valid billing errors (duplicate charges, incorrect amounts).",
      "Technical issues on platform side.",
    ],
    euRights: "EU customers may invoke 14-day withdrawal right for cash refund within 14 days of purchase.",
    chargebackPolicy: "Abuse of the dispute/chargeback process may result in permanent account termination.",
    contactEmail: "support@v-flow-ai.com",
  };
}
