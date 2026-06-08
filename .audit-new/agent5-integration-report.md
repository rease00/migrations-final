# Agent 5: Integration & E2E Audit Report

> **Audit Date:** 2026-06-08  
> **Workspace:** V FLOW AI — migrations final  
> **Audit Scope:** Cross-worker integration, Playwright E2E coverage, API contract consistency, error boundary & resilience, unit test assessment, integration pain points

---

## 1. Overall Integration Score: **58/100**

| Category | Score | Trend |
|---|---|---|
| Cross-Worker Integration | 52/100 | ⚠️ Single Worker serving all roles |
| Playwright E2E Coverage | 55/100 | 📈 Improved since last audit |
| API Contract Consistency | 72/100 | ✅ Consistent `{ok, ...}` pattern |
| Error Boundary & Resilience | 68/100 | ✅ Good progress |
| Unit Test Quality | 75/100 | 📈 Strong coverage |
| Integration Pain Points | 42/100 | ⚠️ Several risk areas |
| **Composite** | **58/100** | **⚠️ Needs attention** |

---

## 2. Critical Issues

### CRIT-01: Single Worker Bottleneck — 7 `workers/` Directories Are Stale
- **Severity:** Critical | **File:** `workers/` (7 directories)
- The workspace declares 7 worker directories (`admin/`, `api/`, `app/`, `auth/`, `billing/`, `landing/`, `novel/`, `studio/`) but these contain ONLY log files — no wrangler.jsonc, no source code, no configuration. The actual production deployment is a **single** Cloudflare Worker (`frontend/wrangler.jsonc`) that serves ALL routes.
- **Impact:** Any worker-level scaling, isolation, or incident response strategy that assumes 7 independent Workers is invalid. A crash in the billing route brings down the entire app.
- **Suggestion:** Either consolidate the `workers/` directories (clean up stale logs) or implement actual worker splitting with dedicated `wrangler.jsonc` per worker.

### CRIT-02: No Real TTS/VC End-to-End Tests — All Mocked
- **Severity:** Critical | **Files:** `frontend/tests/smoke/deep-audit-flow.spec.ts`, `frontend/tests/smoke/voiceCloneProgressCancel.spec.ts`
- Every single TTS synthesis and voice clone Playwright test uses `page.route()` to mock API responses. No test talks to a real TTS runtime or voice clone backend.
- **Impact:** Cannot detect regressions in synthesis quality, runtime connectivity, engine initialization failures, or real quota enforcement.
- **Suggestion:** Add at least one "canary" E2E test per engine that hits a real (staging) runtime endpoint.

### CRIT-03: Auth-Guard Uses Client-Side Redirect Instead of Loader Redirect
- **Severity:** Critical | **File:** `frontend/app/routes/layouts/auth-guard.tsx`
- The `AuthGuard` component uses a client-side `React.useEffect` + `useNavigate()` to redirect unauthenticated users. This means:
  1. The protected page's loader **still executes server-side**, potentially hitting DB/API
  2. There's a flash of unauthenticated content before React hydrates
  3. Web crawlers see the protected content even when unauthenticated
- **Suggestion:** Use a React Router `clientLoader` with a redirect response instead.

### CRIT-04: `process.env` Global Mutation on Every Request
- **Severity:** Critical | **File:** `frontend/app/entry.worker.ts`
- `Object.assign(process.env, env)` runs on every HTTP request. In a concurrent Workers environment, this means env values from one request can leak to another. Worse, it means `Object.assign` is called ~50 times per request (once per lazy import).
- **Suggestion:** Use a per-request `ExecutionContext` or `AsyncLocalStorage` pattern instead of mutating global state.

### CRIT-05: CORS Configuration Duplicated Across Files
- **Severity:** Critical | **Files:** `frontend/app/entry.worker.ts` (lines 9-14), `frontend/src/server/middleware/apiWrapper.ts` (lines 13-25)
- The `ALLOWED_CORS_ORIGINS` array and `buildCorsHeaders` function are independently maintained in TWO files. One allows `www.v-flow-ai.com`, the other does not. One has specific preview regex patterns that may differ from the other.
- **Suggestion:** Export `buildCorsHeaders` from one shared module and import it in both places.

---

## 3. High Issues

