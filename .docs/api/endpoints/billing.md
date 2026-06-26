# Billing Endpoints

**Base Path:** `/api/v2/billing`
**Handler:** `api.v2.billing.ts`
**Worker:** Cloudflare Pages Function (React Router v7)

## Overview

Subscription management, Stripe checkout, coupon redemption, wallet conversion, and webhook handling.

## Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/v2/billing/account-summary` | Bearer JWT | Billing summary with subscription + wallet |
| POST | `/api/v2/billing/webhook` | None (sig verified) | Stripe webhook handler |
| POST | `/api/v2/billing/checkout-session` | Bearer JWT | Create Stripe checkout session |
| POST | `/api/v2/billing/portal-session` | Bearer JWT | Create Stripe billing portal session |
| POST | `/api/v2/billing/subscription/cancel` | Bearer JWT | Cancel active subscription |
| POST | `/api/v2/billing/subscription/resume` | Bearer JWT | Resume canceled subscription |
| POST | `/api/v2/billing/coupons/redeem` | Bearer JWT | Redeem a coupon code |
| POST | `/api/v2/billing/wallet/vc/convert` | Bearer JWT | Convert between wallet currencies |

## Stripe Webhook Events

The webhook handles these Stripe event types:
- `checkout.session.completed`
- `customer.subscription.updated`
- `customer.subscription.deleted`
- `charge.refunded`
- `charge.dispute.created`

## Plans

| Plan | Monthly VF | Monthly Text | Price (INR/mo) | TTS RPM |
|------|-----------|-------------|----------------|---------|
| Free | 10,000 | 100,000 | ₹0 | 10 |
| Launcher | 30,000 | 500,000 | ₹129 | 10 |
| Starter | 75,000 | 1,000,000 | ₹428 | 10 |
| Creator | 225,000 | 1,000,000 | ₹1,424 | 10 |
| Pro | 500,000 | 5,000,000 | ₹2,699 | 10 |
| Scale | 850,000 | 5,000,000 | ₹3,825 | 10 |

## Sequence Diagram

```mermaid
sequenceDiagram
  actor Client
  participant Worker as Cloudflare Worker
  participant Stripe
  participant DB as Turso (libsql)
  Client->>Worker: POST /api/v2/billing/checkout-session
  Worker->>Worker: verify JWT
  Worker->>DB: ensure/read Stripe customer
  DB-->>Worker: customerId
  Worker->>Stripe: POST /v1/checkout/sessions
  Stripe-->>Worker: { id, url }
  Worker-->>Client: 200 { provider, redirectUrl, sessionId }
  Client->>Stripe: redirect to Stripe Checkout
  Stripe-->>Client: payment completed
  Stripe->>Worker: POST /api/v2/billing/webhook
  Note over Stripe,Worker: checkout.session.completed
  Worker->>DB: update entitlements (plan, limits)
  Worker->>DB: update user_profiles (plan, ttsRpm)
  Worker-->>Stripe: 200 { ok: true }
```
