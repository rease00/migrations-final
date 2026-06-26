# V-Flow AI — Infrastructure Costs & Free Tier Analysis

> **Date:** 2026-06-25
> **Budget:** $0 (solo dev, bootstrap)
> **Target:** Maximize free-tier usage; pay only when forced by scale

---

## 1. Service Inventory & Free Tier Limits

### Cloudflare Pages Functions

| Metric | Free Plan | Paid Plan ($20/mo) | Break at |
|--------|:---------:|:------------------:|:--------:|
| Requests/day | 100,000 | Unlimited | ~1,500 DAU |
| CPU time/request | 50ms (Pages) / 10ms (Workers) | 30s | ~500 DAU (SSR) |
| Memory | 128MB | 128MB | — |
| Subrequests | 50/request | 1,000/request | — |

**Real constraint:** 100K req/day total across all routes (SSR page loads + API calls + auth + billing). Each active user generates ~15-30 requests/day.

| Activity | Requests/call | 100 DAU | 1,000 DAU | 10,000 DAU |
|----------|:-------------:|:-------:|:---------:|:----------:|
| SSR page loads | 1 | 3,000 | 30,000 | 300,000 ❌ |
| TTS API calls | 1 | 500 | 5,000 | 50,000 ✅ |
| Studio API calls | 1-3 | 1,000 | 10,000 | 100,000 ❌ |
| Auth checks | 1 | 1,000 | 10,000 | 100,000 ❌ |
| **Total** | | **~5,500** | **~55,000** | **~550,000 ❌** |

✅ Free: up to ~1,500 DAU
🟡 Upgrade to Pro ($20/mo): up to ~50,000 DAU
❌ Exceeds free at ~1,500 DAU

### Cloudflare D1 (Edge Database)

| Metric | Free Plan | Paid Plan |
|--------|:---------:|:---------:|
| Storage | 5GB | Unlimited |
| Row reads/month | 5,000,000 | $0.001/M extra |
| Row writes/month | 100,000 | $0.01/M extra |
| Cost | **$0** | Pay-as-you-go |

**Usage:** Webhook dedup, rate limits, feature flags — low volume by design.

**Projected usage:**

| Users | Reads/month | Writes/month | Free? |
|:-----:|:-----------:|:------------:|:-----:|
| 0-10K | <1M | <10K | ✅ Free |
| 10K-50K | 2-3M | <50K | ✅ Free |
| 50K-100K | 5-8M | <100K | 🟡 Near limit |
| 100K+ | 10M+ | 200K+ | ❌ $10-50/mo |

### Cloudflare KV

| Metric | Free Plan | Paid Plan |
|--------|:---------:|:---------:|
| Storage | 1GB | Bundled with Workers |
| Reads/month | 10,000,000 | Bundled |
| Writes/month | 1,000,000 | Bundled |
| Key size | 25MB max | 25MB max |
| Cost | **$0** | $5/mo (Workers Paid) |

**Usage:** Config cache (plans, engines, voices), SSR cache, job state.

**Projected usage:**
- Config cache keys: ~50 keys × 5KB each = 250KB
- SSR cache: ~10 keys × 10KB each = 100KB
- TTS job state: ~500 keys × 1KB each = 500KB (7-day TTL)
- **Total storage:** <5MB ✅ Free for 100K+ users
- **Reads:** Primary bottleneck — config cache serves EVERY page load. At 10K DAU × 10 reads/day = 3M reads/month ✅

### Cloudflare R2

| Metric | Free Plan | Paid Plan |
|--------|:---------:|:---------:|
| Storage | 10GB | $0.015/GB/mo |
| Class A ops (PUT/POST) | 1,000,000/mo | $4.50/M ops |
| Class B ops (GET/HEAD) | 10,000,000/mo | $0.36/M ops |
| Egress | Unlimited | **$0 (no egress fees)** |
| Cost | **$0** | Pay-as-you-go |

**Buckets:**

| Bucket | Contents | Size estimate | Storage risk |
|--------|----------|:-------------:|:------------:|
| `vf-audio-storage` | TTS audio (7-day TTL) | ~1MB/min audio = ~10K files at 10GB | 🟡 **First limit hit** |
| `vf-billing-receipts` | Receipt JSONs | <1KB each | 🟢 Never an issue |
| `vf-watermarks` | Watermark WAV templates | Minimal | 🟢 Never an issue |
| `vf-artifacts` | Voice clone artifacts | ~5MB/user | 🟡 Grows with users |
| `vflow-payloads` | Legacy payloads | Unknown | 🟡 Cleanup needed |

