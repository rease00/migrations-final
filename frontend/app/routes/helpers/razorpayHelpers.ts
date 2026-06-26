import { asString, asLower, currentIso } from "./billingHelpers";

const RAZORPAY_API_BASE = "https://api.razorpay.com/v1";

/**
 * Get the env bindings object, preferring the explicit `env` parameter over
 * `process.env` (which is NOT available in Cloudflare Workers).
 * All secret readers MUST use this helper so they work in both
 * Workers (via ctx.env bindings) and Node.js (via process.env for tests).
 */
function resolveEnv(env?: Record<string, string | undefined>): Record<string, string | undefined> {
  return env || (typeof process !== 'undefined' ? (process.env as Record<string, string | undefined>) : {});
}

export function razorpayKeyId(env?: Record<string, string | undefined>): string {
  const e = resolveEnv(env);
  const k = String(e.RAZORPAY_KEY_ID || '').trim();
  if (!k) throw new Error("RAZORPAY_KEY_ID is missing. Set RAZORPAY_KEY_ID in your environment.");
  return k;
}

export function razorpayKeySecret(env?: Record<string, string | undefined>): string {
  const e = resolveEnv(env);
  const k = String(e.RAZORPAY_KEY_SECRET || '').trim();
  if (!k) throw new Error("RAZORPAY_KEY_SECRET is missing");
  return k;
}

export function razorpayWebhookSecret(env?: Record<string, string | undefined>): string {
  const e = resolveEnv(env);
  return String(e.RAZORPAY_WEBHOOK_SECRET || '').trim();
}

/**
 * Get Razorpay plan ID mapping. Format: JSON object with planKey → plan_id.
 * Example: {"starter":"plan_xxxx","creator":"plan_xxxx","pro":"plan_xxxx","scale":"plan_xxxx"}
 * Stored in RAZORPAY_PLAN_IDS env var.
 */
export function razorpayPlanIdMap(env?: Record<string, string | undefined>): Record<string, string> {
  const e = resolveEnv(env);
  const raw = String(e.RAZORPAY_PLAN_IDS || '{}').trim();
  try {
    return JSON.parse(raw) as Record<string, string>;
  } catch {
    return {};
  }
}

