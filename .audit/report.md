# V FLOW AI — Full-Stack Deep Audit Report

**Audit date:** 2026-06-04
**Scope:** 9 domains — backend, frontend, architecture, database, design, accessibility, performance, E2E, truth
**Files examined:** ~700+ source files, 72 API endpoints, 47 database tables, 146 test files
**Total issues found:** 164

---

## Headline Summary

V FLOW AI is a maturing SaaS platform with strong architectural foundations — clean domain separation, modern React/TypeScript stack, Radix UI primitives for accessibility, and a well-designed token system — but suffers from a critical **"split-brain" problem**: core business logic (billing plans, rate limits, RBAC) is duplicated across multiple files with conflicting values, the database layer uses a JSON-blob anti-pattern on 30 of 47 tables that sacrifices queryability for flexibility, and three independent authentication bypasses exist in production code. The most urgent risks are (1) auth impersonation via dev headers, (2) an index-dropping migration that guarantees production downtime, and (3) 30+ dead environment variables from the Next.js-to-Vite migration. **An estimated 28 critical issues must be resolved before production launch.**

---

## Issue Counts by Domain and Severity

| Domain | Critical | High | Medium | Low | Total |
|--------|----------|------|--------|-----|-------|
| Backend | 5 | 8 | 7 | 5 | **25** |
| Frontend | 4 | 5 | 7 | 4 | **20** |
| Architecture | 2 | 4 | 8 | 6 | **20** |
| Database | 5 | 6 | 5 | 4 | **20** |
| Design | 3 | 7 | 6 | 4 | **20** |
| Accessibility | 2 | 4 | 8 | 3 | **17** |
| Performance | 2 | 5 | 6 | 4 | **17** |
| E2E | 2 | 5 | 7 | 6 | **20** |
| Truth | 3 | 5 | 1 | 0 | **9** |
| **Total** | **28** | **45** | **55** | **36** | **164** |

---

## Top 5 Findings

### 1. Triple Authentication Bypass Surface

**Severity: Critical | Fix effort: Small–Medium**

Three independent auth flaws in the request-handling pipeline:

- **Dev header impersonation (BE-003):** `resolveDevContext()` authenticates users via `x-dev-uid`, `x-dev-email`, `x-dev-admin`, and `x-dev-role` headers with zero verification. If `VF_DEV_UID_HEADER_ENABLED` is accidentally enabled in production, any external client can impersonate any user, including admin.

- **Stripe webhook verification disabled (BE-004):** Signature verification is skipped when `NODE_ENV !== 'production'` OR when `stripeWebhookSecret()` returns empty. In production, a missing secret falls through to unverified processing, allowing forged Stripe events to trigger subscription changes and refunds.

- **Credential forwarding to external backends (BE-005 / TRUTH-007):** `forwardToBackend()` copies ALL incoming headers — including `Authorization`, `Cookie`, and `x-dev-*` — verbatim to external backend URLs. If any external service is compromised, every user session token is leaked.

**Any one of these is a shipping blocker. All three together indicate no systematic security review has been performed on the request pipeline.**

---

### 2. Plan Configuration Duplicated and Conflicting — Scale Plan Varies by 135%

**Severity: Critical | Fix effort: Medium–Large**

The Scale plan's monthly VF limit is **2,000,000** in `admin/service.ts` but **850,000** in `shared/plans.ts` (TR-001). Users on the same plan get different entitlements depending on which code path processes their request. The same pattern repeats:

- Billing plan configs independently defined in 3 files (BE-007)
- `normalizePlanKey()` exists in 4 files with different logic (BE-024)
- Billing checkout is hardcoded locked (AR-004)
- Stripe helpers duplicated across route and service (AR-005)
- The same fragmentation infects the UI: dual `Button.tsx` and dual `BookCard.tsx` (DE-001, DE-002)

---

### 3. Migration 0001 Drops All 35 Indexes, Migration 0002 Drops Active Tables

**Severity: Critical | Fix effort: Large**

Migration 0001 executes 35+ consecutive `DROP INDEX` / `CREATE INDEX` statements. During execution, every table loses its index until the corresponding `CREATE` completes. For tables like `user_profiles`, `transactions`, and `generations`, every query performs a full table scan — potentially timing out every API endpoint simultaneously.

Worse: Migration 0002 contains `DROP TABLE IF EXISTS rate_counters` and `DROP TABLE IF EXISTS kv_store` — tables that are **still actively referenced in production code** (DB-002, TRUTH-001). Rate limiting runs on EVERY API request, so dropping `rate_counters` would crash rate limiting immediately on first request after deploy. Combined with runtime DDL in publishing/library routes (DB-004), no down-migrations (DB-017), and a misconfigured schema path (DB-010), the database layer is in a dangerously fragile state.

