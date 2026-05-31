# Deep Audit Report — 2026-05-31T18:19:00.170934

## Executive Summary

**Overall Score: 61.5/100 (Grade: D)**

- **Critical issues:** 10
- **High issues:** 14
- **Total findings:** 52
- **Domains audited:** 9

## Domain Scores

| Domain | Score | Weight | Weighted |
|--------|-------|--------|----------|
| frontend | 70/100 | 12% | 8.4 |
| design | 72/100 | 8% | 5.8 |
| architecture | 65/100 | 18% | 11.7 |
| backend | 65/100 | 18% | 11.7 |
| database | 45/100 | 12% | 5.4 |
| accessibility | 70/100 | 8% | 5.6 |
| performance | 62/100 | 5% | 3.1 |
| e2e | 62/100 | 5% | 3.1 |
| truth | 48/100 | 14% | 6.7 |

## Findings

### CRITICAL

**[BACKEND]** `frontend/app/routes/api.v2.tts.ts:17` — In-memory Job Cache in Distributed Environment
> The TTS route uses a standard JavaScript Map (`jobsCache`) to store job status and audio content. In a Cloudflare Workers environment, this state is not shared across isolates or regions, leading to 'Job not found' errors when requests hit different instances.
**Fix:** Migrate the job cache to a persistent distributed store like Cloudflare KV or use a Durable Object to maintain consistency.

**[DATABASE]** `backend/src/routes/admin.ts:42` — N+1 Query Pattern in Admin Dashboard
> The admin dashboard fetches user logs in a loop, triggering a separate DB call for each user. This results in poor performance as user count grows.
**Fix:** Use a JOIN or a batch query to fetch all logs in a single request.

**[ACCESSIBILITY]** `frontend/src/features/library/components/BookCard.tsx:85` — Missing keyboard accessibility
> Missing keyboard accessibility on `BookCard.tsx`, which prevents keyboard-only users from interacting with books.
**Fix:** Add `tabIndex={0}` and a keyboard event handler (Enter/Space) to the clickable card.

**[PERFORMANCE]** `frontend/public/sw.js:56` — Service Worker Path Mismatch (Legacy Next.js Path)
> The Service Worker is configured to cache assets from '/_next/static/', but the project has migrated to a Vite-based build (React Router v7) where assets are served from '/assets/'. This prevents the SW from caching any JavaScript or CSS chunks, breaking offline support and stale-while-revalidate benefits.
**Fix:** Update the Service Worker fetch listener to match '/assets/' instead of '/_next/static/'.

**[E2E]** `frontend/.github/workflows/:1` — No CI pipeline configuration for tests
> No .github/workflows/ directory exists in the project root. The package.json defines test:ci (vitest) and e2e:smoke:* (Playwright) scripts, but there is no workflow YAML that triggers them on push, PR, or deployment. Tests are only runnable manually.
**Fix:** Create .github/workflows/test.yml with separate jobs for npm run test:ci (unit) and npm run e2e:smoke:md (Playwright smoke), triggered on push to main and on all PRs.

**[E2E]** `frontend/tests/a11y.test.ts:1` — Accessibility test is an empty stub with all assertions commented out
> The entire file has been commented out. It registers one test (basic accessibility check with axe) that does nothing. A11y coverage is zero.
**Fix:** Implement real axe-core integration via @axe-core/playwright or remove the file. For Playwright: use injectAxe(page); checkA11y(page); in smoke tests.

**[E2E]** `frontend/tests/smoke/deep-audit-flow.spec.ts:87` — Hardcoded admin credentials in production test file
> Lines 87-88 define a fallback credentials object with literal email and password. If the env var is not set, these credentials are used as a default. This is a credential leak risk.
**Fix:** Remove the hardcoded fallback. Replace with: test.skip(!credentials, Missing smoke test credentials) - the same pattern used in other smoke tests.

**[TRUTH]** `frontend/src/server/admin/service.ts:367` — Scale Plan Limit Discrepancy
> The Scale plan monthlyVfLimit is hardcoded to 2,000,000 in the admin service, but defined as 850,000 in shared/plans.ts. This leads to inconsistent entitlement enforcement depending on which service layer handles the request.
**Fix:** Migrate 'frontend/src/server/admin/service.ts' to import and use SUBSCRIPTION_PLANS from 'shared/plans.ts'.

