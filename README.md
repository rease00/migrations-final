# V-Flow AI

> **AI Voice Generation Platform** — Generate, clone, and manage voice content at scale.

V-Flow AI is a full-stack voice generation platform. **Single Cloudflare Pages project** — SSR landing for SEO + SPA workspace for speed + API via Pages Functions. Zero infrastructure to manage, auto-scales from 0 to millions.

---

## Quick Start

```bash
# Install
npm install

# Dev server (hot reload on :3100)
npm run dev

# Type check
npm run typecheck

# Type check + test
npm run verify

# Production build
npm run build

# Deploy to Cloudflare Pages
npm run deploy
```

---

## Architecture (One Page)

| Layer | Technology | What it does |
|---|---|---|
| **Edge** | Cloudflare Pages Functions | SSR for landing, API for everything |
| **Frontend** | React 19 + React Router v8 + Vite 7 | SSR landing (SEO) + SPA studio (speed) |
| **Database** | Turso/libSQL | Edge-distributed SQLite, $0→$9/mo |
| **Auth** | better-auth + Google OAuth | Session-based, server-rendered |
| **Storage** | Cloudflare R2 (5 buckets) | Audio, watermarks, receipts, artifacts, payloads |
| **Async** | Cloudflare Queues | TTS generation pipeline with DLQ |
| **AI** | Google Vertex AI (Gemini) | TTS, translation, multi-region failover |
| **Cache** | Cloudflare KV | Job state, TTS cache, rate limits |
| **Billing** | Razorpay | Subscriptions, receipts archived to R2 |

### Request Flow

```
Browser → Cloudflare Edge (330 locations)
  ├── v-flow-ai.com/*     → SSR via Pages Function  (landing, legal, login)
  ├── app.v-flow-ai.com/* → Static SPA from CDN      (studio, billing, admin)
  └── api.v-flow-ai.com/* → Pages Function            (auth, TTS, billing API)
```

---

## Tech Stack

| Category | Technologies |
|---|---|
| **Runtime** | Cloudflare Pages, Node.js ≥20 |
| **Framework** | React 19.2.7, React Router 8.0.1, Vite 7.3.5 |
| **Styling** | Tailwind CSS 4.0.9, Radix UI, framer-motion |
| **State** | Zustand 5.0 |
| **Database** | Turso/libSQL 0.17 |
| **Auth** | better-auth 1.6 |
| **Cloudflare** | Pages (Functions), R2 (5 buckets), KV, Queues, Durable Objects |
| **AI** | Google Vertex AI (Gemini TTS, Gemini Flash/Pro) |
| **Billing** | Razorpay |
| **Testing** | Vitest, Playwright |

---

## Directory Structure

```
vflowai/                          # Root — one package, one project
├── app/                          # React Router routes
│   ├── routes/                   #   30+ route files (landing, login, workspace-*, api.v2.*)
│   ├── entry.server.tsx          #   SSR render entry
│   ├── root.tsx                  #   Root layout
│   └── routes.ts                 #   Route definitions
├── functions/
│   └── [[path]].ts               # Pages Functions catch-all (SSR + queue + CORS)
├── src/                          # All source code — single source of truth
│   ├── ui/                       #   Reusable UI (Badge, Button, Card, Dialog, etc.)
│   ├── lib/                      #   Core utilities (r2-native, r2, cfImage)
│   ├── server/                   #   Backend (workers, services, auth, vertex, billing, db)
│   ├── services/                 #   Client API services
│   ├── features/                 #   Feature modules (studio, auth, billing, voice-cloning, landing)
│   ├── components/               #   Cross-cutting (Visualizer, LiveWallpaper, auth panels)
│   ├── app/                      #   Workspace screens
│   ├── shared/                   #   Unified shared (config, db, types, plans, cache, cors)
│   ├── contexts/                 #   React contexts
│   ├── styles/                   #   CSS files
│   └── types/                    #   Type definitions
├── public/                       # Static assets (_headers, _redirects, robots.txt, sitemap)
├── scripts/                      # Build & utility scripts
├── wrangler.jsonc                # Single Cloudflare config (~30 lines)
├── vite.config.ts                # Single Vite config
├── react-router.config.ts        # SSR enabled
├── tsconfig.json
└── package.json                  # Single package
│   ├── app/                     # React Router app (routes, entry points)
│   │   ├── entry.client.tsx     # Browser entry
│   │   ├── entry.server.tsx     # SSR render (nonce, CSP, streaming)
│   │   ├── routes.ts            # Route definitions (SSR + SPA + API)
│   │   └── routes/              # Route modules
│   ├── src/
│   │   ├── components/          # Shared UI components
│   │   ├── features/            # Feature modules (auth, billing, studio, etc.)
│   │   ├── server/              # Server-only code (DB, TTS, AI, Vertex, etc.)
│   │   ├── services/            # Domain services
│   │   ├── shared/              # Shared frontend utilities
│   │   ├── ui/                  # Radix-based UI primitives
│   │   └── lib/                 # Library utilities
│   ├── public/                  # Static assets
│   ├── scripts/                 # Build/utility scripts
│   └── tests/                   # Test suites
├── scripts/                     # Root-level automation scripts
├── AGENTS.md                    # Agentic coding configuration
├── ARCHITECTURE.md              # System design documentation
├── CONTRIBUTING.md              # Contribution guide
└── README.md                    # This file
```

