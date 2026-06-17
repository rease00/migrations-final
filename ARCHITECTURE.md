# V-Flow AI — Architecture

> **Last updated:** 2026-06-15  
> **Status:** Post-consolidation — single Cloudflare Pages project

---

## 1. Overview

V-Flow AI is an AI voice generation platform deployed as a **single Cloudflare Pages project**. All traffic — landing pages, the authenticated studio application, and API endpoints — flows through one Pages Functions entry point (`functions/[[path]].ts`).

The architecture is a **hybrid SSR/SPA** model:

| Rendering mode | Routes | Purpose |
|---|---|---|
| **SSR** (edge-rendered) | `/`, `/landing`, `/billing`, `/legal`, `/app/login`, `/robots.txt`, `/sitemap.xml` | SEO-optimized public pages |
| **SPA** (static shell) | `/app/*` (studio, billing, voices, settings, admin, runs, reader, etc.) | Zero Worker CPU cost for authenticated pages |
| **API** (Pages Functions) | `/api/v2/*`, `/api/auth/*` | Server logic via Cloudflare Workers |

### Request Flow

```mermaid
graph TD
    User([User/Browser]) --> CF[Cloudflare Edge]

    CF --> OPTIONS{CORS preflight?}
    OPTIONS -->|Yes| CORS[204 No Content + CORS headers]
    OPTIONS -->|No| ROUTER{Path prefix?}

    ROUTER -->|/api/*| API[Pages Function handler]
    ROUTER -->|/app/*| SPA{Is /app/login?}
    SPA -->|Yes| SSR[React Router SSR<br/>entry.server.tsx]
    SPA -->|No| STATIC[Serve static index.html<br/>from ASSETS binding]

    ROUTER -->|else| SSR

    SSR --> WORKER[functions/[[path]].ts<br/>createRequestHandler]
    WORKER --> RES[Response + Security Headers]

    STATIC --> RES

    API --> RES
    RES --> User
```

> `/app/login` is an SSR exception because it's a **public** page that needs SEO and server-rendered content. All other `/app/*` routes serve the static SPA shell, which bootstraps React Router client-side.

### SSR vs SPA Decision (source: `functions/[[path]].ts`)

```typescript
const SPA_EXCEPTIONS = new Set(["/app/login"]);

function isSpaRoute(pathname: string): boolean {
  if (SPA_EXCEPTIONS.has(pathname) || pathname.startsWith("/app/login/"))
    return false;
  return pathname === "/app" || pathname.startsWith("/app/");
}
```

---

## 2. Cloudflare Pages Routing

### Domains Mapping

| Domain | Project | Purpose |
|---|---|---|
| `v-flow-ai.com` | v-flow-ai (production) | Production frontend + API |
| `*.pages.dev` | v-flow-ai (workers_dev) | Dev/preview deployments |
| `staging.v-flow-ai.com` | v-flow-ai-staging (staging) | Staging environment |
| `api.v-flow-ai.com/*` | v-flow-ai (production route) | API subdomain route |

### Route Table (from `wrangler.jsonc`)

```
api.v-flow-ai.com/*       → Production Worker (routes array)
*.pages.dev/*             → Dev Worker (workers_dev: true)
```

### Environment Overrides

| Env | Worker name | KV namespace | Route |
|---|---|---|---|
| `default` (dev) | `v-flow-ai` | `8d2f7a0a6d1c47ea8cb9a7d2e0862057` | — (workers_dev) |
| `staging` | `v-flow-ai-staging` | `STAGING_KV_NAMESPACE_ID` | `staging.v-flow-ai.com` |
| `production` | `v-flow-ai` | `8d2f7a0a6d1c47ea8cb9a7d2e0862057` | `api.v-flow-ai.com` |

---

## 3. R2 Bucket Structure

### Buckets

| Bucket binding | Bucket name | Purpose |
|---|---|---|
| `AUDIO_BUCKET` | `vf-audio-storage` | Generated TTS audio files, chapter audio |
| `BILLING_RECEIPTS` | `vf-billing-receipts` | Billing invoice PDFs and receipts |
| `VF_WATERMARKS` | `vf-watermarks` | Watermark assets for audio files |
| `VF_ARTIFACTS` | `vf-artifacts` | Build artifacts, voice clone samples |

### Key Prefixes (convention)

```
audio/{userId}/{generationId}.mp3
receipts/{userId}/{invoiceId}.pdf
watermarks/{name}.wav
artifacts/voice-clone/{userId}/{sessionId}/
```