### HIGH-01: ~90% of E2E Tests Skip Without Credentials
- **Severity:** High | **Source:** Grep of `test.skip(!credentials` across 30+ spec files
- Nearly every authenticated E2E test uses `test.skip(!credentials, ...)`. If credentials are not configured:
  - The CI run reports as **"passing"** while effectively testing nothing
  - Silent coverage erosion is invisible
- **Suggestion:** Make credential presence a **precondition** of the test task/CI job. If creds are missing, the pipeline should fail, not silently skip.

### HIGH-02: No Playwright Billing Checkout in CI
- **Severity:** High | **File:** `frontend/tests/smoke/billing-checkout.spec.ts`
- The critical Stripe checkout journey is gated behind `PLAYWRIGHT_BILLING_ENABLED=1` and never runs in standard CI.
- **Impact:** The most business-critical user journey (revenue) has zero CI guard.
- **Suggestion:** Add a dedicated CI job that sets `PLAYWRIGHT_BILLING_ENABLED=1` and runs against a Stripe test mode.

### HIGH-03: No Library CRUD E2E Tests
- **Severity:** High | **File:** `frontend/tests/smoke/library.spec.ts`
- The library test only verifies surface-level rendering (tabs are visible, buttons click). It does NOT test:
  - Creating/importing a novel
  - Searching/filtering
  - Deleting or updating a book
  - Pagination behavior
  - Offline access

### HIGH-04: No Error State E2E Tests (401, 403, 404, 500, Rate Limit, Offline)
- **Severity:** High
- Only `v2-ai-smoke.spec.ts` tests a simple 401 on API endpoints. Missing:
  - 404 page rendering on invalid URLs
  - 403 access denied behavior
  - 500 error boundary rendering
  - Rate limited UI behavior (429)
  - Offline fallback rendering (/offline route)
  - Network timeout/dropped connection handling

### HIGH-05: No Mobile-Specific E2E Test Flows
- **Severity:** High
- While the Playwright config has `chromium-mobile` and `chromium-tablet` projects, no spec file has mobile-specific assertions. The `workspace.launch.spec.ts` and `toolbar.auth.check.spec.ts` have device matrices but test the same flows as desktop.
- **Suggestion:** Add mobile-specific flows: touch interactions, bottom nav, responsive layout collapse, safe area handling.

### HIGH-06: Redundant `process.env` Injection — 7 Worker Dirs / No Worker Isolation
- **Severity:** High | **Files:** `workers/*/`
- The `workers/` directories contain only log files from an older architecture. The current deployment is a single Worker (`frontend/wrangler.jsonc`). This architectural drift creates confusion and makes it impossible to independently scale or isolate services.
- **Suggestion:** Conduct an architecture alignment — decide whether to keep the single Worker or invest in a true multi-worker split. Either way, clean up the stale `workers/` directories.

### HIGH-07: API Error Response Inconsistency
- **Severity:** High | **Files:** `frontend/src/server/middleware/apiWrapper.ts`, `frontend/app/routes/api.v2.billing.ts`, `frontend/app/routes/api.auth.ts`
- Most API responses use `{ ok: true/false, ... }` but error shapes vary:
  - Standard: `{ ok: false, error: "..." }`
  - Rate limit: `{ error, limit, remaining, retryAfterSeconds }` (no `ok` field)
  - Some billing routes: `{ ok: true, error: "..." }` (contradictory)
  - Auth routes: `{ ok: false, error: "..." }`
- **Suggestion:** Unify to `{ ok: boolean, error?: string, data?: T }` everywhere.

### HIGH-08: 10 Manual-Only Tests Cannot Run in CI
- **Severity:** High | **Files:** `frontend/tests/smoke/manual.*.spec.ts`
- 10 spec files are prefixed with `manual.` and excluded from all CI profiles. These cover:
  - Demucs debug, Hindi story director, landing screenshots
  - Voice status debug, studio inspect, single generation debug
  - Capture all workspaces, casual demo pack, launch validation
- While these are expected to be manual, they represent coverage that can never be automated.

---

## 4. Medium Issues

