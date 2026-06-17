# V-Flow AI — Cost & Infrastructure Review

> **Date:** 2026-06-15 | **Budget:** $0 (Solo Dev, bootstrap mode)
> **Methodology:** Line-by-line infra audit across all service layers

---

## 🔴 CURRENT COST LEAKS (Must Fix Before Launch)

### 1. Vertex AI TTS — No Spending Cap (CRITICAL)

**The single biggest financial risk in the entire project.**

| Factor | Value | Risk |
|--------|-------|------|
| Models used | `gemini-2.5-flash-tts` (S), `gemini-2.5-pro-tts` (P), `gemini-2.5-flash-lite-tts` (E), `gemini-3.1-flash-tts` (P2) | Pro costs ~4× Flash |
| Flash TTS pricing | ~$0.15/1M input chars, ~$0.60/1M output audio | |
| Pro TTS pricing | ~$1.25-2.50/1M characters | **4× more expensive** |
| 1 hr audio = 540K chars | $0.32 (Flash) / $1.35 (Pro) | Per-user, per-hour |
| Protection layer | Only VF credit balance + 15 RPM rate limit | **No $ cap** |
| 100 Pro users @ full quota | 500K chars × 100 = 50M chars | = **$30–$125/month** |

**Why it's a leak:**
- Free users get 10K VF/month → can generate ~$0.006 worth of TTS. **This is fine.**
- Pro users get 500K VF/month → can generate ~$0.33/month in TTS. **Also fine.**
- **BUT:** Nothing stops a malicious user from creating 100 accounts and hammering the API. The only protection is:
  - Rate limit: 15 RPM (900/hour) — but across 3 GCP projects, each with its own quota
  - VF balance check: `deductVfFromBalance()` — users can only generate what they've paid for
- **The REAL leak:** If you enable Stripe checkout and someone buys a token pack (₹49 = 7K VF) then generates 1000 TTS requests, your Vertex cost is ~$0.004 but you earned $0.58. **Margin is fine.** But if you get 10K signups and only 1% pay, the 9,900 free users cost you ~$60/month in Vertex AI.

**RISK AT SCALE:** If you ever remove VF gating (e.g., for a "free trial" without limit), Vertex AI costs could explode instantly.

### 2. Email Verification is a `console.log` Stub — SIGNUP IS BROKEN

```ts
sendVerificationEmail: async (data) => {
  console.log("[EMAIL VERIFICATION]", `User: ${data.user.email}`, `URL: ${data.url}`);
}
```

- `requireEmailVerification: true` IS set → users **must** verify email before using the app
- But **no email provider is wired** — the function just logs to console
- **Result:** No user can sign up in production. Every registration attempt hits a dead end.
- Resend API key (`RESEND_API_KEY`) is referenced in `.env.example` but never configured in the codebase

**Fix cost:** Resend free tier = 3,000 emails/month ($0), SendGrid free = 100 emails/day ($0)

### 3. Sentry is Installed but Not Configured

- `@sentry/node@^10.57.0` and `@sentry/react@^10.57.0` are in dependencies (~3MB installed)
- Sentry init in `entry.server.tsx` uses `process.env.VITE_SENTRY_DSN || ""` and `enabled: !!process.env.VITE_SENTRY_DSN`
- **DSN is commented out** in `.env.example` → Sentry runs in silent mode, doing nothing
- You're paying for Sentry in bundle size but getting zero value

**Fix:** Configure Sentry DSN before launch. Free tier: 5K events/month.

### 4. Checkout Lock State is Confusing

```ts
export const isBillingCheckoutLocked = (): boolean => {
  if (process.env.DISABLE_BILLING_LOCK === 'false') return true;
  return false; // ← Default: NOT LOCKED
};
```

- By default, `isBillingCheckoutLocked()` returns `false` → **checkout is OPEN**
- But the constant `BILLING_CHECKOUT_LOCK_TITLE = "Billing checkout is temporarily paused"` suggests it's locked
- The `DISABLE_BILLING_LOCK=false` env var is inverted — setting it to `false` actually **enables** the lock
- This naming is dangerous. Someone setting `DISABLE_BILLING_LOCK=true` thinking they're disabling it will actually **open checkout**. Then Stripe isn't properly configured → users get 500 errors during checkout.