**Audio storage math:**
- 1 minute of TTS = ~1MB (WAV)
- 7-day TTL × 500 TTS gen/day = 3,500 files × 1MB = **3.5GB**
- At 10GB free limit: ~10,000 minutes of audio stored simultaneously
- **Breakeven:** ~1,400 TTS minutes/day → 10GB limit in ~7 days

✅ Free: ~1,000 TTS min/day
🟡 At 10K users: ~$5/mo for R2

### Cloudflare Queues

| Metric | Free Plan | Paid Plan |
|--------|:---------:|:---------:|
| Operations/month | 1,000,000 | $0.40/M ops |
| Cost | **$0** | Pay-as-you-go |

**Usage:** TTS job queue (1 produce + 1 consume per job = 2 ops).

| TTS jobs/day | Ops/month | Cost |
|:------------:|:---------:|:----:|
| 500 | 30,000 | $0 |
| 5,000 | 300,000 | $0 |
| 16,667 | 1,000,000 | $0 (limit) |
| 50,000 | 3,000,000 | ~$0.80/mo |

✅ Free for up to ~16,000 TTS jobs/day

### Cloudflare Durable Objects

| Metric | Free Plan | Paid Plan |
|--------|:---------:|:---------:|
| Requests/month | 1,000,000 | $0.20/1M extras |
| Duration | 400,000 GB-s | $0.0002/GB-s extra |
| Cost | **$0** | Pay-as-you-go |

**Usage:** 1 DO per userId for TTS progress (WebSocket). Ephemeral — Turso is source of truth.

**Projected:**
- At 100 concurrent WebSocket sessions: ~1M req/mo ✅ Free
- At 1,000 concurrent sessions: ~10M req/mo → ~$2/mo

### Cloudflare Cron Triggers

| Metric | Free Plan |
|--------|:---------:|
| Cost | **$0** (bundled with Workers) |
| Usage | Daily cleanup + billing reconciliation |

✅ Always free

### Cloudflare WAF Rate Limiting

| Metric | Free Plan | Paid Plan |
|--------|:---------:|:---------:|
| Rules | 1 free rule | Unlimited ($5+/rule/mo) |
| Cost | **$0** | $5/mo per additional rule |

**Current:** 1 global WAF rule (`GLOBAL_LIMITER`: 60 req/min per IP)

✅ 1 free rule covers the baseline
🟡 At high traffic: need more specific rules

### Turso (libSQL)

| Metric | Free Tier | Scaler ($9/mo) | Pro ($29/mo) | Enterprise |
|--------|:---------:|:--------------:|:------------:|:----------:|
| Storage | 500MB | 8GB | 32GB | Custom |
| Row reads/month | 25,000,000 | 250,000,000 | 1B | Custom |
| Row writes/month | 5,000,000 | 50,000,000 | 500M | Custom |
| Replicas | 3 (manual) | 5 (auto) | 10 (auto) | Custom |
| Locations | 1 | 3 | 8 | Custom |
| Cost | **$0** | $9/mo | $29/mo | Custom |

**Schema size (estimate):**

| Table | Rows per user | Est. size at 10K users |
|-------|:-------------:|:---------------------:|
| `user_profiles` | 1 | ~5MB |
| `sessions` (better-auth) | ~5-10 | ~50MB |
| `wallets` | 1 | ~5MB |
| `account_entitlements` | 3-5 | ~15MB |
| `billing_webhook_events` | <1/active | ~10MB |
| `billing_wallet_transactions` | ~10/active | ~50MB |
| `billing_invoices` | ~2-3/active | ~15MB |
| `billing_subscriptions` | 0.5/active | ~2MB |
| `voice_clones` | 0-2 | ~10MB |
| Other (domain_jobs, etc.) | — | ~30MB |
| **Total** | | **~192MB** |

✅ Storage: 500MB free → ~25K users before hitting
✅ Row reads: 25M/mo → ~10K DAU before hitting
✅ Row writes: 5M/mo → ~50K active users before hitting

**Read cost per operation:**

