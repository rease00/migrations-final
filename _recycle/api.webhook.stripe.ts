/**
 * ⚠️ STRIPE HAS BEEN FULLY REMOVED — Razorpay is the sole payment provider.
 * This endpoint is disabled. Any in-flight Stripe webhooks will receive a 410 Gone.
 *
 * Stripe webhooks should be handled by the Razorpay webhook handler.
 * Configure Razorpay webhooks in the Razorpay Dashboard instead.
 *
 * ═══════════════════════════════════════════════════════════════════════
 * Old endpoint:  POST /api/webhook/stripe (now returns 410 Gone)
 * ═══════════════════════════════════════════════════════════════════════
 */

export const loader = (): Response =>
  new Response("Gone — Stripe has been removed. Use Razorpay webhooks instead.", {
    status: 410,
    headers: { "Content-Type": "text/plain" },
  });

export const action = (): Response =>
  new Response("Gone — Stripe has been removed. Use Razorpay webhooks instead.", {
    status: 410,
    headers: { "Content-Type": "text/plain" },
  });
