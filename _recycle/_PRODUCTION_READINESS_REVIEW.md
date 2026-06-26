# V-Flow AI Production Readiness Review
**Date:** 2026-06-15  
**Budget:** $0 (solo dev, Cloudflare Free tier + Turso Free)  
**Audience:** You, at 3am  

---

## 🔴 CRITICAL — WILL Wake You Up

### CRIT-1: Billing Receipts Silent-Fail (DATA LOSS)
**File:** `frontend/app/routes/helpers/billingWebhook.ts` line ~194
```ts
storeBillingReceipt(
  {},     // ← BUG: should be `env`, not `{}`
  uid,
  sessionId,
  ...
).catch(...)
```
`storeBillingReceipt` looks for `env.BILLING_RECEIPTS` — which doesn't exist on `{}`. Every single billing receipt silently drops into the `.catch()`. **Zero receipts are stored in R2.** No audit trail for payments. If Stripe is down and you need to reconcile — you have nothing.

**Fix:** The `handleStripeWebhook` function signature is `(request, ctx)` — it doesn't receive `env`. The webhook handler chain needs `env` threaded through. Without it, R2 receipts don't work, and `BILLING_RECEIPTS` bucket is useless.

**At 3am:** You're reconciling a chargeback and have no records. You lose the dispute.

---

### CRIT-2: Turso Database Has ZERO Automated Backups
**File:** `scripts/turso-backup.mjs`
The backup script exists, is well-written, and exports the right tables. **It is never run.** There is no cron trigger, no CI scheduled job, no Cloudflare cron binding invoking it. If Turso has an incident (data corruption, accidental schema migration, billing suspension), **all user data is gone.**

