# Framework & Architecture Recommendation for V-Flow AI

> **Generated:** 2026-06-22  
> **Audience:** Product/Engineering decision-maker  
> **Goal:** Long-term scaling with minimal maintenance burden ("less headaches")

---

## TL;DR — The Verdict

**Stay with your current stack.** You've already built the hardest parts. The React Router v7 + Cloudflare Pages + Turso + R2 + better-auth + Razorpay stack is genuinely one of the best combinations for a long-term, low-cost, globally-distributed SaaS in 2026. Switching frameworks would set you back 3–6 months for marginal or negative gains.

What you actually need is **optimization of what you have**, not migration.

---

## 1. Framework Recommendation

### React Router v7 (KEEP) ✅

| Criterion | RR7 | Next.js 15 | Remix (standalone) | Nuxt 4 | SvelteKit |
|-----------|-----|-----------|-------------------|--------|-----------|
| **Cloudflare Pages native** | ✅ First-class | ⚠️ `@cloudflare/next-on-pages` (maintenance mode) | ✅ | ⚠️ | ✅ |
| **SSR + SPA hybrid** | ✅ Built-in | ✅ App Router | ✅ | ✅ | ✅ |
| **Edge-first design** | ✅ | ❌ Node.js-first | ✅ | ❌ | ✅ |
| **Bundle size** | 🟢 ~180KB | 🔴 ~400KB+ | 🟢 ~200KB | 🟡 ~300KB | 🟢 ~120KB |
| **Migration cost from current** | 0 | 3–6 months | 2–4 months | 4–6 months | 6+ months |
| **Ecosystem maturity** | 🟢 Growing fast | 🟢 Largest | 🟡 Smaller | 🟡 Vue-only | 🟡 Smaller |
| **TypeScript DX** | 🟢 Excellent | 🟢 Excellent | 🟢 | 🟢 | 🟢 |
| **Worker CPU limit handling** | ✅ Queues pattern works | ⚠️ Different model | ✅ | ❌ | ✅ |

**Why NOT migrate:**

- **Next.js 15**: `@cloudflare/next-on-pages` is in maintenance mode. Vercel pushes you toward their paid platform. Node.js runtime is heavier on Workers.
- **Remix standalone**: You'd lose the RR7 Pages integration you've already built. Remix and React Router merged — RR7 IS Remix now.
- **SvelteKit**: Great DX but you'd rewrite every component (React → Svelte). Your Radix UI, Zustand, and React ecosystem investment would be wasted.
- **Nuxt 4**: Vue ecosystem — complete rewrite. No Cloudflare Pages native adapter.

**Verdict: React Router v7 is the correct choice for Cloudflare Pages SaaS. It IS Remix, but with better routing and platform support.**

---

## 2. Node.js Version

### Node 22.x LTS (KEEP) ✅

| Version | Status | Cloudflare Support | Recommendation |
|---------|--------|-------------------|----------------|
| Node 20.x | LTS (maintenance Apr 2026) | ⚠️ Deprecating | Migrate away |
| **Node 22.x** | **LTS (active)** | ✅ `nodejs_compat` flag | **USE THIS** |
| Node 24.x | Current | ⚠️ Not yet stable for Workers | Wait |

You're already pinned to `>=20.0.0 <23.0.0` — this is correct.

---

## 3. Database Load Distribution: Turso + D1 + R2

### Current State
| Service | What it does | Status |
|---------|-------------|--------|
| **Turso** | Primary database (all user data, auth, billing, studio) | ✅ Active, single region (ap-south-1) |
| **D1** | Cloudflare-native SQLite | ❌ Dead code — `env.DB` always returns null |
| **R2** | Object storage (5 buckets) | ✅ Active |

### Recommended Split (Stay Cheap + Scale)

