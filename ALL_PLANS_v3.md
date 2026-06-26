# V-Flow AI — Master Overhaul Plan v3
**Date:** 2026-06-25 | **Author:** Solo Dev (rease@v-flow-ai.com) | **Status:** EXECUTION-READY

---

## Table of Contents
1. [Executive Summary](#1-executive-summary)
2. [Current State Assessment](#2-current-state-assessment)
3. [Framework & Architecture Decision](#3-framework--architecture-decision)
4. [Database Load Distribution Strategy](#4-database-load-distribution-strategy)
5. [Engine Consolidation](#5-engine-consolidation)
6. [Pricing Redesign (Single Truth)](#6-pricing-redesign)
7. [Razorpay Billing & Refund Policy](#7-razorpay-billing--refund-policy)
8. [Legal & Deepfake Compliance](#8-legal--deepfake-compliance)
9. [Admin Panel Expansion](#9-admin-panel-expansion)
10. [Free Tier Cost Optimization](#10-free-tier-cost-optimization)
11. [Codebase Cleanup](#11-codebase-cleanup)
12. [Execution Phases](#12-execution-phases)

---

## 1. Executive Summary

### What We're Doing
Complete overhaul of V-Flow AI as a **solo-developer-friendly**, **cost-optimized**, **legally compliant** TTS SaaS with:
- 3 engines only (Vector, Prime, Prime V2)
- Single pricing truth across landing + studio + admin
- Razorpay for all billing with strict refund policy
- EU AI Act + India IT Rules compliance
- Full admin panel with all controls
- $0/month operating cost at 1K users

### Key Decisions Made
| Decision | Choice | Rationale |
|----------|--------|-----------|
| **Framework** | React Router v8 (pure RR8) | Already on RR8, mature, CF Pages native |
| **Node.js** | 22.x (current) | LTS, matches `engines` field, CF Workers compatible |
| **Primary DB** | Turso (500M reads/month free) | 3.3× more reads than D1, 100 databases |
| **Edge Cache** | D1 (5M reads/day free) | Webhook dedup, rate limits, feature flags |
| **Audio Storage** | R2 (10GB free, zero egress) | Audio delivery at $0 bandwidth cost |
| **Hot Cache** | KV (100K reads/day free) | Rate limiting, session store, hot config |
| **Auth** | better-auth (Google + Email) | Already implemented, libsql adapter |
| **Payments** | Razorpay (sole provider) | India market, 2% fee, native invoices |
| **AI Backend** | Gemini (free tier) | Flash TTS free, Pro TTS free tier |
| **Hosting** | Cloudflare Pages + Workers | Free unlimited bandwidth |
| **Cost Target** | $0 at 1K users | Within all free tiers |

---

## 2. Current State Assessment

### What's Already Good
- **3 engines only** (VECTOR, PRIME, PRIME_V2) — matches requirement exactly
- **Razorpay is sole provider** — Stripe fully removed
- **3-layer watermark system** — strong (8/10) compliance score
- **better-auth** with Google OAuth + email — working
- **Turso primary** + D1 cache — optimal architecture already in place
- **RR8 hybrid SSR/SPA** — production-ready
- **44 DB tables** — comprehensive schema

### What Needs Fixing
| Issue | Priority | Effort |
|-------|----------|--------|
| **Launcher plan exists** (not in pricing spec) | P0 | 1 hour |
| **First-time offer missing** (Starter INR 249 first month) | P0 | 2 hours |
| **Credit packs not defined** in plans.ts | P0 | 3 hours |
| **Voice cloning packs not defined** | P0 | 2 hours |
| **Novel/Library remnants in schema** | P0 | 1 hour |
| **Zero AI disclosure on landing page** | P0 | 2 hours |
| **Admin missing GST/Tax, Feature Flags, System Health** | P1 | 8 hours |
| **No refund policy in ToS** | P1 | 2 hours |
| **No Razorpay invoice branding** | P1 | 3 hours |
| **Redundant files in root** | P2 | 1 hour |

---

## 3. Framework & Architecture Decision

### RECOMMENDATION: Stay with React Router v8 (Pure RR8)

**Why NOT migrate:**
| Alternative | Why NOT |
|-------------|---------|
| Next.js | Adds SSR complexity, Vercel lock-in, worse CF Pages support |
| Remix | RR8 IS Remix (merged). No gain from switching |
| Astro | SPA parts do not benefit, adds build complexity |
| SvelteKit | Rewrite entire frontend = weeks of work |

**Why RR8 is optimal for solo dev:**
1. **Already running** — zero migration cost
2. **CF Pages native** — `@cloudflare/vite-plugin` handles Workers
3. **Hybrid SSR+SPA** — landing SSR for SEO, studio SPA for speed
4. **Single codebase** — landing + studio + admin in one project
5. **React 19** — latest concurrent features
6. **Minimal maintenance** — framework handles routing, SSR, code splitting

**Node.js 22.x** — Keep current version. LTS, supports OpenSSL 3.5, native fetch, and matches CF Workers compatibility. No reason to change.

---

## 4. Database Load Distribution Strategy

### Architecture: Turso (Primary) + D1 (Edge Cache) + R2 (Storage) + KV (Hot)

```
TURSO (Primary DB) — 500M reads/month | 10M writes/month | 5GB
  User accounts & sessions (better-auth)
  Studio data, generation history, voice presets
  Billing subscriptions, wallets, transactions
  Support conversations, notifications
  Voice clone jobs & consent records
  Admin audit logs

D1 (Edge Cache) — 5M reads/day | 100K writes/day | 5GB
  Feature flags & A/B test config
  Plan limits & voice catalog (read-heavy, slow-write)
  Webhook event deduplication (Razorpay)
  Rate limit counters (per-user windows)
  Turnstile/CSRF token validation

R2 (Object Storage) — 10GB free | 10M reads/month | ZERO egress
  Generated TTS audio files (MP3/WAV)
  User uploaded content
  Database backups (.sql.gz)
  Export archives
  WARNING: Do NOT CDN TTS audio (1-2% cache hit = waste)
  Serve directly from R2 with signed URLs

KV (Hot Cache) — 100K reads/day | 1K writes/day | 1GB
  Rate limit counters (1 write per user per hour)
  API response cache (voice list, plan details)
  Hot config (feature flags, engine status)
  Session store (better-auth sessions)
```

### Cost Projections
| Users | Monthly Cost | Key Bottleneck |
|-------|-------------|----------------|
| **100** | **$0** | None — well within all free tiers |
| **1,000** | **$0** | KV write limit (mitigate: use D1 for writes) |
| **5,000** | **$0-$5** | Workers daily limit, R2 storage |
| **10,000** | **$5-$35** | Workers ($5), R2 ops, Turso writes |
| **50,000** | **$50-$150** | Turso writes, Gemini, R2 ops |

---

## 5. Engine Consolidation

### Already Done — 3 Engines Only

| Engine | Model | VF Rate | Plans | Status |
|--------|-------|---------|-------|--------|
| **VECTOR** | `gemini-2.5-flash-tts` | 1x | All (Free+) | Active |
| **PRIME** | `gemini-2.5-pro-tts` | 1.5x | Starter+ | Active |
| **PRIME_V2** | `gemini-3.1-flash-tts` | 2x | Creator+ | Active |

### Voice Cloning
- OpenVoice (Modal runtime) — keep for voice cloning feature
- Stem separation (Demucs) — keep for speaker isolation
- These are separate from TTS engines — they are voice cloning utilities

### Engine Access Matrix

| Engine | Free | Starter | Creator | Pro | Scale |
|--------|------|---------|---------|-----|-------|
| VECTOR | Yes | Yes | Yes | Yes | Yes |
| PRIME | No | Yes | Yes | Yes | Yes |
| PRIME_V2 | No | No | Yes | Yes | Yes |

---

## 6. Pricing Redesign (Single Truth)

### 6.1 Subscription Plans

| Plan | Monthly | Renewal | Annual/mo | VF/month |
|------|---------|---------|-----------|----------|
| Free | INR 0 | N/A | N/A | 1,000 |
| Starter | INR 450 | INR 450 | N/A (excluded) | 75,000 |
| Creator | INR 1,499 | INR 1,424 | INR 1,274 | 225,000 |
| Pro | INR 2,999 | INR 2,849 | INR 2,549 | 500,000 |
| Scale | INR 4,999 | INR 4,749 | INR 4,249 | 850,000 |

**Key Rules:**
- Starter first-time offer: **INR 249 first month** (45% off INR 450)
- Sign-Up bonus: **Free 1,000 VF** for all new users
- Renewal discount: **5% off** for Creator, Pro, Scale monthly
- Annual plans: **15% off** — Starter excluded (intentional upsell)
- Annual pricing: Creator INR 15,288/yr, Pro INR 30,588/yr, Scale INR 50,988/yr

### 6.2 Credit Packs (Top-Ups — One-Time Purchases, 2-month validity)

| Pack Name | Price | VF Credits |
|-----------|-------|------------|
| Mini | INR 49 | 5,000 VF |
| Starter | INR 149 | 18,000 VF |
| Boost | INR 499 | 65,000 VF |
| Power | INR 999 | 1,40,000 VF |
| Pro Pack | INR 2,499 | 3,50,000 VF |
| Scale Pack | INR 4,999 | 7,50,000 VF |

### 6.3 Voice Cloning Packs (2-month validity)

| Pack Name | Price | Minutes |
|-----------|-------|---------|
| Voice Starter | INR 110 | 55 min |
| Voice Standard | INR 400 | 200 min |
| Voice Growth | INR 1,000 | 500 min |
| Voice Pro | INR 3,000 | 1,500 min |
| Voice Scale | INR 5,000 | 2,600 min |

---

## 7. Razorpay Billing & Refund Policy

### 7.1 Billing Architecture
- **Subscriptions**: Razorpay Subscriptions API (recurring billing)
- **Credit Packs**: Razorpay Orders API (one-time payments)
- **Voice Cloning Packs**: Razorpay Orders API (one-time payments)
- **Invoices**: Razorpay native invoices with V-Flow AI branding
- **Webhooks**: `billing:webhook` queue consumer

### 7.2 Refund Policy (Solo Developer — Minimize Outgoing Payments)

> **Philosophy:** Store credit first, refund last. Bank supports fewer outgoing payments.

#### Policy Summary
| Scenario | Policy | Action |
|----------|--------|--------|
| **Unused subscription** (within 7 days of first sub) | Full refund | Razorpay normal refund |
| **Unused subscription** (after 7 days) | Store credit only | Add VF credits to wallet |
| **Credit packs** | No refund | Credit packs are non-refundable |
| **Voice cloning packs** | No refund | Non-refundable once started |
| **Billing error** | Full refund | Immediate correction |
| **Duplicate charge** | Full refund | Automatic detection via webhooks |
| **Subscription cancellation** | No refund for current period | Access until period ends |
| **Annual plan cancellation** | Pro-rated store credit only | No cash refund |

#### Refund Flow
```
User requests refund
  -> Check if within 7-day cooling period
    -> YES: Process normal refund (free, 5-7 days)
    -> NO: Offer store credit (VF credits to wallet)
      -> User accepts: Add credits, no outgoing payment
      -> User refuses: Escalate to support (case-by-case)

NEVER process instant refunds (INR 7.99-14.99 fee + outgoing payment)
```

### 7.3 Razorpay Invoice Branding
- Brand name: "V-Flow AI"
- Logo: V-Flow AI logo (upload to Razorpay Dashboard)
- Business address: [Your registered address]
- GSTIN: [If applicable]
- Terms: Link to refund policy
- Contact: support@v-flow-ai.com

### 7.4 Webhook Events to Handle
| Event | Action |
|-------|--------|
| `payment.captured` | Grant credits / activate subscription |
| `payment.failed` | Notify user, dunning logic |
| `subscription.activated` | Grant plan access |
| `subscription.charged` | Extend/refresh access |
| `subscription.pending` | Send retry reminder |
| `subscription.halted` | Suspend access, notify |
| `subscription.cancelled` | Revoke access at period end |
| `refund.created` | Deduct credits if applicable |
| `invoice.paid` | Generate tax invoice |

---

## 8. Legal & Deepfake Compliance

### 8.1 Current Compliance Score: 5.5/10
- Technical watermarking: 8/10 (3-layer system exists)
- Legal disclosures: 1/10 (zero on landing page)
- Target: 7.5/10 after P0 fixes (3 hours of work)

### 8.2 P0 — Immediate (This Week)

| # | Task | Effort | Compliance Gap |
|---|------|--------|----------------|
| 1 | Add AI disclosure banner to landing page | 1 hr | EU AI Act Art. 50 |
| 2 | Add "AI-Generated" badge to audio player | 30 min | EU AI Act Art. 50 |
| 3 | Add ToS/Privacy/AI Disclosure links to footer | 30 min | Legal requirement |
| 4 | Add age notice (18+) near signup CTA | 30 min | BIPA compliance |
| 5 | Verify SynthID NOT stripped in post-processing | 1 hr | R11 finding |

### 8.3 Watermark System (Already Implemented)
| Layer | Type | Purpose |
|-------|------|---------|
| Layer 1 | RIFF/ID3 metadata | Machine-readable provenance |
| Layer 2 | 17kHz forensic carrier | Survives format conversion |
| Layer 3 | Dual-tone audible (1200+2400Hz) | User-facing proof |
| Extra | SHA-256 content fingerprint | Tamper detection |

### 8.4 Required Legal Documents
| Document | What It Must Cover |
|----------|-------------------|
| **Terms of Service** | AI disclosure, prohibited uses, voice biometric consent, watermark integrity, government cooperation |
| **Privacy Policy** | Voice data collection, Gemini API processing, retention periods, DPDP/GDPR/BIPA compliance |
| **AI Disclosure** | How AI is used, what data is processed, user rights |
| **Refund Policy** | As defined in section 7.2 above |

---

## 9. Admin Panel Expansion

### Current Tabs (6)
| Tab | Status | Features |
|-----|--------|----------|
| Today | Active | Dashboard overview |
| Users | Active | User management |
| Runtime | Active | Engine status, ops |
| Money | Active | Billing overview |
| Coupons | Active | Coupon management |
| Safety | Active | Notices, RBAC |

### Missing Tabs to Add
| Tab | Priority | Features |
|-----|----------|----------|
| **Billing Control** | P0 | Manual credit grant, plan overrides, refund processing, invoice history |
| **GST/Tax Records** | P1 | GST reports, tax invoices, filing helpers |
| **Feature Flags** | P1 | Toggle features globally, per-plan, per-user |
| **System Health** | P1 | CF Workers usage, R2 storage, Turso/D1 metrics, Gemini API quota |
| **Support/Tickets** | P1 | User conversations, message history, response tracking |
| **Content Moderation** | P2 | Abuse reports, content flagging, takedown requests |
| **Analytics** | P2 | User growth, revenue, TTS usage, conversion rates |

---

## 10. Free Tier Cost Optimization

### Solo Developer Monitoring Stack
| Tool | Free Tier | What It Monitors |
|------|-----------|------------------|
| Cloudflare Analytics | Unlimited | Request count, errors, latency |
| Workers Logs | 200K events/day | Function invocations, CPU time |
| D1 Dashboard | Free | Row reads/writes, storage |
| R2 Dashboard | Free | Storage, operations |
| Turso Dashboard | Free | Row reads/writes, connections |
| Sentry | 5K events/month | Frontend + backend errors |
| BetterStack | 5 uptime checks | Uptime monitoring |

---

## 11. Codebase Cleanup

### Files to Move to _recycle/
- `nul` (root)
- Temp test outputs (`test-output-*.txt`)
- Old error logs (`tsc_*.txt`, `*.err`)
- Duplicate scripts (`run-test.*`, `do_test.sh`)
- Old plans (`ALL_PLANS_v1.md`, `ALL_PLANS_v2.md`)

### Code to Remove
- Novel/Library remnants in schema.ts
- Published book references in account/service.ts
- R2 key for published chapters
- Unused admin components (UserManagementPanel, CouponsPanel)

---

## 12. Execution Phases

### Phase 1: Novel/Library Cleanup + Pricing (1-2 hours)
- Remove `books` table from schema.ts
- Remove `library_*` table references
- Remove `publishedChapterAudioKey` from r2Keys.ts
- Remove `book-chapter` from generation types
- Remove `launcher` plan from plans.ts
- Update plan config with new pricing values
- Add credit pack definitions
- Add voice cloning pack definitions

### Phase 2: Legal Compliance P0 (2-3 hours)
- Add AI disclosure banner to landing page
- Add "AI-Generated" badge to audio player
- Add ToS/Privacy links to landing footer
- Add age notice (18+) to signup
- Update legal content with deepfake compliance
- Update refund policy in ToS

### Phase 3: Billing & Refund Policy (3-4 hours)
- Update Razorpay invoice branding config
- Implement refund policy logic
- Add store credit refund flow
- Update webhook handlers for new events
- Test subscription lifecycle

### Phase 4: Admin Panel Expansion (6-8 hours)
- Add Billing Control tab
- Add GST/Tax Records tab
- Add Feature Flags tab
- Add System Health tab
- Add Support/Tickets tab
- Clean up unused admin components

### Phase 5: Codebase Cleanup (1-2 hours)
- Move redundant files to `_recycle/`
- Remove temp test outputs
- Clean up root directory
- Update .gitignore

### Phase 6: Verification & Deployment (2-3 hours)
- Type check all changes
- Lint all changes
- Build verification
- Browser verification (landing page, pricing, admin)
- Deploy to Cloudflare Pages

---

*Plan generated by DEV-AGENT on 2026-06-25. Ready for execution.*