| Query | Rows/op | 100 DAU | 1K DAU | 10K DAU | Reads/mo | Free? |
|-------|:-------:|:-------:|:------:|:-------:|:--------:|:-----:|
| `getUser(uid)` | 1 | 3K | 30K | 300K | 9M | ✅ |
| `getWallet(uid)` | 1 | 1K | 10K | 100K | 3M | ✅ |
| `getPlanEntitlements(uid)` | 3 | 3K | 30K | 300K | 9M | ✅ |
| `getRecentTransactions(uid)` | 10 | 1K | 10K | 100K | 3M | ✅ |
| `deductVfBalance(uid)` | 2 | 500 | 5K | 50K | 1.5M | ✅ |
| Webhook dedup check (D1) | 1 | 0 | 30 | 300 | 9K | ✅ |
| **Total** | | **~8.5K** | **~85K** | **~850K** | **~25.5M** | 🟡 **At limit** |

✅ Free: up to ~8K DAU
🟡 At 10K DAU: ~$9/mo (Scaler) or stay free with KV config cache reducing reads by 30%

### Google Workspace Gmail API

| Metric | Limit | Cost |
|--------|:-----:|:----:|
| Daily email sends | 2,000/user | **$0** |
| API quota | 6,000 units/min | **$0** |
| `messages.send` cost | 100 units | Efficient |
| Service account | Unlimited | **$0** |

**Email volume by type:**

| Email type | Frequency | Daily at 1K DAU | Daily at 10K DAU |
|------------|:---------:|:---------------:|:----------------:|
| Signup verification | 1/user | ~10 | ~100 |
| ToS acceptance | 1/user | ~10 | ~100 |
| Payment confirmation | 1/payment | ~5 | ~50 |
| Payment failed | ~0.5/payment | ~2 | ~25 |
| Receipt | 1/payment | ~5 | ~50 |
| Consent confirmation | Rare | ~1 | ~10 |
| Security alerts | Rare | ~1 | ~5 |
| **Total** | | **~34/day** | **~340/day** |

✅ 2000/day limit → ~50K DAU before hitting Gmail API daily limit
🟡 If >50K DAU, add second Workspace user impersonation

### GitHub

| Metric | Free Plan |
|--------|:---------:|
| Repositories | Unlimited |
| CI/CD minutes | 2000/mo |
| Storage | 500MB |
| Cost | **$0** |

✅ Always free for solo dev. No changes needed.

---

## 2. Cost Projections by User Tier

> **Note:** Excludes TTS Vertex AI computation costs — those are the product cost and scale with usage proportionally. See separate `COST_TTS_ANALYSIS.md` for TTS economics.

### Monthly Infrastructure Cost Summary

| Service | 0 users | 100 users | 1K users | 10K users | 100K users | 1M users |
|---------|:-------:|:---------:|:--------:|:---------:|:----------:|:--------:|
| **Cloudflare Pages** | $0 | $0 | $0 | $20 | $20 | $200 |
| **Cloudflare D1** | $0 | $0 | $0 | $0 | $5 | $50 |
| **Cloudflare KV** | $0 | $0 | $0 | $0 | $0 | $5 |
| **Cloudflare R2** | $0 | $0 | $0 | $5 | $15 | $50 |
| **Cloudflare Queues** | $0 | $0 | $0 | $0 | $1 | $5 |
| **Cloudflare DO** | $0 | $0 | $0 | $0 | $2 | $10 |
| **Cloudflare WAF** | $0 | $0 | $0 | $0 | $5 | $15 |
| **Turso DB** | $0 | $0 | $0 | $9 | $29 | $99 |
| **Gmail API (Google Workspace)** | $0 | $0 | $0 | $0 | $0 | $0 |
| **GitHub** | $0 | $0 | $0 | $0 | $0 | $0 |
| **TOTAL Infra** | **$0** | **$0** | **$0** | **$34** | **$77** | **$434** |
| **TOTAL + TTS** | ~$5 | ~$17 | ~$50 | ~$347 | ~$3,128 | ~$31,280 |

### Breakeven Analysis

**Assumptions:**
- 5% conversion rate (free → paid — target)
- Average revenue: ₹800/mo (~$10) per paid user (blended across plans)
- TTS costs scale WITH revenue (users pay for credits they burn)

| Users | Paid users | Monthly revenue | Infra cost | TTS cost | **Profit** |
|:-----:|:----------:|:---------------:|:----------:|:--------:|:----------:|
| 0 | 0 | $0 | $0 | $5 | **-$5** |
| 100 | 5 | $50 | $0 | $6 | **+$44** |
| 1,000 | 50 | $500 | $0 | $50 | **+$450** |
| 10,000 | 500 | $5,000 | $34 | $313 | **+$4,653** |
| 100,000 | 5,000 | $50,000 | $77 | $3,051 | **+$46,872** |
| 1,000,000 | 50,000 | $500,000 | $434 | $30,846 | **+$468,720** |