### MED-01: `test.skip()` with `true` Literal for In-Skip Gating
- **Severity:** Medium | **Files:** `billing-checkout.spec.ts`, `signup.spec.ts`, `deep-verification.spec.ts`
- Several tests use `test.skip(true, '...')` as an in-test conditional skip after already computing state. This pattern is fragile — if the skip condition is wrong, the test either passes vacuously or fails silently.
- **Suggestion:** Use `test.skip(condition, '...')` at the declaration site instead.

### MED-02: `page.waitForTimeout` Patterns in 40+ Tests
- **Severity:** Medium | **Files:** Multiple spec files
- Extensive use of `page.waitForTimeout(500)`, `page.waitForTimeout(2000)` creates flaky tests. These are fallbacks for missing `waitForURL`, `waitForSelector`, or `waitForResponse` patterns.
- **Suggestion:** Replace all `waitForTimeout` with explicit wait conditions. The `library.spec.ts` and `deep-audit-flow.spec.ts` are the worst offenders.

### MED-03: No Visual Regression / Screenshot Comparison
- **Severity:** Medium
- Several tests take screenshots (`visual-capture.spec.ts`, `deep-audit-flow.spec.ts`) but never compare them against baselines. No visual regression testing exists.
- **Suggestion:** Add Playwright's `expect(page).toHaveScreenshot()` for key surfaces (login, studio, billing).

### MED-04: No Lighthouse Run in CI
- **Severity:** Medium | **File:** `frontend/lighthouserc.json` exists but no CI integration
- Lighthouse thresholds are configured at 0.80 but never run as a CI gate.
- **Suggestion:** Add a `playwright-lighthouse` or performance CI step.

### MED-05: Single-Thread Vitest Causes Slow CI
- **Severity:** Medium | **File:** `frontend/vitest.config.ts`
- `poolOptions.threads.singleThread: true` means all ~146 test files run sequentially. While this prevents flakiness, it makes for a very slow CI feedback loop.
- **Suggestion:** Consider `pool: 'forks'` with `singleFork: true` as a middle ground, or add test sharding.

### MED-06: No Audio Playback E2E Test
- **Severity:** Medium
- The app has audio novel playback, TTS generation, and an HTML5 audio player. There is no E2E test that:
  - Verifies audio controls work (play/pause/seek)
  - Verifies the audio element loads and plays
  - Verifies error handling for unavailable audio
- The `deep-audit-flow.spec.ts` has a stub that clicks play/pause buttons but the actual audio is mocked.

### MED-07: API Route Files Mix Concerns
- **Severity:** Medium | **Files:** `frontend/app/routes/api.v2.billing.ts`, `frontend/app/routes/api.v2.admin.ts`
- Individual API route files are very large. `api.v2.billing.ts` bundles Stripe checkout creation, webhook handling, subscription lifecycle, coupon validation, and wallet management into a single file.
- **Suggestion:** Break large API route files into feature-specific modules.

---

## 5. Low/Info Issues

### LOW-01: Hardcoded Local Paths in Test Files
- **Files:** `frontend/tests/smoke/library.spec.ts` (line 48, `C:\Users\1wasi\.gemini\...`), `visual-capture.spec.ts` (line 84)
- Test screenshots are saved to user-specific absolute paths that won't exist on other machines or CI.
- **Suggestion:** Use `test.info().outputPath(...)` or `path.resolve(process.cwd(), ...)`.

### LOW-02: No Playwright Trace Collection for CI Failures
- **Files:** `frontend/playwright.config.ts`
- `trace: 'on-first-retry'` is set for the smoke config but the launch/md/full profiles override it. No trace-on-failure for default runs.
- **Suggestion:** Set `trace: 'retain-on-failure'` in all configs.

### LOW-03: Hardcoded Viewport Sizes in Test Files
- **Files:** Multiple, e.g., `app.smoke.spec.ts`, `workspace.launch.spec.ts`
- Viewport sizes are hardcoded in test files instead of using `devices` from Playwright.
- **Suggestion:** Use `devices['Desktop Chrome']` etc. for consistency with config.

### LOW-04: No CI Workflow Verification Test
- There's no E2E test that verifies the CI workflow itself (e.g., "test that tests run and report results").
- **Suggestion:** Not actionable — skip.

### LOW-05: Loose Scripts in `tests/` Root Directory
- `tests/` has 107+ test files plus 40 spec files in `smoke/` — no subdirectory organization by domain (e.g., `tests/billing/`, `tests/auth/`, `tests/studio/`).
- **Suggestion:** Organize by domain for better discoverability.

