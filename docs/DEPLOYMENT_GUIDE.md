# V-Flow AI — Deployment Guide

> **Last updated:** 2026-06-23  
> **Target:** Production deployment of V-Flow AI to Cloudflare Pages

---

## Table of Contents

1. [Prerequisites](#1-prerequisites)
2. [Environment Setup](#2-environment-setup)
3. [Database Setup](#3-database-setup)
4. [Cloudflare Resources](#4-cloudflare-resources)
5. [Deploy Steps](#5-deploy-steps)
6. [Post-Deploy Verification](#6-post-deploy-verification)
7. [Rollback](#7-rollback)
8. [Troubleshooting](#8-troubleshooting)

---

## 1. Prerequisites

### Accounts

| Service | Account Required | Purpose | Free Tier |
|---------|-----------------|---------|-----------|
| **Cloudflare** | [dash.cloudflare.com](https://dash.cloudflare.com/sign-up) | Pages, Workers, R2, KV, Queues, D1, Durable Objects | Yes |
| **Turso** | [turso.tech](https://turso.tech) | Primary database (libSQL) | 500 MB, 9 GB/month bandwidth |
| **Razorpay** | [razorpay.com](https://razorpay.com) | Payment processing | Test mode available |
| **Google Cloud** | [console.cloud.google.com](https://console.cloud.google.com) | Vertex AI (Gemini TTS) | $300 free credits |
| **Resend** | [resend.com](https://resend.com) | Transactional emails | 100 emails/day free |
| **Sentry** | [sentry.io](https://sentry.io) | Error tracking | 5k events/month free |

### Local Tools

```bash
# Node.js 22.22.0+ (see .nvmrc / .node-version)
nvm install 22.22.0
nvm use 22.22.0

# npm 9+
npm install -g npm@latest

# Wrangler CLI (Cloudflare)
npm install -g wrangler

# Turso CLI
npm install -g @turso/cli

# Verify
node --version  # Should be >=22.22.0
npm --version   # Should be >=9
wrangler --version
turso --version
```

---

## 2. Environment Setup

### 2.1 Clone & Install

```bash
git clone <repo-url> vflowai
cd vflowai/frontend
npm install
```

### 2.2 Non-Secret Configuration (`wrangler.jsonc`)

The following are already configured in `frontend/wrangler.jsonc` — review before deploy:

| Setting | Value | Notes |
|---------|-------|-------|
| `name` | `v-flow-ai` | Production project name |
| `pages_build_output_dir` | `build/client` | React Router build output |
| `compatibility_date` | `2026-06-13` | Workers compatibility date |
| `compatibility_flags` | `nodejs_compat` | Enables Node.js APIs |
| `r2_buckets` | 5 buckets | Audio, receipts, watermarks, artifacts, payloads |
| `kv_namespaces` | 1 namespace | Hot reads cache |
| `d1_databases` | 1 database | Edge cache (webhook dedup, rate limits, feature flags) |
| `queues.producers` | `vf-tts-jobs` | TTS job queue |
| `queues.consumers` | `vf-tts-jobs` → consumer handler | TTS consumer |
| `durable_objects.bindings` | `TTS_PROGRESS_DO` | Real-time progress streaming |
| `rate_limiting` | 6 limiters | TTS, voice clone, API, admin, auth, public |

> **Important:** If you change any binding names, update the `CloudflareEnv` interface:
> ```bash
> npm run cf:typegen
> ```

### 2.3 Secrets (must be set manually)

Set each secret using `wrangler pages secret put`:

```bash
# Navigate to frontend directory
cd frontend

# Auth
npx wrangler pages secret put BETTER_AUTH_SECRET
npx wrangler pages secret put BETTER_AUTH_URL

# Database
npx wrangler pages secret put TURSO_DB_URL
npx wrangler pages secret put TURSO_DB_TOKEN

# Payments (Razorpay)
npx wrangler pages secret put RAZORPAY_KEY_ID
npx wrangler pages secret put RAZORPAY_KEY_SECRET
npx wrangler pages secret put RAZORPAY_WEBHOOK_SECRET

# Email (Gmail API via Google Workspace)
npx wrangler pages secret put GOOGLE_SERVICE_ACCOUNT_EMAIL
npx wrangler pages secret put GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY

# Google Cloud / Vertex AI
npx wrangler pages secret put GOOGLE_SERVICE_ACCOUNT_KEY
npx wrangler pages secret put GCP_PROJECT_1_API_KEY
npx wrangler pages secret put GCP_PROJECT_2_API_KEY
npx wrangler pages secret put GCP_PROJECT_3_API_KEY

# Turnstile (CAPTCHA)
npx wrangler pages secret put TURNSTILE_SITE_KEY
npx wrangler pages secret put TURNSTILE_SECRET_KEY

# Sentry
npx wrangler pages secret put VITE_SENTRY_DSN

# Google OAuth
npx wrangler pages secret put GOOGLE_CLIENT_ID
npx wrangler pages secret put GOOGLE_CLIENT_SECRET

# PII Encryption
npx wrangler pages secret put VF_PII_ENCRYPTION_SECRET

# Voice Clone (if applicable)
npx wrangler pages secret put VF_VOICE_CLONE_RUNTIME_URL
npx wrangler pages secret put VF_VOICE_CLONE_RUNTIME_TOKEN
```

### 2.4 Local Development `.env.local`

For local development, copy `frontend/.env.example` to `frontend/.env.local`:

```bash
cp frontend/.env.example frontend/.env.local
```

Then fill in the values. This file is gitignored and should never be committed.

---

## 3. Database Setup

### 3.1 Turso (Primary Database)

```bash
# Create the production database
turso db create v-flow-ai-prod

# Add read replicas in key regions
turso db replicas add v-flow-ai-prod --location us-east-1
turso db replicas add v-flow-ai-prod --location eu-west-1
turso db replicas add v-flow-ai-prod --location ap-southeast-1

# Get connection details
turso db show v-flow-ai-prod --url       # → TURSO_DB_URL
turso db show v-flow-ai-prod --token     # → TURSO_DB_TOKEN
```

**Replica strategy:**
| Location | Purpose |
|----------|---------|
| `us-east-1` (N. Virginia) | Primary — low latency for North America |
| `eu-west-1` (Ireland) | Read replica — low latency for Europe |
| `ap-southeast-1` (Singapore) | Read replica — low latency for Asia |

### 3.2 D1 (Edge Cache)

```bash
# Create the D1 edge cache database
npx wrangler d1 create vf-edge-data

# Update wrangler.jsonc with the new database_id
# wrangler d1 create outputs a UUID — paste it into wrangler.jsonc
```

### 3.3 Run Migrations

Migrations are handled via the shared schema in `src/shared/schema.ts` (Drizzle ORM). Apply them:

```bash
cd frontend
npx drizzle-kit push
```

> For production databases, use `drizzle-kit migrate` instead of push to ensure safe incremental migrations.

---

## 4. Cloudflare Resources

### 4.1 R2 Buckets

The project uses 5 R2 buckets. They are created automatically on first use, but you should verify:

```bash
npx wrangler r2 bucket list
```

Expected buckets:
| Binding | Bucket Name | Purpose | Lifecycle |
|---------|-------------|---------|-----------|
| `AUDIO_BUCKET` | `vf-audio-storage` | Generated TTS audio files | 30-day TTL |
| `BILLING_RECEIPTS` | `vf-billing-receipts` | Invoice PDFs, receipts | Permanent |
| `VF_WATERMARKS` | `vf-watermarks` | Watermark audio assets | 90-day TTL |
| `VF_ARTIFACTS` | `vf-artifacts` | Voice clone samples | 7-day TTL |
| `R2_BUCKET` | `vflow-payloads` | Workflow payloads | 30-day TTL |

Apply lifecycle rules:
```bash
# Set environment variables first
$env:CLOUDFLARE_ACCOUNT_ID = "your-account-id"
$env:CLOUDFLARE_API_TOKEN = "your-api-token"

# Run lifecycle script
node scripts/r2-lifecycle-apply.mjs
```

### 4.2 KV Namespace

```bash
# Create KV namespace (if not already created via wrangler.jsonc)
npx wrangler kv:namespace create VF_CACHE
```

Update the namespace ID in `wrangler.jsonc` under `kv_namespaces`.

### 4.3 Queues

The queue and DLQ are defined in `wrangler.jsonc` and created on first deploy. Verify:

```bash
npx wrangler queue list
```

Expected queues: `vf-tts-jobs`, `vf-tts-jobs-dlq`

### 4.4 Custom Domain

```bash
# Add custom domain via Cloudflare Pages dashboard:
# Pages → v-flow-ai → Custom domains → Set up custom domain
# Enter: v-flow-ai.com

# For API subdomain:
# Add: api.v-flow-ai.com → Pages Functions route
```

> Ensure DNS records point to Cloudflare (nameservers or proxied CNAME).

---

## 5. Deploy Steps

### 5.1 Production Deploy

```bash
cd frontend

# Full deploy (build + wrangler pages deploy)
npm run pages:deploy

# This runs:
#   1. react-router build (client + SSR)
#   2. node scripts/generate-spa-shell.mjs
#   3. wrangler pages deploy build/client --project-name v-flow-ai
```

### 5.2 Staging Deploy

```bash
cd frontend
NODE_OPTIONS=--max-old-space-size=8192 react-router build
npx wrangler pages deploy build/client --project-name v-flow-ai-staging
```

### 5.3 Preview Deployments

Every PR to `main` automatically generates a preview deployment at `{branch}.v-flow-ai.pages.dev`. No manual steps required.

### 5.4 Manual Build (with V8 flags)

For environments with limited memory:

```bash
cd frontend
cross-env NODE_OPTIONS=--max-old-space-size=8192 --max-semi-space-size=128 UV_THREADPOOL_SIZE=16 react-router build
node scripts/generate-spa-shell.mjs
npx wrangler pages deploy build/client --project-name v-flow-ai
```

---

## 6. Post-Deploy Verification

### 6.1 Health Checks

```bash
# Verify landing page loads
curl -s -o /dev/null -w "%{http_code}" https://v-flow-ai.com/

# Verify API responds
curl -s -o /dev/null -w "%{http_code}" https://api.v-flow-ai.com/health

# Verify SPA shell serves
curl -s -o /dev/null -w "%{http_code}" https://v-flow-ai.com/app/studio
```

### 6.2 Verification Checklist

| Check | Command / Method | Expected |
|-------|-----------------|----------|
| **Landing page** | Visit `https://v-flow-ai.com` | 200, renders correctly |
| **Login page** | Visit `https://v-flow-ai.com/app/login` | 200, login form visible |
| **SPA routes** | Visit `https://v-flow-ai.com/app/studio` | 200, app shell renders |
| **API health** | `curl https://api.v-flow-ai.com/health` | 200, JSON response |
| **Authentication** | Sign in with Google OAuth | Redirect to studio |
| **R2 buckets** | `npx wrangler r2 bucket list` | 5 buckets exist |
| **D1 database** | `npx wrangler d1 list` | `vf-edge-data` exists |
| **KV namespace** | `npx wrangler kv:namespace list` | Namespace exists |
| **Queues** | `npx wrangler queue list` | `vf-tts-jobs`, `vf-tts-jobs-dlq` exist |
| **Sentry** | Visit Sentry dashboard | No new errors |
| **Webhook** | Test from Razorpay dashboard | Endpoint responds 200 |
| **Backup** | Run backup script | Success |

### 6.3 Post-Deploy Tasks

1. **Check Sentry dashboard** for new errors or spikes
2. **Verify R2 bucket lifecycle rules** are applied
3. **Verify D1 database tables** are created (run `npx wrangler d1 execute vf-edge-data --command "SELECT name FROM sqlite_master WHERE type='table'"`)
4. **Run backup script** to verify database backup pipeline
5. **Check webhook connectivity** from Razorpay dashboard → Settings → Webhooks → Send test event
6. **Monitor Turso usage** at [turso.tech](https://turso.tech) dashboard — check row reads and bandwidth

---

## 7. Rollback

### 7.1 Quick Rollback (Pages Deployment)

Cloudflare Pages keeps deployment history for 30 days:

1. Go to **Cloudflare Dashboard → Pages → v-flow-ai → Deployments**
2. Find the last known-good deployment
3. Click **"Rollback to this deployment"**

### 7.2 Full Rollback (Code + Data)

```bash
# Revert code
git revert HEAD
git push origin main

# Redeploy
cd frontend
npm run pages:deploy

# If database migration needs rollback:
npx drizzle-kit drop && npx drizzle-kit push  # Use with extreme caution!
```

### 7.3 Rollback Scenarios

| Scenario | Action | Risk |
|----------|--------|------|
| **Bad frontend deploy** | Rollback Pages deployment via dashboard | None (static assets) |
| **Bad API change** | Rollback Pages deployment + revert code | Low |
| **Bad DB migration** | `drizzle-kit drop` + push previous schema | **HIGH** — data loss possible |
| **Misconfigured secrets** | `wrangler pages secret put <KEY>` with correct value | None |

> ⚠️ **Database rollbacks are destructive.** Always take a Turso dump before running migrations:
> ```bash
> turso db shell v-flow-ai-prod ".dump" > pre-migration-backup.sql
> ```

---

## 8. Troubleshooting

### Build Failures

| Symptom | Cause | Fix |
|---------|-------|-----|
| `FATAL ERROR: Reached heap limit` | Insufficient Node memory | Use `npm run pages:deploy` (already wraps with V8 flags) |
| `Build failed: Cannot find module` | Missing dependency | `npm install` then retry |
| `TypeScript error TS2307` | Missing type definitions | Check `tsconfig.vite.json` include paths |

### Deploy Failures

| Symptom | Cause | Fix |
|---------|-------|-----|
| `✘ [ERROR] API key not valid` | Wrong/missing Cloudflare API token | Verify API token has Pages permissions |
| `✘ [ERROR] A binding ... is not yet configured` | Missing KV/D1/R2 resource | Create the resource, then retry |
| `✘ [ERROR] pages deploy failed` | Build output not found | Verify `pages_build_output_dir` is correct (`build/client`) |
| `Deploy succeeded but site is blank` | SPA shell not generated | Run `node scripts/generate-spa-shell.mjs` manually |

### Runtime Errors

| Symptom | Cause | Fix |
|---------|-------|-----|
| `Cannot read properties of null (reading '...')` | Missing environment variable | Check `wrangler secret list` for missing secrets |
| `D1_ERROR: no such table` | D1 migrations not applied | Run `npx wrangler d1 execute vf-edge-data --file=migrations/...` |
| `TURSO_ERROR: connection refused` | Turso database not accessible | Verify `TURSO_DB_URL` and `TURSO_DB_TOKEN` are correct |
| `429 Too Many Requests` | Rate limit hit | Check Cloudflare WAF rate limiting rules |
| WebSocket connection fails | DO not available | Client falls back to Turso polling — check DO bindings |

### Performance

| Symptom | Cause | Fix |
|---------|-------|-----|
| Slow first load (SSR) | Cold start on Worker | Reduce Worker code size, enable `workers_dev` for pre-warming |
| High R2 egress | Audio files served directly | Verify signed URLs are being used |
| High Turso row reads | Over-fetching data | Add pagination, reduce query frequency, add KV caching |

---

## Quick Reference

```bash
# === BUILD & DEPLOY ===
cd frontend
npm run pages:deploy        # Build + deploy to production
npm run deploy              # Same as above (alias)

# === LOCAL DEV ===
npm run dev                 # Start dev server on :3100

# === VERIFICATION ===
npm run typecheck           # TypeScript check
npm run test:ci             # Run tests
npx wrangler pages deploy build/client --project-name v-flow-ai --dry-run  # Dry run

# === SECRETS ===
npx wrangler pages secret list                           # List all secrets
npx wrangler pages secret put SECRET_NAME                # Set a secret (prompts for value)

# === DATABASE ===
npx wrangler d1 list                                     # List D1 databases
npx wrangler d1 execute vf-edge-data --command "..."     # Run SQL on D1
turso db list                                            # List Turso databases
turso db shell v-flow-ai-prod                            # Open Turso SQL shell