**[TRUTH]** `frontend/app/routes/api.v2.admin.ts:341` — Decorative Admin Dashboard Metrics
> The admin dashboard summary endpoint returns hardcoded zero values for all health, spending, and support metrics, providing a false sense of system status to operators.
**Fix:** Implement real-time database aggregation for metrics or integrate with an observability provider.

**[TRUTH]** `frontend/src/server/middleware/apiWrapper.ts:80` — Rate Limiter Fails Open
> The API rate limiter catches database errors and defaults to allowing the request. This 'fail-open' strategy exposes the system to unlimited abuse if the Turso database is under load or unreachable.
**Fix:** Implement a strict fail-closed policy (default to 429) for rate limiting checks.

### HIGH

**[DESIGN]** `frontend/app/globals.css:42` — Design Token Drift
> Multiple CSS files (index.css, tokens.css, globals.css) define overlapping and sometimes conflicting tokens, such as the dark theme background color.
**Fix:** Consolidate all design tokens into a single canonical `tokens.css` or use CSS variables in `globals.css` properly.

**[DESIGN]** `frontend/src/components/ui/button.tsx:88` — Contrast Violations
> The 'cyan' button variant fails WCAG AA contrast requirements (~2.37:1) when using white text on a cyan-500 gradient.
**Fix:** Use a darker cyan or switch to black text for the cyan variant.

**[ARCHITECTURE]** `frontend/components/:1` — Duplicate Component Directories
> Both 'frontend/components' and 'frontend/src/components' exist and contain overlapping files like 'AdminPanel.tsx'. This creates ambiguity and risk of 'split-brain' updates.
**Fix:** Consolidate all shared components into 'frontend/src/components' and remove the root-level 'frontend/components' directory.

**[BACKEND]** `frontend/src/server/middleware/apiWrapper.ts:40` — Inefficient Rate Limiting via DB Transactions
> Rate limiting is implemented using a Turso database transaction for every API request. This introduces significant latency and high database load, especially under peak traffic.
**Fix:** Utilize Cloudflare's native `ratelimits` binding (which is already defined in wrangler.jsonc but not fully utilized) or an in-memory/KV-based counter with eventual consistency.

**[DATABASE]** `shared/schema.ts:150` — Unsafe Runtime DDL Execution
> Some service methods attempt to run `CREATE TABLE IF NOT EXISTS` at runtime, which bypasses the Drizzle migration system and can lead to schema drift.
**Fix:** Remove runtime DDL calls and manage all schema changes via `drizzle-kit generate` and `migrate`.

**[ACCESSIBILITY]** `frontend/src/features/library/components/BookCard.tsx:120` — Missing ARIA label on Favorite button
> The favorite button uses an icon only and lacks a descriptive label for screen readers.
**Fix:** Add `aria-label="Add to favorites"` to the button element.

**[ACCESSIBILITY]** `frontend/src/components/AudioPlayer.tsx:240` — Seek/Volume sliders lack labels
> Seek and volume sliders in `AudioPlayer.tsx` do not have associated labels or ARIA labels.
**Fix:** Add `aria-label="Seek playback"` and `aria-label="Adjust volume"` to the respective sliders.

**[PERFORMANCE]** `frontend/build/client/assets/root-*.css:1` — Bloated CSS Bundle (663KB)
> The main bundled CSS file is 663KB, which is extremely large for a web application and will block rendering for a significant duration on slow connections. This is caused by massive custom utility layers in app-shell.css (2300+ lines) and numerous complex gradients and color-mix operations.
**Fix:** Audit app-shell.css for redundant styles, extract route-specific CSS into separate modules, and leverage Tailwind v4's dynamic utility generation to reduce the base layer size.

**[E2E]** `frontend/tests/smoke/deep-audit-flow.spec.ts:84` — Monolithic 637-line single test function with 25+ route mocks
> The entire E2E flow is a single test() that performs 7 sequential steps with ~25 individual page.route() mocks. Any single mock failure or DOM change breaks the entire test. 180s timeout. Excessive mocking makes this test test the mocks, not the app.
**Fix:** Break into 5-7 focused test files: admin-access.spec.ts, billing-safeguard.spec.ts, navigation-integrity.spec.ts, voice-clone-cancel.spec.ts, studio-synthesis-cancel.spec.ts. Extract shared route mocks into helpers.