| Table Group | Backed Up? |
|---|---|
| `user`, `session`, `account`, `verification` | Script can (but isn't run) |
| `account_entitlements`, `wallets` | Script can |
| `billing_webhook_events`, `billing_stripe_customers` | ❌ Not in script |
| `user_profiles`, `studio_generations` | ❌ Not in script |
| `voice_clone_jobs`, `domain_jobs` | ❌ Not in script |

Even the script itself only covers 7 of ~25+ tables.

**At 3am:** "Turso had a storage failure." You have no backup. All users, all entitlements, all billing data — gone.

---

### CRIT-3: R2 Cron Cleanup Never Runs
**File:** `frontend/app/entry.worker.ts` line 251 — `scheduled()` handler exists  
**File:** `frontend/wrangler.jsonc` — **No `triggers.crons` section**
The `scheduled()` function that calls `cleanupExpiredObjects()` is dead code. No cron trigger invokes it. R2 audio objects accumulate **forever**. At ~100KB per TTS file, 10,000 users generating 100 files/month = ~100GB/month forever.

**At 3am:** You check your Cloudflare bill and R2 storage costs you $15+/month on what should auto-delete after 7 days.

---

### CRIT-4: Dead Letter Queue Has NO Consumer
**File:** `frontend/wrangler.jsonc` — `dead_letter_queue: "vf-tts-jobs-dlq"` declared  
**File search:** `death_letter|dlq|deadLetter` — **No consumer function anywhere**
Failed TTS jobs (after 2 retries) go to the DLQ and **sit there forever**. No alert, no retry, no monitoring. If a bug breaks all TTS, you won't know until users complain.

**At 3am:** A silent TTS outage has been running for 6 hours. 2,000 jobs in the DLQ. Users are furious.

---

### CRIT-5: Stripe API Keys Read From `process.env` — NOT Cloudflare Bindings
**File:** `frontend/app/routes/helpers/billingHelpers.ts` line ~101
```ts
export const stripeKey = (): string => {
  const k = process.env.STRIPE_SECRET_KEY;
  if (!k) throw new Error("STRIPE_SECRET_KEY is missing");
  return k;
};
```
In Cloudflare Workers, environment variables must be accessed from the `env` binding parameter, **not `process.env`**. This function always throws. **Every Stripe API call fails with "STRIPE_SECRET_KEY is missing"** unless `nodejs_compat` has somehow made it available — but even then, the secret must be set via `wrangler secret put STRIPE_SECRET_KEY`, which puts it on `env.STRIPE_SECRET_KEY`, not `process.env.STRIPE_SECRET_KEY`.

Same bug for `stripeWebhookSecret()` (line ~105).

**At 3am:** Someone bought a subscription 8 hours ago. Your webhook never processed it. They're tweeting about being charged and not getting access. You check and — Stripe key was never configured.

---

### CRIT-6: Sentry Is Disabled (No DSN Configured)
**Files:**
- `frontend/app/entry.client.tsx` — `Sentry.init({ dsn: import.meta.env.VITE_SENTRY_DSN || "", enabled: !!import.meta.env.VITE_SENTRY_DSN })`
- `frontend/app/entry.server.tsx` — Same pattern with `process.env.VITE_SENTRY_DSN`
- `frontend/wrangler.jsonc` — No `VITE_SENTRY_DSN` variable
- No `.env.production` with a Sentry DSN

Sentry is wired perfectly — and completely disabled. When an unhandled exception happens, it's caught by `Sentry.captureException(error)` in `apiWrapper.ts` and in the `unhandledRejection` handler in `entry.server.tsx` — then silently dropped because Sentry is disabled.

**At 3am:** A user's TTS generation crashes the queue consumer. You have zero error reports. You only find out when you check Cloudflare dashboards days later.

---

## 🟡 HIGH — Will Cause Problems

### HIGH-1: No External Uptime Monitoring
There's a `/api/v2/ops` health endpoint, but **no external monitoring** (BetterStack, UptimeRobot, Pingdom). As a solo dev, you can't watch the site 24/7. If Cloudflare Pages has an incident or deployment breaks something:

- You find out when a user DMs you
- You don't know how long it's been down
- You have no SLA visibility

**Fix:** Add a free UptimeRobot monitor (free tier = 5 monitors, 5-min intervals). Point it at `https://v-flow-ai.com/api/v2/ops`.

---

### HIGH-2: Account Deletion Leaks R2 Data
**File:** `frontend/src/server/account/service.ts` line ~1324
`deleteUserAccount()` does a thorough cascade through Turso tables but **never touches R2**. When a user deletes their account:
- Their audio files in `AUDIO_BUCKET` (`audio/{uid}/...`) remain forever
- Their billing receipts in `BILLING_RECEIPTS` remain forever
- Their watermark data in `VF_WATERMARKS` remains forever
- Their voice cloning artifacts in `VF_ARTIFACTS` remain forever

This is both a storage leak and a GDPR compliance gap (right to erasure includes data in all storage systems).

---

### HIGH-3: Free Tier Abuse Unchecked
- Monthly token limit check at API wrapper level uses KV lookup + DB check
- KV-backed rate limiter has in-memory fallback if KV fails — per-isolate, so a burst of requests across Workers can bypass
- No IP-based cooldown after hitting the monthly limit — rotating user IDs allows unlimited usage
- The `monthly_tokens` table `ON CONFLICT DO UPDATE SET used = used + ?` has no check for numeric overflow (unlikely but possible at scale)

---

### HIGH-4: Stripe Webhook Dedup Is Fragile
**File:** `frontend/app/routes/helpers/billingWebhook.ts` line ~50
```ts
ON CONFLICT(id) DO NOTHING
```
The dedup relies on the `billing_webhook_events` table's primary key being the Stripe event ID. If this table has the wrong schema or the PK is wrong, duplicate Stripe events process multiple times — double-counting subscriptions and token packs. Stripe sends webhooks with at-least-once delivery.

---

### HIGH-5: VERTEX_SA Service Accounts Lack Redundancy in Practice
**Files:**
- `frontend/wrangler.jsonc` — `GCP_PROJECT_2_API_KEY: ""`, `GCP_PROJECT_3_API_KEY: ""` (empty strings!)
- `frontend/src/server/workers/tts-consumer.ts` — checks 3 SA slots

Projects 2 and 3 have empty API keys in the config. The fallback multi-project routing in `MultiProjectTtsRouter` only uses 1 project. If the GCP project hits Vertex AI quota, there's no automatic failover. Rate-limited requests just fail.

---

### HIGH-6: No Emergency Deploy Path
- Deploy requires GitHub Actions → laptop/browser → GitHub → wait ~5 min
- Can't deploy from phone (no wrangler on mobile)
- Can't rollback quickly from a broken deploy
- If GitHub Actions is down, you're stuck

---

## 🟢 MEDIUM — Fix Before Launch

### MED-1: R2 Lifecycle Script Is Manual
`frontend/scripts/r2-lifecycle-apply.mjs` must be run manually or via CI. If you change lifecycle rules, you need to:
1. Remember to run it
2. Have `CLOUDFLARE_API_TOKEN` with R2 write access
3. Have `CLOUDFLARE_ACCOUNT_ID` set
If you deploy app changes that depend on new lifecycle rules but forget to run this script, objects accumulate without the intended expiry.

**Fix:** Wire into CI deploy pipeline or run via scheduled GitHub Action.

---

### MED-2: Backup Script Tables Are Incomplete
`scripts/turso-backup.mjs` backs up only 7 tables:
- `user`, `session`, `account`, `verification` (better-auth)
- `account_entitlements`, `wallets`, `admin_rbac_assignments`

**Missing from backup:**
- `user_profiles` — user status, plan, display names
- `billing_*` tables — Stripe customer IDs, webhook events, coupons, redemptions, wallet transactions
- `studio_*` tables — generations, sessions, character presets
- `domain_jobs` — failed job tracking
- `voice_clone_jobs` — voice clone state
- `account_*` tables — profiles, notification preferences, support conversations
- `monthly_tokens` — usage tracking

After Turso restore, you'd have users with 0 entitlements, no Stripe customer links, no usage history.

---

### MED-3: LLM Safety Filter Bypass Possible
`assertVertexNotBlocked()` is called in both `handleTtsBatch` and `handleNovelImport`. If it throws `VertexPolicyBlockError`, the job is ack'd and logged as failed — correct. But the `safetySettings` threshold is configurable via `VF_GCP_SAFETY_THRESHOLD`. If an admin sets this to `BLOCK_NONE` (or it's somehow unset and defaults permissive), there's no backup content safety layer.