### Lifecycle Rules

- **Audio bucket**: A daily cron (`0 4 * * *`) runs cleanup for expired objects (older than 30 days, unassociated with active projects).
- **Artifacts bucket**: Voice clone artifacts are cleaned up 7 days after the clone session expires.

---

## 4. Queue Architecture (TTS Job Processing)

```mermaid
graph LR
    API[API Route<br/>api.v2.tts.ts] -->|send()| QUEUE[vf-tts-jobs]
    QUEUE -->|Consumer (batch=1)| TTS[tts-consumer.ts Worker]
    TTS --> VERTEX[Vertex AI<br/>Gemini TTS]
    TTS --> R2[R2 Audio Bucket]
    TTS --> DB[Turso DB<br/>update status]
    TTS -->|Max 2 retries| DLQ[vf-tts-jobs-dlq]
```

| Queue | Binding | Max batch | Max retries | DLQ |
|---|---|---|---|---|
| `vf-tts-jobs` | `JOB_QUEUE` | 1 | 2 | `vf-tts-jobs-dlq` |

### Consumer: `src/server/workers/tts-consumer.ts`

- Processes one TTS job at a time
- Calls Vertex AI Gemini TTS API
- Stores output in R2 `AUDIO_BUCKET`
- Updates job status in Turso DB
- On failure: retries up to 2 times, then sends to DLQ

---

## 5. Auth Flow

```mermaid
sequenceDiagram
    participant U as Browser
    participant W as Cloudflare Worker
    participant BA as better-auth
    participant DB as Turso (libSQL)
    participant G as Google OAuth

    U->>W: GET /app/login
    W->>U: SSR login page

    U->>W: POST /api/auth/signin/google
    W->>BA: better-auth handler
    BA->>G: Redirect to Google OAuth
    G->>BA: OAuth callback
    BA->>DB: Create/update user + session
    BA->>W: Set session cookie
    W->>U: Redirect to /app/studio

    Note over W,DB: Auth is managed entirely by better-auth<br/>with Drizzle adapter (Turso/libSQL)
```

- **Library**: better-auth with Drizzle adapter
- **Database**: Turso/libSQL (shared with app data)
- **OAuth providers**: Google (via `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`)
- **Session storage**: better-auth cookies (`better-auth.session_token`)
- **User profiles**: Drizzle `user_profiles` table, synced with better-auth `user` table at runtime

> Security: Auth endpoints are rate-limited by `AUTH_LIMITER` (5 req/min per user).

---

## 6. API Route Structure

All API routes are defined in `frontend/app/routes/` and handled as Pages Functions:

| Route | File | Purpose |
|---|---|---|
| `api/auth/*` | `routes/api.auth.ts` | Authentication (better-auth integration) |
| `api/v2/account/*` | `routes/api.v2.account.ts` | Account management, profile, wallet |
| `api/v2/billing/*` | `routes/api.v2.billing.ts` | Stripe billing, subscriptions, invoices |
| `api/v2/tts/*` | `routes/api.v2.tts.ts` | TTS generation (queued via Cloudflare Queues) |
| `api/v2/ai/*` | `routes/api.v2.ai.ts` | AI-powered features (text, translation) |
| `api/v2/ops/*` | `routes/api.v2.ops.ts` | Operations and maintenance endpoints |
| `api/v2/admin/*` | `routes/api.v2.admin.ts` | Admin dashboard and management |
| `api/v2/voice-clone/*` | `routes/api.v2.voiceClone.ts` | Voice cloning pipeline |

### CORS & Security Headers

Every response passes through `addSecurityHeaders()` in `functions/[[path]].ts`, which adds:

- **Content-Security-Policy** (nonce-based for SSR HTML; locked down for API)
- **X-Content-Type-Options**: `nosniff`
- **X-Frame-Options**: `DENY`
- **Strict-Transport-Security**: 1 year, includeSubDomains, preload
- **Referrer-Policy**: `strict-origin-when-cross-origin`
- **Permissions-Policy**: Restricted (no camera, geolocation, microphone, etc.)

CORS preflight (`OPTIONS`) requests short-circuit **before** auth or DB — zero CPU cost.

---

## 7. Rate Limiting

Configured via Cloudflare WAF edge rate limiting bindings in `wrangler.jsonc`:

