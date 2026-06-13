# Technical Specification: V-Flow AI Full Re-Architecture

**Date:** 2026-06-11  
**Status:** Draft  
**Author:** fullstack-architect skill (7 agents)  
**Session:** master-20260611-full  

---

## Overview

This document defines the complete re-architecture of V-Flow AI from the current monolith to a modular, domain-based architecture optimized for Cloudflare Pages (max) + domain Workers (min), Turso native database, better-auth (no Firebase), and Vertex AI REST-only TTS.

### Key Design Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Primary compute | Cloudflare Pages Functions | Max CF platform usage, cost-free tier, SSR/SPA hybrid |
| Domain Workers | Novel, TTS, Billing (3) | Specialized dependencies, independent scaling, queue-backed TTS |
| Background Workers | Queue Consumer, Cron Cleanup (2) | Async TTS processing, 7-day audio TTL enforcement |
| Database | Turso (libsql) | Native SQLite, embedded replicas for reads, free tier |
| Auth | better-auth | No Firebase dependency, Drizzle adapter, Google OAuth built-in |
| Rate Limiting | Cloudflare native | No software/db rate limiting, free tier compatible |
| AI/ML | Vertex AI REST | No gRPC SDKs, REST-only per requirement |
| Storage | CF R2 (3 buckets) | Auto TTL for audio via lifecycle policies |
| TTS Audio | 7-day expiry | R2 lifecycle + DB flag + cron cleanup |
| GCP Regions | 3 projects round-robin | Auto-region TTS with RPM tracking per project |

### Architecture Principle: Cloudflare Pages Max, Workers Min

```
Pages SSR + SPA + Functions = Primary compute layer (3 deploy units)
Domain Workers = Specialized compute (3 deploy units)
Background Workers = Async processing (2 deploy units)
Total: 8 deployable units (was 7 Workers + Pages)
```

### Deployment Units

| Unit | Type | Routes | Purpose |
|------|------|--------|---------|
| `landing` | Pages SSR Function | `/*` (landing routes) | SSR landing with SEO |
| `app` | Pages SPA + Functions | `/app/*`, `/api/auth/*` | SPA app shell + auth |
| `novel` | Dedicated Worker | `/api/novels/*` | Novel/chapter CRUD |
| `tts` | Dedicated Worker | `/api/tts/*`, `/api/voice-clones/*` | TTS + voice clones |
| `billing` | Dedicated Worker | `/api/billing/*` | Subscriptions + Stripe |
| `tts-consumer` | Queue Consumer | `queue: vf-tts-jobs` | Async TTS processing |
| `cron-cleanup` | Cron Trigger | `cron: 0 */6 * * *` | Audio TTL enforcement |

---

## 1. Data Model

### Tables (21 total)

| Table | Type | Source |
|-------|------|--------|
| `user` | Existing | better-auth schema |
| `session` | Existing | better-auth schema |
| `account` | Existing | better-auth schema |
| `verification` | Existing | better-auth schema |
| `user_profile` | **Modified** | Merged from user_profiles + account_profiles |
| `wallet` | **New** | Extracted from user_profiles |
| `transaction` | **New** | Wallet transaction history |
| `subscription` | **Modified** | Typed plan fields, removed JSON |
| `novel` | **Modified** | Typed metadata columns |
| `chapter` | **Modified** | Typed content stats |
| `tts_job` | **Modified** | GCP routing, queue tracking |
| `tts_audio` | **Modified** | Expiration tracking for 7-day TTL |
| `voice_clone` | **Modified** | Typed voice metadata |
| `voice_sample` | Existing | Unchanged |
| `billing_invoice` | **New** | Structured invoice storage |
| `category` | Existing | Unchanged |
| `api_key` | **New** | Developer API keys |
| `rate_limit_log` | **New** | Rate limit audit trail |
| `analytics_event` | **New** | Usage analytics |
| `gcp_project_usage` | **New** | 3 GCP project RPM tracking |

### Key Schema Improvements

1. **All jsonTable anti-patterns replaced** with typed columns and FK constraints
2. **account_profiles merged** into user_profile — single profile table
3. **Wallet extracted** from user_profiles into separate wallet + transactions
4. **7-day TTL enforced** via `tts_audio.expiresAt` + R2 lifecycle policy
5. **GCP routing** tracked via `gcp_project_usage` table + KV cache
6. **Soft delete** with `deletedAt` on all user-owned entities
7. **Billing records** preserved 3 years for compliance

### ERD

