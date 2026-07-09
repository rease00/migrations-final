# V-Flow AI — Comprehensive Architecture Reference

> **Generated:** 2026-07-08  
> **Source:** 10 parallel deep-dive research agents across all system domains  
> **Scope:** Complete architecture, logic, pricing, flows, resources, limits

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Architecture Diagrams](#2-architecture-diagrams)
3. [Project Structure](#3-project-structure)
4. [Stack & Dependencies](#4-stack--dependencies)
5. [Request Lifecycle & Routing](#5-request-lifecycle--routing)
6. [Database Schema & Data Model](#6-database-schema--data-model)
7. [API Route Inventory](#7-api-route-inventory)
8. [Authentication & Authorization](#8-authentication--authorization)
9. [Billing & Subscription System](#9-billing--subscription-system)
10. [TTS Engine System](#10-tts-engine-system)
11. [Queue, Cron & Background Jobs](#11-queue-cron--background-jobs)
12. [Cloudflare Infrastructure](#12-cloudflare-infrastructure)
13. [Frontend Architecture](#13-frontend-architecture)
14. [State Management](#14-state-management)
15. [Pricing & Plan Catalog](#15-pricing--plan-catalog)
16. [Cost Structure & Limits](#16-cost-structure--limits)
17. [Scaling Roadmap](#17-scaling-roadmap)
18. [Security Architecture](#18-security-architecture)
19. [Known Issues & Technical Debt](#19-known-issues--technical-debt)
20. [Optimization Opportunities](#20-optimization-opportunities)

---

## 1. System Overview

V-Flow AI is an **AI voice generation platform** deployed as a **single Cloudflare Pages project** with hybrid SSR/SPA architecture. The stack powers TTS (text-to-speech) generation via Google Vertex AI, with real-time progress streaming, Razorpay billing, and edge-distributed data across Turso (primary), D1 (edge cache), KV (hot cache), and R2 (object storage).

**One-line summary:** React Router v8 SSR + Cloudflare Pages Functions + Turso DB + Vertex AI TTS + Razorpay.

### Core Capabilities

| Domain | Description |
|--------|-------------|
| **TTS Generation** | 3 engine tiers (Vector/Prime/NOVA) via Vertex AI, with VF token economy |
| **Voice Cloning** | Consent-based audio cloning pipeline via Modal GPU runtime |
| **Real-Time Progress** | WebSocket streaming via Durable Objects |
| **Billing** | Razorpay subscriptions + token packs in INR |
| **AI Features** | Script analysis, translation, text generation via Gemini |
| **Auth** | better-auth with Google OAuth + email/password |

### Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| **Single Pages project** (vs 3 separate) | Simpler deployment, shared Worker runtime, unified routing, no cross-project CORS |
| **Hybrid SSR/SPA** | SEO for public pages + zero edge CPU cost for authenticated app |
| **Cloudflare Queues for TTS** | Async processing avoids 30s Worker CPU limit (note: currently TTS is sync) |
| **Turso/libSQL** | SQLite compatibility + edge replication for low-latency global reads |
| **Vertex AI multi-region** | 3 GCP projects (Americas, Europe, Asia) with automatic failover |
| **R2 for audio storage** | No egress fees; signed URLs for secure delivery without proxying through Worker |
| **better-auth** | Drop-in auth with Drizzle adapter; OAuth + session management out of the box |
| **Rate limiting at edge** | Prevents abusive traffic before reaching Workers (saves CPU + DB reads) |
| **KV for caching** | Low-latency reads for SSR cache and job state |
| **CORS preflight short-circuit** | OPTIONS requests handled before any auth/DB logic — zero cost |

---

## 2. Architecture Diagrams

### 2.1 Complete System Architecture

```
  ┌────────────────────────────────────────────────────────────────────────────┐
  │                         USERS & CLIENTS                                    │
  │  ┌─────────────┐  ┌──────────────────┐  ┌──────────────────┐              │
  │  │ Browser/SPA  │  │ Razorpay Webhooks│  │ Admin Dashboard  │              │
  │  └──────┬──────┘  └────────┬─────────┘  └────────┬─────────┘              │
  └─────────┼──────────────────┼──────────────────────┼────────────────────────┘
            │                  │                      │
  ┌─────────▼──────────────────▼──────────────────────▼────────────────────────┐
  │                  CLOUDFLARE EDGE - 330 LOCATIONS                            │
  │  ┌────────────────────┐  ┌──────────────────────┐                           │
  │  │ CDN Cache          │  │ WAF + Rate Limiting  │  60 req/min per IP       │
  │  │ (Static Assets)    │  │ (Edge Network)       │                           │
  │  └─────────┬──────────┘  └──────────┬───────────┘                           │
  │            │                        │                                       │
  │            └──────────┬─────────────┘                                       │
  │                       │                                                     │
  │  ┌────────────────────▼──────────────────────────────────────────────┐      │
  │  │             CLOUDFLARE PAGES - v-flow-ai                           │      │
  │  │  ┌──────────────┐  ┌───────────────────┐  ┌────────────────────┐  │      │
  │  │  │ Static Assets│  │ Pages Functions   │  │ Cron Trigger       │  │      │
  │  │  │ build/client │  │ [[path]].ts       │  │ 0 6 * * * Daily   │  │      │
  │  │  └──────────────┘  └────────┬──────────┘  └────────────────────┘  │      │
  │  └──────────────────────────────┼─────────────────────────────────────┘      │
  └─────────────────────────────────┼────────────────────────────────────────────┘
                                    │
  ┌─────────────────────────────────▼────────────────────────────────────────────┐
  │                    PAGES FUNCTIONS WORKER RUNTIME                            │
  │                                                                              │
  │                           ┌────────────┐                                     │
  │                           │Path Router │                                     │
  │                           └─────┬──────┘                                     │
  │              ┌──────────────────┼──────────────────┬──────────────────┐       │
  │              ▼                  ▼                  ▼                  ▼       │
  │  ┌────────────────────┐ ┌─────────────┐ ┌──────────────┐ ┌────────────────┐ │
  │  │   React Router SSR │ │Static SPA   │ │API Handlers  │ │better-auth     │ │
  │  │   entry.server.tsx │ │Shell        │ │v2 routes     │ │Handler         │ │
  │  │   (streaming)      │ │zero CPU     │ │              │ │                │ │
  │  └────────────────────┘ └─────────────┘ └──────┬───────┘ └───────┬────────┘ │
  └─────────────────────────────────────────────────┼──────────────────┼──────────┘
                                                    │                  │
  ┌─────────────────────────────────────────────────▼──────────────────▼──────────┐
  │                              DATA LAYER                                       │
  │  ┌────────────────────┐  ┌────────────────────┐  ┌────────────────┐          │
  │  │ Turso / libSQL     │  │ D1 Edge Cache      │  │ KV Hot Cache   │          │
  │  │ Primary Database   │  │ Webhook Dedup      │  │ TTS Job State  │          │
  │  │ User Accounts      │  │ Rate Limits        │  │ Config Cache   │          │
  │  │ Wallets, Billing   │  │ Feature Flags      │  │ SSR Cache      │          │
  │  │ Voice Clones       │  │ Abuse Scores       │  │ 7-day TTL      │          │
  │  │ AWS ap-south-1     │  │                    │  │                │          │
  │  └────────────────────┘  └────────────────────┘  └────────────────┘          │
  │  ┌──────────────────────────────────────────────────────────────────────┐     │
  │  │ R2 Object Storage (4 Buckets)                                        │     │
  │  │  [Audio]  [Receipts]  [Watermarks]  [Artifacts]                     │     │
  │  │  vf-audio  vf-billing  vf-watermarks  vf-artifacts                  │     │
  │  └──────────────────────────────────────────────────────────────────────┘     │
  └────────────────────────────────────────────────────────────────────────────────┘
                                                    │
  ┌─────────────────────────────────────────────────▼────────────────────────────────┐
  │                          ASYNC PROCESSING                                        │
  │  ┌──────────────────────────┐    ┌──────────────────────────────────────────┐    │
  │  │ Cloudflare Queue         │    │ Queue Consumer                           │    │
  │  │ vf-tts-jobs              │───►│ tts-consumer.ts                          │    │
  │  │ batch=1, max_retries=2   │    │ Vertex AI → Watermark → R2 → KV → DO    │    │
  │  └──────────┬───────────────┘    └──────────────────────────────┬───────────┘    │
  │             │  Max 2 retries                                   │                 │
  │  ┌──────────▼───────────────┐    ┌──────────────────────────────┴───────────┐    │
  │  │ Dead Letter Queue        │    │ TTS Progress DO (Durable Object)         │    │
  │  │ vf-tts-jobs-dlq          │    │ 1 DO per userId, WebSocket transport     │    │
  │  │ batch=5, max_retries=0   │    │ Max 5 sessions per DO                    │    │
  │  └──────────────────────────┘    └──────────────────────────────────────────┘    │
  └──────────────────────────────────────────────────────────────────────────────────┘
                                                    │
  ┌─────────────────────────────────────────────────▼────────────────────────────────┐
  │                            EXTERNAL SERVICES                                      │
  │  ┌────────────┐  ┌────────────┐  ┌───────────┐  ┌──────────┐  ┌──────┐  ┌─────┐ │
  │  │Vertex AI   │  │ Razorpay   │  │Google     │  │Modal GPU │  │Sentry│  │Gmail│ │
  │  │TTS         │  │ Payments   │  │OAuth      │  │Runtime   │  │Error │  │API  │ │
  │  │3 GCP       │  │ INR        │  │Login      │  │Voice     │  │Track │  │Email│ │
  │  │Regions     │  │ Billing    │  │           │  │Clone     │  │      │  │     │ │
  │  └────────────┘  └────────────┘  └───────────┘  └──────────┘  └──────┘  └─────┘ │
  └──────────────────────────────────────────────────────────────────────────────────┘

  ┌──────────────────────────────────────────────────────────────────────────────────┐
  │                       FRONTEND APP (React Router v8 SPA)                          │
  │  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌────────┐  ┌────────┐ │
  │  │App Shell │  │Studio V2 │  │Billing   │  │ Voice    │  │ Admin  │  │Landing │ │
  │  │Layout    │  │TTS Gen   │  │Center    │  │ Library  │  │ Panel  │  │Pages   │ │
  │  │Sidebar   │  │          │  │Plans+Wlt │  │Stock+Cln │  │RBAC+An │  │SSR+SEO │ │
  │  └──────────┘  └──────────┘  └──────────┘  └──────────┘  └────────┘  └────────┘ │
  └──────────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 Data Distribution Architecture

```
  ┌─────────────────────────────────────────────────────────────────────┐
  │   PRIMARY DATABASE (Turso/libSQL — $0-25/mo)   AWS ap-south-1      │
  │  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────┐ │
  │  │User Accts│  │TTS Jobs  │  │Wallets   │  │Billing   │  │Voice │ │
  │  │Profiles  │  │Generatns │  │VF/VC Bal │  │Invoices  │  │Clones│ │
  │  │Auth,Plans│  │Sessions  │  │Subscript │  │Transactns│  │Consnt│ │
  │  └─────┬────┘  └──────────┘  └──────────┘  └──────────┘  └──────┘ │
  │        │                  Compliance (Watermarks, Registry)         │
  └────────┼────────────────────────────────────────────────────────────┘
           │ sync
           │
  ┌────────▼────────────────────────────────────────────────────────────┐
  │   EDGE CACHE (D1 — $0/mo)                                           │
  │  ┌─────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────┐ │
  │  │Webhook Dedup│  │Rate Limit    │  │Feature Flags │  │Abuse     │ │
  │  │Razorpay Evts│  │Counters      │  │Runtime Config│  │Scores    │ │
  │  └─────────────┘  └──────────────┘  └──────────────┘  └──────────┘ │
  │  ┌─────────────┐                                                   │
  │  │Audit Log    │  Append-Only                                       │
  │  └─────────────┘                                                   │
  └─────────────────────────────────────────────────────────────────────┘
           │
           │
  ┌────────▼────────────────────────────────────────────────────────────┐
  │   HOT CACHE (KV — $0-5/mo)                                          │
  │  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐  │
  │  │ Config Cache     │  │ SSR Cache        │  │ TTS Job State   │  │
  │  │ Plans, Engines,  │  │ Sitemap,         │  │ Hot Cache       │  │
  │  │ Voices (300s TTL)│  │ Robots.txt       │  │ 7-Day TTL       │  │
  │  └──────────────────┘  └──────────────────┘  └──────────────────┘  │
  └─────────────────────────────────────────────────────────────────────┘
           │
           │
  ┌────────▼────────────────────────────────────────────────────────────┐
  │   OBJECT STORAGE (R2 — $0-5/mo)                                     │
  │  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐  │
  │  │ Generated Audio  │  │ Billing Receipts │  │ Watermark Assets │  │
  │  │ vf-audio-storage │  │ vf-billing-recp  │  │ vf-watermarks    │  │
  │  │ 30-day lifecycle │  │ 7-year retention │  │ No auto-expire   │  │
  │  └──────────────────┘  └──────────────────┘  └──────────────────┘  │
  │  ┌──────────────────┐                                               │
  │  │ Voice Clone      │  vf-artifacts                                  │
  │  │ Artifacts        │  90-day lifecycle                              │
  │  └──────────────────┘                                               │
  └─────────────────────────────────────────────────────────────────────┘
```

### 2.3 Request Routing Decision Tree

```
                              ┌─────────────────┐
                              │ Incoming Request │
                              └────────┬────────┘
                                       │
                         ┌─────────────┼─────────────┐
                         │             │             │
                    ┌────▼────┐   ┌────▼────┐   ┌────▼────┐
                    │ OPTIONS │   │ /api/*  │   │  Other  │
                    │ Preflt  │   │         │   │ Routes  │
                    └────┬────┘   └────┬────┘   └────┬────┘
                         │             │             │
                    ┌────▼────┐   ┌────▼────┐   ┌────▼──────────────┐
                    │ 204 +   │   │ /api/   │   │                   │
                    │ CORS    │   │ auth/*  │   │   ┌───────────┐   │
                    │ Zero CPU│   └────┬────┘   │   │  /api/v2/ │   │
                    └─────────┘        │         │   │    ?      │   │
                                  ┌────▼────┐   │   └─────┬─────┘   │
                                  │ better- │   │         │         │
                                  │ auth    │   │   ┌─────▼─────┐   │
                                  │ Handler │   │   │ API Route │   │
                                  │ Session │   │   │ Auth Check│   │
                                  │ OAuth   │   │   │ Rate Limit│   │
                                  └─────────┘   │   └─────┬─────┘   │
                                                 │         │         │
                                                 │   ┌─────▼─────┐   │
                                                 │   │ Endpoint  │   │
                                                 │   │  Type?    │   │
                                                 │   └──┬──┬─┬──┘   │
                                                 │  ┌───┘  │ │      │
                                                 │  ▼      │ │      │
                                                 │Account  │ │      │
                                                 │         │ │      │
                                                 │  ┌──────┘ │      │
                                                 │  ▼        │      │
                                                 │ Billing   │      │
                                                 │ Razorpay  │      │
                                                 │           │      │
                                                 │    ┌──────┘      │
                                                 │    ▼             │
                                                 │  TTS Gen        │
                                                 │                 │
                                                 │  ┌──────────────┘
                                                 │  ▼
                                                 │ Admin + RBAC
                                                 │
                                                 │  ┌──────────────┐
                                                 │  │ SSR Route?   │
                                                 │  │ /, /landing  │
                                                 │  │ /legal, /app │
                                                 │  │ /login       │
                                                 │  └──┬───┬───────┘
                                                 │     │   │
                                                 │  ┌──▼┐  │
                                                 │  │SSR│  │
                                                 │  │Rndr│  │
                                                 │  │Strm│  │
                                                 │  │CSP │  │
                                                 │  └────┘  │
                                                 │          │
                                                 │     ┌────▼────────┐
                                                 │     │  SPA Route  │
                                                 │     │  /app/*     │
                                                 │     │  Zero CPU   │
                                                 │     │  Edge Cache │
                                                 │     └────┬────────┘
                                                 │          │
                                                 │     ┌────▼────────┐
                                                 │     │  Legacy     │
                                                 │     │  Redirect?  │
                                                 │     └──┬───┬──────┘
                                                 │    ┌───┘   └───┐
                                                 │    ▼           ▼
                                                 │ 301/302      404
                                                 │ Redirect     Page
```

### 2.4 SSR Rendering Pipeline

```
  [Browser] ──── GET / (or /landing, /api/*) ────► [Cloudflare Edge]
                                                          │
                                                          ▼
                                                  [Pages Function]
                                                          │
                                                  ├── 1. Generate x-request-id
                                                  ├── 2. initEnv(env) [cold start only]
                                                  ├── 3. CORS Check & Security Headers
                                                  ├── 4. createRequestHandler(build)
                                                          │
                                                          ▼
                                              [SSR: entry.server.tsx]
                                                          │
                                                  ├── 5. Lazy Sentry Init [first request]
                                                  ├── 6. Generate CSP Nonce (16-byte hex)
                                                  ├── 7. Validate CSRF Token (mutations)
                                                  ├── 8. Parse Theme Cookies (vf_ui_theme)
                                                  │
                                                  ├── 9. Set Cache Policy
                                                  │      ├── Public: s-maxage=300
                                                  │      │          stale-while-revalidate=86400
                                                  │      └── Private: no-store
                                                  │
                                                  ├── 10. renderToReadableStream(<ServerRouter>)
                                                  ├── 11. Stream HTML Shell (immediate flush)
                                                  │
                                                  ├── 12. Check Cache
                                                  │      ├── [KV Hit] → 5ms response
                                                  │      └── [KV Miss] → Read Turso (50ms)
                                                  │                           → Write KV (300s TTL)
                                                  │
                                                  ├── 13. Stream Suspense Boundaries
                                                  ├── 14. Sentry Flush (waitUntil)
                                                  └── 15. Response with Security Headers
                                                          │
                                                          ▼
                                                  [Browser Receives]
                                                  ├── CSP-protected HTML
                                                  ├── Streaming Suspense fallbacks
                                                  └── HSTS + Security Headers
```

### 2.5 Database Entity Relationship

```
  ┌──────────────────────────────────┐
  │      BETTER-AUTH-USER            │
  │  ────────────────────────────    │
  │  id (PK)                        │
  │  email                          │
  │  emailVerified                  │
  │  role                           │
  └──────────┬───────────────────────┘
             │ 1:1 mirrors
  ┌──────────▼─────────────────────────────────────────────────────┐
  │                    USER-PROFILES                                │  ◄── CENTRAL
  │  ──────────────────────────────────────────────────────────     │      ENTITY
  │  uid (PK/FK → auth.user.id)                                     │
  │  email (UK)                                                     │
  │  display_name, photo_url                                        │
  │  plan [free|starter|creator|pro|creator_pro|business]           │
  │  role [user|admin], is_admin                                    │
  │  version [optimistic locking]                                   │
  │  kyc_status [none|pending|verified|rejected]                    │
  │  created_at, updated_at                                         │
  └──┬──┬──┬──┬──┬──┬──┬──┬──┬──┬──┬──┬──┬──┬──┬──┬──┬──┬──┬──┬──┘
     │  │  │  │  │  │  │  │  │  │  │  │  │  │  │  │  │  │  │  │
     ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼

  ┌──────────────┐  All tables below: uid FK → user_profiles.uid
  │   WALLETS    │  ON DELETE CASCADE (unless noted)
  ├──────────────┤
  │ uid PK/FK    │  ┌──────────────────┐  ┌──────────────────────┐
  │ vff_balance  │  │ ACCOUNT-PROFILES │  │ ACCOUNT-ENTITLEMENTS │
  │ paid_vf_bal  │  ├──────────────────┤  ├──────────────────────┤
  │ vc_free_bal  │  │ payload_json     │  │ payload_json         │
  │ vc_paid_bal  │  │ Being merged     │  │ Plan limits & status │
  │ mnthly_free  │  │ into user_prof   │  │                      │
  └──────────────┘  └──────────────────┘  └──────────────────────┘

  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
  │   STUDIO-    │  │   STUDIO-    │  │   STUDIO-    │  │    VOICES    │
  │  GENERATIONS │  │  SESSIONS    │  │ CHAR PRESETS │  │              │
  ├──────────────┤  ├──────────────┤  ├──────────────┤  ├──────────────┤
  │ id PK        │  │ id PK        │  │ id PK        │  │ id PK        │
  │ uid FK       │  │ uid FK       │  │ uid FK       │  │ user_id FK   │
  │ engine, text │  │ status       │  │ voiceId      │  │ voiceId      │
  │ voiceId      │  │ created_at   │  │ pitch/speed  │  │ is_cloned    │
  └──────────────┘  └──────────────┘  └──────────────┘  └──────────────┘

  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
  │  VOICE-CLONE │  │ VOICE-CLONE  │  │ VOICE-CLONE  │  │     TTS-     │
  │    JOBS      │  │  ARTIFACTS   │  │   CONSENT    │  │  GENERATION  │
  ├──────────────┤  ├──────────────┤  ├──────────────┤  │   HISTORY    │
  │ id PK        │  │ id PK        │  │ id PK        │  ├──────────────┤
  │ owner_uid FK │  │ owner_uid FK │  │ uid FK       │  │ id PK        │
  │ status       │  │ download_url │  │ consented_at │  │ user_id FK   │
  │ progress     │  │ size         │  │ ip, user_agnt│  │ expires_at   │
  └──────────────┘  └──────────────┘  └──────────────┘  │ 7-day retent  │
                                                        └──────────────┘
  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
  │ WATERMARK-   │  │   CONTENT-   │  │   MONTHLY-   │  │    DOMAIN-   │
  │  METADATA    │  │   REGISTRY   │  │    TOKENS    │  │     JOBS     │
  ├──────────────┤  ├──────────────┤  ├──────────────┤  ├──────────────┤
  │ id PK        │  │ id PK        │  │ uid PK       │  │ id PK        │
  │ user_id FK   │  │ user_id FK   │  │ month PK     │  │ uid FK       │
  │ audio_key    │  │ input_hash   │  │ chars_used   │  │ type, status │
  │ model, fp    │  │ audio_r2_key │  │             │  │ error_msg    │
  └──────────────┘  └──────────────┘  └──────────────┘  └──────────────┘

  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
  │  BILLING-    │  │  BILLING-    │  │  BILLING-    │  │  BILLING-    │
  │SUBSCRIPTIONS │  │  INVOICES    │  │  WALLET-     │  │  RAZORPAY-   │
  │              │  │              │  │ TRANSACTIONS  │  │  CUSTOMERS   │
  ├──────────────┤  ├──────────────┤  ├──────────────┤  ├──────────────┤
  │ id PK        │  │ id PK        │  │ txn_id PK    │  │ rp_cust_id PK│
  │ uid FK       │  │ uid FK       │  │ uid FK       │  │ uid FK       │
  │ plan_key     │  │ amount       │  │ type credit  │  │ rp_cust_id   │
  │ status       │  │ status       │  │ amount, curr │  │              │
  │ rp_sub_id    │  │ billing_kind │  │ description  │  │              │
  └──────────────┘  └──────────────┘  └──────────────┘  └──────────────┘

  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
  │  BILLING-    │  │   BILLING-   │  │  BILLING-    │
  │  WEBHOOK-    │  │   COUPONS    │  │  DUNNING-    │
  │   EVENTS     │  │              │  │   EVENTS     │
  ├──────────────┤  ├──────────────┤  ├──────────────┤
  │ id PK        │  │ code PK      │  │ id AUTOINC   │
  │ event_type   │  │ discount_perc│  │ uid FK       │
  │ provider     │  │ max_uses     │  │ event        │
  │ payload_json │  │ expires_at   │  │ processed_at │
  └──────────────┘  └──────────────┘  └──────────────┘

  Auth Entity (better-auth managed — Turso):
    BETTER-AUTH-USER ──1:1──► USER-PROFILES        : runtime sync (5-min cache)
    BETTER-AUTH-USER ──1:N──► SESSION (FK: user_id) : auth sessions
    BETTER-AUTH-USER ──1:N──► ACCOUNT (FK: user_id) : OAuth accounts
    BETTER-AUTH-USER ──1:N──► VERIFICATION          : email verify tokens

  Special FK constraints:
    transactions.user_id      → ON DELETE SET NULL (audit retention)
    admin_audit_events.*_uid  → ON DELETE SET NULL (audit retention)
    ALL other tables          → ON DELETE CASCADE
```

### 2.6 TTS Generation Flow

```
  BROWSER (STUDIO)                    API ROUTE                     VF SERVICE
  ───────────────                    ──────────                    ──────────
       │                                  │                             │
       │  POST /api/v2/tts/v2/jobs        │                             │
       │  {text, voiceId, engine,         │                             │
       │   speed, pitch}                  │                             │
       │─────────────────────────────────►│                             │
                                         │                             │
                                         │  1. Validate Zod Schema     │
                                         │  2. Check text ≤ 35K chars  │
                                         │  3. Check engine in plan    │
                                         │                             │
                                         │  4. deductVfFromBalance()   │
                                         │─────────────────────────────►│
                                         │                              │
                                         │          BEGIN IMMEDIATE     │
                                         │          Read entitlements   │
                                         │          Check allowance     │
                                         │          ┌───────────────┐   │
                                         │          │ Allowance OK?  │   │
                                         │          ├─── YES: deduct │   │
                                         │          │    from monthly│   │
                                         │          └─── NO: deduct  │   │
                                         │               from paidVf │   │
                                         │          Check pack expiry │   │
                                         │          UPDATE + COMMIT   │   │
                                         │◄─────────────────────────────│
                                         │   { success: true, vfCost } │
                                         │                             │
       │   ◄─── 402 PAYMENT_REQUIRED ────│  (if insufficient balance)  │
                                         │                             │
                                         │                             │
                              VERTEX AI (MULTI-REGION)
                              ────────────────────────
                                         │
                                         │  resolveGcpRegion(cf data)
                                         │  createGcpKeyRing() → 3 keys
                                         │  selectBestKey() → least loaded
                                         │
                                         │  Attempt synthesis
                                         │  ┌───────────────┐
                                         │  │ RPM Quota Err? │
                                         │  ├── YES: mark degraded
                                         │  │       try next key
                                         │  │       set KV 60s block
                                         │  └── NO: audioBase64 + meta
                                         │
       │  ◄─── audioBase64 + metadata ──│
                                         │
                                         │  POST-PROCESSING
                                         │  ┌──────────────────────────┐
                                         │  │ 1. KV cache job metadata │
                                         │  │    (7-day TTL)           │
                                         │  │ 2. R2 store audio file   │
                                         │  │ 3. recordTokenUsage()    │
                                         │  │ 4. content_registry      │
                                         │  │    (EU AI Act Art. 50)   │
                                         │  │ 5. Push progress to DO   │
                                         │  │    (non-blocking)        │
                                         │  └──────────────────────────┘
                                         │
       │  { jobId, status: "completed",  │
       │    audioBase64, content_id,     │
       │    disclosure }                 │
       │◄─────────────────────────────────│
```

### 2.7 Billing & Payment Flow

```
  BROWSER              FRONTEND APP           BILLING API            TURSO DB
  ───────              ────────────           ───────────            ────────
     │                      │                      │                    │
     │ Click "Subscribe"    │                      │                    │
     │─────────────────────►│                      │                    │
     │                      │ Show checkout        │                    │
     │                      │ intent + totals      │                    │
     │                      │                      │                    │
     │ Confirm purchase     │                      │                    │
     │─────────────────────►│  POST /billing/      │                    │
     │                      │  subscription/create │                    │
     │                      │─────────────────────►│                    │
     │                      │                      │── BEGIN TX ──────►│
     │                      │                      │                    │
     │                      │          RAZORPAY    │                    │
     │                      │          ────────    │                    │
     │                      │                      │ POST /v1/         │
     │                      │                      │ subscriptions     │
     │                      │                      │──────────────────►│ (Razorpay)
     │                      │                      │◄── { id, status }─│
     │                      │                      │                    │
     │                      │                      │── INSERT billing_ │
     │                      │                      │   subscriptions ──►│
     │                      │                      │── UPDATE entitle- │
     │                      │                      │   ments ─────────►│
     │                      │                      │── COMMIT ────────►│
     │                      │                      │                    │
     │                      │◄─{ subscriptionId,  ─│                    │
     │                      │    razorpayKey, amt } │                    │
     │                      │                      │                    │
     │  Open Razorpay       │                      │                    │
     │  Checkout (modal)    │                      │                    │
     │◄─────────────────────│                      │                    │
     │                      │                      │                    │
     │  (Razorpay modal: UPI, Cards, NetBanking)   │                    │
     │──────────────────────────────────────────────────────────────► (Razorpay)
     │◄── { payment_id, status } ──────────────────────────────────────│
     │                      │                      │                    │
     ───────────────────────┤ ASYNC WEBHOOK FLOW   ├────────────────────
                             │                      │
                    RAZORPAY          WEBHOOK HANDLER        D1 EDGE DB
                    ────────          ───────────────        ──────────
                             │                      │
                    POST /api/v2/billing/webhook     │
                    ────────────────────────────────►│
                             │                      │
                             │  Verify HMAC SHA256   │
                             │  Signature check      │
                             │                      │
                             │  INSERT webhook_dedup │
                             │  ON CONFLICT DO NOTHING│────────────►
                             │◄── { changes: 1 } ───│
                             │                      │
                             │  Route by event.event │
                             │  ┌─────────────────────────────────┐
                             │  │ payment.captured                │
                             │  │  ├─ Credit tokens (VF/VC)      │
                             │  │  ├─ Activate subscription       │
                             │  │  ├─ INSERT billing_invoices    │
                             │  │  ├─ R2 store receipt JSON      │
                             │  │  ├─ Create Razorpay invoice    │
                             │  │  └─ Send confirmation email     │
                             │  │                                 │
                             │  │ payment.failed                  │
                             │  │  ├─ Set entitlements→past_due   │
                             │  │  └─ Send dunning email          │
                             │  │                                 │
                             │  │ payment.refunded                │
                             │  │  ├─ DEDUCT tokens from balance  │
                             │  │  ├─ Downgrade to Free           │
                             │  │  └─ Record wallet debit         │
                             │  │                                 │
                             │  │ subscription.charged            │
                             │  │  ├─ Credit monthly allowance    │
                             │  │  └─ Send receipt                │
                             │  │                                 │
                             │  │ subscription.cancelled          │
                             │  │  └─ Set status→cancelled        │
                             │  └─────────────────────────────────┘
                             │
                      ◄── 200 OK ────────────────
```

### 2.8 Authentication Flow

```
  ┌─────────────────────────────────────────────────────────────────────────┐
  │                           LOGIN FLOW                                    │
  │                                                                         │
  │  [Browser] ──── GET /app/login ────► [Pages Function]                   │
  │       │                                                                │
  │       ◄── SSR Login Page (Turnstile CAPTCHA) ──────────────────────────│
  │       │                                                                │
  │  Click "Sign in with Google"                                           │
  │       │                                                                │
  │  [Browser] ──── POST /api/auth/signin/social ────► [better-auth]       │
  │       │                                                                │
  │  [better-auth] ──── Redirect ────► [Google OAuth]                      │
  │       │                                                                │
  │  [Google OAuth] ──── OAuth Callback ────► [better-auth]                │
  │       │                                                                │
  │  [better-auth] ──── Create/Update user + session ────► [Turso DB]      │
  │       │                                                                │
  │  [better-auth] ──── Set cookies ────► [Browser]                        │
  │       │    • vf.session_token (HTTP-only, secure)                      │
  │       │    • vf_session_meta (non-HTTP-only, JSON {uid, exp})         │
  │       │                                                                │
  │  [Pages Function] ──── Redirect ────► [Browser → /app/studio]          │
  └─────────────────────────────────────────────────────────────────────────┘

  ┌─────────────────────────────────────────────────────────────────────────┐
  │                    AUTHENTICATED API REQUEST                            │
  │                                                                         │
  │  [Browser] ──── POST /api/v2/tts/v2/jobs (with cookie) ────► [PF]      │
  │       │                                                                │
  │  [PF] apiWrapper middleware chain:                                     │
  │       │                                                                │
  │   1. CORS headers + OPTIONS 204                                         │
  │   2. Content-Type validation (POST must be JSON)                        │
  │   3. Body size check (max 1MB)                                         │
  │   4. CSRF validation (cookie + header match)                            │
  │   5. ──── auth.api.getSession({ headers }) ────► [better-auth]          │
  │       │                                                                │
  │      [better-auth] ──── Validate session ────► [Turso DB]               │
  │      [better-auth] ◄── { user: {id,email,role}, session } ────│        │
  │       │                                                                │
  │   6. upsertUserProfileWithVersion(uid) [5-min cache]                    │
  │   7. Ensure wallet exists (ON CONFLICT DO NOTHING)                       │
  │   8. creditSignupBonus() [first-time only, idempotent]                 │
  │   9. getCachedEntitlements(uid) [KV-backed, 30s TTL]                    │
  │  10. Check monthly_tokens (token limit enforcement)                     │
  │       │                                                                │
  │  11. Execute handler with { user, env, ctx }                            │
  └─────────────────────────────────────────────────────────────────────────┘

  ┌─────────────────────────────────────────────────────────────────────────┐
  │                    SESSION REFRESH & LOGOUT                             │
  │                                                                         │
  │  Session auto-refresh at 80% of 12-hour expiry                          │
  │  [Browser monitor] ──── GET /api/auth/me ────► [Pages Function]         │
  │       │                                                                │
  │  [PF] ──── Extend session ────► [better-auth] ────► [Turso DB]          │
  │       │                                                                │
  │  [PF] ──── Updated vf_session_meta cookie ────► [Browser]               │
  │       │                                                                │
  │  ... (session expired, or user clicks "Sign Out") ...                  │
  │       │                                                                │
  │  [Browser] ──── Click "Sign Out" ────► [Pages Function]                 │
  │       │                                                                │
  │  [PF] ──── auth.api.signOut() ────► [better-auth]                       │
  │       │                                                                │
  │  [PF] ──── Clear session + meta cookies ────► [Browser]                 │
  │       │                                                                │
  │  [Browser] ──── Redirect to /app/login ────► (back to Login Flow)      │
  └─────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Project Structure

```
vflowai/
├── frontend/                    # Single Cloudflare Pages project (npm workspace)
│   ├── app/                     # React Router app
│   │   ├── entry.client.tsx     # Browser hydration
│   │   ├── entry.server.tsx     # SSR streaming renderer
│   │   ├── routes.ts            # Route definitions
│   │   ├── routes/              # All route modules
│   │   └── layouts/             # Auth guard, app shell layout
│   ├── src/                     # Source code
│   │   ├── api/                 # API client layer (gateway, HTTP client)
│   │   ├── components/          # Shared UI components
│   │   ├── features/            # Feature modules (23 domains)
│   │   ├── server/              # Server-only code
│   │   │   ├── auth/            # better-auth, encryption
│   │   │   ├── db/              # DB helpers, schema
│   │   │   ├── do/              # Durable Object (TtsProgressDo)
│   │   │   ├── middleware/      # apiWrapper, entitlements
│   │   │   ├── services/        # Server services (billing, TTS, watermark)
│   │   │   ├── tts/             # TTS runtime policy
│   │   │   ├── validation/      # Zod schemas
│   │   │   ├── vertex/          # Vertex AI REST client
│   │   │   ├── workers/         # Queue consumers
│   │   │   ├── cron/            # Daily maintenance
│   │   │   └── utils/           # Env helpers
│   │   ├── services/            # Client+server shared services
│   │   ├── shared/              # Truly shared code (config, plans, types)
│   │   ├── ui/                  # UI primitives (Radix-based)
│   │   └── features/            # Feature modules
│   ├── functions/               # Cloudflare Pages Functions
│   │   ├── [[path]].ts          # Main entry (routing, CORS, headers)
│   │   ├── _middleware.js       # Rate limiting
│   │   ├── _scheduled.ts        # Cron handler
│   │   └── queue.ts             # Queue handler
│   ├── drizzle/                 # Drizzle migrations
│   ├── workers/                 # Additional worker scripts
│   ├── scripts/                 # Build tooling (SPA shell, Playwright)
│   ├── public/                  # Static assets
│   └── tests/                   # Vitest + Playwright
├── shared/                      # Legacy shared folder
├── scripts/                     # Root automation
├── infra/                       # Infrastructure (site-lock worker)
├── docs/                        # Documentation
└── memories/                    # Agent memory files
```

---

## 4. Stack & Dependencies

### 4.1 Core Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| **Runtime** | Node.js | `>=22.22.0 <25.0.0` |
| **Cloudflare** | Wrangler (Pages) | `^4.95.0` |
| **Frontend Framework** | React | `19.2.7` |
| **Router** | React Router | `8.0.1` |
| **Build** | Vite | `7.3.5` |
| **Language** | TypeScript | `5.8.3` |
| **CSS** | Tailwind CSS | `4.0.9` |
| **State** | Zustand | `5.0.12` |

### 4.2 Backend Dependencies

| Package | Version | Purpose |
|---------|---------|---------|
| `@libsql/client` | `0.17.3` | Turso database driver |
| `better-auth` | `1.6.11` | Authentication |
| `@sentry/node` | `10.57.0` | Server error tracking |
| `google-auth-library` | `9.15.1` | Vertex AI OAuth |
| `kysely` | `0.29.2` | SQL query builder |
| `cheerio` | `1.2.0` | HTML parsing (invoices) |
| `dompurify` | `3.4.3` | XSS sanitization |
| `idb` | `8.0.3` | IndexedDB wrapper |

### 4.3 UI Dependencies

| Package | Version | Purpose |
|---------|---------|---------|
| `@radix-ui/react-*`| Various | Accessible UI primitives |
| `lucide-react` | `0.554.0` | Icons |
| `motion` | `12.40.0` | Animations |
| `vaul` | `1.1.2` | Drawer/sheet |
| `cmdk` | `1.1.1` | Command palette |
| `sonner` | `2.0.7` | Toast notifications |
| `clsx` + `tailwind-merge` | Latest | Classname utilities |
| `@tanstack/react-virtual` | `3.14.2` | Virtual list |
| `immer` | `11.1.8` | Immutable state |

### 4.4 Dev & Tooling

| Package | Version | Purpose |
|---------|---------|---------|
| `@react-router/dev` | `8.0.1` | React Router build tool |
| `@cloudflare/vite-plugin` | `1.42.1` | CF Pages dev integration |
| `@playwright/test` | `1.56.1` | E2E testing |
| `vitest` | `3.2.6` | Unit testing |
| `eslint` | `9.39.3` | Linting |
| `postcss` + `tailwindcss` | Latest | CSS processing |
| `rollup-plugin-visualizer` | `5.14.0` | Bundle analysis |

---

## 5. Request Lifecycle & Routing

### 5.1 SSR vs SPA Split

The entry function `isSpaRoute()` in `functions/[[path]].ts` determines rendering mode:

```typescript
const SPA_EXCEPTIONS = new Set(["/app/login"]);

function isSpaRoute(pathname: string): boolean {
  if (SPA_EXCEPTIONS.has(pathname) || pathname.startsWith("/app/login/")) return false;
  return pathname === "/app" || pathname.startsWith("/app/");
}
```

| Rendering | Routes | Worker CPU | SEO | Cache |
|-----------|--------|-----------|-----|-------|
| **SSR** (edge-rendered) | `/`, `/landing`, `/api/*`, `/robots.txt`, `/sitemap.xml`, `/app/login` | Full | ✅ | s-maxage=300 |
| **SPA** (static shell) | `/app/*` (studio, billing, voices, admin, etc.) | **Zero** | ❌ | Edge-cached |
| **API** (Pages Functions) | `/api/v2/*`, `/api/auth/*` | Per-request | ❌ | No cache |

### 5.2 Request Processing Pipeline

```
1. Cloudflare Edge → CDN check
2. WAF Rate Limiting (1 free rule: 60 req/min/IP)
3. Pages Function: functions/[[path]].ts
   a. Generate x-request-id
   b. OPTIONS preflight → 204 (zero CPU)
   c. initEnv(env) [cold start: one-time]
   d. /health → fast liveness
   e. D1 Edge Tables init (waitUntil, non-blocking)
   f. SPA route check → serve index.html
   g. SSR → createRequestHandler(build)
   h. Background: Sentry flush (waitUntil)
   i. Apply security headers
```

### 5.3 Vite Build Pipeline

```
npm run build
  → validate:client-imports (catches server imports in client code)
  → react-router build (generates build/client/ + build/server/)
  → generate-spa-shell.mjs (creates SPA index.html for non-SSR routes)
  → wrangler pages deploy build/client --project-name v-flow-ai
```

**Manual chunk splitting (7 vendor chunks):**

| Chunk | Libraries |
|-------|-----------|
| `vendor-react` | react, react-dom, react-router |
| `vendor-radix` | @radix-ui/* |
| `vendor-motion` | motion |
| `vendor-state` | zustand |
| `vendor-auth` | better-auth |
| `vendor-db` | @libsql/* |
| `vendor-icons` | lucide-react |
| `vendor-misc` | clsx, tailwind-merge, vaul, cmdk |

---

## 6. Database Schema & Data Model

### 6.1 Complete Table Inventory

#### Turso (Primary) — 45+ Tables

| Domain | Tables | Count |
|--------|--------|:-----:|
| **Core Users** | `user_profiles`, `wallets`, `account_profiles`, `account_entitlements`, `account_generation_history`, `account_notification_preferences`, `account_user_id_index` | 7 |
| **Auth (better-auth)** | `user`, `session`, `account`, `verification` | 4 |
| **Studio/TTS** | `studio_generations`, `studio_sessions`, `studio_character_presets`, `studio_queue`, `voices`, `generations`, `voice_clone_jobs`, `voice_clone_artifacts`, `voice_clone_consent`, `tts_generation_history` | 10 |
| **Watermark/Compliance** | `watermark_metadata`, `watermark_branding`, `content_registry` | 3 |
| **Billing** | `billing_operations`, `billing_webhook_events`, `billing_coupons`, `billing_coupon_redemptions`, `billing_wallet_transactions`, `billing_razorpay_customers`, `billing_subscriptions`, `billing_invoices`, `billing_dunning_events` | 9 |
| **Admin** | `admin_audit_events`, `admin_rbac_assignments`, `admin_records`, `admin_config` | 4 |
| **Support** | `account_support_conversations`, `account_support_messages`, `account_notification_inbox` | 3 |
| **Other** | `transactions`, `kv_store`, `domain_jobs`, `monthly_tokens`, `account_characters` | 5 |

#### D1 (Edge Cache) — 5 Tables

| Table | Columns | Purpose |
|-------|---------|---------|
| `webhook_dedup` | `id`, `event_type`, `payload`, `processed_at`, `ttl` | Razorpay idempotency |
| `rate_limit_counters` | `key`, `count`, `window_start`, `ttl` | Burst tracking |
| `admin_feature_flags` | `key`, `value`, `updated_at`, `updated_by` | Runtime config |
| `abuse_flags` | `uid`, `score`, `last_event`, `ttl` | Auto-decaying abuse |
| `audit_log` | `id`, `actor`, `action`, `subject`, `ts` | Append-only events |

### 6.2 Key Schema Design Patterns

**Optimistic Locking:**
```sql
-- user_profiles has version column
UPDATE user_profiles SET balance = balance + ?, version = version + 1
WHERE uid = ? AND version = ?;
-- If no rows updated → retry (lost update detected)
```

**Timestamp Convention:**
- Drizzle schema: `integer(name, { mode: "timestamp_ms" })` → epoch milliseconds
- better-auth: `integer(name, { mode: "timestamp" })` → epoch seconds
- Migrated from TEXT (ISO 8601) to INTEGER in migration 0006

**Monetary Values:**
- ALL monetary amounts in INTEGER **cents/paise** (migrated from REAL in migration 0005)
- Prevents floating-point rounding errors in financial calculations

**Account Profiles Consolidation:**
- `account_profiles` (originally jsonTable) being merged into `user_profiles`
- Both tables actively written → keep-sync until migration complete
- Next step: Add `billingProfile` typed column to `users` table

### 6.3 Migration History

| Migration | Date | Key Changes |
|-----------|------|-------------|
| 0000 | 2026-03-23 | Initial schema (40+ jsonTable tables) |
| 0001 | 2026-03-28 | Books, generations, voices, studio_queue |
| 0002 | 2026-03-29 | better-auth tables (user, session, account, verification) |
| 0003 | 2026-03-30 | Version column, typed columns, composite indexes |
| 0004 | 2026-03-30 | Voice clone typed columns |
| 0005 | 2026-04-04 | Monetary INTEGER cents conversion |
| 0006 | 2026-04-17 | FK constraints, TEXT→INTEGER timestamps |
| 0007 | 2026-05-20 | Consent, watermark tables; FK fixes |
| 0008 | 2026-05-21 | More FK constraints |
| 0009 | 2026-05-22 | Drop 13 orphaned tables |
| 0010 | 2026-05-23 | Studio payload_json |
| 0011 | 2026-05-24 | Provider-agnostic webhooks |
| 0012 | 2026-05-25 | Dunning events |
| 0013 | 2026-05-26 | Recreate monthly_tokens |

---

## 7. API Route Inventory

### 7.1 Complete Route Table

| Method | Route | Auth | Rate Limit | Purpose |
|--------|-------|:----:|:----------:|---------|
| `*` | `/api/auth/*` | ✅ | 5/min | better-auth proxy (login, signup, OAuth, session) |
| `GET` | `/api/v2/account/bootstrap` | ✅ | 60/min | Get/Create account profile |
| `GET` | `/api/v2/account/profile` | ✅ | 60/min | Get profile |
| `POST` | `/api/v2/account/profile` | ✅ | 60/min | Update profile |
| `GET` | `/api/v2/account/entitlements` | ✅ | 60/min | Plan entitlements |
| `GET` | `/api/v2/account/notifications` | ✅ | 60/min | List notifications |
| `POST` | `/api/v2/account/delete` | ✅ | 60/min | GDPR account deletion |
| `GET` | `/api/v2/account/export` | ✅ | 60/min | GDPR data export |
| `GET` | `/api/v2/characters` | ✅ | 60/min | List voice characters |
| `POST` | `/api/v2/characters` | ✅ | 60/min | Upsert character |
| `DELETE` | `/api/v2/characters/:id` | ✅ | 60/min | Delete character |
| `GET` | `/api/v2/billing/account-summary` | ✅ | 60/min | Full billing summary |
| `POST` | `/api/v2/billing/subscription/create` | ✅ | 60/min | Create subscription |
| `POST` | `/api/v2/billing/subscription/cancel` | ✅ | 60/min | Cancel subscription |
| `POST` | `/api/v2/billing/subscription/pause` | ✅ | 60/min | Pause subscription |
| `POST` | `/api/v2/billing/subscription/resume` | ✅ | 60/min | Resume subscription |
| `GET` | `/api/v2/billing/subscription/status` | ✅ | 60/min | Subscription status |
| `POST` | `/api/v2/billing/coupons/redeem` | ✅ | 60/min | Redeem coupon |
| `POST` | `/api/v2/billing/wallet/vc/convert` | ✅ | 60/min | VF→VC conversion |
| `POST` | `/api/v2/billing/token-pack/checkout-session` | ✅ | 60/min | Buy VF pack |
| `POST` | `/api/v2/billing/vc-token-pack/checkout-session` | ✅ | 60/min | Buy VC pack |
| `POST` | `/api/v2/billing/webhook` | ❌ | 60/min | Razorpay webhooks |
| `POST` | `/api/v2/billing/refund/request` | ✅ | 60/min | Refund request |
| `POST` | `/api/v2/tts/v2/jobs` | ✅ | 10/min | **Create TTS job** |
| `GET` | `/api/v2/tts/v2/jobs/:id` | ✅ | 10/min | Job status + audio |
| `GET` | `/api/v2/tts/v2/jobs/:id/result/audio` | ✅ | 10/min | Raw audio bytes |
| `GET` | `/api/v2/tts/v2/ws` | ✅ | 10/min | WebSocket upgrade |
| `POST` | `/api/v2/tts/studio/synthesize` | ✅ | 10/min | Studio synthesis |
| `POST` | `/api/v2/ai/generate-text` | ✅ | 10/min | AI text generation |
| `POST` | `/api/v2/ai/analyze-script` | ✅ | 10/min | Script analysis |
| `GET` | `/api/v2/voice-clone/status` | ✅ | 15/min | VC availability |
| `GET` | `/api/v2/voice-clone/consent/status` | ✅ | 15/min | Consent status |
| `GET` | `/api/v2/voice-clone/jobs` | ✅ | 15/min | List VC jobs |
| `POST` | `/api/v2/voice-clone/jobs` | ✅ | 15/min | Create VC job |
| `POST` | `/api/v2/voice-clone/consent/record` | ✅ | 15/min | Record consent |
| `POST` | `/api/v2/voice-clone/consent/withdraw` | ✅ | 15/min | Withdraw consent |
| `GET` | `/api/v2/admin/dashboard/summary` | ✅ | 30/min | Admin dashboard |
| `GET` | `/api/v2/admin/users` | ✅ | 30/min | List users |
| `GET` | `/api/v2/admin/billing/subscriptions` | ✅ | 30/min | All subscriptions |
| `GET` | `/api/v2/admin/billing/invoices` | ✅ | 30/min | All invoices |
| `POST` | `/api/v2/admin/billing/credit-adjust` | ✅ | 30/min | Manual wallet adjustment |
| `GET` | `/api/v2/ops/health` | ❌ | 30/min | Liveness probe |
| `POST` | `/api/v2/ops/frontend-errors` | ❌ | 30/min | Error telemetry |

### 7.2 Error Response Envelope

```typescript
// Success
{ ok: true, data: T }

// Error
{ ok: false, error: string, details?: Record, errorCode?: ErrorCode }
```

**Error Codes:**

| Code | HTTP | Usage |
|------|:----:|-------|
| `VALIDATION_ERROR` | 400 | Zod schema failures |
| `AUTH_ERROR` | 401/403 | Missing/invalid auth |
| `RATE_LIMIT` | 429 | Too many requests |
| `PAYMENT_REQUIRED` | 402 | Insufficient VF balance |
| `NOT_FOUND` | 404 | Resource not found |
| `CONFLICT` | 409 | Coupon already redeemed |
| `CONTENT_TOO_LARGE` | 413 | Text/body/audio too large |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | Wrong Content-Type |
| `ACCESS_DENIED` | 403 | Engine not in plan |
| `INTERNAL_ERROR` | 500 | Generic (sanitized) |
| `TTS_PROVIDER_ERROR` | 502 | Vertex AI failure |
| `SERVICE_UNAVAILABLE` | 503 | Checkout locked / VC disabled |

---

## 8. Authentication & Authorization

### 8.1 better-auth Configuration

| Setting | Value |
|---------|-------|
| **Library** | `better-auth@1.6.11` |
| **Database** | Turso/libsql via `LibsqlDialect` |
| **Cookie prefix** | `vf` (custom) |
| **Session expiry** | 7 days (604,800s) |
| **Session refresh** | 12 hours (43,200s) |
| **Concurrent sessions** | Max 5 |
| **Secure cookies** | Always `true` |
| **Password min length** | 12 (production), 8 (dev) |
| **Max failed attempts** | 5 (account lockout) |
| **Email verification** | Required in production |

### 8.2 Auth Providers

| Provider | Status | Configuration |
|----------|--------|---------------|
| **Google OAuth** | ✅ Active | `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` |
| **Email/Password** | ✅ Active | Built-in, with email verification |

### 8.3 Session Validation Chain

```
apiWrapper (API routes):
  1. CORS headers → buildCorsHeaders()
  2. OPTIONS preflight → 204
  3. Content-Type validation (POST/PUT/PATCH must be JSON)
  4. Body size limit (1MB default)
  5. CSRF validation (__Host-csrf-token cookie + x-csrf-token header)
  6. better-auth getSession() → 401 if invalid
  7. Lazy profile sync (5-min cache per uid)
  8. Wallet creation (ON CONFLICT DO NOTHING)
  9. Signup bonus credit (first-time only, idempotent)
  10. Entitlements loading (KV-backed, 30s TTL)
  11. Token limit enforcement (monthly_tokens check)
  12. Execute handler

Auth Guard (SPA routes):
  1. Server-side: requireServerUser() → redirect to /app/login
  2. Client-side: UserContext → optional user check → redirect
```

### 8.4 RBAC System (Admin)

| Role | Permissions |
|------|-------------|
| `super_admin` | All 24 permissions |
| `support` | `users.read`, `support.*`, `audit.read` |
| `billing_admin` | `billing.*`, `accounting.*`, `users.read` |

**24 permission strings:** `users.read`, `users.write`, `coupons.*`, `billing.*`, `support.*`, `audit.*`, `ops.*`, `analytics.read`, `scheduler.*`, etc.

### 8.5 Security Measures

| Measure | Implementation |
|---------|---------------|
| **CSRF** | Double-submit cookie pattern (`__Host-csrf-token` + `X-CSRF-Token`) |
| **CAPTCHA** | Cloudflare Turnstile (fail-closed) |
| **Rate Limit** | WAF edge (60 req/min/IP) + app-level per-endpoint |
| **CSP** | Nonce-based for SSR, locked-down for API |
| **HSTS** | `max-age=31536000; includeSubDomains; preload` |
| **MFA** | TOTP enforcement for admin roles |
| **Session Management** | 5 concurrent max, 12h refresh, account lockout |
| **PII Encryption** | AES-GCM-256 with PBKDF2, per-field dynamic salt |
| **Account Deletion** | GDPR cascade across 25+ tables + data export |

---

## 9. Billing & Subscription System

### 9.1 Plan Summary

| Plan | Key | Monthly ₹ | VF Limit | Text Limit | Engines | Queue | Batch |
|------|:---:|:---------:|:--------:|:----------:|:-------:|:-----:|:-----:|
| **Free** | `free` | ₹0 | 1,000 | 0 | VECTOR | 0 | 0 |
| **Starter** | `starter` | ₹450 | 75,000 | 225,000 | V+P | 5 | 0 |
| **Creator** | `creator` | ₹1,424 | 225,000 | 625,000 | V+P+N | 7 | 0 |
| **Pro** | `pro` | ₹2,849 | 500,000 | 1,025,000 | V+P+N | 10 | 5 |
| **Creator Pro** | `creator_pro` | ₹4,749 | 850,000 | 2,025,000 | V+P+N | 12 | 10 |
| **Business** | `business` | ₹14,999 | 2,000,000 | 5,035,000 | V+P+N | 15 | 15 |

### 9.2 Token Economy

```
VF Consumption Hierarchy:
  1. Plan monthly allowance (resets monthly)
  2. Paid VF balance (purchased packs, signup bonus)
  3. VFF balance (promotions)

Engine Multipliers:
  VECTOR = 1× (1 VF/char)
  PRIME  = 1.5× (1.5 VF/char)
  NOVA   = 2× (2 VF/char)

Wallet Balances:
  ├── vffBalance        → Free VF (promotions)
  ├── paidVfBalance     → Purchased VF (2-month expiry)
  ├── vcFreeBalance     → Free VC minutes
  ├── vcPaidBalance     → Purchased VC minutes
  └── vcSpendableBalance → Computed: vcFree + vcPaid + vcGranted
```

### 9.3 Token Packs

**VF Packs:**

| Pack | VF | ₹ | Benefit | Cost/VF |
|:----:|:--:|:--:|:-------:|:-------:|
| Lite | 5,000 | ₹54 | 0% | ₹0.0108 |
| Essential | 18,000 | ₹164 | 2% | ₹0.0091 |
| Booster | 65,000 | ₹549 | 3% | ₹0.0084 |
| Power | 140,000 | ₹1,099 | 5% | ₹0.0079 |
| Professional | 350,000 | ₹2,749 | 10% | ₹0.0079 |
| Premium | 750,000 | ₹5,499 | 15% | ₹0.0073 |
| Ultimate | 1,500,000 | ₹10,449 | 20% | ₹0.0070 |

**VC Packs:** Starter (55 VC/₹121) → Scale (2,600 VC/₹5,500)

### 9.4 Convenience Fee

| Parameter | Value |
|-----------|-------|
| Fee percent | 2.5% |
| Max cap | ₹100 |
| Razorpay domestic | 2% + 18% GST |
| Razorpay international | 3% + $0.05 flat |

### 9.5 Razorpay Integration

**Required Secrets:**
- `RAZORPAY_KEY_ID` — API key ID
- `RAZORPAY_KEY_SECRET` — API key secret
- `RAZORPAY_WEBHOOK_SECRET` — Webhook HMAC signing secret
- `RAZORPAY_PLAN_IDS` — JSON mapping planKey→Razorpay plan_id

**Webhook Events Handled (12 events):**
`payment.captured`, `payment.failed`, `payment.refunded`, `invoice.paid`, `subscription.activated`, `subscription.charged`, `subscription.cancelled`, `subscription.completed`, `subscription.paused`, `subscription.resumed`, `subscription.updated`

---

## 10. TTS Engine System

### 10.1 The 3 Engines

| Engine | Brand | Vertex AI Model | VF Rate | Vertex Cost/1M chars | Quality |
|--------|-------|----------------|:-------:|:--------------------:|:-------:|
| **VECTOR** | Vector | `gemini-2.5-flash-tts` | **1×** | ~$12 | Standard, Fast |
| **PRIME** | Prime | `gemini-2.5-pro-tts` | **1.5×** | ~$24 | Premium, HQ |
| **NOVA** | NOVA | `gemini-3.1-flash-tts` | **2×** | ~$16 | Ultra, Latest |

### 10.2 Engine Access by Plan

| Plan | VECTOR | PRIME | NOVA |
|------|:------:|:-----:|:----:|
| Free | ✅ | ❌ | ❌ |
| Starter | ✅ | ✅ | ❌ |
| Creator+ | ✅ | ✅ | ✅ |

### 10.3 Vertex AI Multi-Region Architecture

**3 GCP Projects (Americas, Europe, Asia):**

| Project | Regions | RPM/Region |
|---------|---------|:----------:|
| `v-flow-ai-prod-1` (Americas) | us-central1, us-east1, us-west1 | 1,800 |
| `v-flow-ai-prod-2` (Europe) | europe-west1, europe-west4, europe-north1 | 1,800 |
| `v-flow-ai-prod-3` (Asia) | asia-southeast1, asia-east1, australia-southeast1 | 1,800 |

**Region Resolution (3-tier):**
1. `cf.region` (200+ entries in `REGION_TO_GCP`)
2. `cf.country` (50+ entries in `COUNTRY_TO_REGION`)
3. Lat/Lng quadrant fallback → default `us-central1`

**Failover Strategy:**
- In-memory RPM counters (auto-reset 60s)
- Circuit breaker: 3 consecutive failures → unhealthy key (30s cooldown)
- `selectBestKey()` → least-loaded healthy key
- `doTtsRequestWithFailover()` → tries all (project, region) by proximity + load
- KV-backed 429 blocking (60s per project/region/model)

### 10.4 Audio Watermarking Pipeline

**3-layer system:**

| Layer | Type | Application | Audible? |
|-------|------|------------|:--------:|
| 1 | **Forensic** (PCM BPSK) | 17kHz carrier modulated with 64-bit user fingerprint | ❌ Inaudible |
| 2 | **Metadata** (RIFF PRIV) | JSON in WAV RIFF chunk: uid, gen, engine, voice, AI disclosure | ❌ Metadata |
| 3 | **Brand Tone** (audible) | 1200Hz+2400Hz dual-tone at -18dB | ✅ Free tier only |

**Watermark payload:**
```json
{ "u": "user_hash(16)", "g": "genId", "ts": 1234567890,
  "e": "VECTOR", "v": "Kore", "ai": true,
  "rd": "Generated by V-Flow AI",
  "mv": "gemini-2.5-flash-tts",
  "ci": "content-uuid", "cv": null }
```

### 10.5 TTS Generation Paths

| Path | Method | Use Case | Status |
|------|--------|----------|:------:|
| **Sync API** | POST → direct Vertex AI → inline response | Short text (<35K chars) | ✅ Active |
| **Queue** | POST → enqueue → consumer → progress via DO | Long text, batch | ⚠️ Infra exists, producer unused |

---

## 11. Queue, Cron & Background Jobs

### 11.1 Queue Architecture

```
  ┌─────────────────────────────────────────────────────────────────────┐
  │  PRODUCER — JOB_QUEUE.send()                                        │
  │  ⚠️ NEVER CALLED IN CODE — Queue infra exists but unused for TTS   │
  │     (TTS currently synchronous via POST /api/v2/tts/v2/jobs)       │
  └──────────────────────────┬──────────────────────────────────────────┘
                             │
                             ▼
  ┌────────────────────────────────────────────────────────────────────┐
  │                    CLOUDFLARE QUEUE                                 │
  │  ┌─────────────────────────────────────┐                            │
  │  │  vf-tts-jobs                        │                            │
  │  │  max_batch_size: 1, max_retries: 2  │                            │
  │  └───┬───┬───┬───┬─────────────────────┘                            │
  │      │   │   │   │                                                  │
  │      ▼   ▼   ▼   ▼                                                  │
  │  ┌────┐┌────┐┌────┐┌────┐                                          │
  │  │tts:││bll:││cln:││wtr:│                                          │
  │  │batch││wbhk││clnp││mrk │                                          │
  │  └────┘└────┘└────┘└────┘                                          │
  └──────────────────────────┬──────────────────────────────────────────┘
                             │
                             ▼
  ┌─────────────────────────────────────────────────────────────────────┐
  │  CONSUMER — tts-consumer.ts                                         │
  │                                                                     │
  │  handleTtsBatch()           handleBillingWebhook()                  │
  │  ┌─────────────────────┐    ┌─────────────────────┐                │
  │  │ 1. Resolve Vertex   │    │ 1. Parse job payload│                │
  │  │    AI region        │    │ 2. Insert to Turso  │                │
  │  │ 2. Get OAuth2 token │    │ 3. Acknowledge      │                │
  │  │ 3. POST to Vertex AI│    └─────────────────────┘                │
  │  │ 4. Handle 429 retry │                                           │
  │  │ 5. Decode audio     │    cleanupExpiredObjects()                │
  │  │ 6. Apply watermark  │    ┌─────────────────────┐                │
  │  │ 7. Store to R2      │    │ 1. List objects w/  │                │
  │  │ 8. Record in Turso  │    │    pagination       │                │
  │  │    (content_registry)│   │ 2. Check expiresAt  │                │
  │  │ 9. Write KV cache   │    │ 3. Delete if expired│                │
  │  │10. Push to DO       │    └─────────────────────┘                │
  │  └─────────────────────┘                                           │
  │                                                                     │
  │  Each handler retries internally: delays = [5s, 25s]                │
  │  On persistent failure → routes to DLQ                              │
  └──────────────────────────┬──────────────────────────────────────────┘
                             │  Max 2 Queue retries
                             ▼
  ┌─────────────────────────────────────────────────────────────────────┐
  │  DEAD LETTER QUEUE                                                  │
  │  vf-tts-jobs-dlq                                                    │
  │  max_batch_size: 5, max_retries: 0                                  │
  └──────────────────────────┬──────────────────────────────────────────┘
                             │
                             ▼
  ┌─────────────────────────────────────────────────────────────────────┐
  │  DLQ CONSUMER — dlq-consumer.ts                                     │
  │                                                                     │
  │  1. Structured error log (createLogger)                             │
  │  2. Sentry notification (captureException with context)              │
  │  3. Persist to Turso domain_jobs as 'failed' (ON CONFLICT upsert)   │
  │  4. batch.ackAll() — remove from DLQ                                │
  │                                                                     │
  │  ⚠️ No retry inside DLQ — messages have exhausted all attempts     │
  └─────────────────────────────────────────────────────────────────────┘
```

### 11.2 Cron Schedule

| Cron | Time | Tasks |
|:----:|:----:|-------|
| `0 6 * * *` | 06:00 UTC | 1. R2 Cleanup (expired objects, all buckets)<br>2. Abuse Score Decay (auto-unsuspend)<br>3. Payment Dunning (retry failed ops)<br>4. Queue Health Check<br>5. Studio Cleanup (orphaned sessions/presets/artifacts) |

### 11.3 Durable Object: TtsProgressDo

| Property | Value |
|----------|-------|
| **Class** | `TtsProgressDo extends DurableObject` |
| **Scope** | 1 DO per `userId` (deterministic via `idFromName`) |
| **Transport** | WebSocket (wss upgrade) |
| **Max sessions** | 5 per DO (rate-limited, 429) |
| **Persistence** | Ephemeral — Turso/KV is source of truth |
| **Fallback** | KV polling (non-blocking) |

### 11.4 Critical Findings

| Component | Status | Impact |
|-----------|:------:|--------|
| Queue Producer (`JOB_QUEUE.send()`) | ❌ **Never called** | TTS is synchronous, queue unused |
| Billing Reconciliation Cron | ❌ **Not implemented** | No subscription state syncing |
| D1 Cleanup Sweep | ❌ **Not implemented** | `webhook_dedup` accumulates forever |
| Double Retry Layers | ⚠️ Redundant | Queue (2) + in-code (2) = 6 max attempts |
| DO ID Inconsistency | ⚠️ Bug | `idFromName` vs `idFromString` = different DO IDs |

---

## 12. Cloudflare Infrastructure

### 12.1 Service Configuration

| Service | Binding | Details |
|---------|---------|---------|
| **Pages** | — | Project: `v-flow-ai`, build dir: `build/client`, compat date: `2026-06-13` |
| **R2 x4** | `AUDIO_BUCKET`, `BILLING_RECEIPTS`, `VF_WATERMARKS`, `VF_ARTIFACTS` | Object storage (see 12.3) |
| **KV** | `CACHE` | Hot cache: TTS job state, config cache, SSR cache |
| **D1** | `EDGE_DB` | Edge DB: webhook dedup, rate limits, feature flags, abuse scores |
| **DO** | `TTS_PROGRESS_DO` | Real-time TTS progress via WebSocket |
| **Queue** | `JOB_QUEUE` | TTS job processing (vf-tts-jobs + DLQ) |
| **Analytics** | `ANALYTICS` | Dataset: `vf_app_analytics` |
| **Cron** | — | `0 6 * * *` daily maintenance |

### 12.2 Domains

| Domain | Purpose | Deployment |
|--------|---------|-----------|
| `v-flow-ai.com` | Production | Cloudflare Pages |
| `www.v-flow-ai.com` | WWW redirect | Same project |
| `app.v-flow-ai.com` | SPA studio subdomain | Same project |
| `api.v-flow-ai.com` | API subdomain | Same project |
| `staging.v-flow-ai.com` | Staging | Separate Pages project |
| `*.vflowai.pages.dev` | Preview deployments | Auto-generated |

### 12.3 R2 Buckets

| Bucket | Binding | Purpose | Lifecycle |
|--------|---------|---------|-----------|
| `vf-audio-storage` | `AUDIO_BUCKET` | Generated TTS audio | Delete > 30 days |
| `vf-billing-receipts` | `BILLING_RECEIPTS` | Invoice PDFs | Delete > 7 years |
| `vf-watermarks` | `VF_WATERMARKS` | Watermark WAV assets | No auto-expiry |
| `vf-artifacts` | `VF_ARTIFACTS` | Voice clone artifacts | Delete > 90 days |

**Key Convention:** `v<version>/<category>/<uid>/<key>`

### 12.4 Rate Limiting (Dual-Layer)

| Layer | Type | Limit | Period | Scope |
|:-----:|:----:|:-----:|:------:|:------|
| **WAF Edge** | Fixed window | 60 | 60s | Per IP (1 free rule) |
| **In-memory TTS** | Sliding window | 10 | 60s | Per user |
| **In-memory VC** | Sliding window | 15 | 60s | Per user |
| **In-memory Auth** | Sliding window | 5 | 60s | Per IP |
| **In-memory Admin** | Sliding window | 30 | 60s | Per IP |
| **In-memory API** | Sliding window | 60 | 60s | Per IP |
| **In-memory Public** | Sliding window | 30 | 60s | Per IP |
| **In-memory Global** | Sliding window | 60 | 60s | Per user (all endpoints) |

### 12.5 Security Headers

| Header | Value |
|--------|-------|
| `Content-Security-Policy` | Nonce-based for HTML; locked-down `default-src 'none'` for API |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains; preload` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | Camera, mic, geolocation all restricted |
| `Cross-Origin-Opener-Policy` | `same-origin-allow-popups` |
| `Server` | **Deleted** (anti-fingerprinting) |

---

## 13. Frontend Architecture

### 13.1 Route Structure

```
  / (ROOT)
  │
  ├── Landing Page [SSR — SEO-cached, 5min CDN]
  │     └── /landing/:tab (tabbed views: single-voice, multi-voice)
  │
  ├── /billing [SPA — Public Pricing Page]
  │
  ├── /legal [SPA — Legal Center]
  │     └── /legal/:slug (Terms, Privacy, Cookies)
  │
  ├── /offline [SPA — Offline Fallback]
  │
  ├── /upcoming-soon [SPA — Coming Soon Placeholder]
  │
  ├── /robots.txt [SSR — Dynamic Robots.txt]
  │
  ├── /sitemap.xml [SSR — Dynamic Sitemap]
  │
  ├── /app/login [SSR Exception — Login Page with Turnstile]
  │
  ├── * (wildcard) [Legacy Redirect → /app/* or 404]
  │
  └── /app [SPA Shell — Authenticated Workspace]
        │
        └── AppShellLayout (Sidebar + Navigation + ErrorBoundary)
              │
              └── AuthGuard (server: requireServerUser → redirect
              │               client: UserContext → spinner)
                    │
                    ├── /app/studio      → StudioShellV2 (TTS Generation)
                    ├── /app/billing     → BillingCenter (Plans, Wallet,
                    │                        Token Packs, Invoices)
                    ├── /app/voices      → VoicesWorkspace (Voice Library)
                    ├── /app/admin       → AdminPanel (RBAC, Analytics,
                    │                        Billing, GST, Users)
                    ├── /app/settings    → SettingsWorkspace (Appearance,
                    │                        Audio, Privacy, Notifications)
                    ├── /app/runs        → RunsWorkspace (Generation History)
                    ├── /app/profile     → ProfileWorkspace (Stats, Clones)
                    ├── /app/onboarding  → OnboardingFlow (First-time Setup)
                    ├── /app/user-id-setup→ UserIDSetup
                    └── /app/*           → WorkspaceCatchall (404 Coming Soon)

  API ROUTES:
  ┌─────────────────────────────────────────────────────────────────────┐
  │  /api/auth/*       → better-auth proxy (login, signup, OAuth,       │
  │                       session, verify email, reset password)         │
  │                                                                     │
  │  /api/v2/account/* → Account CRUD (profile, bootstrap, export,      │
  │                       delete, notifications, support messages)       │
  │                                                                     │
  │  /api/v2/characters/* → Voice character profiles CRUD               │
  │                                                                     │
  │  /api/v2/billing/* → Razorpay billing (create/cancel/pause/resume   │
  │                       subscription, token packs, VC packs, refund,   │
  │                       webhook handler, coupon redeem)                │
  │                                                                     │
  │  /api/v2/tts/*     → TTS generation (create job, get status,        │
  │                       download audio, WebSocket for progress,        │
  │                       studio synthesize, studio export)              │
  │                                                                     │
  │  /api/v2/ai/*      → AI features (generate text, analyze script,    │
  │                       translate)                                    │
  │                                                                     │
  │  /api/v2/voice-clone/* → Voice cloning pipeline (create job,        │
  │                           list jobs, consent record/withdraw,        │
  │                           artifacts CRUD)                           │
  │                                                                     │
  │  /api/v2/admin/*   → Admin panel (users, billing, coupons, audit,   │
  │                       support, ops, accounting, GST, feature flags, │
  │                       scheduler)                                    │
  │                                                                     │
  │  /api/v2/ops/*     → Health check, contracts, frontend errors       │
  └─────────────────────────────────────────────────────────────────────┘
```

### 13.2 Studio V2 Component Tree

```
StudioShellV2
├── Header
│   ├── EngineDropdown (VECTOR/PRIME/NOVA)
│   ├── QueueToggle
│   └── MobileMenu
├── EditorPane
│   ├── TextArea (100K char limit)
│   ├── ProofreadCluster (spell check)
│   └── CharCounter
├── RightPanel (collapsible)
│   ├── VoicePickerDrawer
│   ├── PresetsPanel
│   ├── SettingsPanel (speed, pitch, stability, style)
│   ├── MixPanel (background music)
│   ├── TranslatePanel
│   └── HistoryPanel
├── GenerationDock (floating bottom bar)
│   ├── StatusIndicator
│   ├── GenerateButton
│   ├── Play/Pause/Stop/Download
│   ├── ProgressBar
│   └── GoogleDriveSave
└── TtsStorageNotice
```

### 13.3 UI Primitive Library

| Component | Source | Description |
|-----------|--------|-------------|
| Avatar, Badge, Button, Card, Chip | Custom | Core primitives |
| Dialog, Popover, Select, Slider, Switch, Tabs, Tooltip | Radix | Accessible components |
| Sheet (Vaul) | vaul | Bottom/mobile sheet |
| cn | clsx+twMerge | Classname utility |
| Skeleton, Spinner, ProgressRing | Custom | Loading states |
| EmptyState, GlassPanel | Custom | Layout primitives |
| RouteErrorBoundary, RouteLoadingShell | Custom | SSR-safe error handling |

---

## 14. State Management

### 14.1 Zustand Store Inventory

| Store | File | Key State | Persistence |
|-------|------|-----------|:-----------:|
| `useUiStore` | `workspace/stores/useUiStore.ts` | activeTab, sidebarMode, theme | Theme from SSR cookies |
| `useAuthStore` | `auth/stores/useAuthStore.ts` | user, authReady, sessionCookieReady | Session cookie |
| `useBillingStore` | `billing/stores/useBillingStore.ts` | couponCode, selectedTokenPack | None |
| `useAudioStore` | `studio/stores/useAudioStore.ts` | audioUrl, liveAudioChunks, queueState | Queue state to localStorage |
| `useRuntimeStore` | `studio/stores/useRuntimeStore.ts` | selectedEngine, voiceCatalogs, backendHealth | None |
| `useStudioStore (v1)` | `studio/stores/useStudioStore.ts` | text, settings, isGenerating, progress | None |
| `useStudioStore (v2)` | `studio/v2/studioStore.ts` | status, progress, audioUrl, errorMessage | None |
| `useCharacterStore` | `characters/stores/useCharacterStore.ts` | characterLibrary[] | localStorage (persist) |
| `useAssistantStore` | `assistant/stores/useAssistantStore.ts` | chatHistory, isChatOpen | None |
| `useProfileStore` | `profile/stores/useProfileStore.ts` | stats, history[], clonedVoices[] | None |
| `settingsStore` | `settings/v2/settingsStore.ts` | appearance, audio, privacy | localStorage (persist) |
| `adminStore` | `admin/v2/adminStore.ts` | AdminTab, metrics, users, billing | None |

### 14.2 State Reset on Logout

`resetAllStores()` clears: billing → assistant → runtime → audio → profile → studio v2

---

## 15. Pricing & Plan Catalog

### 15.1 Complete Pricing Table

| Plan | Monthly ₹ | Annual ₹/mo | Half-Year ₹/mo | First Cycle ₹ | VF/mo | Text/mo |
|:-----|:---------:|:-----------:|:---------------:|:-------------:|:-----:|:-------:|
| **Free** | **₹0** | — | — | ₹0 | 1,000 | 0 |
| **Starter** | **₹450** | — | **₹405** | **₹249** | 75,000 | 225K |
| **Creator** | **₹1,424** | **₹1,274** (-15%) | **₹1,282** (-10%) | ₹1,499 | 225K | 625K |
| **Pro** | **₹2,849** | **₹2,549** (-15%) | **₹2,564** (-10%) | ₹2,999 | 500K | 1.025M |
| **Creator Pro** | **₹4,749** | **₹4,249** (-15%) | **₹4,274** (-10%) | ₹4,999 | 850K | 2.025M |
| **Business** | **₹14,999** | **₹12,749** (-15%) | **₹13,499** (-10%) | ₹14,999 | 2M | 5.035M |

### 15.2 Discount Structure

| Cycle | Discount | Plans |
|:------|:--------:|:------|
| Annual | **-15%** | Creator, Pro, Creator Pro, Business |
| Half-Yearly | **-10%** | All paid plans |
| First Cycle | **-45%** (Starter) | Starter only |

### 15.3 VF Token Pack Pricing

| Pack | VF | ₹ | ₹/VF | Benefit |
|:----:|:--:|:--:|:----:|:-------:|
| Lite | 5K | ₹54 | 0.0108 | 0% |
| Essential | 18K | ₹164 | 0.0091 | 2% |
| Booster | 65K | ₹549 | 0.0084 | 3% |
| Power | 140K | ₹1,099 | 0.0079 | 5% |
| Professional | 350K | ₹2,749 | 0.0079 | 10% |
| Premium | 750K | ₹5,499 | 0.0073 | 15% |
| Ultimate | 1.5M | ₹10,449 | 0.0070 | 20% |

### 15.4 VC Token Pack Pricing

| Pack | VC | ₹ | ₹/VC |
|:----:|:--:|:--:|:----:|
| Starter | 55 | ₹121 | 2.20 |
| Standard | 200 | ₹440 | 2.20 |
| Growth | 500 | ₹1,100 | 2.20 |
| Pro | 1,500 | ₹3,300 | 2.20 |
| Scale | 2,600 | ₹5,500 | 2.12 |

---

## 16. Cost Structure & Limits

### 16.1 Infrastructure Free Tiers & Break Points

| Service | Free Tier | Break Point | Paid Cost |
|---------|:---------:|:-----------:|:---------:|
| **Workers** | 100K req/day | ~1K DAU | $5/mo (Workers Paid) |
| **KV** | 1 GB, 10M reads/mo | ~50K users | $5/mo bundled |
| **D1** | 5 GB, 5M reads/mo, 100K writes/mo | ~10K users | $0.001/M rows |
| **R2** | 10 GB, 10M ops/mo | ~100K users | Pay-as-you-go |
| **Queues** | 1M ops/mo | ~10K users | $0.40/M ops |
| **DO** | 1M req/mo, 400K GB-duration | ~50K users | $0.20/1M req |
| **Cron** | Free with Workers | N/A | $0 |
| **WAF** | 1 rule (10K req/mo) | ~500 users | $5/mo |

### 16.2 Current Cost Breakdown (<500 users)

| Service | Cost | Utilization |
|---------|:----:|:-----------:|
| Cloudflare Workers | **$0** | ~5% of free tier |
| Cloudflare R2 | **$0** | ~10% of 10 GB |
| Cloudflare KV | **$0** | ~1% of 10M reads |
| Cloudflare Queues | **$0** | <1% |
| D1 (EDGE_DB) | **$0** | ~1% of 5M reads |
| Turso DB | **$0** | <1% of 1B reads |
| Vertex AI TTS | **$0-8** | Free quotas |
| Sentry | **$0** | Free 5K events |
| Razorpay | **$0-2** | Fees only |
| **Total** | **~$0-10/mo** | |

### 16.3 Projected Costs at Scale

| Users | Cost | Vertex AI % | Revenue (5% conv.) | Margin |
|:----:|:----:|:-----------:|:------------------:|:------:|
| **1K** | $65/mo | ~80% | $520 | **87.5%** |
| **10K** | $425/mo | ~81% | $5,200 | **91.8%** |
| **100K** | $3,900/mo | ~82% | $52,000 | **92.5%** |
| **1M** | $38,000/mo | ~82% | $520,000 | **92.7%** |

### 16.4 Per-Plan Limits

| Plan | Max Chars/Gen | RPM | Queue Limit | Batch Limit | Max Audio Size |
|:-----|:-------------:|:---:|:-----------:|:-----------:|:--------------:|
| Free | 8,000 | 10 | 0 | 0 | 100 MB |
| Starter | 20,000 | 10 | 5 | 0 | 100 MB |
| Creator | 20,000 | 10 | 7 | 0 | 100 MB |
| Pro | 20,000 | 10 | 10 | 5 | 100 MB |
| Creator Pro | 25,000 | 10 | 12 | 10 | 100 MB |
| Business | 35,000 | 10 | 15 | 15 | 100 MB |

### 16.5 Vertex AI Cost Per Engine

| Engine | $/1M chars | Chars/$ | Cost/1K chars |
|:------|:----------:|:-------:|:-------------:|
| VECTOR | ~$12.00 | 83,333 | ~$0.012 |
| PRIME | ~$24.00 | 41,667 | ~$0.024 |
| NOVA | ~$16.00 | 62,500 | ~$0.016 |

---

## 17. Scaling Roadmap

### 17.1 Infrastructure Scaling Phases

```
  Phase 0: LAUNCH                          Phase 1: GROWTH
  ($0-10/mo)                              ($50-100/mo)
  ┌────────────────────────────┐           ┌────────────────────────────┐
  │  <500 users                │           │  1K-5K users               │
  │  • All services on free    │           │  • Workers Paid ($5/mo)    │
  │    tier                    │           │  • KV config cache ($0)    │
  │  • No optimizations needed │ ──────►   │  • D1 write batching      │
  └────────────────────────────┘           └────────────────────────────┘
           │                                         │
           │                                         │
           ▼                                         ▼
  Phase 2: SCALE                           Phase 3: EXPANSION
  ($200-500/mo)                            ($1K-5K/mo)
  ┌────────────────────────────┐           ┌────────────────────────────┐
  │  5K-50K users              │           │  50K-500K users            │
  │  • Turso Scale ($25/mo)    │           │  • Turso $50/mo            │
  │  • 2nd WAF rule ($5/mo)    │ ──────►   │  • R2 IA tier              │
  │  • D1 upgrade ($1-2/mo)    │           │  • KV paid ($5/mo)        │
  └────────────────────────────┘           │  • DO scaling              │
           │                               └────────────────────────────┘
           │                                         │
           │                                         │
           ▼                                         ▼
  Phase 4: ENTERPRISE
  ($5K-40K/mo)
  ┌────────────────────────────┐
  │  500K-10M+ users           │
  │  • Turso Enterprise        │
  │  • Dedicated GCP TTS       │
  │  • Edge Workers split      │
  └────────────────────────────┘

  GROWTH TRIGGERS:
  ┌────────────────────┬───────────┬──────────────────────────────────┐
  │ Bottleneck         │ Triggers  │ Mitigation                       │
  ├────────────────────┼───────────┼──────────────────────────────────┤
  │ Workers 100K/day   │ ~1K DAU   │ Workers Paid ($5/mo) → 10M/day  │
  │ D1 writes 100K/day │ ~10K users│ Batch writes (5-10x reduction)  │
  │ R2 storage 10GB    │ ~5.7K usrs│ Lifecycle rules + dedup cache   │
  │ KV reads 10M/mo    │ ~50K users│ KV paid bundled ($0 addl)       │
  │ DO requests 1M/mo  │ ~50K users│ $0.20/1M req (negligible)       │
  │ Vertex AI TTS       │ Linear    │ Audio dedup cache (30-50% save) │
  └────────────────────┴───────────┴──────────────────────────────────┘
```

### 17.2 First Bottleneck Triggers

| Bottleneck | Trigger | Mitigation |
|:-----------|:-------:|:-----------|
| Workers 100K req/day | ~1K DAU | Upgrade to Workers Paid ($5/mo) → 10M req/day |
| D1 writes (100K/day) | ~10K users | Batch writes, reduce 5-10× |
| R2 storage (10 GB) | ~5,700 users (7-day audio) | Lifecycle rules + audio dedup cache |
| KV reads (10M/mo) | ~50K users | KV paid bundled ($0) |
| DO requests (1M/mo) | ~50K users | $0.20/1M req |
| Vertex AI TTS | Always scales linearly | Audio dedup cache saves 30-50% |

---

## 18. Security Architecture

### 18.1 Security Layer Map

```
  LAYER 1: INTERNET
     │
     ▼
  ┌─────────────────────────────────────────────┐
  │  Cloudflare WAF  (Edge Network)             │
  │  • DDoS Protection                          │
  │  • Bot Management                           │
  │  • IP Reputation Filtering                  │
  └───────────────────┬─────────────────────────┘
                      │
                      ▼
  ┌─────────────────────────────────────────────┐
  │  Edge Rate Limiting  (Fixed Window)         │
  │  • 60 requests/min per IP                   │
  │  • Blocks floods before hitting Worker      │
  │  • 1 free WAF rule, $5/mo for additional    │
  └───────────────────┬─────────────────────────┘
                      │
                      ▼
  ┌─────────────────────────────────────────────┐
  │  Cloudflare Turnstile CAPTCHA               │
  │  • Applied on ALL auth flows (login/signup) │
  │  • Fail-closed: blocks request if not       │
  │    configured (no pass-through)             │
  │  • Test key in dev: 1x00000000000000000AA   │
  └───────────────────┬─────────────────────────┘
                      │
                      ▼
  ┌─────────────────────────────────────────────┐
  │  CORS Validation                             │
  │  • Explicit origin allowlist (NO wildcards)  │
  │  • Prod: v-flow-ai.com, *.v-flow-ai.com     │
  │  • Dev: localhost:3000-3103                  │
  │  • Preview: *.pages.dev                      │
  │  • Vary: Origin header for proper caching    │
  └───────────────────┬─────────────────────────┘
                      │
                      ▼
  ┌─────────────────────────────────────────────┐
  │  App-Level Rate Limiting (Sliding Window)    │
  │  • TTS: 10/min per user                     │
  │  • Auth: 5/min per IP                       │
  │  • Admin: 30/min per IP                     │
  │  • API: 60/min per IP                       │
  │  • Voice Clone: 15/min per user             │
  │  • Global: 60/min per user (all endpoints)  │
  │  • In-memory (sticky routing assumed)       │
  └───────────────────┬─────────────────────────┘
                      │
                      ▼
  ┌─────────────────────────────────────────────┐
  │  CSRF Protection                             │
  │  • Double-submit cookie pattern              │
  │  • __Host-csrf-token cookie (non-HTTP-only) │
  │  • Validated on all POST/PUT/DELETE/PATCH    │
  │  • 403 response on mismatch                  │
  └───────────────────┬─────────────────────────┘
                      │
                      ▼
  ┌─────────────────────────────────────────────┐
  │  Session Authentication                      │
  │  • better-auth with Turso/libsql adapter     │
  │  • vf.session_token (HTTP-only, secure)      │
  │  • 7-day expiry, 12-hour refresh             │
  │  • Max 5 concurrent sessions per user        │
  │  • MFA (TOTP) enforced for admin roles       │
  │  • Account lockout after 5 failed attempts   │
  │  • Email verification required (production)  │
  └───────────────────┬─────────────────────────┘
                      │
                      ▼
  ┌─────────────────────────────────────────────┐
  │  Input Validation (Zod Schemas)              │
  │  • Every API route validates via Zod         │
  │  • parseJsonBody() + parseSearchParams()     │
  │  • TypeScript compile-time type safety       │
  │  • 20+ schema definitions in requestSchemas  │
  └───────────────────┬─────────────────────────┘
                      │
                      ▼
  ┌─────────────────────────────────────────────┐
  │  Content Security Policy (CSP)               │
  │  SSR HTML: nonce-based                       │
  │    script-src 'strict-dynamic'               │
  │    connect-src: wss, CF, Razorpay, Turso     │
  │  API responses: locked-down                  │
  │    default-src 'none'; style-src 'none'      │
  └───────────────────┬─────────────────────────┘
                      │
                      ▼
  ┌─────────────────────────────────────────────┐
  │  Output Sanitization (XSS Prevention)        │
  │  • DOMPurify for HTML rendering              │
  │  • Input encoding for all user-generated     │
  │    content in UI                             │
  └───────────────────┬─────────────────────────┘
                      │
                      ▼
  ┌─────────────────────────────────────────────┐
  │  HSTS + Security Headers                     │
  │  • HSTS: 1 year, includeSubDomains, preload  │
  │  • X-Content-Type-Options: nosniff           │
  │  • X-Frame-Options: DENY                    │
  │  • Permissions-Policy: locked-down           │
  │  • COOP: same-origin-allow-popups            │
  │  • Server header: deleted (anti-fingerprint) │
  └───────────────────┬─────────────────────────┘
                      │
                      ▼
  ┌─────────────────────────────────────────────┐
  │  Audit Logging & Monitoring                  │
  │  • Sentry error tracking (server + client)   │
  │  • Admin audit events (admin_audit_events)   │
  │  • Abuse flag scoring with auto-decay        │
  │  • Cloudflare Analytics Engine dataset       │
  │  • 24 permission RBAC for admin actions      │
  └─────────────────────────────────────────────┘
```

### 18.2 CSP Policy

**HTML responses (SSR with nonce):**
```
default-src 'self'
script-src 'self' 'strict-dynamic' https://challenges.cloudflare.com
style-src 'self' 'unsafe-inline'
img-src 'self' data: blob:
connect-src 'self' wss: https://challenges.cloudflare.com https://*.razorpay.com https://*.turso.io https://*.googleapis.com
base-uri 'self'
object-src 'none'
frame-src 'self' https://challenges.cloudflare.com https://*.razorpay.com
frame-ancestors 'none'
form-action 'self'
```

**API responses (locked down):**
```
default-src 'none'; style-src 'none'; frame-ancestors 'none'
```

### 18.3 CORS Origins

**No wildcards — every origin explicitly listed:**
- Production: `v-flow-ai.com`, `www.v-flow-ai.com`, `app.v-flow-ai.com`, `staging.v-flow-ai.com`
- Dev: `localhost:3000-3103`, `127.0.0.1:3000-3103`
- Preview: `vflow-ai.pages.dev`

### 18.4 PII Encryption

| Parameter | Value |
|-----------|-------|
| **Algorithm** | AES-GCM-256 |
| **Key Derivation** | PBKDF2 (100K iterations) |
| **Salt** | Dynamic 16-byte per encryption |
| **Format** | `[saltBase64]:[ivBase64]:[ciphertext]` |
| **Key Source** | `VF_PII_ENCRYPTION_SECRET` env var |

---

## 19. Known Issues & Technical Debt

### 19.1 Critical Issues (P0)

| # | Issue | File | Impact | Status |
|:-:|-------|------|--------|:------:|
| 1 | **Queue Producer Never Called** | `db gap` | Queue infra exists but unused; long text >35K chars rejected instead of queued | ⚠️ Active |
| 2 | **Watermark Engine Hardcoded** | `tts-consumer.ts` | NOVA audio marked as PRIME in watermark + content_registry | ⚠️ Active |
| 3 | **DO ID Inconsistency** | `tts-consumer.ts` vs `api.v2.tts.ts` | `idFromName(uid)` vs `idFromString(wsUserId)` = different DO IDs | ⚠️ Active |
| 4 | **Starter First-Cycle Pricing** | `plans.ts` | `firstCycleInr: 249` but no UI surface for ₹249 offer | ⚠️ Active |
| 5 | **Billing Reconciliation Missing** | `daily.ts` | No subscription state reconciliation cron | ⚠️ Active |
| 6 | **D1 Cleanup Sweep Missing** | `daily.ts` | `webhook_dedup`, `rate_limit_counters` accumulate forever | ⚠️ Active |

### 19.2 High Issues (P1)

| # | Issue | File | Impact |
|:-:|-------|------|--------|
| 7 | **KV Preview ID Placeholder** | `wrangler.jsonc` | `preview_id: "preview-kv"` breaks local `pages dev` |
| 8 | **D1 Database ID Placeholder** | `wrangler.jsonc` | `database_id: "vf-edge-data"` — needs real UUID |
| 9 | **Double Retry Layers** | `tts-consumer.ts` + Queue config | 2 Queue retries × 3 in-code attempts = 6 max on persistent errors |
| 10 | **Account Profiles Dual-Write** | `schema.ts` | Both `user_profiles` and `account_profiles` actively written |
| 11 | **MainApp God Component** | `MainApp.tsx` | 800+ lines, `eslint-disable exhaustive-deps`, 20+ useState |
| 12 | **Visualizer Memory Leak** | `Visualizer.tsx` | Resize listener never removed |
| 13 | **Billing Email Templates Orphaned** | `receipt.ts`, `payment-confirmation.ts`, `payment-failed.ts` | Never imported anywhere |

### 19.3 Medium Issues (P2)

| # | Issue | Impact |
|:-:|-------|--------|
| 14 | `free_exception` type in TS union but code path removed | Type confusion |
| 15 | Turnstile dev key `1x0000000000000000000000000000000AA` in `vars` | Placeholder |
| 16 | `VITE_SENTRY_DSN` commented out in `.env.production` | No client error tracking |
| 17 | Site-lock worker has dead config (`SITE_LOCK_PROTECTED_HOSTS` never referenced) | Dead code |
| 18 | `studio:cleanup` capped at 50 iterations per bucket | May leave orphans |
| 19 | No audio deduplication cache (env vars exist but logic isn't wired) | Missed cost saving |
| 20 | `BILLING_INTRODUCTORY_OFFERS` is empty array | No intro offers surfaced |

---

## 20. Optimization Opportunities

### 20.1 Prioritized Optimization Matrix

| Priority | Optimization | Savings at 10K | Savings at 1M | Effort | Risk |
|:---------|:-------------|:--------------:|:-------------:|:------:|:----:|
| 🔴 P0 | **TTS Audio Dedup Cache** | **$500/mo** | **$10-20K/mo** | 2-3 days | Low |
| 🟡 P1 | **KV Config Cache** (plans/voices/engines) | **$25/mo** | $250/mo | 2 hours | Low |
| 🟡 P1 | **Default VECTOR Engine in UI** | $100/mo | $5K/mo | 1 day | Low |
| 🟡 P1 | **Increase Chunk Target (3200→4000)** | $30/mo | $3K/mo | 0.5 day | Low |
| 🟡 P1 | **WAF Edge Rate Limiting** | $5/mo | $50/mo | 30 min | None |
| 🟢 P2 | **D1 Write Batching** | Prevents bottleneck | Required at 10K | 2 days | Low |
| 🟢 P2 | **R2 Lifecycle Belt-and-Suspenders** | Prevents storage creep | $10-15/mo | 1 day | None |
| 🟢 P2 | **Queue Producer Wiring** | Enables async TTS | Enables long text | 3 days | Medium |

### 20.2 Cost Savings Waterfall at 10K Users

```
  ┌──────────────────────────────────────────────────────────────────────────┐
  │                    COST SAVINGS WATERFALL at 10K USERS                   │
  │                                                                          │
  │     $347/mo                                                              │
  │     BASELINE COST                                                        │
  │       │                                                                  │
  │       │  -$25/mo    KV Config Cache (plans, engines, voices in KV)       │
  │       │  (7%)       Reduces Turso reads by 30%                           │
  │       ▼                                                                  │
  │     $322/mo                                                              │
  │       │                                                                  │
  │       │  -$100/mo   Audio Deduplication Cache                            │
  │       │  (31%)      SHA-256 hash (text+voice+speed+engine)               │
  │       ▼             15-30% expected hit rate, saves Vertex AI calls       │
  │     $222/mo                                                              │
  │       │                                                                  │
  │       │  -$50/mo    Default VECTOR Engine in UI                          │
  │       │  (23%)      Cheapest engine (1x vs 1.5x/2x VF cost)              │
  │       ▼             Reduces average cost per generation                   │
  │     $172/mo                                                              │
  │       │                                                                  │
  │       │  -$15/mo    Chunk Size Optimization (3200 → 4000 chars)          │
  │       │  (9%)       Reduces Vertex AI API calls by 10-20%                │
  │       ▼                                                                  │
  │     $157/mo                                                              │
  │     OPTIMIZED COST (55% REDUCTION)                                       │
  │                                                                          │
  │     Savings by priority:                                                  │
  │       P0: Audio Cache      $100/mo                                       │
  │       P1: KV Config Cache   $25/mo                                       │
  │       P1: Default Engine    $50/mo                                       │
  │       P1: Chunk Size        $15/mo                                       │
  │       P2: D1 Batching      Prevents bottleneck                           │
  └──────────────────────────────────────────────────────────────────────────┘
```

### 20.3 Gross Margin Trajectory

| Metric | Current | Optimized |
|:-------|:-------:|:---------:|
| **Cost per paid user/mo** | $1.20 | $0.54 |
| **Cost per free user/mo (capped)** | $0.012 | $0.006 |
| **10K margin** | 91.8% | **96.3%** |
| **1M margin** | 92.7% | **97.1%** |

---

## Appendix A: Environment Variable Inventory

### A.1 Core Secrets (Set via `wrangler pages secret put`)

| Secret | Purpose | Required |
|--------|---------|:--------:|
| `BETTER_AUTH_SECRET` | Auth signing key (min 32 chars) | ✅ |
| `RAZORPAY_KEY_ID` | Razorpay API key ID | ✅ |
| `RAZORPAY_KEY_SECRET` | Razorpay API key secret | ✅ |
| `RAZORPAY_WEBHOOK_SECRET` | Webhook HMAC signing secret | ✅ |
| `TURSO_DATABASE_URL` | Turso/libsql DB URL | ✅ |
| `TURSO_AUTH_TOKEN` | Turso auth token | ✅ |
| `TURNSTILE_SECRET_KEY` | CAPTCHA verification | ✅ |
| `TURNSTILE_SITE_KEY` | CAPTCHA widget | ✅ |
| `GCP_PROJECT_1_API_KEY` | Vertex AI project 1 | ✅ |
| `GCP_PROJECT_2_API_KEY` | Vertex AI project 2 | ✅ |
| `GCP_PROJECT_3_API_KEY` | Vertex AI project 3 | ✅ |
| `GOOGLE_SERVICE_ACCOUNT_KEY` | Vertex AI SA JSON | ✅ |
| `GOOGLE_CLIENT_ID` | Google OAuth | ✅ |
| `GOOGLE_CLIENT_SECRET` | Google OAuth | ✅ |
| `VF_PII_ENCRYPTION_SECRET` | PII encryption key | ✅ |

### A.2 Config Vars

| Variable | Default | Purpose |
|----------|---------|---------|
| `TURSO_DB_URL` | `libsql://...turso.io` | DB URL |
| `BETTER_AUTH_URL` | `http://localhost:3100/api/auth` | Auth callback |
| `CORS_ORIGIN` | Localhost origins | Dev CORS |
| `ADMIN_EMAILS` | `admin1@vflowai.com` | Admin list |
| `AUDIO_CACHE_TTL_DAYS` | `7` | Audio cache TTL |
| `VF_LOG_LEVEL` | `warn` | Log level |

### A.3 Feature Flags

| Flag | Default | Purpose |
|------|:-------:|---------|
| `VF_STUDIO_MODE` | `native` | Studio rendering mode |
| `VF_ADMIN_OPS_MODE` | `native` | Admin mode |
| `VF_VOICE_CLONE_MODE` | `native` | Voice clone mode |
| `VF_ACCOUNT_BILLING_MODE` | `native` | Billing mode |

---

## Appendix B: Key Constants

| Constant | Value | Location |
|:---------|:-----:|:---------|
| `SIGNUP_BONUS_VF` | 1,000 | `plans.ts` |
| `CONVENIENCE_FEE_PERCENT` | 2.5% | `plans.ts` |
| `CONVENIENCE_FEE_MAX_INR` | ₹100 | `plans.ts` |
| `VF_VC_CONVERSION_RATE` | Env var | `billing service` |
| `TTS_CACHE_KV_TTL` | 604,800s (7 days) | `tts service` |
| `TTS_STORAGE_DURATION_DAYS` | 7 days | `r2-native.ts` |
| `MAX_TEXT_CHARS` | 35,000 | `api.v2.tts.ts` |
| `MAX_AUDIO_SIZE_BYTES` | 100 MB | `audio-download.ts` |
| `MAX_BODY_SIZE` | 1 MB | `apiWrapper.ts` |
| `SESSION_EXPIRY_SECONDS` | 604,800 (7 days) | `better-auth.ts` |
| `SESSION_REFRESH_INTERVAL` | 43,200 (12 hours) | `better-auth.ts` |
| `MAX_CONCURRENT_SESSIONS` | 5 | `better-auth.ts` |
| `MAX_FAILED_PASSWORDS` | 5 | `better-auth.ts` |
| `DO_MAX_SESSIONS` | 5 | `TtsProgressDo.ts` |
| `PASSWORD_MIN_LENGTH_PROD` | 12 | `better-auth.ts` |
| `PASSWORD_MIN_LENGTH_DEV` | 8 | `better-auth.ts` |

---

## Appendix C: Build & Run Commands

| Command | Purpose | Flags |
|---------|---------|-------|
| `npm run dev` | Dev server (port 3100) | 8GB heap + 16 threads |
| `npm run build` | Production build | SPA shell gen |
| `npm run typecheck` | TypeScript check | — |
| `npm run lint` | ESLint | — |
| `npm run test:ci` | Vitest (single thread) | 30s timeout |
| `npm run deploy` | Build + Pages deploy | — |
| `npm run doctor` | Node + Copilot config verification | — |
| `npm run cf:typegen` | Generate CF env types | — |
| `npm run analyze` | Bundle analysis | rollup-plugin-visualizer |
| `npm run e2e:smoke` | Playwright smoke tests | launch/md/full modes |
| `npm run perf:lighthouse` | Lighthouse audit | — |

---

*This document was generated from 10 parallel deep-dive research agents spanning project structure, database schema, API routes, frontend architecture, auth, billing, TTS engines, queue/cron/DO, Cloudflare infrastructure, and cost/limits analysis. All data sourced from live codebase at commit time.*
