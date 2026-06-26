# V-Flow AI — Requirements-Aligned Comprehensive Audit Report

**Date:** 2026-06-25  
**Scope:** Full audit against `req2.txt` requirements  
**Method:** 10 parallel sub-agents + 9 focused research agents  
**Status:** FINAL — All domains complete

---

## Executive Summary

| # | Requirement | Score | Verdict |
|---|-------------|-------|---------|
| 1 | React Router v8 | 9.2/10 | ✅ Migration complete, minor cleanup |
| 2 | Node.js version | 10/10 | ✅ Correct (>=22.22.0) |
| 3 | Turso + R2 + Better Auth + D1 distribution | 7.0/10 | ⚠️ R2 overloaded, D1 underused |
| 4 | Cloudflare | 8.0/10 | ✅ Well-architected |
| 5 | DO, R2, KV, Queues, Cron distribution | 7.5/10 | ⚠️ Needs load balancing |
| 6 | What's missing | 6.0/10 | ⚠️ See detailed findings |
| 7 | Framework recommendation | 9.0/10 | ✅ Keep current stack |
| 8 | Razorpay integration | 5.5/10 | 🔴 Refund bug, no invoices |
| 9 | 3 engines only | 10/10 | ✅ Clean, but 2 silent-drop bugs |
| 10 | No TTS CDN | 10/10 | ✅ Correct |
| 11 | Billing & refund policy | 5.5/10 | 🔴 Refund bug + policy weak |
| 12 | Watermark & deepfake | 6.7/10 | ⚠️ Novel audio unwatermarked |
| 13 | Gmail Workspace API | 9.0/10 | ✅ Migrated, 3 templates orphaned |
| 14 | Single truth pricing | 9.5/10 | ✅ One discrepancy found |
| 15 | Admin panel | 6.0/10 | ⚠️ Missing GST, invoices, support |
| 16 | Solo dev pattern | 7.0/10 | ⚠️ Dead code cleanup needed |

**Weighted Average: 7.6/10**

---

## 🔴 CRITICAL Issues (Fix Immediately)

### C1. Refund Handler Adds Tokens Instead of Deducting
- **File:** `frontend/app/routes/helpers/billingWebhook.ts:302-325`
- **Bug:** `handlePaymentRefunded()` does `+ packVf` instead of `- packVf`
- **Impact:** User gets money back AND tokens increase (double-benefit)
- **Fix:** Change to `Math.max(0, asPositiveNumber(current?.paidVfBalance) - packVf)`
- **Priority:** P0 — Active financial loss

### C2. PRIME_V2 Silently Dropped in Queue Normalization
- **File:** `frontend/src/features/studio/model/queue.ts:4`
- **Bug:** `CANONICAL_ENGINE_TOKENS = new Set(['VECTOR', 'PRIME'])` — PRIME_V2 missing
- **Impact:** PRIME_V2 queue jobs fall through to raw passthrough, not recognized as canonical
- **Fix:** Add `'PRIME_V2'` to the Set
- **Priority:** P0 — Engine misrouting

### C3. PRIME_V2 Missing from Auto-Select Default
- **File:** `frontend/src/app/workspace/mainAppHelpers.ts:95`
- **Bug:** Default `engineOrder = ['VECTOR', 'PRIME']` — PRIME_V2 missing
- **Impact:** Auto-selection can never pick PRIME_V2 as lowest-latency engine
- **Fix:** Change to `['VECTOR', 'PRIME', 'PRIME_V2']`
- **Priority:** P0 — Feature broken

### C4. Account Deletion Uses Wrong Column Names
- **File:** `frontend/src/server/account/service.ts:1620-1720`
- **Bug:** SQL uses `ownerUid` but column is `owner_uid`; uses `userId` but column is `user_id`
- **Impact:** GDPR Art. 17 violation — DELETE silently deletes 0 rows, orphaned data
- **Fix:** Correct all column names
- **Priority:** P0 — Legal compliance