**Infrastructure as % of revenue:**

| Scale | Infra % | TTS % | **Total cost %** |
|:-----:|:-------:|:-----:|:----------------:|
| 100 | 0.0% | 12.0% | **12.0%** |
| 1K | 0.0% | 10.0% | **10.0%** |
| 10K | 0.7% | 6.3% | **6.9%** |
| 100K | 0.2% | 6.1% | **6.2%** |
| 1M | 0.1% | 6.2% | **6.2%** |

**Conclusion:** Infrastructure costs are negligible (~0.1-0.7% of revenue). TTS computation is the primary cost (~6-12%) and is the product itself — inherently acceptable.

---

## 3. Free Tier Upgrade Triggers

| Service | Limit | Trigger (users) | Cost to upgrade | Urgency |
|---------|:-----:|:---------------:|:---------------:|:-------:|
| **Cloudflare Pages** | 100K req/day | ~1,500 DAU | $20/mo (Pro) | 🔴 First to break |
| **Turso** | 25M reads/mo | ~10K DAU | $9/mo (Scaler) | 🟡 Second |
| **Cloudflare Workers** | 10ms CPU | ~500 DAU (SSR) | Included with Pages Pro | 🟡 |
| **Cloudflare KV** | 1GB/10M reads | ~100K DAU | Included with Workers | 🟢 Far away |
| **Cloudflare R2** | 10GB storage | ~1,400 TTS min/day | $0.015/GB extra | 🟢 |
| **Cloudflare Queues** | 1M ops/mo | ~16K TTS jobs/day | $0.40/M ops | 🟢 |
| **Cloudflare DO** | 1M req/mo | ~100 concurrent WS | $0.20/1M req | 🟢 |
| **Gmail API** | 2K emails/day | ~50K DAU | $0 (add Workspace user) | 🟢 Never |
| **GitHub** | N/A | Never | $0 | 🟢 Always free |

**Ordered by when you'll hit the limit:**

| Order | Service | At (users) | Cost | Cumulative infra |
|:-----:|---------|:----------:|:----:|:----------------:|
| 1st | **Pages Pro** | ~1,500 DAU | $20/mo | $20/mo |
| 2nd | **Turbo Scaler** | ~10K DAU | $9/mo | $29/mo |
| 3rd | **R2 storage** | ~10K users | ~$5/mo | $34/mo |
| 4th | **Queues** | ~16K TTS/day | ~$1/mo | $35/mo |
| 5th | **DO** | ~100K WS | ~$5/mo | $40/mo |
| 6th | **D1** | ~50K users | ~$5/mo | $45/mo |
| 7th | **WAF rules** | ~50K users | ~$5/mo | $50/mo |
| 8th | **KV** | ~100K users | Included | $50/mo |
| 9th | **Turso Pro** | ~100K users | $29/mo | $79/mo |

**Key insight:** You stay at **$0/mo** up to ~1,500 DAU — then $20/mo up to 10K DAU — then ~$34/mo up to 100K DAU.

---

## 4. Optimization Opportunities

### ✅ Already Implemented

| Optimization | Savings | Status |
|-------------|:-------:|:------:|
| Gmail API instead of Resend/SendGrid | $0-20/mo | ✅ DONE |
| D1 for webhook dedup (not Turso) | ~$5/mo | ✅ DONE |
| KV config cache planned | ~$25/mo savings | 🔄 Planned (Phase 2) |
| TTS queue batch=1 (correct) | Prevents overload | ✅ DONE |
| WAF edge rate limiting (1 free rule) | ~$5/mo | ✅ DONE |
| Single Cloudflare Pages project | Avoids $20/mo second project | ✅ DONE |
| No CDN cache layer for audio | ~$0 saved (1-2% repeat rate) | ✅ DONE |

### 🔄 Planned (see STRATEGIC-ARCHITECTURE-REVIEW.md Phase 2)

| Optimization | Savings | Effort |
|-------------|:-------:|:------:|
| KV config cache (plans, engines, voices) | $25/mo at 10K users | 2h |
| Queue batch optimization (non-TTS) | $3/mo | 15min |
| R2 lifecycle policies | ~$2/mo | 15min |

### ❌ Not Worth Implementing

| Non-optimization | Reason |
|-----------------|--------|
| CDN cache for audio | ~1-2% repeat rate — ineffective |
| Database read replicas | Turso handles this natively at scale |
| Content-addressable audio cache | Same audio rarely regenerated |
| Separate Workers per function | More complexity, minimal savings |

---