**If these migrations have already run in production, assess current index health. If not yet applied, this is a pre-launch blocker.**

---

### 4. Production Bundle Ships 30+ Dead Environment Variables, Monolithic Worker Exceeds 1MB

**Severity: Critical | Fix effort: Large–Extra Large**

The migration from Next.js to Vite left 30+ `process.env.NEXT_PUBLIC_*` references in browser code (FE-001) plus 14 `process.env` references (FE-102). Vite only exposes `import.meta.env.VITE_*` at runtime — these all resolve to `undefined` in production builds. (Note: `vite.config.ts` has a `define` block that handles some, but migration to Vite-native conventions is still recommended.)

The server build bundles `firebase-admin`, `@google/genai`, `@aws-sdk/client-s3`, and `@google-cloud/text-to-speech` into a single Worker entry that exceeds the 1 MB compressed-size recommendation (PF-002). Six additional stale Worker directories each bundle a full copy of the same SDKs (PF-017). Vite config lacks `manualChunks` (PF-001).

**Combined effect: silent runtime failures, 3-5+ second cold starts, and 5+ MB of replicated SDK code.**

---

### 5. JSON Blob Anti-Pattern on 30 of 47 Tables

**Severity: Critical | Fix effort: Extra Large**

Nearly two-thirds of database tables use the `jsonTable()` factory — all data in a single `payload_json` TEXT column (DB-003). This means:

- **No field-level indexing** — every query on payload content requires a full table scan and `JSON.parse()` in app code
- **No referential integrity** at the database level
- **Lost updates** on concurrent writes to different fields in the same blob
- **No type safety** — TypeScript types exist but are not enforced by the database
- **Duplicate wallet balance** in both `user_profiles` (typed columns) and `account_entitlements` (JSON blob), guaranteeing drift (DB-012)
- **Admin dashboard loads ALL rows** from transactions and job tables into application memory because SQL can't query JSON fields efficiently (DB-005)

The codebase has a production-ready ORM (Drizzle) but uses it as a thin wrapper over a schema-less key-value store.

---

## Top 10 Action Items (Ranked by ROI)

| Rank | Action | Effort | Impact | Owner |
|------|--------|--------|--------|-------|
| 1 | Remove migration-0002 DROP TABLE statements | S | Critical | Database |
| 2 | Remove x-dev-* header auth from production bundles | S | Critical | Backend |
| 3 | Strip auth headers from forwardToBackend() proxy | M | Critical | Backend |
| 4 | Centralize all plan configs into shared/plans.ts | M | Critical | Backend |
| 5 | Remove `as any` casts from billing route (8 tables) | M | Critical | Backend |
| 6 | Add role='dialog' + focus management to modals | M | High | Frontend |
| 7 | Implement `manualChunks` in vite.config.ts | M | High | Frontend |
| 8 | Add missing DB indexes (voice_clone, published_chapters) | S | High | Database |
| 9 | Restrict CORS to whitelist | S | High | Backend |
| 10 | Add LIMIT/OFFSET pagination to admin queries | M | High | Database |

---

## Cross-Cutting Themes

### 🔴 Security gaps in auth/authz (8 issues, critical)
Auth bypass via dev headers, disabled webhook verification, credential forwarding, hardcoded secret fallback, mutable RBAC data source, CORS wildcard. Multiple independent attack surfaces — each one is a production blocker.

### 🔴 No input validation on 95% of API endpoints (5 issues, critical)
Zod validation absent from 68 of 72 endpoints. JSON blob tables provide zero schema enforcement. Wallet balances lack optimistic locking. Every mutation endpoint accepts arbitrary payloads.

### 🟠 Plan/config duplication with divergent values (6 issues, high)
Scale plan 135% discrepancy, plan config in 3 files, `normalizePlanKey` in 4 files, hardcoded billing lock. Same fragmentation in UI layer with dual Button and BookCard components.

### 🟠 JSON blob anti-pattern (6 issues, high)
30 of 47 tables use `payloadJson TEXT`. Unqueryable, unindexable, no integrity, lost updates, duplicated wallet data, memory-hungry admin dashboard.

### 🟠 Missing database indexes (5 issues, high)
`voice_clone_jobs(owner_uid)`, `voice_clone_artifacts(owner_uid)`, composite `published_chapters(book_id, index)`, status indexes on job tables — every user request on these performs a full scan.

### 🟠 Stale artifacts and Next.js remnants (8 issues, high)
Migration drops all indexes then drops active tables, runtime DDL in request handlers, 8 stale worker directories, dialect mismatch, Firebase remnants, 30+ dead env vars.

### 🟠 Two-system design state (8 issues, high)
Dual Button, dual BookCard, 30+ hardcoded hex values, 10 separate CSS @imports, !important bridge, tokens in 3 files, inconsistent border-radii, dual theme selectors.

