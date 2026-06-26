# Data Distribution Architecture

> Last updated: 2026-06-25 (Sub-Agent 2: Database & Auth Distribution Specialist)

## Overview

V-Flow AI uses a multi-tier data storage architecture optimized for cost (free-tier maximization), performance (edge caching), and correctness (transactional source of truth).

```
┌─────────────────────────────────────────────────────────────┐
│                     Turso (libsql)                           │
│              Source of Truth — Transactional                  │
│  User data │ Billing │ Auth │ Voice Clones │ Generations     │
└──────────────────────┬──────────────────────────────────────┘
                       │
          ┌────────────┼────────────┐
          ▼            ▼            ▼
    ┌──────────┐ ┌──────────┐ ┌──────────┐
    │   D1     │ │   KV     │ │   R2     │
    │ Edge DB  │ │ Hot Cache│ │ Object   │
    │          │ │          │ │ Storage  │
    │ Dedup    │ │ Configs  │ │ Audio    │
    │ Rate Lmt │ │ Entitle  │ │ Receipts │
    │ Abuse    │ │ Tokens   │ │ Watermark│
    │ Audit    │ │ Flags    │ │ Artifacts│
    │ Flags    │ │          │ │          │
    └──────────┘ └──────────┘ └──────────┘
```

## Data Ownership Matrix

| Data Domain | Turso | D1 | KV | R2 | Auth (better-auth) |
|---|---|---|---|---|---|
| **User profiles** | ✅ Source of truth | ❌ | ❌ | ❌ | ❌ |
| **Auth sessions** | ✅ (via libsql adapter) | ❌ | ❌ | ❌ | 🔑 Managed |
| **OAuth state** | ✅ (via libsql adapter) | ❌ | ❌ | ❌ | 🔑 Managed |
| **Password hashes** | ✅ | ❌ | ❌ | ❌ | 🔑 Managed |
| **Wallet balances** | ✅ Source of truth | ❌ | ❌ | ❌ | ❌ |
| **Billing invoices** | ✅ Source of truth | ❌ | ❌ | ❌ | ❌ |
| **Billing receipts** | ✅ Metadata only | ❌ | ❌ | ✅ Permanent archive | ❌ |
| **Webhook dedup** | ⏳ Legacy (migrating) | ✅ Edge source of truth | ❌ | ❌ | ❌ |
| **Rate limit counters** | ❌ | ✅ High-frequency | ❌ | ❌ | ❌ |
| **Abuse scoring** | ❌ | ✅ High-frequency | ❌ | ❌ | ❌ |
| **Feature flags** | ⏳ Legacy (migrating) | ✅ Source of truth | ✅ Cache layer | ❌ | ❌ |
| **Audit log events** | ❌ | ✅ Write-once | ❌ | ❌ | ❌ |
| **Plan configs** | ❌ | ❌ | ✅ Cache (300s TTL) | ❌ | ❌ |
| **Engine configs** | ❌ | ❌ | ✅ Cache (300s TTL) | ❌ | ❌ |
| **Entitlements** | ✅ Source of truth | ❌ | ✅ Cache (30s TTL) | ❌ | ❌ |
| **Vertex AI tokens** | ❌ | ❌ | ✅ Cache (55min) | ❌ | ❌ |
| **TTS consumer cache** | ❌ | ❌ | ✅ Cache (varies) | ❌ | ❌ |
| **Generated audio** | ❌ | ❌ | ❌ | ✅ Permanent | ❌ |
| **Watermark WAVs** | ❌ | ❌ | ❌ | ✅ Permanent | ❌ |
| **Voice clone artifacts** | Metadata only | ❌ | ❌ | ✅ Permanent | ❌ |
| **Billing receipts (files)** | ❌ | ❌ | ❌ | ✅ Permanent | ❌ |

## Service Details

### 1. Turso — Transactional Source of Truth

**Role:** Primary relational database. All user-facing transactional data lives here.

**Tables (in `schema.ts`):**
- `user_profiles`, `wallets`, `account_*` — User accounts and settings
- `user`, `session`, `account`, `verification` — better-auth (managed by libsql adapter)
- `voices`, `voice_clone_jobs`, `voice_clone_artifacts`, `voice_clone_consent` — Voice management
- `generations`, `tts_generation_history`, `studio_*` — Generation history and studio
- `billing_*` — Invoices, subscriptions, coupons, transactions
- `watermark_*`, `content_registry` — Compliance and watermarking
- `admin_audit_events`, `admin_*` — Admin operations
- `billing_webhook_events` — **LEGACY** (webhook dedup migrating to D1)
- `admin_config` — **LEGACY** (feature flags migrating to D1 + KV)
- `kv_store` — **⚠️ Should migrate to Cloudflare KV**

**Connection:** libsql client with `getTursoClient()`, timeout handling, retry support.

**Constraints:**
- Free tier: 500MB storage, 5 concurrent connections, 1M row reads/month
- Must minimize row reads for plan configs, engine configs — these are now KV-cached

### 2. D1 — Edge Database (Free Tier)

**Role:** High-frequency, low-latency edge operations that don't need relational features. Ephemeral or write-once data.

