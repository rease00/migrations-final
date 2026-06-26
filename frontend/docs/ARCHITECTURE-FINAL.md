# V-Flow AI — Comprehensive Architecture Document

> **Generated:** 2026-06-25  
> **Audience:** Solo developer / sole proprietor  
> **Scope:** Full architecture, service roles, scaling bottlenecks, operational runbook

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Service Inventory & Roles](#2-service-inventory--roles)
3. [Data Flow Map](#3-data-flow-map)
4. [Environment Variable Inventory](#4-environment-variable-inventory)
5. [Scaling Bottlenecks & Thresholds](#5-scaling-bottlenecks--thresholds)
6. [Cost Projection by Growth Stage](#6-cost-projection-by-growth-stage)
7. [Disaster Recovery Plan](#7-disaster-recovery-plan)
8. [Observability & Monitoring](#8-observability--monitoring)
9. [Solo-Dev Operational Runbook](#9-solo-dev-operational-runbook)
10. [Error Handling Strategy](#10-error-handling-strategy)
11. [Backup Strategy](#11-backup-strategy)
12. [Gap Register (P0/P1/P2)](#12-gap-register-p0p1p2)

---

## 1. Architecture Overview

### 1.1 High-Level

```mermaid
graph TD
    subgraph Edge["Cloudflare Edge — 330 Locations"]
        CDN["CDN Cache"]
        WAF["WAF + Rate Limiting (edge)"]
    end

    User(["Browser / Mobile"]) --> Edge
    Edge --> PF["Pages Functions<br/>functions/[[path]].ts"]

    PF --> ROUTER{"Path prefix?"}
    ROUTER -->|"/app/*" (except login)| SPA["Serve static index.html<br/>Zero Worker CPU"]
    ROUTER -->|"/" "/landing" "/api/*"| SSR["React Router SSR<br/>Stream via entry.server.tsx"]
    ROUTER -->|"OPTIONS"| CORS["204 No Content<br/>Short-circuit before auth/DB"]

    SSR --> REACT["React Router v8<br/>createRequestHandler"]
    SSR --> KV_CACHE["KV Cache<br/>sitemap, robots, config cache"]

    API["API Handlers<br/>(/api/v2/*, /api/auth/*)"] --> AUTH["better-auth<br/>(Drizzle + Turso)"]
    API --> TTS_QUEUE["Queue TTS Job<br/>vf-tts-jobs"]
    API --> BILLING["Razorpay<br/>Payments & Subscriptions"]
    API --> TURSO["(Turso DB<br/>Source of Truth)"]

    subgraph Storage["Data Layer"]
        TURSO["Turso / libSQL<br/>Primary DB — $25/mo at 10K"]
        D1["D1 Edge Cache<br/>Webhook dedup, rate limits<br/>Feature flags, abuse scores — $0/mo"]
        KV["KV Hot Cache<br/>Config cache, SSR cache<br/>Job state — $5/mo"]
        R2["R2 Object Storage<br/>Audio, receipts, watermarks<br/>Artifacts — $5/mo"]
    end

    subgraph Async["Async Processing"]
        QUEUE["vf-tts-jobs Queue<br/>batch=1, retries=2"]
        QUEUE -->|Consumer| TTS_WORKER["tts-consumer.ts"]
        TTS_WORKER --> VERTEX["Vertex AI Gemini TTS<br/>3 multi-region GCP projects"]
        TTS_WORKER --> R2
        TTS_WORKER --> TURSO
        TTS_WORKER -->|Max 2 retries| DLQ["vf-tts-jobs-dlq"]
    end

    subgraph RealTime["Real-Time"]
        DO["TTS Progress DO<br/>Durable Object<br/>1 per userId"]
        DO -.->|WebSocket| User
        TTS_WORKER -->|POST /progress| DO
    end

    subgraph DailyCron["Daily Cron (6:00 UTC)"]
        CRON["0 6 * * *"]
        CRON --> CLEANUP["Audio + artifact cleanup"]
        CRON --> BILLING_RECONCILE["Billing reconciliation"]
    end

    style SPA fill:#2d6a4f,color:#fff
    style SSR fill:#1b4332,color:#fff
    style API fill:#0b525b,color:#fff
    style QUEUE fill:#7b2cbf,color:#fff
    style DO fill:#e8590c,color:#fff
    style CRON fill:#5a5a5a,color:#fff
```

### 1.2 Stack Summary

| Layer | Technology | Version | Purpose |
|-------|-----------|---------|---------|
| **Runtime** | Node.js | `>=22.22.0` | Local dev, build tooling |
| **Deployment** | Cloudflare Pages | API + web → wrangler ^4.95.0 | Hosting, Workers, edge functions |
| **Frontend** | React + React Router | 19.2.7 + 8.0.1 | UI framework + routing |
| | Vite | ^7.3.5 | Build tooling |
| | TypeScript | 5.8.3 | Type safety |
| | Tailwind CSS | 4.0.9 | Styling |
| | Zustand | ^5.0.12 | Client state |
| | Radix + motion | Various | UI primitives + animation |
| **Backend** | Turso (libSQL) | ^0.17.3 | Primary database |
| | better-auth | ^1.6.11 | Authentication (Google OAuth + Email) |
| | D1 | Edge cache | Webhook dedup, rate limits, feature flags |
| | R2 | Object storage | 5 buckets |
| | KV | Hot cache | Config + SSR cache |
| | Queues | TTS job processing | Async TTS |
| | Durable Objects | Real-time progress | WebSocket TTS progress |
| | Razorpay | Billing | Payments & subscriptions |
| **AI** | Vertex AI Gemini TTS | 3 engines | Voice generation (multi-region) |
| **Email** | Gmail API (Google Workspace) | Service account | Transactional emails |
| **Error Tracking** | Sentry | ^10.57.0 | ⚠️ Not configured (DSN commented out) |

### 1.3 Route Map

| Route | Mode | Handler | Purpose |
|-------|------|---------|---------|
| `/` | SSR | `createRequestHandler` | Landing page (SEO) |
| `/landing`, `/landing/:tab` | SSR | `createRequestHandler` | Marketing pages (SEO) |
| `/app/login` | SSR | `createRequestHandler` | Login page (SEO exception) |
| `/app/*` (other) | SPA | `env.ASSETS.fetch(/index.html)` | Studio, billing, settings |
| `/billing`, `/legal`, `/offline` | SPA | `env.ASSETS.fetch(/index.html)` | Static SPA pages |
| `/api/*` | Worker | API route handlers | All server endpoints |
| `/robots.txt`, `/sitemap.xml` | SSR | `createRequestHandler` | SEO |
| `/health` | Worker | `handleWorkerHealthCheck` | Liveness probe |
| `OPTIONS` | Worker | 204 No Content | CORS preflight (zero CPU) |

---

## 2. Service Inventory & Roles

### 2.1 Turso (Primary Database)

**Binding:** None (libSQL client with URL + token)  
**Cost:** $25/mo at 10K users (free tier: 500MB, 2 replications)

**Stores:**
- User accounts & profiles (`user_profiles`, `account_profiles`, better-auth `user`)
- Auth sessions (better-auth: `session`, `account`, `verification`)
- Wallet balances (`wallets`)
- Subscription & billing data (`billing_subscriptions`, `billing_invoices`)
- TTS job state (`tts_generation_history`, `studio_generations`)
- Voice clones & consent records (`voice_clone_jobs`, `voice_clone_consent`)
- Watermark metadata (`watermark_metadata`, `watermark_branding`)
- Studio sessions & presets (`studio_sessions`, `studio_character_presets`)
- Generations history (`generations`)
- Billing operations audit trail (`billing_operations`, `billing_webhook_events`)
- Wallet transactions (`billing_wallet_transactions`)
- Admin config & audit (`admin_config`, `admin_audit_events`)

**What NOT to store:**
- ❌ Webhook logs (use D1 — cheaper, ephemeral)
- ❌ Ephemeral rate limit counters (use D1)
- ❌ Cached configs (use KV — faster, cheaper for reads)
- ❌ Large objects (use R2)

### 2.2 D1 Edge Database (EDGE_DB)

**Binding:** `EDGE_DB`  
**Cost:** $0/mo (free tier: 5GB, 5M rows read/mo, 100K writes/mo)

**Stores:**
- `webhook_dedup` — Idempotency tracking for Razorpay webhooks (TTL: 24h)
- `rate_limit_counters` — Burst-aware rate limit counters (window-based)
- `admin_feature_flags` — Runtime feature flags (no deploy needed)
- `abuse_flags` — Per-user abuse scoring with auto-decay

**Advantages over Turso:**
- Free tier is generous ($0 for up to 10K users)
- Edge-deployed with lower latency for simple lookups
- No relational constraints needed (no FKs, no joins)

**Bottleneck:** 5M rows read/mo at ~10K active users. Each API request may check D1 for rate limits + abuse score (2 reads). At 60 req/user/mo average (conservative) × 10K users = 600K reads. Well within limit until ~50K users.

### 2.3 KV Cache (CACHE)

**Binding:** `CACHE`  
**Cost:** $5/mo (free tier: 1GB, 10M reads/mo) → bundled with Workers Paid ($5/mo)

**Stores:**
- Plan config cache (plans, engines, voice lists — 300s TTL)
- SSR cache (sitemap.xml, robots.txt — regenerated daily)
- TTS job state hot cache (fast reads for polling)
- Config snapshots

**Why KV for config cache:**
- 5ms reads vs 20-50ms Turso reads
- Saves ~30% of Turso row reads (~$15-25/mo at 10K users)
- 300s TTL means configs are rarely stale

**Bottleneck:** 10M reads/mo on free tier. At ~50 reads per user visit × 50K users → 2.5M reads/mo. Upgrade to Workers Paid ($5/mo) at ~50K users unlocks 100M reads/mo.

### 2.4 R2 Object Storage

**Binding:** 5 buckets  
**Cost:** ~$5/mo at 10K users (free tier: 10GB storage, 10M Class A ops, 10M Class B ops)

| Bucket Binding | Bucket Name | Purpose | Lifecycle |
|----------------|-------------|---------|-----------|
| `AUDIO_BUCKET` | `vf-audio-storage` | Generated TTS audio files | Delete > 30 days |
| `BILLING_RECEIPTS` | `vf-billing-receipts` | Billing invoices & receipts | Delete > 7 years |
| `VF_WATERMARKS` | `vf-watermarks` | Watermark WAV templates | Abort multipart > 1 day |
| `VF_ARTIFACTS` | `vf-artifacts` | Voice clone samples & artifacts | Delete > 7 days after expiry |
| `R2_BUCKET` | `vflow-payloads` | ⚠️ Orphaned — unused | Clean up |

**Key decision — No audio CDN cache:** TTS audio has ~1-2% repeat play rate (users rarely replay the same generation). A CDN cache layer adds operational complexity with negligible savings.

**Key prefixes pattern:**
```
audio/{userId}/{generationId}.mp3
receipts/{userId}/{invoiceId}.pdf
watermarks/{name}.wav
artifacts/voice-clone/{userId}/{sessionId}/
```

### 2.5 Cloudflare Queues (TTS Processing)

**Binding:** `JOB_QUEUE` (producer), consumers inline  
**Cost:** ~$2/mo at 10K users

| Queue | Purpose | Max Batch | Max Retries | DLQ |
|-------|---------|-----------|-------------|-----|
| `vf-tts-jobs` | TTS generation jobs | 1 | 2 | `vf-tts-jobs-dlq` |
| `vf-tts-jobs-dlq` | Failed job inspection | 1 | 0 | — |

**Why batch=1 for TTS:** Vertex AI TTS has rate limits. Processing multiple TTS jobs in parallel would cause throttling. Sequential processing with batch=1 ensures fair resource usage.

**Consumer flow:**
1. Receive job message (contains `userId`, `engine`, `text`, `voiceId`, `settings`)
2. Call Vertex AI Gemini TTS (appropriate model for engine)
3. Store output in R2 `AUDIO_BUCKET`
4. Update job status in Turso (`status: 'completed'`, `outputUrl:`)
5. POST progress update to Durable Object (if WebSocket connected)
6. On failure: increment retries, re-queue (up to 2), then send to DLQ

### 2.6 Durable Objects (TTS Progress)

**Binding:** `TTS_PROGRESS_DO`  
**Class:** `TtsProgressDo extends DurableObject`  
**Cost:** ~$5/mo at 10K users

**Architecture:**
- 1 DO instance per `userId` (deterministic ID via `idFromString(userId)`)
- Max 5 concurrent WebSocket sessions per DO
- WebSocket transport for real-time progress updates
- Ephemeral — Turso is the source of truth. DO can be recreated anytime.
- Non-blocking: if DO is unavailable, clients fall back to polling Turso

**Endpoints:**
| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/` or `/health` | Health check, session count |
| `WS` | `/?userId=&jobId=` | WebSocket upgrade for progress events |
| `POST` | `/progress` | Called by tts-consumer to broadcast progress |

**Fallback:** If DO is unavailable (deploy, migration), `TTS_PROGRESS_DO` in `queue.ts` is null → falls through to `await ctx.waitUntil(...)` which is a no-op. Client-side WebSocket connection fails → polling mode via `fetch('/api/v2/tts/job/${jobId}')` kicks in.

### 2.7 Analytics Engine (ANALYTICS)

**Binding:** `ANALYTICS`  
**Dataset:** `vf_app_analytics`  
**Cost:** $0/mo (included with Workers)

**Tracked events:**
- `trackTtsJob(jobId, engine, status, durationMs, charCount, cost)` — TTS job lifecycle
- `trackQueueMetrics(queueDepth, processingTimeMs)` — Queue health
- `trackRateLimit(limiterName, action, userId)` — Rate limit hits
- `trackVertexFailover(region, error)` — Vertex AI region failover events

**Current gaps:**
- ⚠️ No HTTP-level metrics (4xx/5xx rate, request latency)
- ⚠️ No user growth tracking (signups, active users)
- ⚠️ No billing metrics (conversion rate, MRR, churn)
- ⚠️ No DB query latency tracking

### 2.8 Cron Triggers

**Schedule:** `0 6 * * *` (daily at 06:00 UTC)

**Current jobs:**
- Audio cleanup (delete audio objects > 30 days from R2)
- Billing reconciliation (verify subscription states, update dunning)

**Missing:**
- ❌ Database backup (scripts exist — not wired to cron)
- ❌ KV config cache refresh (explicit invalidation)
- ❌ Daily usage report email to admin
- ❌ R2 lifecycle policy enforcement (currently manual via dashboard)

---

## 3. Data Flow Map

### 3.1 Request Lifecycle

```mermaid
sequenceDiagram
    participant U as Browser
    participant CF as Cloudflare Edge
    participant PF as Pages Function
    participant RR as React Router SSR
    participant SPA as Static SPA Shell
    participant API as API Handler
    participant TURSO as Turso DB
    participant KV as KV Cache
    participant R2 as R2 Storage

    U->>CF: GET / (landing)
    CF->>PF: WAF check → Pass
    PF->>RR: createRequestHandler()
    RR->>KV: Check config cache
    alt Cache miss
        RR->>TURSO: Fetch plans/engines/voices
        TURSO-->>KV: Store in cache (300s TTL)
    end
    RR-->>CF: SSR HTML with CSP nonce
    CF-->>U: Rendered page

    U->>CF: GET /app/studio
    CF->>PF: SPA route (isSpaRoute=true)
    PF->>SPA: env.ASSETS.fetch(/index.html)
    SPA-->>CF: Static index.html
    CF-->>U: SPA shell → React hydrates

    U->>CF: POST /api/v2/tts/generate
    CF->>PF: API route handler
    PF->>KV: Check job state cache
    PF->>TURSO: Verify auth + wallet balance
    PF->>TURSO: Deduct VF credits
    PF->>API: Process TTS request
    API->>CF: Queue job to vf-tts-jobs
    CF-->>U: 202 Accepted + jobId
```

### 3.2 TTS Job Processing

```mermaid
sequenceDiagram
    participant U as Browser
    participant API as API Route
    participant Q as vf-tts-jobs Queue
    participant WK as tts-consumer Worker
    participant VX as Vertex AI (multi-region)
    participant R2 as R2 Audio Bucket
    participant TURSO as Turso DB
    participant DO as TTS Progress DO

    U->>API: POST /api/v2/tts/generate
    API->>API: Validate plan + engine access
    API->>TURSO: Check wallet balance
    API->>TURSO: Deduct VF credits (BEGIN IMMEDIATE)
    API->>TURSO: INSERT generation record (status=queued)
    API->>Q: send() job payload
    API-->>U: { jobId, status: "queued" }

    U->>DO: WebSocket connect (wss://...?userId=X&jobId=Y)
    DO-->>U: Connected

    Q->>WK: Consume message (batch=1)
    WK->>VX: POST https://{region}-aiplatform.googleapis.com/...
    Note over VX: Failover: us-central1 → europe-west1 → asia-east1
    VX-->>WK: Audio stream
    WK->>WK: Apply metadata watermark (ID3)
    WK->>R2: put(audio/{userId}/{jobId}.mp3)
    WK->>TURSO: UPDATE generation status=completed, outputUrl
    WK->>DO: POST /progress { jobId, status: "completed" }
    DO-->>U: WebSocket: { type: "progress", status: "completed" }
```

### 3.3 Billing Flow

```mermaid
sequenceDiagram
    participant U as Browser
    participant API as Billing Route
    participant RZ as Razorpay
    participant DB as Turso
    participant D1 as D1 Edge
    participant R2 as R2 Receipts

    U->>API: POST /api/v2/billing/subscription/create
    API->>RZ: Create Razorpay subscription
    RZ-->>U: Redirect to Razorpay checkout
    U->>RZ: Complete payment
    RZ->>API: Webhook: payment.captured
    API->>D1: INSERT INTO webhook_dedup (event_id) ON CONFLICT DO NOTHING
    alt First time processing
        API->>DB: UPDATE wallets (add VF credits)
        API->>DB: INSERT billing_invoice
        API->>R2: Store receipt PDF
        API->>DB: INSERT billing_operation
        API-->>U: Email receipt via Gmail API
    else Duplicate
        API-->>RZ: 200 OK (no-op)
    end
```

---

## 4. Environment Variable Inventory

### 4.1 Wrangler `vars` (non-secret, compile-time)

| Variable | Current Value | Purpose | Required in Prod? |
|----------|--------------|---------|:-----------------:|
| `TURSO_DB_URL` | `libsql://...turso.io` | Turso database URL | ✅ |
| `TURSO_DB_TOKEN` | `dev-placeholder-override-via-env` | ⚠️ Placeholder — set via secret | ✅ |
| `BETTER_AUTH_SECRET` | `dev-placeholder-override-via-env` | ⚠️ Placeholder — set via secret | ✅ |
| `BETTER_AUTH_URL` | `http://localhost:3100/api/auth` | better-auth callback URL | ✅ (set to prod URL) |
| `TURNSTILE_SECRET_KEY` | Testing key | Turnstile CAPTCHA verification | ✅ |
| `ADMIN_EMAILS` | `admin1@vflowai.com` | Admin notification recipients | ✅ |
| `CORS_ORIGIN` | Comma-separated origins | Allowed CORS origins | ✅ |
| `NODE_ENV` | `development` | ⚠️ Should be `production` in prod | ✅ |
| `VF_STUDIO_MODE` | `native` | Studio rendering mode | ✅ |
| `VF_TTS_TEXTTOSPEECH_MODEL` | `gemini-2.5-flash-tts` | Default TTS model | ✅ |
| `VF_GEMINI_VERTEX_LOCATION` | `us-central1` | Primary Vertex AI region | ✅ |
| `GOOGLE_PROJECT_ID` | `v-flow-ai-546c3` | GCP project ID | ✅ |
| `GCP_PROJECT_1_REGION` | `us-central1` | Primary region | ✅ |
| `GCP_PROJECT_2_REGION` | `europe-west1` | Failover region 1 | ✅ |
| `GCP_PROJECT_3_REGION` | `asia-east1` | Failover region 2 | ✅ |
| `VF_LOG_LEVEL` | `info` | Logger verbosity | ✅ |
| `VF_PII_ENCRYPTION_SECRET` | Placeholder | ⚠️ Set via secret | ✅ |
| `VF_ADMIN_USD_TO_INR` | `85` | Admin dashboard exchange rate | Optional |
| `VF_ADMIN_EUR_TO_INR` | `92` | Admin dashboard exchange rate | Optional |
| `VF_ADMIN_GBP_TO_INR` | `108` | Admin dashboard exchange rate | Optional |
| `AUDIO_CACHE_TTL_DAYS` | `7` | Audio file retention days | ✅ |
| `VF_RUNTIME` | `pages` | Runtime identifier | ⚠️ |

### 4.2 Wrangler Secrets (set via `wrangler pages secret put`)

| Secret | Purpose | Set? |
|--------|---------|:----:|
| `TURSO_DB_TOKEN` | Turso auth token | ⚠️ Placeholder in vars |
| `BETTER_AUTH_SECRET` | better-auth signing key | ⚠️ Placeholder in vars |
| `RAZORPAY_KEY_ID` | Razorpay API key ID | ✅ |
| `RAZORPAY_KEY_SECRET` | Razorpay API key secret | ✅ |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay webhook HMAC secret | ✅ |
| `RAZORPAY_PLAN_IDS` | ⚠️ Not deployed — causes runtime errors | ❌ |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | Gmail API service account | ⚠️ |
| `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` | Gmail API private key | ⚠️ |
| `GOOGLE_PRIVATE_KEY_ID` | Gmail API key ID | ⚠️ |
| `GEMINI_API_KEY` | Vertex AI API key | ⚠️ Placeholder |
| `VF_GEMINI_API_KEY` | Backup AI API key | ⚠️ Placeholder |
| `GCP_PROJECT_1_API_KEY` | GCP region 1 credentials | ⚠️ |
| `GCP_PROJECT_2_API_KEY` | GCP region 2 credentials | ⚠️ |
| `GCP_PROJECT_3_API_KEY` | GCP region 3 credentials | ⚠️ |
| `VF_PII_ENCRYPTION_SECRET` | PII data encryption secret | ⚠️ Placeholder |
| `SENTRY_DSN` | ⚠️ Never set — error tracking disabled | ❌ |
| `VITE_SENTRY_DSN` | ⚠️ Never set — client-side error tracking disabled | ❌ |

### 4.3 Build-time Vite Variables (exposed to client)

| Variable | Purpose |
|----------|---------|
| `VITE_SENTRY_DSN` | Client-side error tracking (not set) |
| `VITE_TURNSTILE_SITE_KEY` | Turnstile widget key |
| `VITE_RAZORPAY_KEY_ID` | Razorpay checkout key (client-side) |

### 4.4 Environment Variable Issues

| Issue | Severity | Details |
|-------|----------|---------|
| `RAZORPAY_PLAN_IDS` not deployed | 🔴 P0 | `createRazorpaySubscription()` throws "No Razorpay plan ID configured" |
| `NODE_ENV: "development"` in vars | 🟡 P1 | Should be `"production"` in production deploy |
| `SENTRY_DSN` commented out | 🔴 P0 | Error tracking completely disabled |
| Secrets as placeholder strings in vars | 🟡 P1 | `dev-placeholder-override-via-env` in 6 vars; could cause confusing errors |
| 30+ `process.env` in server code | 🟡 P1 | Should use `getEnv()` for consistent access pattern |

---

## 5. Scaling Bottlenecks & Thresholds

### 5.1 Bottleneck Summary Table

| Component | First Bottleneck | Breakage Point | Upgrade Cost | Mitigation |
|-----------|:----------------:|:--------------:|:------------:|------------|
| **Workers CPU** | 10ms free, 30ms paid | ~1K DAU (free), ~10K DAU (paid) | $5/mo → Workers Paid | Edge rate limiting already configured |
| **KV reads** | 10M/mo free | ~50K users | $5/mo (bundled) | Config cache with 300s TTL minimizes writes |
| **D1 row reads** | 5M/mo free | ~10K users | $0.001/M extra rows | D1 is only for lightweight ops; Turso is primary |
| **Turso storage** | 500MB free tier | ~5K-10K users | ~$25/mo | Use R2 for blobs; KV for cache |
| **Turso bandwidth** | 25GB free | ~10K users | ~$5-10/mo | Optimize query patterns, use KV cache |
| **TTS queue backlog** | batch=1 sequential | ~10K users generating TTS simultaneously | Queue auto-scales | Sequential is intentional (Vertex AI rate limits) |
| **Durable Objects** | 1M req/mo free | ~50K WebSocket connections | ~$5-10/mo | DO instances are lightweight per-user |
| **R2 storage** | 10GB free | ~100K audio files | ~$0.015/GB/mo | 30-day audio cleanup prevents bloat |
| **R2 Class A ops** | 10M/mo free | ~100K writes | ~$4.50/M ops | Audio writes dominate (1 write per TTS job) |
| **Vertex AI TTS** | No throughput limit | Rate-limited by plan | Usage-based | Multi-region failover, queue throttling |

### 5.2 Growth Stage Roadmap

#### Stage 0: Launch (0 → 100 users)
**Budget:** $0-5/mo  
**Infrastructure:** All free tier

| Service | Status | What to monitor |
|---------|--------|-----------------|
| Workers | ✅ Free tier (100K req/day) | Track daily request count |
| KV | ✅ Free tier (1GB, 10M reads) | Needs config cache code written |
| D1 | ✅ Free tier | Table init runs on cold start |
| Turso | ✅ Free tier (500MB, 2 replications) | First user signups |
| R2 | ✅ Free tier (10GB) | Audio files accumulate |
| Queues | ✅ Free tier (1M ops/mo) | Queue depth monitoring |
| DO | ✅ Free tier (1M req/mo) | WebSocket connections |

**Checklist:**
- [ ] Deploy `RAZORPAY_PLAN_IDS` secret
- [ ] Configure `SENTRY_DSN`
- [ ] Create real D1 database (replace placeholder `database_id`)
- [ ] Create real KV preview namespace (replace `preview_id`)
- [ ] Set `NODE_ENV: "production"` in prod vars

#### Stage 1: Growth (100 → 1,000 users)
**Budget:** ~$17-50/mo  
**Trigger:** Upgrade to **Workers Paid ($5/mo)** when hitting 1K DAU

| Concern | User Count | Action |
|---------|:----------:|--------|
| Workers CPU limit (10ms free) | ~500 DAU | Upgrade to Workers Paid ($5/mo) |
| Turso storage (500MB free) | ~1K users | Monitor; upgrade at ~5K or 80% capacity |
| KV reads (10M/mo free) | ~1K users | Already under limit |

**Checklist:**
- [ ] Enable Workers Paid plan before hitting 500 DAU
- [ ] Monitor Turso storage growth
- [ ] Set up Logpush to capture structured logs

#### Stage 2: Established (1K → 10K users)
**Budget:** ~$50-350/mo (TTS dominates at $280/mo)  
**Trigger:** Turso upgrade at ~5K users

| Concern | User Count | Action |
|---------|:----------:|--------|
| Turso storage | ~5K users | Upgrade to Scale plan ($25/mo) |
| D1 row reads (5M/mo free) | ~10K users | Monitor; at $0.001/M extra, cost is minimal |
| KV reads (10M/mo free) | ~10K users | Under limit with config cache optimization |
| TTS cost | At usage | Budget $280/mo for Vertex AI |

**Checklist:**
- [ ] Set up DB backup cron (existing `turso-backup.mjs`)
- [ ] Configure Cloudflare Logpush to external storage
- [ ] Set up usage alerts (email when approaching limits)
- [ ] Implement KV config cache (est. $25/mo savings)

#### Stage 3: Scaling (10K → 100K users)
**Budget:** ~$350-3,200/mo  
**Critical bottlenecks:**

| Concern | User Count | Action |
|---------|:----------:|--------|
| Workers Paid (10M req/mo) | ~50K users | At $5/mo, already covered |
| KV reads (100M/mo Workers Paid) | ~100K users | Monitor; may need additional KV namespace |
| D1 free tier exhausted | ~50K users | Pay-as-you-go at $0.001/M rows — ~$5/mo |
| R2 Class A ops (10M free) | ~100K users | Pay-as-you-go at $4.50/M ops |
| Turso connections | ~100K users | Connection pooling via Turso's edge replicas |
| Gmail daily send limit (2K) | ~200 users × 10 emails/day | Add second Workspace user |

**Checklist:**
- [ ] Consider adding D1 replicas for read-heavy abuse/rate-limit checks
- [ ] Evaluate Turso edge replicas in additional regions
- [ ] Add second Gmail account for email sending capacity
- [ ] Review Queue throughput — may need additional consumer shards

#### Stage 4: Mass Adoption (100K → 1M+ users)
**Budget:** ~$3,200-31,000/mo  
**Architecture changes needed:**

| Component | What Changes | Est. Cost |
|-----------|-------------|:----------:|
| **Turso → Dedicated** | Need dedicated Turso instances or migrate to Neon/Supabase | $200-500/mo |
| **D1 → Dedicated** | Multiple D1 databases sharded by region | $50/mo |
| **KV** | Premium KV with regional replication | $50/mo |
| **Queue workers** | Multiple consumer queues parallelized (relax Vertex AI batch limits) | $20/mo |
| **Multi-region DB replicas** | Turso edge replicas in 10+ regions | $100/mo |
| **Dedicated admin** | Hire part-time SRE | $2K/mo+ |

### 5.3 Bottleneck Deep Dives

#### Workers CPU — First to hit
Every request entering `[[path]].ts` consumes Worker CPU time. Even SPA routes do a `isSpaRoute()` check + `env.ASSETS.fetch()` + `addSecurityHeaders()`. The 10ms free-tier CPU limit is hit at roughly **500-1,000 daily active users** depending on request patterns.

**Mitigation already in place:**
- CORS preflight short-circuits before any logic
- SPA routes skip SSR entirely (serve static file)
- `/health` endpoint is lightweight

**Mitigation needed:**
- Upgrade to Workers Paid ($5/mo) before hitting 500 DAU — this increases CPU limit to 30ms (per request) and 30M CPU ms/mo.

#### Queue Throughout — Async but bounded
TTS queue processes 1 job at a time (batch=1). Each TTS job takes ~2-10 seconds (Vertex AI latency). At 10K users generating 3 TTS jobs/day each, that's ~30K jobs/day = ~1,250 jobs/hour = ~21 jobs/minute = ~2.8s per job → queue processes ~20 jobs/minute. This is **sustainable at 10K users** but becomes a bottleneck at higher volumes.

**Solution at 100K+:** Increase `max_batch_size` to 2-3 with max concurency control, or add parallel consumer Workers.

---

## 6. Cost Projection by Growth Stage

### 6.1 Monthly Cost Breakdown (Excluding TTS)

| Component | 0 users | 100 | 1K | 10K | 100K | 1M |
|-----------|:-------:|:---:|:--:|:---:|:----:|:--:|
| **Workers** | $0 | $0 | $0 | $5 | $5 | $50 |
| **KV** | $0 | $0 | $0 | $5 | $5 | $15 |
| **D1** | $0 | $0 | $0 | $0 | ~$5 | ~$25 |
| **R2** | $0 | $0 | ~$0.40 | ~$5 | ~$25 | ~$200 |
| **Queues** | $0 | $0 | $0 | ~$2 | ~$10 | ~$50 |
| **DO** | $0 | $0 | $0 | ~$5 | ~$15 | ~$100 |
| **Turso** | $0 | $0 | $0 | $25 | $100 | $500 |
| **Cron** | $0 | $0 | $0 | $0 | $0 | $0 |
| **WAF** | $0 | $0 | $0 | $0 | $5 | $15 |
| **Infra Subtotal** | **$0** | **$0** | **~$1** | **~$47** | **~$170** | **~$955** |

### 6.2 TTS Cost (Vertex AI — Product Cost)

| TTS Engine | Model | Cost/1M chars | Est. chars/user/mo | 10K users/mo |
|:----------:|------|:-------------:|:------------------:|:------------:|
| VECTOR | gemini-2.5-flash-tts | $15 | 15K chars (2x free, rest paid) | ~$75 |
| PRIME | gemini-2.5-pro-tts | $60 | 15K chars (paid only) | ~$150 |
| PRIME_V2 | gemini-3.1-flash-tts | $25 | 5K chars (paid only) | ~$55 |
| **TTS Total** | | | | **~$280/mo** |

### 6.3 Total Cost Roadmap

| Users | Infra | TTS | Total | Est. Revenue (@5% paid, ₹1,500 avg) | Gross Margin |
|:-----:|:-----:|:---:|:-----:|:------------------------------------:|:------------:|
| 0 | $0 | $0 | **$0** | $0 | — |
| 100 | $0 | ~$3 | **~$3** | $45 | 93% |
| 1K | ~$1 | ~$30 | **~$31** | $450 | 93% |
| 10K | ~$47 | ~$280 | **~$347** | $9,000 | 96% |
| 100K | ~$170 | ~$2,800 | **~$3,128** | $90,000 | 97% |
| 1M | ~$955 | ~$28,000 | **~$31,280** | $900,000 | 97% |

---

## 7. Disaster Recovery Plan

### 7.1 Turso Database Failure

**Scenario:** Turso is unavailable (outage, connectivity loss)

**Impact:** Users cannot log in, generate TTS, view profiles, check wallet balances. **App is fully down.**

**Current protection:**
- Turso uses edge replicas with automatic failover
- Cloudflare Workers retry with exponential backoff via `retryHelper.ts`
- No local cache of user data (intentional — privacy/consistency)

**Recovery steps:**
1. **Check Turso status:** Visit `https://turso.io/status`
2. **If short outage (< 1 hour):** Wait — Workers retry automatically
3. **If extended outage:**
   - Enable maintenance mode via D1 `admin_feature_flags` (`maintenance_mode = true`)
   - SPA shell shows maintenance page (no DB needed)
   - If backup exists → restore from latest R2 backup (see §11)
4. **Restore from backup:**
   ```bash
   # Download latest backup from R2
   wrangler r2 object get vf-db-backups/turso/2026-06-25.json.gz -f restore.json.gz
   gunzip restore.json.gz
   # Use Turso restore command or manual SQL import
   turso db restore v-flow-ai --from-backup ./restore.json
   ```

**Preventive measures needed:**
- 🔴 **Deploy `turso-backup.mjs` as a cron Worker** (exists but not wired)
- 🔴 **Set up database backup schedule** (daily at minimum)

### 7.2 Cloudflare Pages Outage

**Scenario:** Cloudflare Pages build/deploy fails or edge is unavailable

**Impact:** App is completely unreachable

**Current protection:**
- Cloudflare has built-in redundancy across 330 edge locations
- `passThroughOnException()` ensures requests pass through even on error
- Pages Functions have automatic rollback in Cloudflare dashboard

**Recovery steps:**
1. Check Cloudflare status: `https://www.cloudflarestatus.com/`
2. If issue is a bad deploy → rollback in Cloudflare Dashboard:
   - Navigate to Cloudflare Dashboard → Pages → v-flow-ai → Deployments
   - Click "..." → Rollback to last known good deployment
3. If issue is global Cloudflare outage → wait (no alternative hosting)
4. To speed recovery: keep last known good build artifact locally

**Preventive measures:**
- 🟡 **Document rollback procedure in this document (§9)**
- 🟡 **Keep stable release builds locally** for quick re-deploy

### 7.3 Vertex AI TTS Outage

**Scenario:** Vertex AI is unavailable or rate-limited

**Impact:** TTS generation fails; billing/account pages still work

**Current protection:**
- Multi-region failover: `us-central1` → `europe-west1` → `asia-east1`
- Queue retries (2 attempts per job)
- DLQ captures failed jobs for manual reprocessing

**Recovery steps:**
1. Check GCP status: `https://status.cloud.google.com/`
2. If region-specific → failover is automatic (tracked by `trackVertexFailover`)
3. If global Vertex AI outage:
   - App degrades gracefully — TTS returns errors, account features still work
   - DLQ accumulates failed jobs → reprocess when service resumes
   - Consider adding a secondary TTS provider (e.g., ElevenLabs API) as emergency fallback
4. **Manually re-process DLQ:**
   ```bash
   # List DLQ messages via wrangler
   wrangler queues list vf-tts-jobs-dlq
   # Re-queue failed jobs
   wrangler queues message send vf-tts-jobs < message.json
   ```

**Preventive measures:**
- 🟢 **Monitor `trackVertexFailover` analytics** for failover frequency
- 🟢 **Set up alert when failover count exceeds threshold**

### 7.4 Razorpay Outage

**Scenario:** Razorpay API is unavailable

**Impact:** New subscriptions/payments fail; existing subscriptions continue

**Current protection:**
- Subscriptions are managed on both Razorpay and local DB
- Webhook retries with D1 deduplication
- Dunning system for failed recurring payments

**Recovery steps:**
1. Check Razorpay status: `https://status.razorpay.com/`
2. Set `maintenance_mode` feature flag to prevent failed payments
3. Existing subscriptions still work (cached in Turso)
4. Reconcile when Razorpay recovers via daily billing cron

---

## 8. Observability & Monitoring

### 8.1 Current Observability Stack

| Component | What It Tracks | Implementation |
|-----------|---------------|----------------|
| **Structured Logger** | All server events (info/warn/error) | `logger.ts` — JSON in prod, human-readable in dev |
| **Health Check** | Liveness probe | `/health` endpoint — 200 OK + version |
| **Analytics Engine** | TTS jobs, queue metrics, rate limits, Vertex failovers | `analytics.ts` — `ANALYTICS` binding |
| **Sentry** | Error tracking | ⚠️ **NOT CONFIGURED** — DSN commented out in wrangler.jsonc |

### 8.2 Critical Observability Gaps

| Gap | Severity | Impact | Fix |
|-----|----------|--------|-----|
| Sentry DSN not set | 🔴 P0 | Production errors are invisible — app is running blind | Set `SENTRY_DSN` secret |
| No alerting system | 🟡 P1 | Solo dev only discovers outages when users complain | Set up Cloudflare Notifications email alerts |
| No request-level errors | 🟡 P1 | 4xx/5xx rates not tracked | Add analytics tracking for HTTP status buckets |
| No DB query latency | 🟡 P1 | Can't identify slow queries before they impact users | Add timing instrumentation to key DB calls |
| No business metrics | 🟡 P1 | Signups, active users, MRR, churn not tracked | Add to Analytics Engine |
| No log aggregation | 🟡 P2 | Debugging requires scanning Cloudflare dashboard logs | Set up Logpush to R2 or external service |

### 8.3 Recommended Monitoring Setup

#### Immediate (Day 1):
1. **Set Sentry DSN:**
   ```bash
   wrangler pages secret put SENTRY_DSN --project-name v-flow-ai
   wrangler pages secret put VITE_SENTRY_DSN --project-name v-flow-ai
   ```
2. **Enable Cloudflare Notifications:**
   - Dashboard → Notifications → Email → Add
   - Alert on: Workers error rate > 5%, KV usage > 80%, R2 usage > 80%

#### Week 1:
3. **Add business metrics to Analytics Engine:**
   ```typescript
   analytics.trackSignup(userId, method: 'google' | 'email');
   analytics.trackBillingEvent(userId, eventType: 'subscription_created' | 'payment_failed');
   analytics.trackActiveUser(userId);  // daily ping
   ```

#### Week 2-4:
4. **Set up Logpush:**
   - Cloudflare Dashboard → Logs → Logpush → Create job
   - Push Workers logs to R2 bucket (`vf-log-archive`)
   - Retention: 30 days

5. **Add simple uptime check:**
   - Use a free service like UptimeRobot or BetterStack
   - Check `https://api.v-flow-ai.com/health` every 5 minutes
   - Email alert on failure

---

## 9. Solo-Dev Operational Runbook

### 9.1 Daily Operations

```bash
# 1. Check dashboard (morning)
open https://dash.cloudflare.com/  # Check Workers, R2, KV usage
open https://analytics.v-flow-ai.com/  # Check Analytics Engine dash
open https://sentry.io/  # Check error rate (once Sentry is configured)

# 2. Check Turso usage
turso db inspect v-flow-ai  # Storage, bandwidth, rows

# 3. Check Queue backlog
wrangler queues list vf-tts-jobs
wrangler queues list vf-tts-jobs-dlq
```

### 9.2 Weekly Operations

```bash
# 1. Verify backup ran
wrangler r2 objects list vf-db-backups --path backups/turso/

# 2. Review logs from past week
#   Cloudflare Dashboard → Workers → v-flow-ai → Logs
#   Filter by error level, review top errors

# 3. Check billing reconciliation
#   Manual: compare Razorpay dashboard revenue with Turso billing_operations

# 4. Update dependencies (if needed)
npm outdated
npm update
npm run typecheck && npm run test:ci
```

### 9.3 Deployment Procedure

#### Standard Deploy:
```bash
# 1. Pre-deploy checks
npm run typecheck
npm run lint
npm run test:ci

# 2. Build + Deploy (single command)
npm run pages:deploy

# 3. Post-deploy verification
curl https://api.v-flow-ai.com/health
curl -I https://v-flow-ai.com/  # Check 200 + headers
# Open browser → verify landing page + login + studio
```

#### Emergency Deploy (hotfix):
```bash
# 1. Make fix, verify locally
npm run typecheck

# 2. Direct deploy (skip full test suite)
cross-env NODE_OPTIONS=--max-old-space-size=8192 react-router build && \
  node scripts/generate-spa-shell.mjs && \
  wrangler pages deploy build/client --project-name v-flow-ai

# 3. Verify
curl https://api.v-flow-ai.com/health
```

#### Rollback Procedure:
```bash
# Option 1: Via Cloudflare Dashboard (fastest)
#   Cloudflare Dashboard → Pages → v-flow-ai → Deployments
#   Find last known good deployment → "..." → Rollback

# Option 2: Re-deploy previous build
# If you have the build artifact locally:
wrangler pages deploy build/client.rollback/ --project-name v-flow-ai
```

### 9.4 Incident Response

#### Severity Classification:
| Severity | Definition | Response Time |
|----------|-----------|:-------------:|
| 🔴 **P0** | App is down, money is broken, data is at risk | Immediate |
| 🟡 **P1** | Core feature broken, degraded UX | Within 24h |
| 🟢 **P2** | Minor bug, cosmetic issue, tech debt | Within 1 week |

#### P0 Incident Playbook:
```
1. DETECT: User report, Sentry alert, or monitoring check
2. TRIAGE: Determine scope (auth? TTS? billing? all?)
3. RESPOND:
   a. If deploy-related → Rollback (§9.3)
   b. If auth-related → Check better-auth config, Turso connectivity
   c. If TTS-related → Check Vertex AI status, Queue backlog
   d. If billing-related → Check Razorpay status, webhook logs
4. FIX: Deploy hotfix or rollback
5. VERIFY: Health check + smoke test
6. POST-MORTEM: Document in AGENTS.md or repo memory
```

### 9.5 Debugging Common Issues

| Symptom | Likely Cause | Check |
|---------|-------------|-------|
| TTS jobs stuck "queued" | Queue consumer not running | `wrangler queues list vf-tts-jobs` |
| TTS jobs going to DLQ | Vertex AI error or auth failure | DLQ messages, Vertex AI quota |
| Auth/login failing | Turso connectivity, better-auth config | Turso connection, BETTER_AUTH_SECRET |
| Billing webhook not processing | D1 dedup, webhook secret mismatch | D1 webhook_dedup table, RAZORPAY_WEBHOOK_SECRET |
| SPA routes returning 404 | Build issue, ASSETS binding | `npm run build`, wrangler config |
| High Worker error rate | Code error, upstream API, memory | Sentry, Worker logs, console.error output |
| CRON not running | Trigger not deployed | `wrangler cron list` (check v-flow-ai triggers) |
| Slow page loads | Unoptimized query, no cache | KV config cache hit rate, Turso query log |

---

## 10. Error Handling Strategy

### 10.1 Current Architecture

```mermaid
graph TD
    REQ[Incoming Request] --> PF[Pages Function]
    PF --> PTE[passThroughOnException]
    PTE --> TRY[Try block]
    TRY --> SR[SSR / SPA / API]
    SR -->|Error| CATCH[Catch block]
    CATCH -->|SSR| CF[Static fallback<br/>from ASSETS]
    CATCH -->|API| ERROR[ErrorResponse<br/>with status code]
    CATCH -->|SPA| PASS[Pass error to browser]
    
    PF --> SENTRY[Sentry.flush<br/>in waitUntil]
    SENTRY -->|Not configured| NOOP[No-op]
```

### 10.2 Error Boundary Coverage

| Layer | Coverage | Gaps |
|-------|----------|------|
| **Pages Function** (`[[path]].ts`) | `passThroughOnException()` — request always passes through | No catch-all error page for SSR failures |
| **SSR** (`entry.server.tsx`) | ErrorBoundary in React Router | Should show styled error page, not white screen |
| **API routes** | `try/catch` in each handler | Some routes may not catch all error types |
| **Queue consumer** | `try/catch` + retries (2) + DLQ | DLQ inspection requires manual tooling |
| **Durable Object** | `try/catch` in message handlers | Non-blocking — app works without DO |
| **Client-side** | React ErrorBoundary component | Not always present on every page |

### 10.3 Known Error Handling Issues

| Issue | Severity | Location | Fix |
|-------|----------|----------|-----|
| API error details leaked | 🟡 P1 | Various routes | Strip stack traces from production API error responses |
| `passThroughOnException` hides errors | 🟡 P1 | `[[path]].ts` | Add Sentry capture in global catch |
| 41 `console.log/warn` in production | 🟡 P1 | Multiple files | Replace with structured logger calls |
| `@ts-nocheck` on admin service (3700 lines) | 🟡 P1 | `admin/service.ts` | Split and type-fix |
| No global API error middleware | 🟡 P2 | All API routes | Create central `apiHandler()` wrapper |

---

## 11. Backup Strategy

### 11.1 Current State

| Backup Target | Method | Status | Frequency |
|--------------|--------|:------:|:---------:|
| **Turso DB** | `turso-backup.mjs` → R2 | ⚠️ **Script exists, NOT deployed** | Daily (should be) |
| **Turso DB (alt)** | `db-backup.mjs` → local JSON | ⚠️ Manual only | N/A |
| **Turso DB (native)** | `turso db dump` | ⚠️ Manual only | N/A |
| **R2 audio files** | Lifecycle rules | ⚠️ Manual via dashboard | 30-day auto-delete |
| **Wrangler secrets** | No backup | ❌ Not backed up anywhere | N/A |

### 11.2 Deploy Backup Cron Worker

The `turso-backup.mjs` script (already written) needs to be deployed as a Cloudflare cron Worker:

```jsonc
// wrangler.jsonc for backup Worker (CREATE NEW: vf-db-backup)
{
  "name": "vf-db-backup",
  "main": "scripts/turso-backup.mjs",
  "compatibility_date": "2026-06-13",
  "compatibility_flags": ["nodejs_compat"],
  "triggers": { "crons": ["0 4 * * *"] },
  "vars": {
    "BACKUP_R2_BUCKET": "vf-db-backups",
    "BACKUP_RETENTION_DAYS": "90"
  },
  "r2_buckets": [
    { "binding": "BACKUP_BUCKET", "bucket_name": "vf-db-backups" }
  ]
}
```

**Deploy steps:**
```bash
# 1. Create R2 bucket for backups
wrangler r2 bucket create vf-db-backups

# 2. Set Turso secrets on backup Worker
wrangler pages secret put TURSO_DB_URL --project-name vf-db-backup
wrangler pages secret put TURSO_AUTH_TOKEN --project-name vf-db-backup

# 3. Deploy
wrangler deploy scripts/turso-backup.mjs --name vf-db-backup
```

### 11.3 Restore Procedure

```bash
# 1. Find latest backup
wrangler r2 objects list vf-db-backups --path backups/turso/ | sort | tail -1

# 2. Download backup
wrangler r2 object get vf-db-backups/backups/turso/YYYY-MM-DD.json.gz -f restore.json.gz
gunzip restore.json.gz

# 3. Restore to Turso via SQLite import
# Option A: Turso CLI (if database supports replacement)
turso db shell v-flow-ai < restore.sql

# Option B: Manual via libsql client (write script)
# turso-db-restore.mjs reads JSON and INSERTs each table

# 4. Verify
turso db inspect v-flow-ai  # Check row counts
```

### 11.4 Secrets Backup

```bash
# Export all secrets as encrypted file
wrangler pages secret list --project-name v-flow-ai > secrets-backup-2026-06-25.txt
# OPTIONAL: Encrypt with GPG
# gpg --symmetric --cipher-algo AES256 secrets-backup-2026-06-25.txt
```

---

## 12. Gap Register (P0/P1/P2)

### 🔴 P0 — Critical (Must fix before launch)

| # | Gap | Impact | Fix | Est. Effort |
|---|-----|--------|-----|:-----------:|
| G1 | **Sentry DSN not configured** (commented out in wrangler.jsonc) | Production errors invisible — app is running blind | Set `SENTRY_DSN` and `VITE_SENTRY_DSN` secrets | 15 min |
| G2 | **No database backup deployed** (scripts exist but not wired to cron) | Complete data loss if Turso fails | Deploy `turso-backup.mjs` as a cron Worker | 1 hour |
| G3 | **D1 `database_id` is a placeholder** (`"vf-edge-data"` — not a real UUID) | D1 binding fails in production | Replace with real D1 database UUID | 30 min |
| G4 | **KV `preview_id` is a placeholder** (`"preview-kv"`) | Local dev has no KV access | Create and set real preview KV namespace | 15 min |
| G5 | **`RAZORPAY_PLAN_IDS` not deployed** | `createRazorpaySubscription()` throws at runtime | `wrangler pages secret put RAZORPAY_PLAN_IDS` | 5 min |
| G6 | **Refund handler adds instead of deducts tokens** (`+ packVf`) | Active financial loss: user gets money back AND tokens | `billingWebhook.ts:302-325` — change `+` to `–` | 15 min |
| G7 | **Account deletion uses wrong column names** (SQL `ownerUid` vs column `owner_uid`) | GDPR violation — DELETE silently deletes 0 rows | `account/service.ts:1620-1720` | 30 min |
| G8 | **PRIME_V2 missing from `CANONICAL_ENGINE_TOKENS`** | Engine misrouting for all PRIME_V2 queue jobs | `queue.ts:4` — add `'PRIME_V2'` to Set | 5 min |
| G9 | **Novel audio not watermarked** (`handleNovelImport()` skips watermark) | EU AI Act non-compliance for imported audio | `tts-consumer.ts:310-355` — apply watermark before R2 put | 1 hour |

### 🟡 P1 — High (Fix within 1-2 weeks)

| # | Gap | Impact | Fix | Est. Effort |
|---|-----|--------|-----|:-----------:|
| G10 | **`NODE_ENV: "development"`** in prod wrangler vars | Dev behavior in production (verbose logs, error details) | Change to `"production"` | 5 min |
| G11 | **`passThroughOnException()` hides SSR errors** | Failures silently return empty responses instead of error pages | Add Sentry capture + styled error fallback | 2 hours |
| G12 | **No alerting** | Solo dev won't know about outages until users complain | Cloudflare Notifications + uptime monitoring | 1 hour |
| G13 | **41 `console.log/warn` in production code** | Log noise obscures real errors | Replace with structured logger | 2 hours |
| G14 | **30+ `process.env` accesses instead of `getEnv()`** | Inconsistent env access pattern, harder to test | Migrate to `getEnv()` | 2 hours |
| G15 | **Dual webhook files** (`billingWebhook.ts` + `razorpayWebhook.ts`) | Processing confusion, potential double-charge risk | Consolidate → single `billingWebhook.ts` | 1 hour |
| G16 | **No API error middleware** (`apiHandler()` wrapper missing on some routes) | Inconsistent error responses, missing error tracking | Wrap all API routes in `apiHandler()` | 1 hour |
| G17 | **API error details leaked in production** | Stack traces sent to clients | Strip errors in production | 30 min |
| G18 | **`billing_dunning_events` table doesn't exist** (dunning writes to missing table) | Dunning silently fails | Create migration for dunning table | 1 hour |
| G19 | **Account profiles data duplicated** (`user_profiles` + `account_profiles` both active) | Sync bugs, stale data, confusion | Consolidate into single `user_profiles` table | 4 hours |
| G20 | **Starter ₹249 first-month offer is dead code** (exists in config, no UI entry point) | Lost revenue — introductory offer not reachable | Surface in UI or update `firstCycleInr: 249` | 1 hour |
| G21 | **KV config cache not implemented** (still in `ARCHITECTURE.md` as 🔧 planned) | $25/mo excess Turso spend | Implement config cache with 300s TTL | 2 hours |

### 🟢 P2 — Medium (Fix within 1 month)

| # | Gap | Impact | Fix | Est. Effort |
|---|-----|--------|-----|:-----------:|
| G22 | **No business metrics tracked** (signups, MRR, churn, DAU) | Can't measure growth or retention | Add to Analytics Engine | 2 hours |
| G23 | **No HTTP-level analytics** (4xx/5xx rates, latency) | Can't identify API degradation | Add to Analytics Engine | 1 hour |
| G24 | **Orphaned R2_BUCKET** (`vflow-payloads` — unused binding) | Unnecessary maintenance | Remove binding and bucket | 15 min |
| G25 | **Synthetic content registry not implemented** (required for law enforcement queries) | Legal exposure | Create DB table + admin query API | 4 hours |
| G26 | **AI disclosure banner missing from landing page** | EU AI Act Article 50(2) non-compliance | Add banner to landing component | 2 hours |
| G27 | **Enhanced watermark (ID3/C2PA metadata) not implemented** | EU AI Act Article 50(2) non-compliance | Add regulatory fields to WatermarkPayload | 3 hours |
| G28 | **Audio player "AI-Generated" badge missing** | EU AI Act Article 50(4) non-compliance | Add badge to all audio playback UIs | 1 hour |
| G29 | **27 dead service files, 12 dead components** | Confusion, wasted disk space, unused imports | Move to `_recycle/` | 1 hour |
| G30 | **No pre-deploy smoke test** | Bad deploy may go unnoticed | Add script that hits `/health` + basic routes after deploy | 1 hour |
| G31 | **No rollback procedure documented** | Extended downtime during bad deploy | Document in this runbook (§9.3) | ✅ Done here |
| G32 | **Wrangler secrets not backed up** | Loss of secrets = manual re-entry everywhere | Document backup process (§11.4) | ✅ Done here |

### 12.1 Gap Closure Priority Matrix

```mermaid
quadrantChart
    title Gap Closure Priority
    x-axis Low Effort --> High Effort
    y-axis Low Impact --> High Impact
    quadrant-1 "DO FIRST (High Impact, Low Effort)"
    quadrant-2 "PLAN (High Impact, High Effort)"
    quadrant-3 "ICEBOX (Low Impact, Low Effort)"
    quadrant-4 "DEEP DIVE (Low Impact, High Effort)"
    G1-Sentry: [0.15, 0.95]
    G2-DB-Backup: [0.35, 0.90]
    G3-D1-ID: [0.10, 0.85]
    G4-KV-ID: [0.10, 0.80]
    G5-Razorpay-Plans: [0.05, 0.95]
    G6-Refund-Bug: [0.10, 1.0]
    G7-Deletion-Bug: [0.20, 0.95]
    G8-PRIME_V2-Bug: [0.05, 0.90]
    G9-Watermark-Gap: [0.30, 0.85]
    G10-NODE_ENV: [0.05, 0.60]
    G11-Error-Boundary: [0.40, 0.75]
    G12-No-Alerting: [0.30, 0.80]
    G13-Console-Logs: [0.35, 0.50]
    G14-getEnv: [0.40, 0.45]
    G15-Webhook-Dedup: [0.30, 0.70]
    G16-API-Middleware: [0.30, 0.65]
    G17-Error-Leak: [0.15, 0.70]
    G18-Dunning-Table: [0.30, 0.60]
    G19-Account-Dup: [0.60, 0.65]
    G20-Starter-Offer: [0.25, 0.55]
    G21-KV-Cache: [0.40, 0.75]
```

---

## Appendix A: Key Architecture Decisions

| Decision | Rationale | Date |
|----------|-----------|:----:|
| **Single Cloudflare Pages project** vs 3 separate Workers | Simpler deployment, shared runtime, unified CORS, no cross-project coordination | Initial |
| **Hybrid SSR/SPA** | SEO for public pages + zero edge CPU for authenticated app | Initial |
| **Turso/libSQL** as primary DB | SQLite compatibility, edge replication, better-auth support | Initial |
| **Cloudflare Queues for TTS** | Async processing avoids 30s Worker CPU limit; retries + DLQ for reliability | Initial |
| **Multi-region Vertex AI** | Automatic failover across 3 GCP regions for TTS high availability | Initial |
| **R2 for audio (no CDN cache)** | 1-2% repeat play rate makes CDN cache ineffective; R2 has no egress fees | 2026-06 |
| **KV config cache** | Saves ~30% Turso reads by caching plans/engines/voices with 300s TTL | 2026-06 (planned) |
| **D1 for edge, not Turso** | D1 free tier handles high-frequency writes (rate limits, abuse scores) without impacting Turso | Initial |
| **3 TTS engines only** (VECTOR, PRIME, PRIME_V2) | Matches plan tiers; ECONOMY removed as dead code | 2026-06 |

## Appendix B: File Reference Map

| Path | Purpose |
|------|---------|
| `frontend/functions/[[path]].ts` | Pages Function entry point — routing, CORS, security headers, env init |
| `frontend/app/entry.server.tsx` | React Router SSR render — nonce, CSP, streaming |
| `frontend/app/entry.client.tsx` | Browser entry — hydration |
| `frontend/app/routes.ts` | Route definitions (SSR + SPA + API) |
| `frontend/src/shared/schema.ts` | Canonical Drizzle schema |
| `frontend/src/shared/plans.ts` | Subscription plan configuration (single source of truth) |
| `frontend/src/shared/engines.ts` | TTS engine type definitions |
| `frontend/src/shared/types.ts` | Shared TypeScript interfaces |
| `frontend/src/server/d1/client.ts` | D1 edge database client (webhook dedup, rate limits, feature flags) |
| `frontend/src/server/observability/logger.ts` | Structured logger (JSON in prod) |
| `frontend/src/server/observability/health.ts` | Health check endpoint |
| `frontend/src/server/observability/analytics.ts` | Analytics Engine client |
| `frontend/src/server/workers/tts-consumer.ts` | TTS queue consumer |
| `frontend/src/server/do/TtsProgressDo.ts` | Durable Object for real-time TTS progress |
| `frontend/src/server/email/service.ts` | Email service (Gmail API) |
| `frontend/src/server/account/service.ts` | Account management service |
| `frontend/src/server/billing/billingWebhook.ts` | Razorpay webhook handler |
| `frontend/wrangler.jsonc` | Cloudflare Pages configuration |
| `scripts/turso-backup.mjs` | Turso → R2 backup script (not yet deployed) |
| `scripts/db-backup.mjs` | Turso → local JSON backup script (manual) |

---

*This document is the comprehensive architecture reference for V-Flow AI. For day-to-day development, see `CONTRIBUTING.md`. For agentic coding configuration, see `AGENTS.md`.*