### 5. R2 Audio Storage — No Cleanup Guarantee

- `TTS_STORAGE_DURATION_DAYS = 7` — files auto-deleted after 7 days via lifecycle
- Page Functions `cleanupExpiredObjects` runs as queue consumer (`studio:cleanup`)
- **BUT:** Files under paths other than `audio/` (like `receipts/`, `billing-logs/`, `artifacts/`) have NO lifecycle policy
- 5 R2 buckets exist, each with different prefixes — not all have cleanup

### 6. No Cost Alerting Anywhere

- Solo dev has no spending alerts on:
  - Google Cloud Platform billing (Vertex AI)
  - Cloudflare usage spikes
  - Stripe processor fees
  - Turso row-read spikes
- **If GCP quota gets abused, you won't know until the bill arrives**

---

## 🟡 FREE TIER LIMITS (When You First Hit a Paywall)

### Cloudflare Pages Functions — 100K Requests/Day

| Activity | Requests per call | Daily capacity | Users at limit |
|----------|------------------|----------------|----------------|
| SSR page load | 1 request | 100K | ~1,500 DAU at 66 pages/user/day |
| API: TTS gen | 1 request | 100K | ~6,600 active TTS users (at 15 RPM, 1 request each) |
| API: Studio | 1-3 requests | 100K | ~700 studio users per day |
| API: Billing | 1 request | 100K | ~10K billing page loads |

**CPU limit of 10ms per invocation** on the free plan:
- Your SSR renders React components with data loading — easily exceeds 10ms
- TTS queue consumer may exceed 10ms (Vertex API call + KV writes + R2 put)
- **Pages Functions Free plan** actually has 50ms CPU, but the Workers Paid plan bumps to 30s
- Pages Functions Free: 100K requests/day, 10ms CPU per request (from docs)
- Actually, re-checking: Cloudflare Pages Functions Free plan = 100K requests/day, **50ms CPU time**
- **At 50ms CPU**, your SSR + API may still be fine for most paths. TTS queue consumer runs as a separate queue consumer (separate Workers Free allocation).

**Real bottleneck:** 100K req/day total. Once you exceed this, you must upgrade to $20/mo Pro plan.

### KV — 1GB Storage, 100K Reads/Day, 1K Writes/Day

| KV Usage | Key pattern | TTL | Scale concern |
|----------|-------------|-----|--------------|
| Vertex token cache | `vertex:token:{idx}` | 55 min | ✅ Low (3 keys) |
| TTS usage counter | `vertex:tts:{idx}:{region}:{model}` | 2 min | ✅ Low (auto-expires) |
| TTS block list | `vertex:block:{idx}:{region}:{model}` | 60 sec | ✅ Low |
| **User job cache** | `tts-cache:{uid}:{jobId}` | **7 days** | 🟡 **HIGH** |

**KV risk:** Every TTS generation writes a KV entry with 7-day TTL. At 500 TTS gen/day, you'll have **3,500 keys** alive simultaneously. This consumes ~2MB. Fine for storage, but:
- **1K writes/day limit** on the free Workers plan is strict
- Once users generate >1,000 TTS/day, KV writes will hit 1K/day and fail silently (the code catches KV errors)

### Queues — 100K Operations/Month

- `vf-tts-jobs` queue with batch size 1
- 100K operations/month free (Workers Free plan)
- At 3,333 TTS jobs/day, you hit the limit
- Each TTS generation = 1 produce + 1 consume = 2 ops
- **Breakeven:** ~1,666 TTS jobs/day before hitting queue limits

Raising batch size from 1 to a higher number (e.g., 10) would reduce operations but requires reworking consumer logic. Currently `max_batch_size: 1` means each message is a separate queue op.

### R2 — 10GB Storage, 1M Class A Ops, 10M Class B Ops