---

## Quick Start

### Prerequisites

- **Node.js** `>=22.22.0` (22.22.2 recommended — see `.nvmrc` / `.node-version`)
- **npm** `>=9`
- **Cloudflare account** with Workers/Pages enabled
- **Turso account** (free tier sufficient for development)

### Setup

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env.local
# Edit .env.local with your values (see Environment Variables section below)

# 3. Start dev server (hot reload on :3100)
npm run dev

# 4. Open browser
open http://localhost:3100
```

---

## Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Start dev server (:3100) |
| `npm run build` | Production build (client + SSR) |
| `npm run typecheck` | TypeScript type checking |
| `npm run lint` | ESLint |
| `npm run test:ci` | Vitest (single-thread, 30s timeout) |
| `npm run verify` | typecheck + test (pre-commit) |
| `npm run deploy` | Build + deploy to Cloudflare Pages |
| `npm run doctor` | Verify Node + Copilot config |
| `npm run analyze` | Bundle analysis (Vite visualizer) |
| `npm run cf:typegen` | Generate Cloudflare env types |
| `npm run r2:lifecycle` | Apply R2 lifecycle policies |

---

## Migration Status

> ✅ All checks pass after monorepo collapse (June 2026)

| Area | Status |
|------|--------|
| **Single Pages project** | ✅ Done |
| **No duplicated code** | ✅ ~680 re-exports consolidated |
| **SSR landing (SEO)** | ✅ v-flow-ai.com/* |
| **SPA studio** | ✅ app.v-flow-ai.com/* |
| **API via Functions** | ✅ api.v-flow-ai.com/* |
| **R2 compliance** | ✅ 7-day TTL, watermark, receipts |
| **TypeScript** | ✅ typecheck passes |
| **Build** | ✅ 2900+ modules, 50 chunks |
| **Tests** | ✅ 141 test files |

---

## Deployment

```bash
# Preview (Cloudflare Pages preview URL)
npm run deploy -- --branch preview