```mermaid
erDiagram
    User ||--o| UserProfile : "has"
    User ||--o| Wallet : "has"
    User ||--o{ Session : "has"
    User ||--o{ Account : "has"
    User ||--o{ Subscription : "has"
    User ||--o{ Novel : "writes"
    User ||--o{ TTSJob : "submits"
    User ||--o{ TTSAudio : "owns"
    User ||--o{ VoiceClone : "creates"
    User ||--o{ ApiKey : "manages"
    User ||--o{ BillingInvoice : "receives"
    Wallet ||--o{ Transaction : "records"
    Subscription ||--o{ BillingInvoice : "generates"
    Novel ||--o{ Chapter : "contains"
    Novel ||--o{ TTSJob : "references"
    Novel }|--|| Category : "belongs_to"
    VoiceClone ||--o{ VoiceSample : "has"
    VoiceClone ||--o{ TTSJob : "uses"
    Chapter ||--o{ TTSJob : "references"
    TTSJob ||--o| TTSAudio : "produces"
```

---

## 2. API Reference

### Endpoint Summary (39 endpoints across 8 groups)

| Group | Endpoints | Handler | Rate Limit |
|-------|-----------|---------|------------|
| Auth | 8 | Pages Function | standard/strict |
| Novels | 7 | Novel Worker | standard |
| Chapters | 4 | Novel Worker | standard |
| TTS | 6 | TTS Worker | **tts: 15 RPM** |
| Voice Clones | 7 | TTS Worker | **voiceClone: 15 RPM** |
| Billing | 6 | Billing Worker | standard |
| Admin | 6 | Admin Worker | admin: 300 RPM |
| Categories | 2 | Novel Worker | standard |
| Health | 1 | Pages Function | none |

### Rate Limit Configuration

```jsonc
// wrangler.jsonc rate limiting
{
  "rate_limits": {
    "TTS_LIMITER": {
      "rpm": 15,
      "period": 60,
      "burst": 3,
      "action": "block",
      "response": { "status": 429, "body": "Rate limit exceeded. Retry in 60 seconds." }
    },
    "VOICE_CLONE_LIMITER": {
      "rpm": 15,
      "period": 60,
      "burst": 1,
      "action": "block"
    },
    "STANDARD_LIMITER": {
      "rpm": 60,
      "period": 60,
      "burst": 10,
      "action": "block"
    },
    "STRICT_LIMITER": {
      "rpm": 10,
      "period": 60,
      "burst": 2,
      "action": "block"
    },
    "ADMIN_LIMITER": {
      "rpm": 300,
      "period": 60,
      "burst": 50,
      "action": "block"
    }
  }
}
```

### Full API spec at: `.design/audit-architecture/artifacts/api-spec.md`
### Shared Zod schemas at: `.design/audit-architecture/artifacts/zod-schemas.ts`

---

## 3. Frontend Architecture

### Routing Strategy: Hybrid SSR + SPA

| Scope | Routes | Render | SEO |
|-------|--------|--------|-----|
| Landing | `/`, `/about`, `/pricing`, `/blog/*`, `/docs/*`, `/contact`, `/legal/*` | SSR | Full SEO, JSON-LD, sitemap |
| Auth | `/auth/sign-in`, `/auth/sign-up`, `/auth/callback/google`, `/auth/forgot-password`, `/auth/reset-password` | SSR | Minimal |
| App | `/app/*` (dashboard, novels, TTS, voice clones, billing, settings) | SPA | None (auth wall) |
| Admin | `/admin/*` (dashboard, users, analytics, system) | SPA | None (auth wall) |

### Zustand Stores (8 total)

| Store | Persist | Scope |
|-------|---------|-------|
| `useAuthStore` | ✅ | User, session, auth actions |
| `useNovelStore` | ❌ | Novels, CRUD, cursor pagination |
| `useChapterStore` | ❌ | Chapters, auto-save state |
| `useTTSStore` | ❌ | Jobs, audio files |
| `useVoiceCloneStore` | ❌ | Clones, samples |
| `useBillingStore` | ❌ | Subscription, wallet, invoices |
| `useUIStore` | ❌ | Sidebar, theme, toasts, modals |
| `useAdminStore` | ❌ | Users, analytics (admin role) |

### Component Architecture

```
Root Layout
├── Landing (SSR): HeroSection, FeatureGrid, PricingCards, BlogCard, etc.
├── Auth (SSR): SignInForm, SignUpForm, GoogleCallback
├── App Layout (SPA)
│   ├── Sidebar (navigation)
│   └── Content
│       ├── NovelEditor (rich text + auto-save)
│       ├── ChapterEditor (content + auto-save indicator)
│       ├── TTSGenerateForm + TTSCard + AudioPlayer
│       ├── VoiceCloneForm + VoiceCloneCard + SampleUploader
│       └── BillingPage + SubscriptionCard + UsageMeter
└── Admin Layout (SPA)
    ├── Sidebar
    └── UserManagement, AnalyticsDashboard, SystemHealth
```

---