| Bucket | Contents | Storage risk | Operations risk |
|--------|----------|-------------|-----------------|
| `vf-audio-storage` | WAV audio (7-day TTL) | 🟡 1 min audio ≈ 1MB → 10K files = 10GB | 🟢 Class B reads |
| `vf-billing-receipts` | Receipt JSONs | 🟢 <1KB each | 🟢 Very low |
| `vf-watermarks` | Watermark data | 🟢 Minimal | 🟢 Low |
| `vf-artifacts` | Artifacts | 🟡 Could grow large | 🟡 Unknown usage pattern |
| `vflow-payloads` | Legacy payloads | 🟡 Could accumulate | 🟢 Low writes |

**Class A operations (1M free):** PUT/PUT operations for new audio files. At 1M writes/month = 33K/day. Safe until you have >30K TTS generations/day.

**Class B operations (10M free):** GET/HEAD reads. At 10M/month = 333K/day. Buffered audio playback could exceed this.

### Turso — Row Read/Writes Limits

**Free tier (as of 2026):**
- 1GB storage
- 250K row reads/month (≈ 8.3K/day)
- 125K row writes/month (≈ 4.1K/day)

**Your schema size:** `user_profiles`, `wallets`, `account_profiles`, `account_entitlements`, `billing_webhook_events`, `billing_stripe_customers`, `billing_coupons`, `billing_coupon_redemptions`, `billing_wallet_transactions`, plus domain_jobs, sessions, etc.

**Query cost analysis:**

| Query | Frequency | Row reads | Daily cost at 1K users |
|-------|-----------|-----------|----------------------|
| `SELECT payload_json FROM account_entitlements WHERE uid = ?` | Every API call | 1 query × 1 row | 3K reads ~ 1% limit |
| `SELECT * FROM user_profiles WHERE uid = ?` | Every auth check | 1 query × 1 row | 3K reads ~ 1% limit |
| Billing history fetch | Once per billing page | 10+ rows | 1K reads = 0.4% |
| Webhook INSERT | Per Stripe event | 1 write | Low |
| `deductVfFromBalance` | Per TTS gen | 1 read + 1 write | 2K operations |

**At 1,000 daily active users:** You'll use ~6K row reads/day = ~180K/month (72% of limit). **Turso free tier will be the first paid service you need.**

### Cloudflare Rate Limiting — May Not Work on Free Plan

The `rate_limiting` block in `wrangler.jsonc` configures 6 rate limiters:
- TTS (15/min), VC (15/min), API (60/min), Admin (30/min), Auth (5/min), Public (30/min)

**Risk:** Custom rate limiting rules in wrangler.jsonc may require a **Pro ($20/mo)** or **Business** plan. On the Free plan, these entries could be silently ignored — meaning your rate limits provide **zero protection** on the free tier.

---

## 🟢 SCALING PROJECTIONS (When You MUST Pay)

### First Paid Service Timeline

| User count | Turso | KV | Pages Functions | Vertex AI | Monthly cost |
|------------|-------|-----|-----------------|-----------|-------------|
| **0–500 DAU** | ✅ Free (250K reads) | ✅ Free (1K writes) | ✅ Free (100K req) | ✅ Free (GCP credits) | **$0** |
| **500–1K DAU** | 🟡 Near limit | ✅ OK (1K writes = 1K gen) | ✅ OK (50K req) | ✅ Free tier credits | **$0** |
| **1K–3K DAU** | 🟡 **Turso $9/mo** (Scaler) | 🟡 **Workers $5+/mo** | 🟡 **Pages $20/mo** (Pro) | ✅ $5-15/mo | **$34–39/mo** |
| **3K–10K DAU** | 🟡 Turso $29-99/mo | Workers $5/mo | Pages Pro $20/mo | Vertex $15-50/mo | **$69–169/mo** |
| **10K–100K DAU** | Turso $99-499/mo | Workers $5-25/mo | Business $200/mo | Vertex $50-500/mo | **$354–1,224/mo** |

### Detailed Breakeven Analysis