```
┌─────────────────────────────────────────────────────────┐
│                    LOAD DISTRIBUTION                     │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  TURSO (Primary — "Source of Truth")                     │
│  ├── User profiles & auth (better-auth)                  │
│  ├── Wallets & balance                                   │
│  ├── Billing subscriptions & plans                       │
│  ├── Voice clone jobs & metadata                         │
│  ├── Studio sessions & generations                       │
│  ├── Character presets                                   │
│  └── All data with FK relationships                      │
│                                                          │
│  D1 (Edge Cache — "Fast Local Reads")                    │
│  ├── Domain job status (TTS/VC progress tracking)        │
│  ├── Billing webhook event dedup store                   │
│  ├── Admin config & feature flags                        │
│  ├── Rate limit counters (per-user)                      │
│  └── Session analytics (write-heavy, append-only)        │
│                                                          │
│  R2 (Object Storage — "Binary Data")                     │
│  ├── Audio files (TTS output, chapter audio)             │
│  ├── Billing receipts & invoices                         │
│  ├── Watermark assets                                    │
│  ├── Voice clone artifacts (samples, models)             │
│  └── Payloads (large JSON exports)                       │
│                                                          │
│  KV (Edge Cache — "Hot Reads")                           │
│  ├── Plan catalog cache                                  │
│  ├── Voice preset cache                                  │
│  ├── SSR page cache (robots, sitemap)                    │
│  └── TTS polling results                                 │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

### Why This Distribution

| Service | Why It's Cheap | Free Tier Limits |
|---------|---------------|-----------------|
| **Turso** | $0 for ≤500 DBs, 9GB storage, 1B row reads/mo | Free tier covers ~10K active users |
| **D1** | $0 for 5GB storage, 10M reads/day, 100K writes/day | Free tier covers background job tracking |
| **R2** | $0 for 10GB storage, 10M Class A, 10M Class B ops/mo | Free tier covers ~50K audio files |
| **KV** | $0 for 1GB storage, 10M reads, 1M writes/mo | Free tier covers plan catalog + caching |

**Total monthly cost at 10K users: $0–5 (all within free tiers)**

---

## 4. Cloudflare Services Deep Dive

### 4.1 What You're Using Now

| Service | Binding | Purpose | Monthly Cost (10K users) |
|---------|---------|---------|--------------------------|
| R2 (5 buckets) | `AUDIO_BUCKET`, etc. | Binary storage | $0 (free tier) |
| KV | `CACHE` | Edge caching | $0 (free tier) |
| Queues | `JOB_QUEUE` | TTS async processing | $0 (free tier: 1M ops) |
| WAF | 1 rule | Rate limiting | $0 (free tier: 1 rule) |
| Pages Functions | Entry point | SSR + API | $0 (free: 500K req/mo) |

### 4.2 What You Should ADD

#### 4.2.1 Durable Objects — $0 for 1M req/mo

**Use case: Real-time TTS progress streaming**

```
Current: Client polls /api/v2/tts/status every 2s → wasteful
Better:  WebSocket via DO → push updates when TTS completes → 0 wasted requests
```

**Use case: Per-user rate limiting (persistent)**

```
Current: WAF IP-based only (60 req/min per IP)
Better:  DO-backed per-user rate limiters that survive cold starts
         Each DO tracks user_id → {count, window_start}
         Cheap: 1 DO instance per active user, ~$0.0000125/request after free tier