## 4. Deployment Configuration

### Environment Separation

| Aspect | Local | Staging | Production |
|--------|-------|---------|------------|
| Turso | `turso dev --db-file ./data/dev.db` | `turso db create vflowai-staging` | `turso db create vflowai-prod` |
| R2 | Miniflare | `vf-audio-staging` | `vf-audio-storage` |
| KV | Miniflare | Staging namespaces | Production namespaces |
| Queue | Miniflare | `vf-tts-jobs-staging` | `vf-tts-jobs` |
| Config | `.dev.vars` | `wrangler --env staging` | `wrangler` (default) |
| Domain | `localhost:3100` | `staging.vflowai.com` | `vflowai.com` |

### Critical Secrets (must use `wrangler secret put`)

```
BETTER_AUTH_SECRET, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET,
RESEND_API_KEY, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET,
GCP_PROJECT_1_KEY, GCP_PROJECT_2_KEY, GCP_PROJECT_3_KEY,
TURSO_DATABASE_URL, TURSO_AUTH_TOKEN
```

---

## 5. Architecture Diagrams

### System Architecture

```mermaid
graph LR
    subgraph "Client"
        Browser["Browser"]
        Crawler["Crawler"]
    end
    subgraph "Cloudflare"
        CF_RL["Rate Limiting"]
        CF_Cache["CDN"]
        Pages_SSR["Landing SSR"]
        Pages_SPA["App SPA"]
        W_Novel["Novel Worker"]
        W_TTS["TTS Worker"]
        W_Billing["Billing Worker"]
        Queue["TTS Queue"]
        Cron["Cron Cleanup"]
    end
    subgraph "Data"
        Turso["Turso DB"]
        KV["KV Cache"]
        R2["R2 Storage"]
    end
    subgraph "External"
        Vertex["Vertex AI REST"]
        GCP1["GCP P1"], GCP2["GCP P2"], GCP3["GCP P3"]
        Stripe, Google, Resend
    end
    Browser --> CF_RL --> CF_Cache
    CF_Cache --> Pages_SSR & Pages_SPA & W_Novel & W_TTS & W_Billing
    W_TTS --> Queue --> Consumer --> Vertex --> GCP1 & GCP2 & GCP3
    Pages_SSR & W_Novel & W_TTS & W_Billing --> Turso & KV & R2
    Cron --> Turso & R2
    W_Billing --> Stripe
    Pages_SSR --> Resend
    Pages_SPA --> Google
```

### TTS Generation Flow

```mermaid
sequenceDiagram
    actor User
    participant SPA as React SPA
    participant CF as Cloudflare
    participant TTS as TTS Worker
    participant Q as Queue
    participant C as Consumer
    participant GCP as Vertex AI
    participant R2
    participant DB as Turso

    User->>SPA: Generate TTS
    SPA->>CF: POST /api/tts/generate
    CF->>CF: Rate limit check (15 RPM)
    alt Over limit
        CF-->>SPA: 429 Retry-After: 60
    else OK
        CF->>TTS: Validate + INSERT job
        TTS->>Q: Enqueue job
        TTS-->>SPA: 202 { jobId, status: "queued" }
        Q->>C: Deliver job
        C->>C: Select GCP region (KV round-robin)
        C->>GCP: POST Vertex AI REST
        GCP-->>C: Audio binary
        C->>R2: PUT audio (7-day TTL key)
        C->>DB: UPDATE job completed
        C->>DB: INSERT audio with expiresAt
        SPA->>CF: Poll GET /api/tts/jobs/:id
        CF-->>SPA: { status: "completed" }
        SPA-->>User: Audio ready
    end
```

---

## 6. Implementation Roadmap

### Phase 1 — Foundation & Cleanup (Weeks 1-4)
**Objective:** Clean up dependencies, refactor database, establish environment separation

| Task | Effort | Week |
|------|--------|------|
| Remove Firebase SDK, consolidate better-auth | M (4h) | Week 1 |
| Replace Vertex AI gRPC with REST API | L (1d) | Week 1-2 |
| Replace all jsonTable with typed columns | XL (2d) | Week 2-3 |
| Extract wallet from user_profiles | M (4h) | Week 3 |
| Create GCP project usage tracking + RPM table | M (4h) | Week 2 |
| Dead code cleanup | L (1d) | Week 1-2 |
| Environment separation (staging/prod/local) | L (1d) | Week 3 |
| Native rate limiting config | S (2h) | Week 3 |
| Remove D1 dependencies | S (2h) | Week 1 |

### Phase 2 — Core Architecture Split (Weeks 4-8)
**Objective:** Split monolith Workers into domain modules, create new Workers, SSR+SPA routing

