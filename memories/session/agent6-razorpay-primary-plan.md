# Agent 6 — Razorpay Primary Payment Provider Plan

## Current State Assessment

- **billingHelpers.ts**: Already Razorpay-only. Header says "Stripe has been fully removed." Has `razorpayReq`, `summarizeRazorpaySubscription`, `ensureRazorpayCustomer`, `verifyRazorpaySignature`, etc. But `getStripeInstance()` was already removed (no trace).
- **billingWebhook.ts**: Already Razorpay-only webhook handler. Has all Razorpay event handlers (payment.captured, payment.failed, payment.refunded, subscription.*). BUT `api.v2.billing.ts` still imports `handleStripeWebhook` from it — that export no longer exists.
- **razorpayWebhook.ts**: Has basic `payment.captured` and `payment.failed` handlers only. Needs subscription events.
- **razorpayHelpers.ts**: Already has subscription management functions (create, cancel, pause, resume, get, invoices, order). Good.
- **api.v2.billing.ts**: Still imports Stripe symbols (`stripeReq`, `ensureStripeCustomer`, `summarizeSubscription`, `summarizePaymentMethod`, `BILLING_PROVIDER_STRIPE`, `handleStripeWebhook`). All Stripe endpoints need conversion to Razorpay.
- **api.webhook.stripe.ts**: Has deprecation notice already but needs stronger "fully removed" message.

## Changes Required

### 1. api.v2.billing.ts — Major rewrite
- Replace header comment
- Fix imports: replace Stripe imports with Razorpay equivalents (`razorpayReq`, `ensureRazorpayCustomer`, `summarizeRazorpaySubscription`, `BILLING_PROVIDER_RAZORPAY`, etc.)
- account-summary: Replace Stripe invoice/subscription/pm fetch with Razorpay
- checkout-session: Replace Stripe Checkout → Razorpay Subscription API
- portal-session: Replace Stripe Portal → Razorpay (hosted subscription page via short_url)
- subscription/cancel: Replace Stripe → Razorpay cancel API
- subscription/resume: Replace Stripe → Razorpay resume API
- token-pack/checkout-session: Replace Stripe Checkout → Razorpay Orders API
- vc-token-pack/checkout-session: Replace Stripe Checkout → Razorpay Orders API
- Remove Stripe webhook route (line with handleStripeWebhook), keep Razorpay webhook route
- The razorpay/create-order endpoint stays as-is
- Remove `handleStripeWebhook` import

### 2. billingHelpers.ts — Minor
- Add `getRazorpayInstance()` that returns `{ keyId, keySecret }`
- Already Razorpay-only, no Stripe references remain

### 3. billingWebhook.ts — Already done
- Already only handles Razorpay webhooks
- Has all subscription event handlers
- No changes needed

### 4. razorpayWebhook.ts — Add subscription handlers
- Add `subscription.charged` — update entitlements
- Add `subscription.cancelled` — mark plan as cancelled
- Add `subscription.activated` — activate plan
- Add `subscription.completed` — downgrade to free
- Add `subscription.paused` / `subscription.resumed` / `subscription.updated`

### 5. razorpayHelpers.ts — Already done
- Has create, cancel, pause, resume, get, invoices, order functions
- No changes needed

### 6. api.webhook.stripe.ts — Deprecation notice
- Add strong header notice: "STRIPE FULLY REMOVED — Razorpay is sole provider"
- Keep file as stub for 7-day grace period