```

**Cost projection:**
| Users | Requests/mo | Free tier (1M) | Overage | Total |
|-------|------------|----------------|---------|-------|
| 1K | 100K | 100% covered | $0 | $0 |
| 10K | 1M | 100% covered | $0 | $0 |
| 100K | 10M | 1M free | $1.35 | $1.35 |
| 1M | 100M | 1M free | $14.85 | $14.85 |

#### 4.2.2 Smart Placement — FREE, zero-code

```jsonc
// In wrangler.jsonc, add to compatibility_flags:
"compatibility_flags": ["nodejs_compat", "global_fetch_strictly_public", "smart_placement"]
```

This moves your Worker closer to your Turso database (`ap-south-1`). Reduces latency for every DB call. **Zero cost, zero code change.**

#### 4.2.3 Cache API — FREE

Currently your plan catalog and voice presets hit Turso on every request. With Cache API:

```typescript
// Edge-cache slow-changing data
const cached = await caches.default.match('https://cache/plans');
if (cached) return cached.json();
// ... fetch from Turso, cache for 1 hour
```

**Saves:** ~30–50% of Turso row reads for SSR pages.

#### 4.2.4 Analytics Engine — FREE for 1M datapoints/mo

Track TTS usage, billing funnel, feature adoption without querying Turso:

```typescript
// Write usage data point
await ANALYTICS.writeDataPoint({
  blobs: [userId, feature, action],
  doubles: [cost, latency, tokensUsed],
  timestamp: Date.now()
});
```

#### 4.2.5 Hyperdrive — FREE tier available

If Turso latency becomes an issue outside India, Hyperdrive caches connection pools at the edge. Not urgent now but worth noting for global scale.

### 4.3 Services You DON'T Need Yet

| Service | Why Not Now |
|---------|------------|
| Vectorize | Vertex AI handles embeddings. Edge vector search only needed at 100K+ users |
| Pages Build Cache | Enable if builds are slow, but you already have `node_modules` caching |
| Logpush | Use Sentry (already integrated) + Workers Analytics instead |
| Stream | R2 + signed URLs works for your audio files; Stream is for video |

---

## 5. Razorpay Integration — Best Practices

### 5.1 Current State

| Component | Status | Notes |
|-----------|--------|-------|
| Checkout (one-time) | ✅ Working | Client opens Razorpay modal, creates order server-side |
| Webhooks | ⚠️ Two handlers | `razorpayWebhook.ts` (simple) + `billingWebhook.ts` (full). Only simple one is routed. |
| Subscriptions | ⚠️ Incomplete | Marked "NOT active" in code comments. Plan IDs are synthetic. |
| Stripe dead code | 🟡 Present | ~500 lines of dead Stripe code still in codebase |

### 5.2 Recommended Razorpay Architecture

```
┌─────────────────────────────────────────────────────────┐
│                  RAZORPAY INTEGRATION                     │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  CLIENT SIDE                                             │
│  ├── Razorpay Checkout.js (already loaded)               │
│  ├── Checkout flow:                                      │
│  │   1. Client calls /api/v2/billing/razorpay/create-order│
│  │   2. Server creates order (amount, plan, user_id)     │
│  │   3. Server returns order_id                          │
│  │   4. Client opens Razorpay modal with order_id        │
│  │   5. User pays → Razorpay handles success/failure     │
│  │   6. Client redirects to /app/studio with status      │
│  └── Subscription management UI                          │
│                                                          │
│  SERVER SIDE                                             │
│  ├── /api/v2/billing/razorpay/create-order               │
│  │   └── Razorpay Orders API → create order              │
│  ├── /api/v2/billing/razorpay/webhook                    │
│  │   └── Verify signature → dispatch event               │
│  ├── Webhook event handlers:                             │
│  │   ├── payment.captured → credit wallet, send receipt  │
│  │   ├── payment.failed → notify user, log               │
│  │   ├── payment.refunded → debit wallet                 │
│  │   ├── subscription.activated → enable premium         │
│  │   ├── subscription.paused → downgrade access          │
│  │   ├── subscription.cancelled → disable premium        │
│  │   └── subscription.charged → renew billing cycle      │
│  └── /api/v2/billing/razorpay/subscription               │
│      └── Create/cancel/pause subscription                │
│                                                          │
│  DATA MODEL                                              │
│  ├── billing_razorpay_customers (user_id ↔ razorpay_id)  │
│  ├── billing_subscriptions (plan, status, period)        │
│  ├── billing_webhook_events (dedup by event_id)          │
│  └── billing_invoices (receipt, PDF generation)          │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

### 5.3 Razorpay Best Practices

| Practice | Why |
|----------|-----|
| **Always verify webhook signatures** | Prevents spoofed payment events |
| **Idempotent webhook processing** | Same event may arrive multiple times — check `event_id` before processing |
| **Use `payment.captured` not `order.paid`** | `captured` means money actually moved; `paid` can be reversed |
| **Store `razorpay_order_id` → `razorpay_payment_id` mapping** | Required for refunds and dispute resolution |
| **Use Razorpay Subscriptions API for recurring** | Don't build subscription logic yourself — Razorpay handles renewals, pauses, cancellations |
| **Separate test/live keys** | Use `rzp_test_*` for dev, `rzp_live_*` for prod — never mix |
| **Webhook retry handling** | Razorpay retries failed webhooks 3 times with exponential backoff |
| **Set `receipt` in order creation** | Your internal order ID — helps reconcile Razorpay dashboard with your DB |