# Production
npm run deploy -- --branch main
```

R2 lifecycle policies are applied once:
```bash
CLOUDFLARE_ACCOUNT_ID=xxx CLOUDFLARE_API_TOKEN=xxx node scripts/r2-lifecycle-apply.mjs
```

---

## Environment Variables

| Variable | Source | Required |
|----------|--------|----------|
| `TURSO_DB_URL` | Turso dashboard | ✅ |
| `TURSO_DB_TOKEN` | Turso dashboard | ✅ |
| `GOOGLE_APPLICATION_CREDENTIALS_JSON` | GCP service account | ✅ |
| `TURNSTILE_SITE_KEY` | Cloudflare Turnstile | ✅ |
| `RAZORPAY_KEY_ID` | Razorpay dashboard | ✅ |
| `RAZORPAY_KEY_SECRET` | Razorpay dashboard | ✅ |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay dashboard | ✅ |
| `GOOGLE_CLIENT_ID` | Google Cloud Console | ✅ (OAuth) |
| `GOOGLE_CLIENT_SECRET` | Google Cloud Console | ✅ (OAuth) |
| `BETTER_AUTH_SECRET` | Generated | ✅ |
| `BETTER_AUTH_URL` | App domain | ✅ |

Set via `npx wrangler secret put <KEY>` or Cloudflare Pages dashboard.

---

## See Also

- [ARCHITECTURE.md](./ARCHITECTURE.md) — Full system design
- [CONTRIBUTING.md](./CONTRIBUTING.md) — Development guide
- [AGENTS.md](./AGENTS.md) — AI agent configuration
- [DEPLOYMENT_GUIDE.md](./docs/DEPLOYMENT_GUIDE.md) — Deployment guide

### Common Commands

```bash
npm run dev              # Start dev server on :3100
npm run build            # Production build
npm run preview          # Preview production build locally
npm run typecheck        # TypeScript strict type check
npm run lint             # ESLint across ts/tsx files
npm run test:ci          # Run Vitest tests (single-threaded)
npm run doctor           # Verify Node + Copilot configuration
```

---

## Available Scripts

### Root Level

| Script | Description |
|---|---|
| `npm run dev` | Start frontend dev server (Vite + React Router) on port 3100 |
| `npm run build` | Production build (React Router + SPA shell generation) |
| `npm run preview` | Preview production build locally |
| `npm run typecheck` | TypeScript strict type check (`tsconfig.vite.json`) |
| `npm run lint` | ESLint over `*.ts, *.tsx` |
| `npm run test:ci` | Vitest, single thread, 30s timeout |
| `npm run doctor` | Run Node + Copilot configuration checks |
| `npm run doctor:node` | Check Node version, V8 heap limit, Libuv threads |
| `npm run doctor:copilot` | Check Copilot agent settings and model references |
| `npm run e2e:smoke` | Run Playwright smoke tests |
| `npm run perf:lighthouse` | Run Lighthouse performance audit |
| `npm run migrate` | Run database migrations |
| `npm run seed:admin` | Seed admin user |
| `npm run deploy` | Build + deploy to Cloudflare Pages |

### Cloudflare Deploy

| Script | Description |
|---|---|
| `npm run cloudflare:build` | Build for Cloudflare deployment |
| `npm run cloudflare:deploy` | Build + `wrangler deploy` |

### Frontend (prefixed)

| Script | Description |
|---|---|
| `npm run frontend -- <script>` | Run any script in `frontend/package.json` |
| `npm run frontend:typecheck` | Type check frontend only |
| `npm run frontend:build` | Build frontend only |
| `npm run frontend:audit:prod` | Production audit |

### CI Pipeline

| Script | Description |
|---|---|
| `npm run ci:frontend:phase1` | Verify + build + typecheck + audit |
| `npm run ci:frontend:phase2` | Phase 1 + lint + test |
| `npm run ci:frontend:phase3` | Phase 2 + e2e smoke + Lighthouse |

### Environment & Diagnostics

| Script | Description |
|---|---|
| `npm run with:flags -- <cmd>` | Run any command with V8 heap + UV env set |
| `npm run env:apply -- <cmd>` | Apply V8 + UV env to any ad-hoc command |
| `npm run verify:env` | Check Node flags and V8 heap limit |
| `npm run node:check` | Print current V8 heap limit |
| `npm run node:flags` | Print NODE_OPTIONS and UV_THREADPOOL_SIZE |
| `npm run audit:secrets` | Scan staged changes for secrets |

---

## Environment Variables

All environment variables are documented in `frontend/.env.example`. Key categories:

| Category | Variables | Required |
|---|---|---|
| **Auth** | `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Yes |
| **Database** | `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | Yes |
| **Vertex AI (3 projects)** | `GCP_PROJECT_{1,2,3}_NUMBER`, `GCP_PROJECT_{1,2,3}_API_KEY` | Yes |
| **Razorpay Billing** | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | For billing |
| **PII Encryption** | `VF_PII_ENCRYPTION_SECRET` | Yes |
| **Voice Clone** | `VF_VOICE_CLONE_RUNTIME_URL`, `VF_VOICE_CLONE_RUNTIME_TOKEN`, etc. | For voice cloning |
| **Admin/Finance** | `VF_ADMIN_USD_TO_INR`, `VF_ADMIN_EUR_TO_INR`, `VF_ADMIN_GBP_TO_INR` | For finance dashboard |

> Production secrets are set via `wrangler secret put <NAME>`. See `wrangler.jsonc` for the full list.

---

## Deployment

### Production

```bash
# Deploy to production (api.v-flow-ai.com)
npm run deploy

# Or step by step:
npm run cloudflare:build     # Build the frontend
npx wrangler deploy          # Deploy to Cloudflare Workers
```

### Staging

```bash
npx wrangler deploy --env staging
```

### Preview Deployments

Every PR automatically generates a preview deployment at `{branch}.v-flow-ai.pages.dev`.

---

## Key Features

- **Text-to-Speech** — High-quality TTS via Vertex AI Gemini models with multi-region failover
- **Voice Cloning** — Clone voices with source separation and speaker isolation
- **Audio-Novel Production** — Chapter audio generation, cast assignment, live playback
- **AI Translation** — Reader translation powered by Gemini
- **Library & Reader** — Manage and consume audio content
- **Billing** — Subscription plans (Free → Scale), token packs, Razorpay integration
- **Admin Dashboard** — Usage analytics, finance dashboard, user management

---

## Related Documentation

| Document | Contents |
|---|---|
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Full system design, routing, buckets, queues, auth flow |
| [CONTRIBUTING.md](./CONTRIBUTING.md) | Code style, conventions, testing, PR workflow |
| [AGENTS.md](./AGENTS.md) | Agentic coding tool configuration (VS Code, Copilot) |
| `frontend/.env.example` | Environment variable documentation |
| `frontend/wrangler.jsonc` | Cloudflare Pages configuration |
| `shared/plans.ts` | Subscription plan configuration (single source of truth) |