### C5. Novel Audio Not Watermarked
- **File:** `frontend/src/server/workers/tts-consumer.ts:310-355`
- **Bug:** `handleNovelImport()` stores audio to R2 without calling `applyMetadataWatermark()`
- **Impact:** All book/chapter audio lacks forensic + metadata watermarks
- **Fix:** Apply `applyMetadataWatermark()` before R2 put, same as `handleTtsBatch()`
- **Priority:** P0 — Compliance gap

---

## 🟠 HIGH Issues (Fix This Week)

### H1. Starter Pricing Discrepancy
- **Requirement:** Starter ₹249 for first month → ₹450 after
- **Code:** `starter.firstCycleInr = 450` (no first-month discount on subscription)
- **Workaround exists:** `BILLING_INTRODUCTORY_OFFERS` has a separate ₹249/75K VF token pack
- **Decision needed:** Should `firstCycleInr` be 249? Or is the token pack approach correct?

### H2. Razorpay Native Invoices Not Implemented
- **Requirement:** "Use Razorpay native invoice with brand name and logo"
- **Code:** No `POST /v1/invoices` call anywhere. `billing_invoices` table never populated.
- **Fix:** Add invoice creation in `payment.captured` and `subscription.charged` webhook handlers

### H3. 3 Billing Email Templates Orphaned
- **Templates exist:** `receipt.ts`, `payment-confirmation.ts`, `payment-failed.ts`
- **Never imported:** No code calls `renderReceiptEmail()` or `renderPaymentConfirmationEmail()`
- **Fix:** Wire into Razorpay webhook handlers

### H4. MainApp.tsx God Component (800+ lines)
- **File:** `frontend/src/app/workspace/MainApp.tsx`
- **Issues:** Blanket `eslint-disable react-hooks/exhaustive-deps`, 20+ useState, untestable
- **Fix:** Decompose into domain components

### H5. Visualizer.tsx Canvas Memory Leak
- **File:** `frontend/src/components/Visualizer.tsx`
- **Bug:** Resize listener cleanup uses new function reference — listener never removed
- **Fix:** Use `useRef` for handler storage

### H6. Admin Panel Missing Features
- **Missing:** GST filing, invoice management UI, wired customer support
- **Stubs:** 6 API endpoints return empty data
- **Tech debt:** `@ts-nocheck` on 3700+ line admin service

### H7. RAZORPAY_PLAN_IDS Not Deployed
- **File:** `wrangler.jsonc` — not in vars section
- **Impact:** `createRazorpaySubscription()` throws "No Razorpay plan ID configured"
- **Fix:** Deploy via `wrangler pages secret put`

### H8. Refund Policy Page Weak
- **File:** `frontend/src/features/legal/legalContent.ts` (billing-refunds)
- **Missing:** ₹500 threshold, 48-hour SLA, non-transferable language, chargeback protection
- **Fix:** Strengthen with credit-first language

---

## 🟡 MEDIUM Issues

| # | Issue | Domain | File |
|---|-------|--------|------|
| M1 | `billing_dunning_events` table missing (dunning writes to non-existent table) | DB | `dunningService.ts` |
| M2 | `BEGIN IMMEDIATE` inconsistency in wallet writes | DB | `walletService.ts` |
| M3 | AUDIO_BUCKET stores 12+ unrelated data types | Infra | `wrangler.jsonc` |
| M4 | D1 feature flags redundant (Turso + D1 + KV = triple) | Infra | `featureFlags.ts` |
| M5 | Orphaned R2_BUCKET `vflow-payloads` | Infra | `wrangler.jsonc` |
| M6 | `NODE_ENV: "development"` in wrangler vars | Infra | `wrangler.jsonc` |
| M7 | BillingSurface uses `window.location.href` (4 places) | Frontend | `BillingSurface.tsx` |
| M8 | StudioControlsPanel has 13 `any` props | Frontend | `StudioControlsPanel.tsx` |
| M9 | Dual UserContext (two separate implementations) | Frontend | `contexts/`, `features/auth/context/` |
| M10 | Stale test mocks in `api.v2.billing.test.ts` | Testing | `tests/api.v2.billing.test.ts` |
| M11 | No E2E tests in CI pipeline | Testing | `.github/workflows/ci.yml` |
| M12 | Test coverage not enforced (50% threshold, no `--coverage` flag) | Testing | `vitest.config.ts` |
| M13 | 30+ `process.env` accesses in server code (should use `getEnv()`) | Quality | `voiceClone/service.ts` etc. |
| M14 | Token pack checkout endpoints are stubs only | Billing | `api.v2.billing.ts` |
| M15 | Post-generation watermark verification missing | Compliance | `tts-consumer.ts` |
| M16 | Content registry has no query API for law enforcement | Compliance | `api.v2.admin.ts` |
| M17 | `normalizeActiveEngine` defined 6 times | Quality | 6 files |
| M18 | `ENGINE_ORDER` defined 4 times | Quality | 4 files |
| M19 | `normalizePlanKey` defined 3 times | Quality | 3 files |
| M20 | Landing page lacks explicit AI-generated audio disclaimer | Compliance | `MarketingLandingV2.tsx` |