| Task | Effort | Week |
|------|--------|------|
| Dedicated Novel Worker | XL (2d) | Week 4-5 |
| Dedicated TTS Worker + Queue Consumer | XL (2d) | Week 4-6 |
| Dedicated Billing Worker | L (1d) | Week 5-6 |
| Pages reconfiguration (SSR + SPA + Workers) | L (1d) | Week 6 |
| SSR landing page with full SEO | L (1d) | Week 6-7 |
| SPA app shell with lazy loading | M (4h) | Week 6 |
| Auto-region TTS routing | M (4h) | Week 7 |
| 7-day audio TTL + cron cleanup | M (4h) | Week 7 |
| Zustand stores (all 8) | M (4h) | Week 5-6 |
| Remove AppScreen routing | L (1d) | Week 6-7 |

### Phase 3 — Polish, Security & Scale (Weeks 8-12)
**Objective:** Security hardening, testing, performance, production readiness

| Task | Effort | Week |
|------|--------|------|
| OWASP security audit + hardening | XL (2d) | Week 8-9 |
| Error handling + error boundaries | L (1d) | Week 8 |
| Loading states + skeletons | M (4h) | Week 9 |
| Unit tests (80%+ coverage) | XL (3d) | Week 9-10 |
| Playwright E2E tests | L (2d) | Week 10-11 |
| Performance optimization | L (1d) | Week 9 |
| Cost optimization analysis | M (4h) | Week 8 |
| Accessibility (Lighthouse 95+) | L (1d) | Week 10 |
| Observability setup | M (4h) | Week 10 |
| Production readiness review | M (4h) | Week 11-12 |

### Gantt Overview

```
Week:    1  2  3  4  5  6  7  8  9  10 11 12
Phase 1: [===== FOUNDATION =====]
  Firebase removal      [==]
  Vertex REST           [====]
  jsonTable refactor       [======]
  Wallet extract            [==]
  GCP routing              [==]
  Dead code cleanup     [====]
  Env separation            [==]
  Rate limiting             [==]
  Remove D1            [==]

Phase 2:                    [===== CORE SPLIT =====]
  Novel Worker                 [======]
  TTS Worker                   [========]
  Billing Worker               [======]
  Pages reconfig                  [==]
  SSR landing                      [====]
  SPA shell                        [==]
  Auto-region TTS                     [==]
  7-day TTL                          [==]
  Zustand stores                  [====]
  AppScreen removal                [====]

Phase 3:                                       [===== POLISH =====]
  Security audit                             [======]
  Error handling                             [==]
  Loading states                              [==]
  Unit tests                                  [=======]
  E2E tests                                          [======]
  Performance                                    [==]
  Cost analysis                               [==]
  Accessibility                                    [==]
  Observability                                   [==]
  Prod readiness                                          [====]
```

---

## 7. Open Questions

1. **Firebase removal scope:** Does the current codebase use Firebase for anything beyond auth (e.g., Firestore, Analytics, Cloud Messaging)? Confirm no Firebase-dependent features remain.

2. **Watermark branding:** Is the watermark branding audio intended to be:
   - Per-user brand audio appended to all TTS output?
   - Per-novel intro/outro audio?
   - A separate watermark file applied during playback in app?

3. **Admin panel tech stack:** Should the admin panel be a separate SPA deployment (`/admin` subdomain) or part of the main Pages SPA under `/app/admin`? We designed it as route-based under the main app, but a separate deployment may be preferable for security isolation.

4. **CDN strategy for audio:** Should TTS audio be served through Cloudflare Cache or directly from R2 with presigned URLs? Presigned URLs provide access control, caching improves delivery speed. Hybrid approach: cache for public/whitelisted, presigned for private.

5. **R2 lifecycle policy:** Does the 7-day TTL apply to all audio files, or only those in the `vf-audio-storage` bucket? Should we add a lifecycle rule to auto-delete objects with a specific prefix/tag after 7 days?

6. **Rate limiting escalation:** What happens when a user consistently hits the 15 RPM limit? Consider: graduated cooldown (1min → 5min → 1hr), or automatic plan upgrade suggestion.

7. **GDPR/CCPA:** Is there a data export mechanism requirement? The deletion policy covers this partially, but export is not yet spec'd.

8. **Multilingual:** The spec assumes 2-letter language codes (`en`, `hi`). Is Hindi + English sufficient, or are other languages planned?

---

## Appendices

- **Full API Specification:** `.design/audit-architecture/artifacts/api-spec.md`
- **Shared Zod Schemas:** `.design/audit-architecture/artifacts/zod-schemas.ts`
- **Architecture Diagrams:** `.design/audit-architecture/artifacts/diagrams.md`
- **Agent Reports:** `.design/audit-architecture/reports/`
- **Requirements JSON:** `.design/audit-architecture/requirements.json`