**Assumptions:**
- 2% conversion rate (free → paid — typical for SaaS)
- Average paid plan: ₹428/mo (~$5.10 USD, Starter plan)
- Average revenue per user (ARPU): $5.10 × 2% = $0.102/user/mo blended

| Total users | Paid users | Monthly revenue | Monthly infra cost | **Profit** |
|-------------|-----------|----------------|-------------------|------------|
| 500 | 10 | $51 | $0 | **+$51** |
| 1,000 | 20 | $102 | $0 | **+$102** |
| **2,000** | **40** | **$204** | **$34** (Turso $9 + Pro tier) | **+$170** |
| 5,000 | 100 | $510 | $69 | **+$441** |
| 10,000 | 200 | $1,020 | $169 | **+$851** |
| 50,000 | 1,000 | $5,100 | $600 | **+$4,500** |

**Breakeven is immediate** — even at 500 users, you're profitable because infra is $0.

**But there's a CASH FLOW problem:** Infrastructure costs are incurred monthly. Revenue from Stripe has a 7-day payout delay. If 500 users all convert in one month:
- You earn $2,550 in subscription revenue (if 500 × $5.10 Starter)
- Stripe holds 2.9% + $0.30 (~$74 in fees) for 7 days
- You receive ~$2,476 after fees

### What Breaks First (by User Count)

1. **500 users:** Turso row-read limits (~250K reads/month) — **First paid service needed**
   - Fix: Upgrade Turso to Scaler ($9/mo for 10M reads)
   
2. **1,000 active TTS users:** KV writes hit 1K/day limit
   - Fix: Workers Paid ($5/mo) or implement read-through cache with less KV writes

3. **2,000 DAU:** Pages Functions hit 100K requests/day
   - Fix: Pages Pro ($20/mo)

4. **3,000 concurrent users:** TTS queue at 100K ops/month
   - Fix: Workers Paid ($5/mo) for queue

5. **10,000 total users:** R2 storage approaches 10GB
   - Fix: R2 paid tier (beyond free)

### Recommended Free Tier Budget Limits

To stay at $0 as long as possible:

| Service | Self-imposed cap | How to enforce |
|---------|-----------------|---------------|
| **Turso reads** | 8K reads/day | Track via Turso dashboard; add in-app read counter |
| **KV writes** | 30 writes/day (1K/month) | Reduce TTS cache TTL from 7 days → 1 hour |
| **Vertex AI** | $50/month | Set GCP budget alert at $0 (free tier), $10, $50 |
| **Pages Functions** | 3K req/day | Monitor CF dashboard; add early-warning in Sentry |
| **Stripe fees** | At pricing, 9% minimum | Accept as cost of business |

---

## Service-by-Service Breakdown

### Vertex AI TTS — Detailed Cost Model

```
Gemini 2.5 Flash TTS:       $0.15/1M input chars + $0.60/1M output audio chars
Gemini 2.5 Pro TTS:         $1.25/1M chars (output)

Average speech rate:        ~150 chars/second → 9,000 chars/min → 540K chars/hour

Cost per minute of audio:
  Flash:  9,000 chars × ($0.15+$0.60)/1M = $0.00675/min → $0.41/hour
  Pro:    9,000 chars × $1.25/1M = $0.01125/min → $0.68/hour

VF cost per char:
  VECTOR: 1 VF/char → Free user gets 10K chars = 66 seconds of audio
  PRIME:  1.5 VF/char → Free user gets 6,666 chars = 44 seconds
  PRIME_V2: 2 VF/char → Free user gets 5,000 chars = 33 seconds

Multi-project routing:
  3 GCP projects × $300 free credits (new accounts) = $900 free Vertex AI credit
  At Flash $0.41/hr → $900 = 2,195 hours of TTS for free
```

### Cloudflare — Free vs Paid

| Service | Free limit | Paid ($5-20/mo) | User trigger |
|---------|-----------|-----------------|-------------|
| Pages Functions | 100K req/day, 10ms CPU | Unlimited, 30s CPU | **2,000 DAU** |
| KV | 1GB, 100K reads/day, 1K writes/day | Unlimited | **1,000 TTS/day** |
| R2 | 10GB, 1M Class A, 10M Class B | $0.015/GB, $4.50/1M A, $0.36/1M B | **Solo < 10GB safe** |
| Queues | 100K ops/month | Unlimited | **1,666 TTS jobs/day** |
| D1 | 5GB, 5M read, 500K write | $0.75+/M rows | N/A (using Turso) |