**[E2E]** `frontend/tests/smoke/deep-verification.spec.ts:157` — Health check assertion pattern is inconsistent across smoke tests
> deep-verification.spec.ts uses health.getErrors() -> expect() while workspace.launch.spec.ts uses trackRouteHealth(page) -> assertRouteHealth() closure. These inconsistent patterns make maintenance harder and the deep-verification approach is missing the assertRouteHealth-style final assertion.
**Fix:** Standardize the health assertion pattern across all smoke tests. Extract into tests/smoke/routeHealth.ts as a shared utility.

**[E2E]** `frontend/tests/smoke/app.smoke.spec.ts:384` — Launch profile does not include app.smoke.spec.ts
> app.smoke.spec.ts (the most comprehensive route smoke test covering landing, legal, login, onboarding, profile, account, billing, reader, library, studio, writing, and admin routes) is only included in the full and md profiles. Developers running npm run e2e:smoke miss 20 of 28 route assertions.
**Fix:** Add app.smoke.spec.ts to the launchTestMatch array in playwright.config.ts line 53-63.

**[E2E]** `frontend/tests/smoke/:1` — Zero error state testing across all smoke tests
> Of 33 smoke spec files, only one (voiceCloneStatusBackoff.spec.ts) tests an error response (503). None test 4xx error UI rendering, network failure fallback states, timeout recovery, or backend-unavailable banners.
**Fix:** Add error state tests for each major workspace. Use page.route() to force 500/503 responses and assert appropriate error UIs.

**[E2E]** `frontend/playwright.config.ts:110` — WebServer config is commented out in primary Playwright config
> Lines 110-119 of playwright.config.ts have the entire webServer block commented out. New developers running npx playwright test will get cryptic Connection refused errors.
**Fix:** Uncomment the webServer block. Set reuseExistingServer: true so it auto-starts the dev server only when needed.

**[TRUTH]** `frontend/app/routes/api.v2.admin.ts:328` — Stubbed RBAC Enforcement
> The admin route defines complex permissions but currently grants ALL_PERMISSIONS to any user identified as an admin, making the granular RBAC system purely decorative.
**Fix:** Implement actual permission checks against the 'permissions' array in the actor context.

### MEDIUM

**[FRONTEND]** `frontend/src/app/library/NovelAppPage.tsx:1` — Stale pattern usage
> Component uses older React patterns and contains redundant logic already handled by root-level layout.
**Fix:** Refactor to use new composition patterns and remove redundant state.

**[DESIGN]** `frontend/src/components/Button.tsx:15` — Hardcoded Hex Values
> Widespread use of hardcoded hex values in both CSS utility classes and component-level arbitrary Tailwind classes (e.g., `bg-[#0a0e14]`), bypassing the token system.
**Fix:** Replace hardcoded hex values with theme-aware design tokens (e.g., `var(--background)`).

**[ARCHITECTURE]** `frontend/app/:1` — Redundant App-Level Structures
> The project maintains 'frontend/app' (React Router v7 standard) and 'frontend/src/app'. This fragments app-level logic like providers and navigation.
**Fix:** Migrate logic from 'frontend/src/app' to 'frontend/app' to follow React Router v7 conventions strictly.

**[ARCHITECTURE]** `frontend/src/server/:1` — Server Code Co-located in Frontend Source
> The 'server' directory is located inside 'frontend/src/', which risks accidental inclusion of server-only logic in client bundles if not carefully guarded.
**Fix:** Move server-side logic to the dedicated 'backend' workspace or a 'server' directory outside of 'src'.

**[BACKEND]** `frontend/app/routes/api.v2.tts.ts:77` — Hardcoded Backend Proxy URL
> The `forwardToBackend` function contains a hardcoded fallback URL for the production API. This makes the code brittle and potentially redirects traffic to incorrect environments.
**Fix:** Remove the hardcoded fallback and ensure `VITE_API_BASE_URL` is strictly required in the environment configuration.

**[BACKEND]** `frontend/app/routes/api.v2.tts.ts:182` — Lack of TTS Provider Redundancy
> The TTS generation logic depends entirely on a single `synthesize` call (Vertex AI). If the provider is down or rate-limited, the entire TTS service fails without attempting a fallback.
**Fix:** Implement a provider-agnostic router in `cloudTtsService` that can fallback to secondary providers (e.g., ElevenLabs or OpenAI) upon failure.