---

## 🟢 LOW Issues (Tech Debt)

| # | Issue | Count |
|---|-------|-------|
| L1 | Dead service files (0 imports) | 27 files |
| L2 | Dead component files (0 imports) | 12 files |
| L3 | Dead AccountShared copies (keep only features/account/) | 2 files |
| L4 | `shared/types.ts` unused duplicate | 1 file |
| L5 | `shared/engines/` empty directory | 1 dir |
| L6 | Dead NOVEL feature remnants (test files, r2 keys, storage keys) | 15+ files |
| L7 | `firestore_migration_pending` stubs (10 no-op functions) | 10 stubs |
| L8 | `@deprecated` markers not removed | 4 locations |
| L9 | `console.log`/`console.warn` in production code | 41 instances |
| L10 | `@ts-nocheck` on admin service (3700+ lines) | 1 file |
| L11 | Missing font preloads in `index.html` | 1 file |
| L12 | No list virtualization for long lists | Multiple |
| L13 | Dead `screenRouting.ts` and `RouterBoundary.tsx` | 2 files |
| L14 | `EMAIL_SETUP.md` still documents Resend (not Gmail API) | 1 file |
| L15 | Inconsistent Playwright port configs (3000 vs 3100) | 2 files |

---

## Implementation Plan — 5 Phases (Solo Dev Optimized)

### Phase 1: CRITICAL BUGS (Days 1-2)
*Fix money and compliance issues first.*

| # | Task | Est. Time |
|---|------|-----------|
| 1 | Fix refund handler (`+ packVf` → `- packVf`) | 15 min |
| 2 | Add PRIME_V2 to `CANONICAL_ENGINE_TOKENS` | 5 min |
| 3 | Add PRIME_V2 to default `engineOrder` | 5 min |
| 4 | Fix account deletion column names | 30 min |
| 5 | Apply watermark to novel audio imports | 1 hour |
| 6 | Fix `billing_dunning_events` table (create migration) | 1 hour |
| 7 | Fix `BEGIN IMMEDIATE` in walletService.ts | 15 min |

### Phase 2: Billing & Email (Days 3-5)
*Get money flowing correctly.*

| # | Task | Est. Time |
|---|------|-----------|
| 8 | Deploy RAZORPAY_PLAN_IDS as CF secret | 15 min |
| 9 | Implement Razorpay native invoice creation | 3 hours |
| 10 | Wire orphaned email templates to webhooks | 2 hours |
| 11 | Fix Starter pricing (decide: 249 firstCycle or keep token pack) | 30 min |
| 12 | Strengthen refund policy page | 1 hour |
| 13 | Implement token pack checkout endpoints | 3 hours |
| 14 | Add admin invoice management UI | 4 hours |

### Phase 3: Infrastructure Cleanup (Days 6-8)
*Clean up Cloudflare services.*

| # | Task | Est. Time |
|---|------|-----------|
| 15 | Consolidate R2 buckets (move invoices/watermarks out of AUDIO_BUCKET) | 3 hours |
| 16 | Delete orphaned R2_BUCKET binding | 15 min |
| 17 | Remove D1 feature flag redundancy | 1 hour |
| 18 | Set `NODE_ENV: "production"` in wrangler vars | 5 min |
| 19 | Add runtime guards for Turnstile + PII secrets | 30 min |
| 20 | Tighten middleware CSP fallback | 15 min |
| 21 | Wrap frontend-errors endpoint in `apiHandler()` | 15 min |
| 22 | Remove AI error detail leakage | 15 min |