### Stripe Fee Structure (INR Pricing)

| Plan | Price (INR) | Price (USD) | Stripe fee | % lost to fees |
|------|-------------|-------------|------------|---------------|
| Launcher | ₹129 | $1.54 | $0.345 | **22.4%** |
| Starter | ₹428 | $5.10 | $0.448 | **8.8%** |
| Creator | ₹1,424 | $16.98 | $0.792 | **4.7%** |
| Pro | ₹2,699 | $32.19 | $1.234 | **3.8%** |
| Scale | ₹3,825 | $45.62 | $1.623 | **3.6%** |

**💡 Key insight:** At ₹129/month (Launcher plan), Stripe eats 22.4% of revenue. Consider whether Launcher plan is worth offering, or raising its price.

### Domain & Fixed Costs

| Item | Annual cost | Monthly cost | Status |
|------|-------------|--------------|--------|
| Domain (v-flow-ai.com) | $10-15/yr | ~$1/mo | ✅ Required |
| Resend (email) | $0/yr (free tier) | $0 | ⚠️ Not wired |
| Sentry | $0/yr (free tier) | $0 | ⚠️ Not configured |
| Uptime monitoring | $0/yr (self-hosted) | $0 | ❌ Not configured |
| **Total fixed** | **$10-15/yr** | **~$1/mo** | |

---

## Priority Action Matrix

| # | Issue | Cost if ignored | Effort | Fix |
|---|-------|----------------|--------|-----|
| 🔴 1 | **Email verification stub** | **No signup works** | 2 hrs | Wire Resend API key to `sendVerificationEmail` |
| 🔴 2 | **No Vertex AI spending cap** | $100s in surprise bills | 1 day | Set GCP budget alerts + add server-side spending cap in code |
| 🟡 3 | **KV write limit looming** | Silent failure at 1K TTS/day | 1 hr | Shorten `tts-cache` TTL from 7 days → 1 hour; reduce KV dependence |
| 🟡 4 | **Checkout lock inverted** | Customer confusion/500 errors | 30 min | Rename `DISABLE_BILLING_LOCK` to `FORCE_BILLING_LOCK` and fix logic |
| 🟡 5 | **Sentry not configured** | Blind to production errors | 30 min | Create free Sentry account, set DSN |
| 🟡 6 | **No cost alerts** | Wake-up bill at end of month | 2 hrs | Set GCP budget + CF usage alerts |
| 🟢 7 | **Queue batch size = 1** | 2× operations per TTS | 2 hrs | Increase `max_batch_size` and batch-process messages |
| 🟢 8 | **Turso row-read first bottleneck** | Service degradation at 500 DAU | Plan $9/mo | Upgrade to Turso Scaler at 500 DAU |
| 🟢 9 | **Rate limiting may not work on Free** | No protection from abuse | Verify | Test rate limiters work on CF Free plan before launch |
| 🟢 10 | **Store receipts/Files in R2** | $.01 small | Monitor | Check R2 usage monthly |

---

## Summary

**The project has strong cost fundamentals.** The VF credit system creates a natural cost boundary — users pre-pay and consume credits. Vertex AI costs are well-contained because every TTS request is gated by VF balance check.

**The three existential risks before launch:**

1. **🟢🔴 Email verification is broken** — no signup works. This is the #1 priority, above all else.
2. **🟢 Checkout is confusingly unlocked** — someone deploying to production without Stripe keys configured will cause 500 errors for paying users.
3. **🟢 No cost visibility** — Sentry + GCP budget alerts + CF monitoring must be set up before any real users arrive.

**Breakeven estimate:** Zero up to 500 DAU. First paid service (Turso Scaler, $9/mo) at ~500 users. Revenue from 2% conversion covers all costs indefinitely.