**[PERFORMANCE]** `frontend/index.css:1` — Missing Web Font Sources
> The @font-face declarations only specify local() sources for 'Sora' and 'Fraunces'. If these fonts are not installed on the user's system, the browser will fall back to generic system fonts, leading to layout shifts and brand inconsistency. No remote URL or bundled font files are provided.
**Fix:** Provide WOFF2 sources in the @font-face declarations and bundle the font files in the public directory.

**[E2E]** `frontend/tests/smoke/deep-flow.spec.ts:83` — deep-flow.spec.ts uses theme toggle with no assertion
> The test clicks a Dark/Light theme toggle button but only calls page.waitForTimeout(500) with no assertion that the theme actually changed. Provides zero test value.
**Fix:** Remove the theme toggle section. If testing theme switching, assert the data-vf-theme-mode body attribute changes.

**[E2E]** `frontend/tests/smoke/settings-consolidation.spec.ts:35` — Fragile text-based selectors used across smoke tests
> Multiple smoke tests use fragile selectors like getByText(Interface Theme) and CSS class assertions like .bg-slate-950 which break under Tailwind version or theme changes.
**Fix:** Replace text-based selectors and CSS class assertions with data-testid attributes across all smoke tests.

**[E2E]** `frontend/tests/smoke/:1` — 9 manual-only spec files mixed in with automated smoke tests
> The tests/smoke/ directory contains 9 manual.* spec files that could accidentally run if testMatch patterns are ever broadened.
**Fix:** Move manual test files into tests/smoke/manual/ subdirectory.

**[E2E]** `frontend/tests/smoke/:1` — No Page Object Model - direct selector usage everywhere
> None of the 33 smoke files use a Page Object Model pattern. Every test interacts with raw selectors. The same selector for studio editor shell appears in 10+ files.
**Fix:** Create a tests/smoke/pages/ directory with page objects: StudioPage.ts, VoicesPage.ts, LoginPage.ts, AdminPage.ts.

**[E2E]** `frontend/playwright.config.ts:96` — fullyParallel disabled with workers: 1 causes slow CI
> fullyParallel: false combined with workers: 1 means tests run serially. Global setup does not pre-authenticate, so every test re-logs in taking 15-30 seconds each.
**Fix:** Extend globalSetup to perform login and save storageState. Enable fullyParallel with workers: 2-4.