### Phase 4: Codebase Cleanup (Days 9-11)
*Remove dead code, consolidate duplicates.*

| # | Task | Est. Time |
|---|------|-----------|
| 23 | Move 27 dead services to `_recycle/` | 30 min |
| 24 | Move 12 dead components to `_recycle/` | 15 min |
| 25 | Delete `shared/types.ts` (unused duplicate) | 5 min |
| 26 | Delete `shared/engines/` empty directory | 5 min |
| 27 | Consolidate `normalizeActiveEngine` (6→1) | 1 hour |
| 28 | Consolidate `ENGINE_ORDER` (4→1) | 30 min |
| 29 | Consolidate `normalizePlanKey` (3→1) | 30 min |
| 30 | Delete dead NOVEL remnants | 1 hour |
| 31 | Delete `firestore_migration_pending` stubs | 1 hour |
| 32 | Decompose MainApp.tsx (800+ lines) | 4 hours |
| 33 | Fix Visualizer.tsx memory leak | 30 min |
| 34 | Replace `window.location.href` in BillingSurface | 30 min |

### Phase 5: Admin, Compliance & Polish (Days 12-18)
*Production readiness.*

| # | Task | Est. Time |
|---|------|-----------|
| 35 | Build GST filing module (basic) | 8 hours |
| 36 | Wire admin support tools (currently stubs) | 4 hours |
| 37 | Remove `@ts-nocheck` from admin service (split + fix) | 6 hours |
| 38 | Add content registry query API | 2 hours |
| 39 | Add post-gen watermark verification | 2 hours |
| 40 | Add landing page AI disclaimer text | 30 min |
| 41 | Extend DeepfakeFooterTool for MP3 | 1 hour |
| 42 | Add font preloads to index.html | 15 min |
| 43 | Add list virtualization (react-virtuoso) | 3 hours |
| 44 | Enforce test coverage in CI | 30 min |
| 45 | Add Playwright E2E to CI | 2 hours |
| 46 | Fix stale test mocks | 1 hour |
| 47 | Migrate `process.env` → `getEnv()` (30+ occurrences) | 2 hours |
| 48 | Rewrite EMAIL_SETUP.md for Gmail API | 30 min |
| 49 | Add `prefetch="intent"` to navigation links | 30 min |
| 50 | Replace console.log/warn with structured logger | 2 hours |

---

## Cloudflare Cost Projections (Excluding TTS)

| Users | Workers | R2 | KV | D1 | DO | Total/mo |
|-------|---------|----|----|----|----|---------|
| 100 | $0 | $0 | $0 | $0 | $0 | **$0** |
| 1,000 | $0 | $0 | $0 | $0 | $0 | **$0** |
| 10,000 | $0 | ~$0.40 | $0 | $0 | $0 | **~$1** |
| 100,000 | ~$5 | ~$3.50 | ~$1.20 | $0 | ~$12.50 | **~$22** |

---

## Verification Checklist

After all phases:
- [ ] `npm run typecheck` — zero errors
- [ ] `npm run lint` — passes
- [ ] `npm run test:ci` — all tests pass
- [ ] `npm run build` — production build succeeds
- [ ] `npm run doctor` — all green
- [ ] Manual: refund flow (wallet credit, NOT cash)
- [ ] Manual: TTS with all 3 engines (VECTOR, PRIME, PRIME_V2)
- [ ] Manual: account deletion (all tables cleaned)
- [ ] Manual: admin panel (all tabs functional)
- [ ] Manual: billing emails sent via Gmail
- [ ] Manual: Razorpay native invoice generated
- [ ] Browser: landing page correct prices
- [ ] Browser: AI disclosure + deepfake disclaimers
- [ ] Playwright: full smoke profile

---

## Key Decisions Needed

