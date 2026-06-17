/**
 * Stripe Webhook Handler — DEDICATED ENDPOINT (thin wrapper)
 *
 * This is a standalone Cloudflare Pages Function that ONLY handles
 * incoming Stripe webhook events. It delegates all processing to
 * `billingWebhook.ts` which contains the shared webhook logic.
 *
 * This file does NOT share middleware with any REST API route, bypasses
 * auth, and returns 200 quickly after receipt.
 *
 * Heavy processing (R2 receipt storage, email sending) is deferred via
 * ctx.waitUntil() so Stripe gets a fast 200 response.
 *
 * ACTIVE PAYMENT PROVIDER: Stripe (primary) — Razorpay is "in development — not active".
 * All subscription, token-pack, and VC-pack billing flows go through Stripe.
 * Razorpay code in api.v2.billing.ts is kept for reference during migration
 * and will be removed after Razorpay integration is fully verified.
 *
 * ═══════════════════════════════════════════════════════════════════════
 * Endpoint:  POST /api/webhook/stripe
 * Origin:    Configure in Stripe Dashboard → Webhooks → Add endpoint
 * Events:    checkout.session.completed, customer.subscription.updated,
 *            customer.subscription.deleted, charge.refunded,
 *            charge.dispute.created, invoice.payment_failed,
 *            invoice.payment_succeeded
 * ═══════════════════════════════════════════════════════════════════════
 */

import { handleStripeWebhook } from "./helpers/billingWebhook";

// ── Public loader (not used — Stripe POST only) ─────────────────────

export const loader = (): Response =>
  new Response("Method Not Allowed", { status: 405 });

// ── Content-Type validation ──────────────────────────────────────────
// Webhook endpoints bypass apiWrapper which normally handles this.
// Stripe sends application/json, so validate directly.
function validateWebhookContentType(request: Request): Response | null {
  const method = request.method.toUpperCase();
  if (method === "POST" || method === "PUT" || method === "PATCH") {
    const contentType = request.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      return new Response(
        JSON.stringify({ error: "Unsupported Media Type. Expected Content-Type: application/json" }),
        { status: 415, headers: { "Content-Type": "application/json" } },
      );
    }
  }
  return null;
}

// ── Action (webhook entry — thin wrapper) ───────────────────────────

export const action = async ({
  request,
  context,
}: {
  request: Request;
  context: { env?: Record<string, string | undefined>; waitUntil?: (p: Promise<unknown>) => void };
}): Promise<Response> => {
  const contentTypeError = validateWebhookContentType(request);
  if (contentTypeError) return contentTypeError;

  return handleStripeWebhook(
    request,
    context as { waitUntil?: (p: Promise<unknown>) => void },
    context.env as Record<string, string | undefined>,
  );
};