**[E2E]** `frontend/tests/smoke/:1` — Critical routes missing from launch profile
> The launch profile covers only 9 test files. Missing route coverage for /app/login, /app/onboarding, /app/profile, /app/billing, /app/account, /app/reader, /app/writing, /settings/*.
**Fix:** Add app.smoke.spec.ts to launchTestMatch or create a lightweight app.routes.smoke.spec.ts for the launch profile.

**[E2E]** `frontend/tests/smoke/globalSetup.ts:10` — globalSetup only checks login page loads - no authed state pre-warming
> globalSetup.ts launches a headless browser, navigates to /app/login, and verifies a heading. It does not authenticate or save storage state. Every authed test must independently log in.
**Fix:** Extend globalSetup to perform actual login and save storageState. Set storageState in project configs to eliminate per-test login.

**[E2E]** `frontend/tests/smoke/deep-audit-flow.spec.ts:612` — deep-audit-flow prints console.log test results instead of using Playwright assertions
> Lines 618-631 print a formatted report to console.log with PASS/FAIL labels. These are not Playwright assertions and always pass. Failures are hidden.
**Fix:** Remove the console.log report. Use proper Playwright assertions for each step.

**[TRUTH]** `frontend/src/server/middleware/apiWrapper.ts:155` — Ignored Plan-Specific Rate Limits
> The apiWrapper middleware hardcodes a limit of 15 RPM for all non-admin users, ignoring plan-specific overrides (e.g., Scale plan's 10 success-RPM defined in account.ts).
**Fix:** Dynamically fetch the RPM limit from the user's plan configuration.

### LOW

**[ARCHITECTURE]** `frontend/app/routes/*.tsx:1` — Alias Underutilization / Relative Import Mess
> Routes in 'frontend/app/routes' use deep relative paths (../../src/...) instead of the configured '@/' alias, making the codebase brittle to refactors.
**Fix:** Update imports to use the '@/' path alias consistently.

**[PERFORMANCE]** `frontend/src/styles/app-shell.css:150` — GPU Overdraw from Complex Gradients
> While some filters were removed, the 'vf-live-wallpaper' and 'vf-app-shell' classes still use multiple layered radial-gradients and linear-gradients that cover the full viewport. On lower-end mobile devices, this can lead to high overdraw and reduced frame rates during scrolling or animations.
**Fix:** Simplify the wallpaper to a single composite image or use a lower resolution canvas background to reduce GPU load.

**[E2E]** `frontend/tests/smoke/voiceCloneDropzoneInteractions.spec.ts:6` — Synthetic WAV buffer generation may differ across platforms
> The test generates a synthetic WAV buffer using Buffer.alloc() and manual WAV header construction. The generated audio may not be playable in all browsers.
**Fix:** Add pre-existing real WAV fixtures to tests/fixtures/. Assert file name appears in dropzone after upload.

**[E2E]** `frontend/tests/authHttpClient.test.ts:33` — Fake timer usage may cause flakiness on CI
> vi.useFakeTimers() is used in 3 tests. Fake timers can interact poorly with promise microtask scheduling, causing test timeouts on slower CI runners.
**Fix:** Use vi.advanceTimersByTimeAsync which plays better with microtasks. Add afterEach cleanup for timers and globals.

**[E2E]** `frontend/tests/smoke/:1` — No loading state tests exist in any smoke or unit test
> No test verifies that skeleton loaders, progress bars, or spinner states render during data fetching. Loading states are a critical UX touchpoint.
**Fix:** Add tests that intercept API responses with a 2-3 second delay, then assert loading indicators appear before content replaces them.

**[E2E]** `frontend/tests/smoke/voiceCloneProgressCancel.spec.ts:275` — Cancel test may pass without actually sending cancel request
> The test includes a comment saying Desktop can cancel before a backend job id is assigned. The cancelRequested boolean is never asserted, so the test passes if the card disappears for any reason.
**Fix:** Add expect(cancelRequested).toBe(true) after the cancel flow. Test both local-abort and remote-cancel paths separately.

### INFO

**[E2E]** `frontend/playwright.config.ts:103` — trace: on captures trace for every test regardless of pass/fail
> trace: on captures traces for every test run, even passing ones. On CI with 33 tests this could be 500MB+ per run.
**Fix:** Change to trace: retain-on-failure or on-first-retry to capture traces only when needed.

**[E2E]** `frontend/playwright.config.ts:53` — launchTestMatch patterns exclude .tsx files
> launchTestMatch patterns all match .ts$ files. The prime.access.spec.tsx file in tests/smoke/ is excluded from all profiles.
**Fix:** Update testMatch patterns to include .tsx? extension.

**[E2E]** `frontend/tests/smoke/:1` — No visual regression or screenshot comparison testing
> Several tests take screenshots but none compare them against baselines. Visual regressions in UI components are never caught.
**Fix:** Integrate Playwright toHaveScreenshot() with --update-snapshots for CI. Add screenshot tests for 5 core workspaces.

**[E2E]** `frontend/tests/smoke/smokeAuth.ts:1` — SmokeAuth.ts has 621 lines of complex logic with no unit tests
> The smokeAuth.ts file contains elaborate retry logic, credential resolution, login form handling, and workspace navigation. It has zero unit tests. A regression silently breaks every authenticated smoke test.
**Fix:** Extract credential resolution into a separate module. Add Vitest unit tests for credential resolution logic.

**[E2E]** `frontend/tests/smoke/workspace.launch.spec.ts:92` — Well-structured hydration mismatch detection pattern
> The trackRouteHealth closure pattern captures console errors, page errors, hydration failure messages, filters known noise, and asserts zero issues. This pattern should be used across all smoke tests.
**Fix:** Extract trackRouteHealth into tests/smoke/routeHealth.ts and reuse it across all smoke tests to eliminate duplication.

**[TRUTH]** `frontend/app/routes/api.v2.admin.ts:560` — One-Time Reverse Transaction Logic
> Verified: The one-time reverse transaction option is implemented using an 'admin_states' collection to prevent multiple uses by the same administrator. This correctly implements the security requirement.
**Fix:** N/A - Validated implementation.

---
*Generated by deep-audit skill at 2026-05-31T18:19:00.170934*