### 5.4 What to Clean Up

1. **Delete all Stripe code** — `stripeReq`, `stripeWebhookSecret`, `verifyStripeSignature`, `billingStripeCustomers` schema, `STRIPE_*` env vars
2. **Consolidate webhook handlers** — keep `billingWebhook.ts` (full coverage), delete `razorpayWebhook.ts` (partial)
3. **Create `billing_razorpay_customers` table** — replace `billingStripeCustomers`
4. **Wire subscription lifecycle** — implement `createSubscription`, `cancelSubscription`, `pauseSubscription` endpoints

---

## 6. What's Missing (Gap Analysis)

### 🔴 Critical (Fix Before Any Users)

| Gap | Impact | Effort |
|-----|--------|--------|
| Domain job store is in-memory only | Jobs lost on cold start | 2 hours |
| D1 dead code returns null silently | Silent data loss | 1 hour |
| Dual Razorpay webhook handlers | Potential double-processing | 2 hours |
| No Smart Placement enabled | Unnecessary DB latency | 5 minutes |
| `payloadJson` blob columns in 15+ tables | Un-indexable, slow queries | 2–4 days |

### 🟡 Important (Fix Before 1K Users)

| Gap | Impact | Effort |
|-----|--------|--------|
| No per-user rate limiting (only WAF IP) | Abuse risk | 1 day |
| No Cache API for plan catalog | Unnecessary Turso reads | 4 hours |
| Stripe dead code (~500 lines) | Bundle bloat, confusion | 2 hours |
| Single Turso region | Latency for non-India users | 1 hour (add replicas) |
| No Razorpay subscription lifecycle | Can't do recurring billing | 3–5 days |

### 🟢 Nice-to-Have (Before 10K Users)

| Gap | Impact | Effort |
|-----|--------|--------|
| Durable Objects for real-time | Better UX for TTS progress | 2–3 days |
| Analytics Engine | Usage metrics without DB queries | 1 day |
| R2 lifecycle rules | Automatic cleanup of old audio | 30 minutes |
| D1 for job tracking + dedup | Edge-local fast reads | 1 day |
| Queue consumer monitoring | Alerting on failed TTS jobs | 4 hours |

---

## 7. Cost Projections by Scale

### Monthly Cost at Different User Counts

| Users | Turso | D1 | R2 | KV | Queues | Workers/DO | Razorpay | Total |
|-------|-------|----|----|----|----|------------|----------|-------|
| **100** | $0 | $0 | $0 | $0 | $0 | $0 | 2% | **~$0** |
| **1K** | $0 | $0 | $0 | $0 | $0 | $0 | 2% | **~$0** |
| **10K** | $0 | $0 | $0 | $0 | $0 | $0 | 2% | **~$0** |
| **50K** | ~$5 | $0 | ~$2 | $0 | ~$1 | $0 | 2% | **~$8** |
| **100K** | ~$15 | ~$2 | ~$5 | $0 | ~$2 | $1.35 | 2% | **~$25** |
| **500K** | ~$50 | ~$10 | ~$20 | ~$1 | ~$8 | ~$7 | 2% | **~$96** |
| **1M** | ~$100 | ~$20 | ~$40 | ~$2 | ~$15 | ~$15 | 2% | **~$192** |

> **Note:** Razorpay charges 2% per transaction — this is a payment processor fee, not infrastructure.

### Free Tier Limits (Per Service)