/** Razorpay API call with basic auth */
export async function razorpayReq<T>(
  method: string,
  path: string,
  body?: Record<string, unknown>,
  env?: Record<string, string | undefined>,
): Promise<T> {
  const key = razorpayKeyId(env);
  const secret = razorpayKeySecret(env);
  const auth = btoa(`${key}:${secret}`);

  const headers: Record<string, string> = {
    Authorization: `Basic ${auth}`,
    "Content-Type": "application/json",
  };

  const res = await fetch(`${RAZORPAY_API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      asString((data as { error?: { description?: string } })?.error?.description) ||
        `Razorpay API error (${res.status})`
    );
  }
  return data as T;
}

/** Verify Razorpay webhook signature */
export async function verifyRazorpaySignature(
  body: string,
  signature: string,
  secret: string
): Promise<boolean> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"]
  );
  const sigBin = hexToBytes(signature);
  return crypto.subtle.verify("HMAC", key, sigBin, enc.encode(body));
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substr(i, 2), 16);
  }
  return bytes;
}

// ── Subscription Management ───────────────────────────────────────────

/**
 * Create a Razorpay subscription for a user.
 * Uses pre-configured plan IDs from RAZORPAY_PLAN_IDS env var.
 * Returns subscription with short_url for redirect.
 *
 * @param planKey - Plan key (starter, creator, pro, scale)
 * @param userId - User's UID
 * @param env - Environment bindings
 * @param options - Optional: total_count, customer_notify, etc.
 */
export async function createRazorpaySubscription(
  planKey: string,
  userId: string,
  env?: Record<string, string | undefined>,
  options: {
    totalCount?: number;
    customerNotify?: boolean;
    couponCode?: string;
    expireBy?: number;
  } = {},
): Promise<Record<string, unknown>> {
  const plans = razorpayPlanIdMap(env);
  const planId = plans[planKey];
  if (!planId) {
    throw new Error(`No Razorpay plan ID configured for plan key: ${planKey}. Set RAZORPAY_PLAN_IDS env var.`);
  }

  const body: Record<string, unknown> = {
    plan_id: planId,
    total_count: options.totalCount ?? 24,
    customer_notify: options.customerNotify ?? true,
    notes: {
      uid: userId,
      planKey,
    },
  };

  if (options.expireBy) {
    body.expire_by = options.expireBy;
  }

  return razorpayReq<Record<string, unknown>>(
    "POST",
    "/subscriptions",
    body,
    env,
  );
}

/**
 * Cancel a Razorpay subscription.
 * By default cancels at the end of the current billing cycle.
 * Set `immediate` to true for immediate cancellation with possible refund.
 *
 * @param subscriptionId - Razorpay subscription ID (sub_xxxx)
 * @param immediate - Whether to cancel immediately (default: false)
 * @param env - Environment bindings
 */
export async function cancelRazorpaySubscription(
  subscriptionId: string,
  immediate: boolean = false,
  env?: Record<string, string | undefined>,
): Promise<Record<string, unknown>> {
  const path = immediate
    ? `/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`
    : `/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`;

  // Razorpay cancel endpoint: POST /v1/subscriptions/{id}/cancel
  // Optional body: { "cancel_at_cycle_end": true } for end-of-cycle
  return razorpayReq<Record<string, unknown>>(
    "POST",
    path,
    immediate ? {} : { cancel_at_cycle_end: true },
    env,
  );
}

/**
 * Pause a Razorpay subscription.
 *
 * @param subscriptionId - Razorpay subscription ID
 * @param env - Environment bindings
 */
export async function pauseRazorpaySubscription(
  subscriptionId: string,
  env?: Record<string, string | undefined>,
): Promise<Record<string, unknown>> {
  return razorpayReq<Record<string, unknown>>(
    "POST",
    `/subscriptions/${encodeURIComponent(subscriptionId)}/pause`,
    { pause_at: "cycle_end" },
    env,
  );
}

/**
 * Resume a paused Razorpay subscription.
 *
 * @param subscriptionId - Razorpay subscription ID
 * @param env - Environment bindings
 */
export async function resumeRazorpaySubscription(
  subscriptionId: string,
  env?: Record<string, string | undefined>,
): Promise<Record<string, unknown>> {
  return razorpayReq<Record<string, unknown>>(
    "POST",
    `/subscriptions/${encodeURIComponent(subscriptionId)}/resume`,
    {},
    env,
  );
}

/**
 * Fetch subscription details from Razorpay.
 *
 * @param subscriptionId - Razorpay subscription ID
 * @param env - Environment bindings
 */
export async function getRazorpaySubscription(
  subscriptionId: string,
  env?: Record<string, string | undefined>,
): Promise<Record<string, unknown>> {
  return razorpayReq<Record<string, unknown>>(
    "GET",
    `/subscriptions/${encodeURIComponent(subscriptionId)}`,
    undefined,
    env,
  );
}

/**
 * Create a Razorpay order for one-time payments (token packs, VC packs).
 *
 * @param amountInPaise - Amount in paise (₹1 = 100 paise)
 * @param receipt - Unique receipt ID
 * @param notes - Metadata notes
 * @param env - Environment bindings
 */
export async function createRazorpayOrder(
  amountInPaise: number,
  receipt: string,
  notes: Record<string, string>,
  env?: Record<string, string | undefined>,
): Promise<{ id: string; amount: number; currency: string; receipt: string; status: string }> {
  return razorpayReq<{ id: string; amount: number; currency: string; receipt: string; status: string }>(
    "POST",
    "/orders",
    {
      amount: amountInPaise,
      currency: "INR",
      receipt,
      notes,
    },
    env,
  );
}

/**
 * Fetch a list of invoices/ payments for a user's subscription.
 *
 * @param subscriptionId - Razorpay subscription ID
 * @param env - Environment bindings
 */
export async function getSubscriptionInvoices(
  subscriptionId: string,
  env?: Record<string, string | undefined>,
): Promise<{ items: Record<string, unknown>[] }> {
  return razorpayReq<{ items: Record<string, unknown>[] }>(
    "GET",
    `/subscriptions/${encodeURIComponent(subscriptionId)}/invoices`,
    undefined,
    env,
  );
}

/**
 * Razorpay Native Invoice — Line Item type for invoice creation.
 */
export interface RazorpayInvoiceLineItem {
  /** Item name (e.g. "Starter Plan", "Boost Token Pack"). */
  name: string;
  /** Item amount in paise (₹1 = 100 paise). */
  amount: number;
  /** Item quantity (default: 1). */
  quantity?: number;
  /** Optional SKU / description. */
  description?: string;
}

/**
 * Create a Razorpay native invoice via POST /v1/invoices.
 *
 * Brand "V-Flow AI" and logo are set via Razorpay Dashboard → Settings → Branding.
 * This call creates an invoice with line items, customer info, and notes.
 *
 * @param params.invoiceId  - Unique invoice ID (e.g. "inv_abc123")
 * @param params.customerId - Razorpay customer ID (cust_xxxx)
 * @param params.email      - Customer email for invoice notification
 * @param params.lineItems  - Array of line items (name, amount in paise, quantity)
 * @param params.notes      - Metadata notes (uid, planKey, billingKind, etc.)
 * @param params.env        - Environment bindings
 * @returns Razorpay invoice object
 */
export async function createRazorpayInvoice(params: {
  invoiceId: string;
  customerId?: string;
  email: string;
  lineItems: RazorpayInvoiceLineItem[];
  notes?: Record<string, string>;
  env?: Record<string, string | undefined>;
}): Promise<Record<string, unknown>> {
  const { invoiceId, customerId, email, lineItems, notes, env } = params;

  // Razorpay requires at least one line item
  if (!lineItems || lineItems.length === 0) {
    throw new Error("At least one line item is required to create a Razorpay invoice.");
  }

  const body: Record<string, unknown> = {
    type: "link",
    description: "V-Flow AI — Payment Receipt",
    customer: {
      ...(customerId ? { id: customerId } : {}),
      email,
      contact: notes?.contact || undefined,
      billing_address: {
        gstin: "GSTINHERE",  // ← Set actual V-Flow AI GSTIN in Razorpay Dashboard
      },
    },
    line_items: lineItems.map((item) => ({
      name: item.name,
      amount: item.amount,
      currency: "INR",
      quantity: item.quantity ?? 1,
      ...(item.description ? { description: item.description } : {}),
    })),
    notes: {
      ...(notes || {}),
      invoiceId,
      brand: "V-Flow AI",
      supportEmail: "support@v-flow-ai.com",
    },
    receipt: invoiceId,
    reminder_enable: false,  // no auto-reminders for payment receipts
    sms_notify: 0,
    email_notify: 0,         // we send our own email
    partial_payment: false,
  };

  return razorpayReq<Record<string, unknown>>(
    "POST",
    "/invoices",
    body,
    env,
  );
}

/**
 * Create a Razorpay refund for a payment.
 *
 * ═══════════════════════════════════════════════════════════════════════
 * POLICY: Cash refunds via Razorpay are used ONLY for legally-mandated
 * refunds (e.g., EU 14-day withdrawal right). All other refunds use
 * VF credit adjustments ($0 cash outlay).
 * ═══════════════════════════════════════════════════════════════════════
 *
 * @param paymentId - Razorpay payment ID (pay_XXXX)
 * @param amountPaise - Amount to refund in paise (INR)
 * @param notes - Optional notes to attach to the refund
 * @param env - Environment bindings
 * @returns Razorpay refund object with id and status
 */
export async function createRazorpayRefund(
  paymentId: string,
  amountPaise: number,
  notes?: Record<string, string>,
  env?: Record<string, string | undefined>,
): Promise<Record<string, unknown>> {
  if (!paymentId) {
    throw new Error("Razorpay payment ID is required for refund.");
  }

  const body: Record<string, unknown> = {
    amount: amountPaise,
    ...(notes ? { notes } : {}),
  };

  return razorpayReq<Record<string, unknown>>(
    "POST",
    `/payments/${paymentId}/refund`,
    body,
    env,
  );
}