---

### MED-4: Webhook Queue Logger Can Deadlock Itself
`handleBillingWebhook` (the queue consumer) opens a Turso connection and inserts into `billing_webhook_events`. If Turso is down, the entire consumer batch retries 2× then goes to DLQ. The `logFailedJob` also writes to Turso — which is also down. So failed webhooks can't be logged either. Silent silence.

---

### MED-5: No GPU/ML Budget Controls
Vertex AI charges per character for TTS. The `deductVfFromBalance` function checks allowances before generation via the queue consumer. But there's no **server-side hard cap** on Vertex API spending per project. If a user (or attacker) finds a way to bypass the VF balance check, Vertex bills rack up before you notice.

---

### MED-6: Site Lock Worker Doesn't Actually Lock
**File:** `infra/cloudflare/site-lock/src/index.js`
The site-lock worker sets `X-Robots-Tag: noindex` and `X-V-Flow-AI-Lock: disabled` — it does NOT block traffic, serve a maintenance page, or require authentication. During pre-launch, the site is publicly accessible. Any beta tester or search engine that ignores `X-Robots-Tag` can index it.

---

### MED-7: Logs — Written to Cloudflare, Nobody Reads
`createLogger()` writes structured JSON to `console.log/warn/error`. These go to Cloudflare Workers logging (free tier = 24h retention, no Logpush in free plan). There's no log aggregation, no log search, no alerting on error patterns. You'd need to manually go to Cloudflare Dashboard → Workers & Pages → v-flow-ai → Logs and search for errors. In practice, you won't.

---

### MED-8: Test Gaps for Production Paths
| Test Type | Exists? |
|---|---|
| Stripe webhook handler tests | ❌ |
| Token deduction race conditions | ❌ |
| Vertex AI 429 / 500 handling | ❌ |
| Account deletion cascade | ❌ |
| Backup script end-to-end | ❌ |
| R2 lifecycle correctness | ❌ |
| Billing idempotency (double-subscribe) | ❌ |