| Service | Free Tier | Your Usage at 10K Users |
|---------|-----------|------------------------|
| Turso | 500 DBs, 9GB, 1B reads/mo | ~100K reads/mo ✅ |
| D1 | 5GB, 10M reads/day, 100K writes/day | ~500K reads/day ✅ |
| R2 | 10GB, 10M Class A/B ops/mo | ~2M ops/mo ✅ |
| KV | 1GB, 10M reads, 1M writes/mo | ~1M reads/mo ✅ |
| Queues | 1M ops/mo | ~100K ops/mo ✅ |
| Workers | 100K req/day (free) or $5/mo (paid) | ~50K req/day ✅ |
| Durable Objects | 1M req/mo | ~200K req/mo ✅ |
| Smart Placement | Free | N/A ✅ |
| Cache API | Free | N/A ✅ |

---

## 8. Recommended Action Plan

### Phase 1: Cleanup (This Week)
1. ✅ Enable Smart Placement (`"smart_placement"` in wrangler.jsonc)
2. ✅ Fix domain job store (wire D1 or use Turso consistently)
3. ✅ Delete all Stripe dead code (~500 lines)
4. ✅ Consolidate Razorpay webhook handlers
5. ✅ Remove D1 null-returning dead code OR properly bind D1

### Phase 2: Optimize (Next Week)
1. Add D1 binding for job tracking + webhook dedup
2. Implement Cache API for plan catalog + voice presets
3. Add per-user rate limiting (DO-backed or in-memory)
4. Enable R2 lifecycle rules for audio cleanup
5. Add Turso read replicas for global latency

### Phase 3: Scale Features (Before 1K Users)
1. Implement Razorpay subscription lifecycle (create, pause, resume, cancel)
2. Create `billing_razorpay_customers` table
3. Add Durable Objects for real-time TTS progress (WebSocket)
4. Implement Analytics Engine for usage tracking
5. Add queue consumer monitoring + alerting

### Phase 4: Growth (Before 10K Users)
1. Multi-region Turso replicas
2. D1 for high-frequency edge-local data
3. Vectorize for semantic search (if needed)
4. Hyperdrive for connection pooling
5. Advanced billing analytics dashboard

---

## 9. Why NOT Migrate

| Migration | Time | Risk | Benefit |
|-----------|------|------|---------|
| RR7 → Next.js | 3–6 months | 🔴 High | ❌ Cloudflare Pages support degrading |
| RR7 → Remix | 2–4 months | 🟡 Medium | ❌ Same thing (RR7 IS Remix) |
| RR7 → SvelteKit | 6+ months | 🔴 High | 🟡 Smaller bundle, but lose entire React ecosystem |
| Turso → D1 | 2–3 months | 🟡 Medium | ❌ Lose edge replicas, worse DX |
| Turso → Postgres | 3–4 months | 🔴 High | ❌ Lose edge distribution, need connection pooling |
| Razorpay → Stripe | 1–2 months | 🟡 Medium | ❌ Stripe costs 2.9% + $0.30 vs Razorpay 2% |
| Cloudflare → Vercel | 2–3 months | 🔴 High | ❌ 10x more expensive, worse edge performance |

**Bottom line:** Every migration you could do would cost time and money with little or negative return. Your current stack is already optimized for your use case.

---

## 10. Final Recommendation Summary

| Decision | Recommendation | Confidence |
|----------|---------------|------------|
| **Framework** | React Router v7 (keep) | 🟢 100% |
| **Runtime** | Cloudflare Pages + Workers (keep) | 🟢 100% |
| **Node.js** | 22.x LTS (keep) | 🟢 100% |
| **Primary DB** | Turso/libsql (keep + add replicas) | 🟢 100% |
| **Edge DB** | D1 (ADD for job tracking, dedup) | 🟢 90% |
| **Auth** | better-auth (keep) | 🟢 100% |
| **Object Storage** | R2 (keep) | 🟢 100% |
| **Payments** | Razorpay (fix subscriptions, clean Stripe) | 🟢 100% |
| **Caching** | KV + Cache API (add Cache API) | 🟢 95% |
| **Real-time** | Durable Objects (ADD when needed) | 🟢 85% |
| **Queue** | Cloudflare Queues (keep) | 🟢 100% |
| **Rate Limiting** | WAF + DO-backed per-user (ADD per-user) | 🟢 90% |

**Your stack is already one of the best in class for a Cloudflare-first SaaS. The only thing missing is using more of what Cloudflare already offers you for free.**