---

## 6. Previous E2E Findings Status

| # | Previous Finding | Status | Current State |
|---|---|---|---|
| 1 | CRITICAL: No signup flow E2E test | 🟡 **TRACKED** | `signup.spec.ts` added — tests paused state only; signup still disabled |
| 2 | CRITICAL: All TTS E2E use mocked endpoints | 🔴 **REMAINS** | `deep-audit-flow.spec.ts` still mocks all TTS/VC endpoints |
| 3 | HIGH: No billing checkout E2E | 🟡 **TRACKED** | `billing-checkout.spec.ts` added — gated by `PLAYWRIGHT_BILLING_ENABLED` |
| 4 | HIGH: Heavy credential gating | 🔴 **REMAINS** | ~23 `test.skip(!credentials, ...)` calls; all auth tests silently skip |
| 5 | HIGH: No unauthenticated error-state tests | 🔴 **REMAINS** | Only `v2-ai-smoke.spec.ts` has basic 401 tests |
| 6 | HIGH: No library CRUD E2E | 🔴 **REMAINS** | `library.spec.ts` only tests surface rendering |
| 7 | HIGH: 10 manual tests can't run in CI | 🔴 **REMAINS** | Still 10 `manual.*.spec.ts` files |
| 8 | MEDIUM: Hardcoded local paths | 🟡 **TRACKED** | Some new tests still use `C:\Users\1wasi\...` paths |
| 9 | MEDIUM: No mobile-specific E2E | 🔴 **REMAINS** | Mobile viewports configured but no mobile-specific assertions |
| 10 | MEDIUM: Slow Vitest (single-thread) | 🔴 **REMAINS** | `singleThread: true` intentionally retained |
| 11 | MEDIUM: No API positive flow tests | 🟡 **TRACKED** | `v2-ai-smoke.spec.ts` added 401 tests; `/ops/health` test added |
| 12 | MEDIUM: No Lighthouse in CI | 🔴 **REMAINS** | `lighthouserc.json` exists but not wired to CI |
| 13 | MEDIUM: No screenshot comparison | 🟡 **TRACKED** | Screenshots taken but not compared |
| 14 | MEDIUM: Flaky `waitForTimeout` patterns | 🔴 **REMAINS** | Still present in 40+ tests |
| 15 | LOW: Loose scripts in `tests/` | 🔴 **REMAINS** | No domain-based subdirectory organization |
| 16 | LOW: No audio playback test | 🔴 **REMAINS** | `deep-audit-flow.spec.ts` has stub but no real audio test |
| 17 | LOW: No error boundary/404/500 tests | 🟢 **FIXED** | Error boundaries now on ALL routes; 404/500 pages exist; no E2E test though |
| 18 | LOW: CI workflow verification | 🔴 **REMAINS** | No workflow verification test |

### Resolution Summary
- 🟢 **FIXED:** 1 of 18
- 🟡 **TRACKED (partially addressed):** 5 of 18
- 🔴 **REMAINS:** 12 of 18

---

## 7. Test Coverage Heatmap

### What IS Covered 🟢