---

## 📋 Solo Dev Survival Checklist

| # | Item | Status | Effort |
|---|---|---|---|
| 1 | Turso automated daily backup | ❌ | 2h (wire cron + add missing tables) |
| 2 | R2 cron trigger for cleanup | ❌ | 1h (add triggers.crons to wrangler.jsonc) |
| 3 | Fix billing receipt R2 storage (pass `env`) | ❌ | 30m |
| 4 | Add Stripe secrets to wrangler secrets | ❌ | 15m |
| 5 | Add Sentry DSN to production env | ❌ | 15m |
| 6 | Add external uptime monitoring | ❌ | 15m (BetterStack / UptimeRobot) |
| 7 | Implement or monitor DLQ consumer | ❌ | 2h |
| 8 | Add R2 account deletion cascade | ❌ | 1h |
| 9 | Add `triggers.crons` to wrangler.jsonc | ❌ | 5m |
| 10 | GitHub Actions scheduled backup workflow | ❌ | 1h |
| 11 | Expand backup script to cover all tables | ❌ | 1h |
| 12 | Consider emergency rollback process | ❌ | Planning |

---

## 📊 Risk Matrix

```
Impact      Probability  Risk
─────────────────────────────────────────────────
Data loss (Turso no backup)  🔟     8️⃣      80  🔴
No billing receipts           🔟     10️⃣     100 🔴
Stripe keys from process.env  🔟     10️⃣     100 🔴
Sentry disabled               8️⃣     9️⃣      72  🔴
R2 cron never runs            7️⃣     10️⃣     70  🟡
DLQ no consumer               7️⃣     8️⃣      56  🟡
No uptime monitoring          5️⃣     10️⃣     50  🟡
R2 data leak on delete        6️⃣     6️⃣      36  🟡
Account deletion no R2 cleanup 5️⃣     8️⃣      40  🟡
```

---

## ⚡ 1-Hour Fire Drill (Do This First)

1. **`wrangler secret put STRIPE_SECRET_KEY`** — 5 min
2. **`wrangler secret put STRIPE_WEBHOOK_SECRET`** — 5 min
3. **`wrangler secret put VITE_SENTRY_DSN`** — 5 min (grab DSN from sentry.io)
4. **Add `triggers.crons` to wrangler.jsonc:**
   ```jsonc
   "triggers": {
     "crons": ["0 2 * * *"]  // daily R2 cleanup at 2am
   }
   ```
5. **Add backup cron trigger** to `entry.worker.ts` or set up GitHub Actions scheduled workflow for `turso-backup.mjs` — 30 min
6. **Fix `storeBillingReceipt({}, ...)` → `storeBillingReceipt(env, ...)`** in `billingWebhook.ts` — 30 min
7. **Sign up for UptimeRobot** (free) — 10 min

**Total: ~1.5 hours to go from "definitely wakes you up at 3am" to "might sleep through the night."**

---

## 🛡️ The One-Page Playbook (Print This)

### When the site is down:
1. Check `https://www.cloudflarestatus.com`
2. Check `https://status.stripe.com`
3. Check Sentry (if you fixed it)
4. Check Cloudflare Dashboard → Workers & Pages → v-flow-ai → Logs
5. Rollback: Go to Cloudflare Pages → v-flow-ai → Deployments → last-known-good → "Rollback to this"

### When Stripe webhooks fail:
1. Check Stripe Dashboard → Developers → Webhooks → v-flow-ai → "Last delivered"
2. Check `billing_webhook_events` table for recent events
3. Check `vf-tts-jobs-dlq` in Cloudflare Queues for undelivered billing:webhook messages

### When TTS stops working:
1. Check `vf-tts-jobs` queue depth in Cloudflare Dashboard
2. Check `vf-tts-jobs-dlq` for failed messages
3. Check Vertex AI quota in GCP Console
4. Check `VERTEX_SA_PROJECT_1` hasn't expired

### DB recovery:
1. `node scripts/turso-backup.mjs` (if it's been running — see 🔴 CRIT-2)
2. Last resort: manually reconstruct from Stripe webhook events in `billing_webhook_events` table