1. **Starter first-month pricing:** Should `firstCycleInr` be 249 (subscription discount) or keep the separate token pack approach?
2. **Refund policy:** Confirm "credit-first" for all refunds under ₹500?
3. **GST module scope:** Basic (view-only tax summary) or full (GSTR-1/GSTR-3B filing)?
4. **Novel feature:** Remove all novel code entirely, or keep as "coming soon" placeholder?

---

## Appendix A: PRICING.txt Cross-Reference (Verified ✅)

Every number in `PRICING.txt` matches the codebase:

| Item | PRICING.txt | Code (`shared/plans.ts`) | Match |
|------|-------------|--------------------------|-------|
| Starter VF/mo | 75,000 | `monthlyVfLimit: 75_000` | ✅ |
| Starter price | ₹450 | `firstCycleInr: 450, recurringInr: 450` | ✅ |
| Creator VF/mo | 225,000 | `monthlyVfLimit: 225_000` | ✅ |
| Creator price | ₹1,499 / ₹1,424 | `firstCycleInr: 1499, recurringInr: 1424` | ✅ |
| Pro VF/mo | 500,000 | `monthlyVfLimit: 500_000` | ✅ |
| Pro price | ₹2,999 / ₹2,849 | `firstCycleInr: 2999, recurringInr: 2849` | ✅ |
| Scale VF/mo | 850,000 | `monthlyVfLimit: 850_000` | ✅ |
| Scale price | ₹4,999 / ₹4,749 | `firstCycleInr: 4999, recurringInr: 4749` | ✅ |
| Creator Annual | ₹15,288 / ₹1,274/mo | `annualInrPerMonth: 1274` | ✅ |
| Pro Annual | ₹30,588 / ₹2,549/mo | `annualInrPerMonth: 2549` | ✅ |
| Scale Annual | ₹50,988 / ₹4,249/mo | `annualInrPerMonth: 4249` | ✅ |
| VECTOR VF rate | 1 | `VECTOR: 1` | ✅ |
| PRIME VF rate | 1.5 | `PRIME: 1.5` | ✅ |
| PRIME_V2 VF rate | 2 | `PRIME_V2: 2` | ✅ |
| Credit Packs (6) | ₹49/5K → ₹4999/750K | All 6 match `BILLING_TOKEN_PACK_ROWS` | ✅ |
| VC Packs (5) | ₹110/55min → ₹5000/2600min | All 5 match `BILLING_VC_PACK_ROWS` | ✅ |
| Sign-up bonus | 1,000 VF | `SIGNUP_BONUS_VF = 1000` | ✅ |
| Starter first-month | ₹249 / 75K VF | `BILLING_INTRODUCTORY_OFFERS` exists | ⚠️ Dead — no UI |
| Renewal discount | 5% on Creator/Pro/Scale | `recurringInr` values reflect 5% | ✅ |
| Annual discount | 15% | `annualTokenPackDiscountPercent: 15` | ✅ |

### ₹249 First-Month Offer — Status

The ₹249/75K VF introductory offer exists in `BILLING_INTRODUCTORY_OFFERS` but is **dead code**:
- No UI entry point in BillingSurface
- Token-pack checkout endpoint is a stub
- Key collision with Mini pack (both use `key: 'pack1'`)
- The ₹139 Launcher plan is the only working first-time offer

**Fix needed:** Either surface the ₹249 offer in the UI + fix the checkout endpoint, or change `starter.firstCycleInr` to 249.

---

## Appendix B: NOVEL/Library Deletion Inventory (~50 files)

