# Deep Audit Report — 2026-05-30T01:11:56.446499

## Executive Summary

**Overall Score: 63.3/100 (Grade: D)**

- **Critical issues:** 6
- **High issues:** 10
- **Total findings:** 26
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
| performance | 63/100 | 5% | 3.2 |
| e2e | 98/100 | 5% | 4.9 |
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

**[PERFORMANCE]** `landing/next.config.ts:6` — Image Optimization Disabled
> Next.js image optimization is set to 'unoptimized: true'. This prevents automatic WebP/AVIF conversion and responsive resizing.
**Fix:** Enable image optimization or implement a build-time image transformation pipeline.

**[PERFORMANCE]** `frontend/vite.config.ts:40` — Monolithic Vendor Bundle
> Vite configuration lacks manualChunks. Large dependencies such as Firebase 11.4 and framer-motion are bundled into a single massive chunk.
**Fix:** Implement 'build.rollupOptions.output.manualChunks' to separate heavy SDKs.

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

**[TRUTH]** `frontend/src/server/middleware/apiWrapper.ts:155` — Ignored Plan-Specific Rate Limits
> The apiWrapper middleware hardcodes a limit of 15 RPM for all non-admin users, ignoring plan-specific overrides (e.g., Scale plan's 10 success-RPM defined in account.ts).
**Fix:** Dynamically fetch the RPM limit from the user's plan configuration.

### LOW

**[ARCHITECTURE]** `frontend/app/routes/*.tsx:1` — Alias Underutilization / Relative Import Mess
> Routes in 'frontend/app/routes' use deep relative paths (../../src/...) instead of the configured '@/' alias, making the codebase brittle to refactors.
**Fix:** Update imports to use the '@/' path alias consistently.

### INFO

**[E2E]** `frontend/tests/smoke/app.smoke.spec.ts:150` — Automated Hydration Health Monitoring
> The smoke test suite includes a 'trackRouteHealth' utility that fails tests if 'hydration failed' or 'text content does not match' errors appear in the browser console.
**Fix:** Continue using this pattern across all new E2E tests.

**[TRUTH]** `frontend/app/routes/api.v2.admin.ts:560` — One-Time Reverse Transaction Logic
> Verified: The one-time reverse transaction option is implemented using an 'admin_states' collection to prevent multiple uses by the same administrator. This correctly implements the security requirement.
**Fix:** N/A - Validated implementation.

---
*Generated by deep-audit skill at 2026-05-30T01:11:56.446499*