## 5. Recommended Free Tier Strategy

### Phase 1: Launch ($0/mo) — 0 to 1,500 DAU

```
┌─────────────────────────────────────────────┐
│  $0/mo Infrastructure                       │
│                                             │
│  Cloudflare Pages      → $0  (100K req/d)  │
│  Cloudflare D1         → $0  (edge cache)  │
│  Cloudflare KV         → $0  (config cache)│
│  Cloudflare R2         → $0  (<10GB)       │
│  Cloudflare Queues     → $0  (<1M ops)     │
│  Cloudflare DO         → $0  (<1M req)     │
│  Turso (free tier)     → $0  (<25M reads)  │
│  Google Workspace Mail → $0  (API)         │
│  GitHub                → $0  (hosting)     │
│  GCP / Vertex AI       → $0  (free credits)│
├─────────────────────────────────────────────┤
│  TOTAL: $0/mo                               │
└─────────────────────────────────────────────┘
```

### Phase 2: Growth ($20/mo) — 1,500 to 10,000 DAU

```
┌─────────────────────────────────────────────┐
│  $20/mo Infrastructure                      │
│                                             │
│  Cloudflare Pages Pro   → $20 (unlimited)  │
│  Everything else        → $0  (still free) │
├─────────────────────────────────────────────┤
│  TOTAL: $20/mo                              │
└─────────────────────────────────────────────┘
```

### Phase 3: Scale ($34-50/mo) — 10,000 to 100,000 DAU

```
┌─────────────────────────────────────────────┐
│  ~$34/mo Infrastructure                     │
│                                             │
│  Cloudflare Pages Pro   → $20               │
│  Turso Scaler           → $9                │
│  R2 (extra storage)     → ~$5               │
├─────────────────────────────────────────────┤
│  TOTAL: ~$34/mo                             │
└─────────────────────────────────────────────┘
```

### Phase 4: Enterprise ($79-150/mo) — 100,000+ DAU

```
┌─────────────────────────────────────────────┐
│  ~$79/mo Infrastructure                     │
│                                             │
│  Cloudflare Pages Pro   → $20               │
│  Turso Pro              → $29               │
│  R2                     → ~$15              │
│  D1                     → ~$5               │
│  Queues + DO            → ~$10              │
├─────────────────────────────────────────────┤
│  TOTAL: ~$79/mo                             │
└─────────────────────────────────────────────┘
```

---

## 6. Service-by-Service Recommendations

### ✅ Durable Objects — Already Optimal
- 1 DO per userId for TTS progress (WebSocket)
- 5 session limit per DO prevents resource exhaustion
- Ephemeral — Turso is source of truth
- **No changes needed**

### ✅ R2 — Already Optimal (No Audio Cache)
- 4 buckets: audio, receipts, watermarks, artifacts
- Audio has 7-day lifecycle policy
- No content-addressable cache (ineffective for TTS)
- **Add lifecycle policies to all buckets** via Cloudflare Dashboard

### 🔧 KV — Config Cache (Planned)
- Currently: sitemap cache, job state
- **Add**: plan configs, engine configs, voice lists (300s TTL)
- Reduces Turso reads by ~30%
- Effort: ~2 hours

### ✅ Queues — Minor Optimization
- TTS queue stays batch=1 (correct)
- Non-TTS queues can batch=5 (planned)
- DLQ with 2 retries is correct

### ✅ D1 — Already Optimal
- Webhook dedup, rate limits, feature flags
- Free tier carries to ~50K users

### ✅ Cron Triggers — Already Minimal
- Daily: audio cleanup, billing reconciliation

### ✅ Gmail API — Already Migrated
- Resend fully removed
- Uses Google Workspace service account impersonation
- $0 cost, 2000 emails/day limit

---

## 7. Documentation References

| Document | Purpose |
|----------|---------|
| `STRATEGIC-ARCHITECTURE-REVIEW-20260624.md` | Full architecture review with implementation plan |
| `EMAIL_SETUP.md` | Gmail API setup guide |
| `CLOUDFLARE_SETUP.md` | Cloudflare Pages + Workers setup |
| `COST_INFRA_REVIEW.md` | Previous cost analysis (2026-06-15) |
| `DEPLOYMENT_GUIDE.md` | Deployment instructions |
| `wrangler.jsonc` | Cloudflare resource configuration |
| `docs/COST_INFRA_REVIEW.md` | Detailed cost analysis |

---

*Last updated: 2026-06-25 | Author: Sub-Agent 3 — Cost Optimization & Cloud Researcher*