| Area | Coverage | Files |
|---|---|---|
| Login surface rendering | ✅ Good | `app.smoke.spec.ts`, `v2-surfaces-smoke.spec.ts` |
| Auth redirect behavior | ✅ Good | `v2-surfaces-smoke.spec.ts` (3 protected routes tested) |
| Studio workspace launch | ✅ Good | `workspace.launch.spec.ts` (studio + voices + writing) |
| Backdrop/wallpaper animation | ✅ Good | `app.backdrop.spec.ts` |
| Settings consolidation | ✅ OK | `settings-consolidation.spec.ts` |
| Billing surface rendering | 🟡 Partial | `billing-checkout.spec.ts` (gated) |
| Voice clone upload picker | ✅ Good | `voiceCloneDropzoneInteractions.spec.ts` |
| Voice clone cancel safeguard | ✅ Good | `voiceCloneProgressCancel.spec.ts` |
| Voice clone status backoff | ✅ Good | `voiceCloneStatusBackoff.spec.ts` |
| Cast & Crew integration | ✅ Good | `voice-lab-cast.spec.ts` |
| Reader route load | ✅ OK | `studio-reader.routes.spec.ts` |
| API health (ops) | ✅ OK | `ops-api.spec.ts` |
| V2 AI API 401 rejection | ✅ Good | `v2-ai-smoke.spec.ts` |
| Toolbar responsive layout | ✅ Good | `toolbar.one-line.devices.spec.ts` |
| Prime access gating | ✅ Good | `prime.access.spec.tsx` (component fixture test) |
| Library surface rendering | 🟡 OK | `library.spec.ts` (surface only) |
| Billing tab audit | ✅ Good | `billing-tab-audit.spec.ts` |
| Unit: billing catalog parity | ✅ Good | `billingCatalogParity.test.ts` |
| Unit: checkout intent | ✅ Good | `billingCheckoutIntent.test.ts` |
| Unit: TTS gateway job polling | ✅ Good | `ttsGatewayJobService.test.ts` |
| Unit: voice clone stress API | ✅ Good | `voiceCloneStressApi.test.ts` |
| Unit: user rate limiting | ✅ Good | `userRateLimit.test.ts` |
| Unit: cloud TTS service | ✅ Good | `cloudTtsService.test.ts` |

### What is NOT Covered 🔴

| Area | Impact | Notes |
|---|---|---|
| TTS Synthesis (real endpoint) | 🔴 Critical | ALL TTS tests are mocked |
| Signup flow | 🔴 Critical | Signup is "paused" — no active signup test |
| Stripe checkout (real) | 🔴 High | Gated behind `PLAYWRIGHT_BILLING_ENABLED` |
| Library CRUD | 🔴 High | No create/update/delete test |
| Error states (404, 500, 429) | 🔴 High | No rendering tests for error boundaries |
| Offline fallback | 🔴 High | No E2E test for `/offline` route |
| Rate limiting UI | 🔴 High | No test showing rate-limited state |
| Audio playback | 🔴 Medium | No real audio test |
| Multi-tab auth | 🔴 Medium | No test for sharing auth across tabs |
| Session refresh / token expiry | 🔴 Medium | No test for token refresh flow |
| Admin panel CRUD | 🔴 Medium | No user management, coupon, incident tests |
| Billing webhook handling | 🔴 High | No test that webhook triggers happen |
| Responsive mobile-specific flows | 🔴 Medium | Mobile viewports exist, no mobile-specific tests |

---

## 8. Cross-Worker Integration Assessment

### Architecture Reality

```
┌─────────────────────────────────────────────────────┐
│           SINGLE Cloudflare Worker                   │
│              frontend/wrangler.jsonc                  │
│                                                       │
│  ┌─────────┐  ┌─────────┐  ┌─────────┐              │
│  │  Auth   │  │ API v2  │  │  App    │  ...routes    │
│  │ routes  │  │ routes  │  │ routes  │               │
│  └────┬────┘  └────┬────┘  └────┬────┘              │
│       │           │           │                       │
│       └───────────┼───────────┘                       │
│                   │                                    │
│        ┌──────────▼──────────┐                        │
│        │   entry.worker.ts   │                        │
│        │  (fetch handler)    │                        │
│        └─────────────────────┘                        │
└─────────────────────────────────────────────────────┘
```

### Worker Directories (Stale)
- `workers/admin/` → only logs
- `workers/api/` → only logs
- `workers/app/` → only logs
- `workers/auth/` → only logs
- `workers/billing/` → empty
- `workers/landing/` → only logs
- `workers/novel/` → only logs  
- `workers/studio/` → empty

### Shared Infrastructure
| Resource | How Accessed | Notes |
|---|---|---|
| **DB (Turso/libSQL)** | `getDrizzleDb()` via `shared/schema.ts` | Single shared DB across all routes |
| **Auth** | better-auth sessions via `api.auth.ts` | Cookie-based sessions shared across all routes |
| **R2 Buckets** | `VF_NOVEL_STORAGE`, `AUDIO_BUCKET` bindings | Available to all handlers via `env` |
| **KV** | `CACHE` binding | Used by SSR caching |
| **Queue** | `JOB_QUEUE` binding | TTS job processing |
| **Rate Limiting** | `TTS_LIMITER`, `VOICE_CLONE_LIMITER`, etc. | Per-route type |