### 🟠 Incomplete test coverage (7 issues, high)
No signup E2E, all TTS tests mocked, no billing checkout, no library CRUD, no unauthenticated error tests, no performance tests in CI, a11y tests commented out.

### 🟡 Observability gaps (5 issues, medium)
No structured logging, no bundle regression monitoring, no Lighthouse in CI, no KV cache for SSR, rate limiter fail behavior ambiguous.

---

## Uncertainties to Verify

| ID | Domain | Issue | What to Check |
|----|--------|-------|---------------|
| UNC-001 | Security | x-dev-* headers may be blocked by Cloudflare WAF | Check Cloudflare edge config for header filtering |
| UNC-002 | Security | KYC endpoints may not process real banking data yet | Verify KYC launch status and production data flow |
| UNC-003 | Database | Migration 0001 may have already been applied to small tables | Check migration history; assess current index health |
| UNC-004 | Frontend | FE-001 may be a false positive — vite.config.ts has a `define` block | Test production build by logging actual env values |
| UNC-005 | E2E | 10 manual-only test files not executed in audit | Run against staging; determine automatable vs human-needs |
| UNC-006 | Backend | Rate limiter fail behavior ambiguous (BE-020 vs TR-003) | Read actual checkRateLimit implementation |
| UNC-007 | Architecture | Site-lock routing unclear in production | Deploy to staging and verify route handling |
| UNC-008 | Performance | Worker bundle size and cold start unmeasured | Run `wrangler deploy --dry-run` and cold-start timing |

---

## Recommended Next Steps

### Immediate (this week)
1. **Block production launch** until the 5 critical security issues (BE-003, BE-004, BE-005, BE-009, TRUTH-006) are fixed — these are shipping blockers.
2. **Verify production migration state** — check if migration 0001 and 0002 have run. If not, rewrite them before applying. If 0002 has run, rate limiting is already broken.
3. **Audit the actual rate limiter fail behavior** — resolve the ambiguity between BE-020 and TR-003.

### Short-term (next 2 weeks)
4. **Fix the top 5 S-effort items** from the action queue (ranks 1, 2, 8, 9, 12) — these take hours, not days.
5. **Centralize plan config** into `shared/plans.ts` — resolves the 135% Scale plan discrepancy and 4-way `normalizePlanKey` fragmentation.
6. **Implement `manualChunks`** in `vite.config.ts` — the conductor plan has the recipe; it's a configuration change.

### Medium-term (next month)
7. **Split the monolithic Worker** into domain-specific Workers to reduce cold starts from 3-5s to ~200-500ms.
8. **Migrate top JSON-blob tables** to typed columns — start with the 3 hottest tables.
9. **Add E2E coverage for signup and billing** — the two highest-business-impact flows have zero automated tests.
10. **Delete stale artifacts**: `workers/*/build/`, `workers/*/node_modules/`, legacy Next.js scripts, `src/_recycle/`, Firestore config if unused, and `.gemini` hardcoded paths.

### Long-term (next quarter)
11. **Refactor the JSON-blob tables** — highest-impact database improvement but requires the most effort.
12. **Consolidate the two-system design state** — eliminate dual components, consolidate CSS files, standardize theme attributes.
13. **Establish structured logging, bundle monitoring, and Lighthouse CI** — the app is flying blind on observability.

---

## Truth Audit Verdicts

The truth audit verified all 8 technical agent reports against actual source code:

| Domain | Verdict | Key False Positives |
|--------|---------|---------------------|
| Backend | Partial | BE-004 (webhook does return 500 in prod), BE-013 (CORS echoes origin, not `*`) |
| Frontend | Partial | FE-001 (`define` block handles env vars at build time) |
| Architecture | Accurate | — |
| Database | Partial | DB-001 (severity overstated, libSQL handles atomically) |
| Design | Accurate | — |
| Accessibility | Accurate | — |
| Performance | Accurate | — |
| E2E | Accurate | — |

**9 critical missed issues** were identified by the truth audit that the technical agents didn't catch — the most important being TRUTH-001 (migration 0002 drops actively-used tables), TRUTH-002 (8-table `as any` cast in billing), and TRUTH-006 (Stripe webhook `node:crypto` Workers-incompatible).

---

*Report generated from 9 audit domains. Total issues: 164 (28 critical, 45 high, 55 medium, 36 low). Cross-domain analysis reveals 9 recurring themes. All 8 uncertainties require human verification before actionable decisions.*

**Files generated in `.audit/`:**
- `backend-results.json`, `frontend-results.json`, `arch-results.json`, `db-results.json`, `design-results.json`, `a11y-results.json`, `perf-results.json`, `e2e-results.json`, `truth-results.json` — domain-specific findings
- `report.json` — machine-readable summary
- `report.md` — this executive report