| Limiter | Limit | Period | Applies to |
|---|---|---|---|
| `TTS_LIMITER` | 15 | 60s | TTS generation |
| `VOICE_CLONE_LIMITER` | 15 | 60s | Voice cloning |
| `API_LIMITER` | 60 | 60s | General API endpoints |
| `ADMIN_LIMITER` | 30 | 60s | Admin endpoints |
| `AUTH_LIMITER` | 5 | 60s | Login, signup, password reset |
| `PUBLIC_LIMITER` | 30 | 60s | Unauthenticated endpoints |

---

## 8. Database Architecture

| Technology | Usage |
|---|---|
| **Turso/libSQL** | Primary database (SQLite-compatible, edge-distributed) |
| **Drizzle ORM** | Schema definition, migrations, type-safe queries |
| **better-auth** | Auth (uses Drizzle adapter) |

### Schema Organization

```
shared/schema.ts          → Canonical Drizzle schema (users, wallets, etc.)
frontend/src/server/db/   → Runtime DB helpers (retryHelper.ts), re-exports schema
shared/types.ts           → Shared TypeScript interfaces
shared/plans.ts           → Subscription plan configuration
```

### Migrations

```
frontend/drizzle/migrations/
├── 0000_*.sql            → Initial schema
├── 0001_*.sql            → Feature additions
├── 0002_*.sql            → better-auth tables
├── 0003_*.sql            → FK cascade fixes
├── 0004_*.sql            → Voice clone typed columns
├── 0005_*.sql            → Monetary integer cents
└── meta/                 → Drizzle Kit journal + snapshots
```

---

## 9. Key Design Decisions

| Decision | Rationale |
|---|---|
| **Single Pages project** (vs 3 separate) | Simpler deployment, shared Worker runtime, unified routing, no cross-project CORS |
| **Hybrid SSR/SPA** | SEO for public pages + zero edge CPU cost for authenticated app |
| **Cloudflare Queues for TTS** | Async processing avoids 30s Worker CPU limit; retry + DLQ for reliability |
| **Turso/libSQL** | SQLite compatibility + edge replication for low-latency global reads |
| **Vertex AI multi-region** | Three GCP projects (Americas, Europe, Asia) with automatic failover for TTS |
| **R2 for audio storage** | No egress fees; signed URLs for secure delivery without proxying through Worker |
| **better-auth** | Drop-in auth with Drizzle adapter; supports OAuth, email/password, session management out of the box |
| **Rate limiting at edge** | Prevents abusive traffic before it reaches the Worker (saves CPU + DB reads) |
| **KV for caching** | Low-latency reads for SSR cache (sitemap, robots.txt, public data) |
| **CORS preflight short-circuit** | OPTIONS requests handled before any auth/DB logic — zero cost for browser preflights |

---

## 10. Directory Structure

```
vflowai/
├── frontend/                    # Single Cloudflare Pages project
│   ├── app/                     # React Router app (routes, entry points)
│   │   ├── entry.client.tsx     # Browser entry
│   │   ├── entry.server.tsx     # SSR render (nonce, CSP, streaming)
│   │   ├── functions/[[path]].ts # Cloudflare Worker entry (routing, headers, CORS)
│   │   ├── routes.ts            # Route definitions (SSR + SPA + API)
│   │   └── routes/              # Route modules
│   ├── src/
│   │   ├── components/          # Shared UI components
│   │   ├── features/            # Feature modules (auth, billing, studio, etc.)
│   │   ├── server/              # Server-only code (DB, TTS, AI, Vertex, etc.)
│   │   ├── services/            # Domain services
│   │   ├── shared/              # Shared frontend utilities
│   │   ├── ui/                  # Radix-based UI primitives (re-exported from index.ts)
│   │   └── lib/                 # Library utilities
│   ├── drizzle/                 # Drizzle migrations
│   ├── functions/               # Pages Functions (_middleware.js, [[path]].js)
│   ├── public/                  # Static assets
│   ├── scripts/                 # Build/utility scripts
│   └── tests/                   # Test suites
├── shared/                      # Shared across all projects
│   ├── schema.ts                # Drizzle ORM schema
│   ├── plans.ts                 # Subscription plan config
│   ├── corsOrigins.ts           # CORS origin allowlist
│   ├── types.ts                 # Shared TypeScript types
│   ├── r2DataLayer.ts           # R2 storage abstraction
│   └── ...
├── scripts/                     # Root-level automation scripts
├── infra/                       # Infrastructure configs
├── AGENTS.md                    # Agentic coding configuration
├── ARCHITECTURE.md              # This file
├── CONTRIBUTING.md              # Contribution guide
└── README.md                    # Project overview & quick start
```