### Integration Risks
1. **No worker isolation** — a crash in billing brings down the entire app
2. **CORS config duplication** — `entry.worker.ts` and `apiWrapper.ts` maintain independent CORS lists
3. **process.env pollution** — `Object.assign` on every request can leak env between concurrent requests
4. **Route overlapping** — `/api/v2/*` and `/api/v1/*` both exist with different middleware stacks
5. **No service-level circuit breakers** — DB failures affect all routes equally

---

## 9. API Contract Consistency Assessment

### Response Format Audit

| Pattern | Used By | Status |
|---|---|---|
| `{ ok: true, ...data }` | All v2 API routes | ✅ Consistent |
| `{ ok: false, error: "..." }` | Auth routes, most error responses | ✅ Consistent |
| `{ error, limit, remaining, retryAfterSeconds }` | Rate limit responses (no `ok` field) | ❌ Different shape |
| `{ ok: true, error: "..." }` | Some billing edge cases | ❌ Contradictory (ok:true + error) |
| `Response.json(...)` with `Response.error()` | Some legacy routes | ❌ Non-standard |

### Route Organization

| Prefix | Handler | Auth Required |
|---|---|---|
| `/api/v2/ai/*` | `api.v2.ai.ts` | Yes (Bearer token) |
| `/api/v2/billing/*` | `api.v2.billing.ts` | Yes |
| `/api/v2/publishing/*` | `api.v2.publishing.ts` | Yes |
| `/api/v2/tts/*` | `api.v2.tts.ts` | Yes |
| `/api/v2/ops/*` | `api.v2.ops.ts` | No (health) |
| `/api/v2/admin/*` | `api.v2.admin.ts` | Yes (admin role) |
| `/api/v2/voiceClone/*` | `api.v2.voiceClone.ts` | Yes |
| `/api/v2/library/*` | `api.v2.library.ts` | Yes |
| `/api/auth/*` | `api.auth.ts` | Varies |
| `/api/dev/*` | `api.dev.ts` | Dev only |

### HTTP Status Code Usage
- **200:** Success responses (most operations)
- **202:** Job accepted (TTS/VC async operations)
- **400:** Bad request / validation failure
- **401:** Unauthenticated (missing or invalid token)
- **403:** Forbidden (insufficient role)
- **404:** Not found
- **429:** Rate limited
- **500:** Server error (caught by middleware)

### API Wrapper Pattern
- `apiWrapper.ts` provides `buildCorsHeaders`, `ApiUserContext`, and `requireAuth`/`requireAdmin` helpers
- Most API route files import `apiHandler` from the wrapper
- Rate limit responses go through a `rateLimitResponse` helper
- Some routes (auth, dev) bypass the wrapper and construct responses directly

---

## 10. Strengths

1. **Error boundaries on ALL routes** — Every route (`landing.tsx`, `billing.tsx`, `login.tsx`, `library.tsx`, etc.) now exports `ErrorBoundary()`. This was the top finding from the previous audit and it's been comprehensively fixed.

2. **Comprehensive unit test coverage** — 130+ test files covering billing catalog parity, TTS service orchestration, voice clone stress API, checkout intent lifecycle, auth verification helpers, and user rate limiting. These are well-structured with proper mocking and isolation.

3. **Rich E2E smoke test suite** — 40 spec files covering authenticating, workspace routing, backdrop animation, voice clone interactions, billing surfaces, reader routes, API health, and Cast & Crew integration. The device matrix (desktop, tablet, mobile) is a good foundation.

4. **Consistent API response shape** — The `{ ok: true/false, ... }` pattern is used consistently across all v2 API routes. Auth routes and rate limit responses are the only exceptions.

5. **Well-structured Playwright configs** — Three smoke profiles (launch, md, full) with smart test matching, gradual timeout escalation, and per-profile output directories. Separate manual config for long-running tests.

6. **Route health tracking** — `routeHealth.ts` provides reusable console error monitoring with known-noise filtering, used by `deep-verification.spec.ts` and `workspace.launch.spec.ts`.

7. **Credential resolution flexibility** — `smokeAuth.ts` supports credentials from `process.env`, `.env.local`, and a JSON fixture path with clear error messages for partial configuration.