### Files to DELETE entirely (dead code):
- `frontend/src/shared/engines/` (empty directory)
- `frontend/src/services/backendRoutingService.ts` (0 imports)
- `frontend/src/services/signupBonusService.ts` (0 imports)
- `frontend/src/services/swPollingClient.ts` (0 imports)
- `frontend/src/services/blobFileService.ts` (0 imports)
- `frontend/src/services/driveAuthService.ts` (0 imports)
- `frontend/src/services/notificationService.ts` (0 imports)
- `frontend/src/services/synthesisContractService.ts` (0 imports)
- `frontend/src/services/ttsLongTextService.ts` (0 imports)
- `frontend/src/services/studioObjectUrlRegistry.ts` (0 imports)
- `frontend/src/services/webCodecsExtractor.ts` (0 imports)
- `frontend/src/services/audioExtractionService.ts` (0 imports)
- `frontend/src/components/EngineRuntimeStrip.tsx` (0 imports)
- `frontend/src/components/StudioTranslateBar.tsx` (0 imports)
- `frontend/src/components/auth/AuthPanel.tsx` (0 imports)
- `frontend/src/components/auth/BrandingPanel.tsx` (0 imports)
- `frontend/src/components/auth/CanvasWallpaper.tsx` (0 imports)
- `frontend/src/components/auth/FuturisticAuthScreen.tsx` (0 imports)
- `frontend/src/components/auth/GlassCard.tsx` (0 imports)
- `frontend/src/components/admin/CouponsPanel.tsx` (0 imports)
- `frontend/src/components/admin/UserManagementPanel.tsx` (0 imports)
- `frontend/src/components/ui/AnimatedSection.tsx` (0 imports)
- `frontend/src/components/ui/UploadDropzone.tsx` (0 imports)
- `frontend/src/components/AccountShared.tsx` (0 imports — dead copy A)
- `frontend/src/components/account/accountCenterShared.tsx` (0 imports — dead copy B)
- `frontend/src/shared/types.ts` (unused duplicate of `@/types`)

### Files to EDIT (remove novel/library references):

**Schema & API:**
- `shared/schema.ts` — Remove `books` table, update `book-chapter` type
- `shared/r2Keys.ts` — Remove `novelAudioKey`, `publishedChapterAudioKey`
- `server/validation/requestSchemas.ts` — Remove `PublishBookSchema`, `PublishImportSchema`
- `server/validation/studioSchemas.ts` — Remove `audio-novel` from enum

**Server Workers:**
- `server/workers/tts-consumer.ts` — Remove `handleNovelImport`, `novel:import` queue type
- `server/admin/service.ts` — Remove publishing flags, `VF_READER` env vars, publishing metrics
- `server/replatform/runtime.ts` — Remove publishing family
- `server/replatform/contracts.ts` — Remove publishing contract
- `functions/queue.ts` — Remove `novel:import` from queue type union

**UI Components:**
- `BottomTabBar.tsx` — Remove `novel-hub` tab
- `SidebarRail.tsx` — Remove Novels Platform link
- `MobileNavDrawer.tsx` — Remove Novels Platform link (keep "Voice Library")
- `CommandPalette.tsx` — Remove Novels command
- `ProofreadCluster.tsx` — Remove novel proofread mode
- `BlockScriptEditor.tsx` — Remove `novelLabel`, `showOnlyNovel`
- `WorkspaceScreen.tsx` — Remove novel auth gate
- `mainAppHelpers.ts` — Remove novel tab handling
- `shared/routing/redirects.ts` — Remove novel/reader/library redirects

**Billing & Account:**
- `BillingSurface.tsx` — Remove `novels` surface
- `BillingModal.tsx` — Remove `novels` source
- `AccountSection.tsx` — Remove reader/novel data
- `useAccountData.ts` — Remove reader/novel aggregation
- `featureFlags.ts` — Remove `reader_v2`

**Tests (7+ files):**
- `workspaceTabNavigationModel.test.ts` — Remove NOVEL tab tests
- `workspace.launch.spec.ts` — Remove novel workspace tests
- `deep-verification.spec.ts` — Remove novel verification
- `deep-audit-flow.spec.ts` — Remove novel playback test
- `api.studio.test.ts` — Update test data
- `aiScriptRoute.test.ts` — Update test data
- `manual.capture-all-workspaces.spec.ts` — Remove novel capture

**Landing & SEO:**
- `SeoMetaTags.tsx` — Update meta descriptions (remove "Novel Publishing")
- `AccountSection.tsx` — Remove "Novels" label
- `SecuritySection.tsx` — Update deletion warning text

---

*Generated by 10 parallel audit agents + 9 focused research agents + PRICING.txt verification. Full reports saved to `/memories/session/`.*
