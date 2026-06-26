# Automated Email System — Setup Guide

> **Current setup:** Google Workspace Gmail API (service account with domain-wide delegation)
> **Cost:** $0 — included with your Google Workspace subscription
> **No third-party email service needed** (Resend/SendGrid removed)

## What This System Does

This system automatically sends transactional emails for:
1. **Billing receipts** — Sent after every successful payment
2. **Payment confirmations** — Quick "thank you" email after purchase
3. **Payment failed** — Dunning notification when recurring payment fails
4. **Voice clone consent** — Confirmation when user consents to voice biometrics
5. **Consent withdrawal** — Notification when user withdraws consent
6. **Terms of Service acceptance** — Record sent on first signup
7. **Email verification** — better-auth verification links
8. **Security alerts** — Auto-suspend, password change, account deletion

## Setup Steps

### 1. Enable Gmail API in Google Cloud Console

1. Go to [Google Cloud Console](https://console.cloud.google.com)
2. Select project: `v-flow-ai-546c3`
3. Go to **APIs & Services → Library**
4. Search for "Gmail API" → **Enable**

### 2. Create a Service Account

1. Go to **IAM → Service Accounts**
2. Click **+ Create Service Account**
3. Name: `v-flow-ai-email` (or any descriptive name)
4. Click **Create and Continue** (no roles needed)
5. **Enable Domain-Wide Delegation** — check the box
6. Click **Done**

### 3. Generate a JSON Key

1. Find the service account in the list → click the email
2. Go to **Keys** tab → **Add Key → Create New Key**
3. Choose **JSON** → **Create**
4. Save the file securely — it contains `GOOGLE_SERVICE_ACCOUNT_EMAIL` and `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`

### 4. Authorize in Google Admin Console

1. Go to [Google Admin Console](https://admin.google.com)
2. **Security → API Controls → Manage Domain Wide Delegation**
3. Click **Add new**
4. **Client ID**: Copy from the service account's "Client ID" field
5. **OAuth Scopes**: `https://www.googleapis.com/auth/gmail.send`
6. Click **Authorize**

### 5. Set Environment Variables

**Production (Cloudflare):**
```bash
wrangler pages secret put GOOGLE_SERVICE_ACCOUNT_EMAIL --project-name v-flow-ai
wrangler pages secret put GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY --project-name v-flow-ai
```

**Local development (`.dev.vars`):**
```env
GOOGLE_SERVICE_ACCOUNT_EMAIL=your-sa@v-flow-ai-546c3.iam.gserviceaccount.com
GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
EMAIL_FROM=noreply@v-flow-ai.com
EMAIL_FROM_NAME=V-Flow AI
EMAIL_REPLY_TO=support@v-flow-ai.com
EMAIL_ADMIN=rease@v-flow-ai.com
EMAIL_ENABLED=true
```

> **Important:** The private key must use `\n` for newlines when set as a Cloudflare secret. The JSON key file uses literal `\n` in the `private_key` field — copy it exactly as-is.

### 6. Verify It Works

After deployment, trigger these to test:
1. Sign up → Check for **ToS acceptance email** + **1000 VF signup bonus**
2. Buy something → Check for **payment confirmation** + **receipt email**
3. Use voice cloning → Check for **consent confirmation email**
4. Withdraw consent → Check for **withdrawal email**

### 7. Enable Email Verification (Optional)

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
├── service.ts            # Gmail API wrapper (always uses sendViaGmail)
├── gmail.ts              # Gmail API transport (JWT auth + REST)
├── types.ts              # Type definitions
└── templates/
    ├── index.ts          # Barrel export
    ├── receipt.ts        # Receipt HTML template
    ├── consent-confirmation.ts  # VC consent confirmation
    ├── tos-acceptance.ts # ToS acceptance record
    ├── payment-confirmation.ts  # Payment success
    ├── payment-failed.ts # Payment failed / dunning
    └── security-alert.ts # Suspension/security alerts
```

## Architecture

```
sendEmail(payload)
  └── getEmailConfig()      → Read EMAIL_* from env
  └── config.enabled?       → If disabled, log and return
  └── config.dryRun?        → If dry run, log and return
  └── sendViaGmail(payload) → Always (no fallback)
        └── getGmailAccessToken()
        │     ├── Read GOOGLE_SERVICE_ACCOUNT_EMAIL + PRIVATE_KEY
        │     ├── Build JWT assertion (RS256 signed via Web Crypto)
        │     ├── Exchange JWT for OAuth2 access token
        │     └── Return Bearer token
        └── Build RFC 2822 email
        └── POST to gmail.googleapis.com/gmail/v1/users/me/messages/send
```

## Cost

| Resource | Cost | Capacity |
|----------|------|----------|
| **Gmail API** | **$0** | Included with Google Workspace |
| **Daily send limit** | **2000 emails/day** | Per Google Workspace user |
| **API quota** | 6000 quota units/min | `messages.send` costs 100 units |
| **Service account** | **$0** | Unlimited service accounts per GCP project |

**At V-Flow AI's scale:** 2000 emails/day is sufficient for ~10K users sending verification, receipt, and notification emails. If needed, add a second Workspace user or use a service account impersonating multiple users.

## Why Gmail API Instead of Resend / SendGrid / Mailgun?

| Service | Cost for 3K emails/mo | Setup Complexity | Workers Compatible |
|---------|----------------------|:-----------------:|:------------------:|
| **Gmail API** (current) | **$0** (via Workspace) | Medium (once) | ✅ REST + Web Crypto |
| **Resend** | $0 (free tier) | Low | ✅ REST |
| **SendGrid** | $0 (100/day) | Low | ✅ REST |
| **Mailgun** | $0 (100/day) | Low | ✅ REST |

**Verdict:** Since you already pay for Google Workspace, the Gmail API costs $0 and has the highest daily limit (2000 vs 100). The one-time setup effort pays off immediately.