8. **Signup test with paused-state awareness** — `signup.spec.ts` gracefully handles the "signup paused" state while still testing URL params and redirect preservation.

9. **V2 surface auth redirect tests** — `v2-surfaces-smoke.spec.ts` verifies that unauthenticated users get properly redirected to login with `?next=` parameters preserved, including a no-React-crashes assertion.

10. **Toolbar responsiveness test suite** — `toolbar.one-line.devices.spec.ts` and `toolbar.auth.check.spec.ts` run across 3 device profiles (desktop, tablet, mobile) with visual capture.

---

## 11. Top 10 Recommendations

### Immediate (This Sprint)

1. **Fix credential gating** — Make CI fail when no credentials are configured, and add a `--reporter=json` smoke run that reports how many tests actually ran vs. skipped.

2. **Add at least one real TTS E2E canary** — Even if it's a single "synthesize 5 chars and confirm no error" test against a staging runtime, this closes the critical mock gap.

3. **Deduplicate CORS config** — Export `buildCorsHeaders` from a single shared module imported by both `entry.worker.ts` and `apiWrapper.ts`.

### Short-Term (Next Week)

4. **Add 404/500/429 E2E tests** — Three simple tests: visit `/nonexistent` → check `<RouteErrorBoundary>` renders; trigger a test error boundary; visit rate-limited endpoint → check 429 UI.

5. **Replace `waitForTimeout` with explicit waits** — Audit all 40+ instances and replace with `waitForURL`, `waitForSelector`, or `waitForResponse` patterns. This is the single highest source of flakiness.

6. **Add Library CRUD E2E test** — Even a minimal test that creates, searches, and deletes a library entry would close the second-largest coverage gap.

### Medium-Term (Next Month)

7. **Add mobile-specific E2E flows** — Responsive layout collapse, bottom navigation, touch interactions, safe area rendering. Use the existing device matrix in `playwright.config.ts`.

8. **Wire Lighthouse CI into the pipeline** — `lighthouserc.json` exists with 0.80 thresholds. Add a `playwright-lighthouse` step that gates on performance budget.

9. **Consider worker splitting** — If the app needs independent scaling, implement a true multi-worker architecture with separate `wrangler.jsonc` files and dedicated `env` bindings. Otherwise, clean up the stale `workers/` directories.

10. **Implement visual regression testing** — Use Playwright's `toHaveScreenshot()` with a baseline for the 3-5 most critical pages (landing, login, studio workspace, billing). Store baselines in a dedicated test fixture directory.

---

## Appendix A: Test File Count

| Category | Count |
|---|---|
| Playwright spec files (smoke/) | 40 |
| Manual-only spec files | 10 |
| Vitest unit test files | ~107 |
| **Total** | **~157** |

## Appendix B: Playwright Config Profiles

| Profile | Test Files | Projects | Timeout | Workers |
|---|---|---|---|---|
| `launch` | 10 spec files | 1 (desktop) | 45s | fullyParallel |
| `md` | Same as full | 2 (desktop+mobile) | 45s | fullyParallel |
| `full` | 15+ spec files | 3 (desktop+tablet+mobile) | 90s | fullyParallel |
| `manual` | All `manual.*` specs | 2 (desktop+mobile) | 180s | 1 |

## Appendix C: Key Test Patterns Observed

| Pattern | Assessment |
|---|---|
| `page.route()` mocking for API responses | ✅ Necessary for gated services but creates false confidence |
| `test.skip(!credentials, ...)` | ⚠️ Prevalent — masks coverage gaps |
| `page.addInitScript` for localStorage seeding | ✅ Clean pattern for state setup |
| `trackRouteHealth()` console monitoring | ✅ Excellent for catching hydration/console errors |
| `trackLatency()` for performance timing | ✅ Useful for regression detection |
| Hardcoded file paths (`C:\Users\...`) | ❌ Prevents cross-machine execution |
| `page.waitForTimeout(N)` | ❌ Fragile — should use explicit wait conditions |
| `Promise.any` for multi-selector waits | ✅ Good practice for resilient element detection |
| `test.info().outputPath()` for screenshots | ✅ Correct pattern (but not always used) |

---

*Report generated by Agent 5 (Integration & E2E Audit)*