**Tables (in `d1/client.ts`):**

| Table | Purpose | Write Pattern | Read Pattern | Retention |
|---|---|---|---|---|
| `webhook_dedup` | Webhook idempotency | ~50/day per event | On every webhook | 24h (TTL) |
| `rate_limit_counters` | Burst rate limiting | On every API call | On every API call | Window-based |
| `admin_feature_flags` | Runtime config | ~1/day (admin) | On every check | Permanent |
| `abuse_flags` | Abuse scoring | ~10/day per user | ~100/day per user | Indefinite |
| `audit_log` | Compliance/security | < 1000/day | ~50/day (admin) | Permanent |

**Connection:** D1 binding via `getEdgeDB(env)`. Raw SQL (no ORM).

**Free tier limits:** 5M rows read/month, 100K writes/month, 1GB storage.

### 3. KV — Hot Cache (Free Tier)

**Role:** Globally distributed cache for read-heavy, rarely-changed data. Survives cold starts.

**Cache entries:**

| Key Pattern | What | TTL | Hit Rate Estimate | Turso Reads Saved |
|---|---|---|---|---|
| `cache:ent:*` | Entitlements per user | 30s | ~90% | ~30% (high read) |
| `cache:consent:*` | Voice clone consent check | 30s | ~95% | ~95% (write-rare) |
| `cache:config:plans` | All plan configs | 300s | ~99% | ~30% of all Turso reads |
| `cache:config:engines` | Engine display names | 300s | ~99% | Significant (per-TTS) |
| `cache:config:engine_rates` | VF cost rates | 300s | ~99% | Significant (per-TTS) |
| `feature_flag:*` | Feature flags | 1 year | ~99% | ~all (migrated) |
| `vertex:*` | Vertex AI tokens/routing | 55min | ~99% | N/A (external API) |

**Connection:** KV namespace `CACHE` via `getKv()` or `env.CACHE`.

**Free tier limits:** 100K reads/day, 1K writes/day, 1GB storage.

### 4. R2 — Object Storage (Free Tier)

**Role:** Permanent object storage exclusively. NOT used as a cache layer.

**Buckets:**

| Bucket | Binding | Content | Expiry Policy | Size Estimate |
|---|---|---|---|---|
| `vf-audio-storage` | `AUDIO_BUCKET` | Generated TTS audio files | 30 days (lifecycle) | ~10GB/mo |
| `vf-billing-receipts` | `BILLING_RECEIPTS` | JSON billing receipts | 7 years (regulatory) | ~100MB/yr |
| `vf-watermarks` | `VF_WATERMARKS` | Watermark WAV templates | Permanent | ~50MB |
| `vf-artifacts` | `VF_ARTIFACTS` | Voice clone artifacts | 30 days | ~5GB/mo |
| `vflow-payloads` | `R2_BUCKET` | Legacy/backup payloads | Permanent | ~1GB |

**Connection:** R2 bindings via `env.AUDIO_BUCKET`, `env.BILLING_RECEIPTS`, etc.

**Free tier limits:** 10GB storage, 10M reads/month, 1M writes/month.

### 5. better-auth — Authentication

**Role:** Authentication framework with libsql/Turso adapter.

**Data flow:**
- Sessions → Turso `session` table (via libsql adapter)
- OAuth accounts → Turso `account` table (via libsql adapter)
- Verification tokens → Turso `verification` table (via libsql adapter)
- User records → Turso `user` table (via libsql adapter)

**No auth data in D1 or R2.** Auth data is purely transactional and needs FK support.

## Migration Roadmap

| Priority | Migration | Status | Effort | Risk |
|---|---|---|---|---|
| P0 | Webhook dedup: Turso → D1 | 🔄 Documented | Low | None (dual-write) |
| P0 | Feature flags: D1 source + KV cache | ✅ Complete | Low | None (KV-first) |
| P1 | KV config cache: plans, engines, rates | ✅ Complete | Low | None (cache-only) |
| P2 | `kv_store` Turso table → Cloudflare KV | 📋 Planned | Medium | Moderate |
| P2 | Audit log: Turso `admin_audit_events` → D1 | 🔄 Partial | Low | None (append-only) |
| P3 | Remove Turso `billing_webhook_events` | 📋 Planned | Low | Low (validate D1 first) |
| P3 | Remove Turso `admin_config` | 📋 Planned | Low | Low (validate D1 first) |

## Tier Scaling (Monthly Costs at Scale)

| Tier | Users | Turso | D1 | KV | R2 | Total |
|---|---|---|---|---|---|---|
| Launch | 0-1K | Free ($0) | Free ($0) | Free ($0) | Free ($0) | **$0** |
| Growth | 1K-10K | $9-$29 | $0-$5 | $0-$5 | $0-$5 | **$9-$44** |
| Scale | 10K-100K | $29-$99 | $5-$25 | $5-$25 | $5-$50 | **$44-$199** |
| Enterprise | 100K-1M | $99-$299 | $25-$50 | $25-$50 | $50-$100 | **$199-$499** |
| Mass | 1M-10M | $299-$999 | $50-$200 | $50-$200 | $100-$500 | **$499-$1,899** |
