# Automated Email System — Setup Guide

## What This System Does

This system automatically sends transactional emails for:
1. **Billing receipts** — Sent after every successful payment (Stripe webhook)
2. **Payment confirmations** — Quick "thank you" email after purchase
3. **Voice clone consent** — Confirmation when user consents to voice biometrics
4. **Consent withdrawal** — Notification when user withdraws consent
5. **Terms of Service acceptance** — Record sent on first signup
6. **Email verification** — better-auth verification links

## Setup Steps

### 1. Create a Resend Account (Free)

1. Go to [resend.com](https://resend.com) and sign up (free tier: 100 emails/day)
2. Verify your domain (e.g., `v-flow-ai.com`) so emails come from `noreply@v-flow-ai.com`
3. Go to API Keys → Create API Key → Copy the key

### 2. Add Environment Variable

Add to your `.env` file, `backend-dev.env.json`, and Cloudflare Pages/Workers secrets:

```env
RESEND_API_KEY=re_xxxxxxxxxxxxx
EMAIL_FROM=noreply@v-flow-ai.com
EMAIL_FROM_NAME=V-Flow AI
EMAIL_REPLY_TO=support@v-flow-ai.com
EMAIL_ADMIN=admin@v-flow-ai.com
EMAIL_ENABLED=true
```

### 3. Using Your Google Workspace (Optional)

Since you have Google Workspace, you can either:
- **Option A**: Use Resend's domain verification (simplest, 5 min setup) — verify your domain in Resend, done
- **Option B**: Use Resend with your Google Workspace SMTP — configure Resend to route through Gmail SMTP

**Recommended: Option A** — Just verify your domain in Resend's dashboard. Emails come from `noreply@v-flow-ai.com` which matches your Google Workspace domain.

### 4. Verify It Works

After deployment, trigger these to test:
1. Sign up → Check for **ToS acceptance email** + **1000 VF signup bonus**
2. Buy something → Check for **payment confirmation** + **receipt email**
3. Use voice cloning → Check for **consent confirmation email**
4. Withdraw consent → Check for **withdrawal email**

### 5. Enable Email Verification (Optional)

In `frontend/src/server/auth/better-auth.ts`, change:
```ts
requireEmailVerification: false,  // → true
```
This enables email verification during signup. Users must click the verification link before signing in.

## File Structure

```
frontend/src/server/email/
├── index.ts              # Barrel export
├── config.ts             # Email config (read from env)
├── service.ts            # Resend API wrapper
├── types.ts              # Type definitions
└── templates/
    ├── index.ts          # Barrel export
    ├── receipt.ts        # Receipt HTML template
    ├── consent-confirmation.ts  # VC consent confirmation
    ├── tos-acceptance.ts # ToS acceptance record
    ├── payment-confirmation.ts  # Payment success
    └── security-alert.ts # Suspension/security alerts
```

## Cost

| Service | Free Tier | Cost at Scale |
|---------|-----------|---------------|
| **Resend** | 100 emails/day | $0 (free) for first 3,000/month |
| **Cloudflare Workers** | 100K req/day | Already free |
| **Turso** | 9GB DB | Already free |
| **R2** | 10GB storage | Already free |

**Total additional cost: $0/month for up to 100 emails/day**

## Why Not Use Gmail SMTP Directly?

Cloudflare Workers cannot use `nodemailer` or SMTP libraries (they use Node.js APIs not available in Workers). Options that DO work in Workers:

| Service | How | Free Tier | 
|---------|-----|-----------|
| **Resend** | REST API via `fetch()` | ✅ 100 emails/day |
| **Mailgun** | REST API via `fetch()` | ✅ 100 emails/day |
| **SendGrid** | REST API via `fetch()` | ✅ 100 emails/day |
| **Gmail API** | OAuth2 + REST | ✅ API quotas apply |

Resend is recommended because it has the simplest API, best developer experience, and works perfectly in Workers with zero polyfills.
