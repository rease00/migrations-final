# shared/db Audit Report

**Audit Agent:** AUDIT-AGENT-01  
**Date:** 2026-06-20  
**Scope:** All `.ts`/`.tsx` files in `frontend/src/shared/` related to database, config, and plans

---

## Files Audited (29 files)

### Core Schema & Types
| # | File | Lines | Purpose |
|---|------|-------|---------|
| 1 | `schema.ts` | ~940 | Drizzle ORM schema — 30+ tables |
| 2 | `types.ts` | ~260 | Shared frontend TypeScript interfaces |
| 3 | `db/types.ts` | ~150 | Database row type definitions |
| 4 | `drizzle-stub.d.ts` | ~10 | Drizzle type stubs |
| 5 | `global-augmentations.d.ts` | ~10 | Global type augmentations |

### Database Client & Queries
| # | File | Lines | Purpose |
|---|------|-------|---------|
| 6 | `db/client.ts` | ~125 | Turso/libsql client creation, timeout, retry |
| 7 | `db/queries.ts` | ~70 | Query helpers (queryRow, queryRows, execute, transaction) |

### Plan Configuration
| # | File | Lines | Purpose |
|---|------|-------|---------|
| 8 | `plans.ts` | ~300 | Subscription plan SSOT, token packs, VF rates |
| 9 | `limits.ts` | ~50 | Daily generation limit normalization |

### Cache Layer
| # | File | Lines | Purpose |
|---|------|-------|---------|
| 10 | `cacheConfig.ts` | ~50 | Cache TTL values with env var overrides |
| 11 | `cacheKeys.ts` | ~50 | KV cache key generation |
| 12 | `cacheService.ts` | ~260 | Generic KV caching with XFetch early expiration |
| 13 | `d1Cache.ts` | ~280 | D1-backed cache (alternative to KV) |
| 14 | `kv.ts` | ~25 | KV accessor from global runtime bindings |

### R2 Storage
| # | File | Lines | Purpose |
|---|------|-------|---------|
| 15 | `r2DataLayer.ts` | ~200 | Typed R2 payload CRUD |
| 16 | `r2Keys.ts` | ~200 | Canonical R2 key helpers |

### Security & Error Handling
| # | File | Lines | Purpose |
|---|------|-------|---------|
| 17 | `corsOrigins.ts` | ~110 | CORS origin allowlist |
| 18 | `rateLimitConfig.ts` | ~80 | Rate limit definitions |
| 19 | `security/csp.ts` | ~170 | Content-Security-Policy directives |
| 20 | `security/contentProtection.ts` | ~200 | Paid content copy/paste protection |
| 21 | `errors/formatFrontendError.ts` | ~200 | User-friendly error formatting |
| 22 | `errors/formatFrontendError.test.ts` | ~180 | Tests for error formatting |
| 23 | `utils/safeJson.ts` | ~50 | Safe JSON parsing with fallback |
| 24 | `utils/sanitizeError.ts` | ~150 | Error sanitization (PII stripping) |

### Utilities
| # | File | Lines | Purpose |
|---|------|-------|---------|
| 25 | `utils/env.ts` | ~70 | Environment variable accessor |
| 26 | `utils/fnv.ts` | ~50 | FNV-1a hash utility |
| 27 | `utils/idleScheduler.ts` | ~80 | requestIdleCallback wrapper |
| 28 | `config/constants.ts` | ~3 | Re-exports from `@/constants` |
| 29 | `config/featureFlags.ts` | ~80 | Feature flag system (DB-backed) |

### Cross-cutting
| # | File | Lines | Purpose |
|---|------|-------|---------|
| 30 | `analytics.ts` | ~100 | Zaraz-compatible analytics tracking |
| 31 | `engines.ts` | ~50 | TTS engine type definitions |

---

## Findings

### 🔴 HIGH Severity

| File | Line | Issue | Suggestion |
|------|------|-------|------------|
| `schema.ts` | 28-31 | `users` table has BOTH `isAdmin` (boolean) and `role` (text) columns duplicating admin-status concerns. `isAdmin` can be derived from `role === 'admin'`. Risk of inconsistent updates. | Deprecate `isAdmin` and derive from `role`. Or keep it as a denormalized cache but add a DB trigger/check constraint to enforce consistency. |
| `schema.ts` | 79-114 | `accountProfiles` table duplicates `users` with `displayName`, `email`, `status` — documented as "UNDER CONSOLIDATION" but both tables are actively written. Risk of data drift. | Accelerate the consolidation migration. Add a CI check that fails if new code reads from `accountProfiles`. |
| `db/types.ts` | 18-26 | `WalletRow.updated_at` and `created_at` typed as `number` ✅ consistent. BUT `UserProfileRow.created_at` and `updated_at` typed as `string` while the schema uses `timestamp("created_at")` (which returns `number` in `timestamp_ms` mode). **TYPE MISMATCH.** | Change `UserProfileRow.created_at` and `updated_at` to `number` type. |
| `corsOrigins.ts` | 36-38 | `PREVIEW_ORIGINS` hardcodes `vflow-ai.pages.dev` — Cloudflare generates random preview URLs per branch (e.g., `abc123.vflow-ai.pages.dev`). This won't match actual preview deployments. | Document that preview deployments must be manually added, or consider using a wildcard `*.pages.dev` with documented subdomain takeover risk assessment. |
| `plans.ts` | 285-297 | `PLAN_CONFIGS` deprecated export uses a type assertion (`as Record<...>`) with `!` non-null assertions on `PLAN_KEY_ALIASES[raw]`. If the alias map is incomplete, this will produce `undefined` at runtime. | Use explicit check after the bracket access, or make the alias map return `PlanKey | undefined` and handle fallback before the `!`. |
| `cacheService.ts` | 208-212 | `invalidateCachePattern` uses `(page as unknown as { list_complete?: boolean; cursor?: string }).cursor` — double type assertion indicates the `KVBinder.list` type is incomplete. KV pagination API returns `cursor` at top level. | Update `KVBinder.list()` return type to include `cursor` and `list_complete` fields properly. |
| `d1Cache.ts` | 236-238 | `d1Cleanup` uses `(result.meta as Record<string, unknown>)?.rows_written` to count deleted rows — D1 `DELETE` returns `changes` (rows affected), not `rows_written`. This may always return 0. | Use `result.meta.changes` (or `rows_changed`) which is the standard D1 `run()` return for write operations. |

### 🟡 MEDIUM Severity

| File | Line | Issue | Suggestion |
|------|------|-------|------------|
| `schema.ts` | full file | 30+ tables defined in a single 940-line file. Makes navigation difficult and import cycles harder to detect. | Split into domain modules (`schema/auth.ts`, `schema/billing.ts`, `schema/studio.ts`, `schema/tts.ts`). |
| `schema.ts` | 66 | `wallets` table uses `integer` for balance columns. If balances can be fractional (e.g. VF credits as fractional units), integers will silently truncate. | Confirm whether VF/VC balances are always whole integers. If fractional, use `real`. |
| `schema.ts` | 28 | `users.userId` column — what is this? Comment says `uid` maps to `better-auth.user.id`. Is `userId` a legacy field or a different identifier? Lack of JSDoc. | Add JSDoc explaining what `userId` represents vs `uid`. |
| `db/client.ts` | 24-30 | Global mutable `client` variable — singleton pattern makes testing difficult (shared state between tests). No easy way to inject a mock client for test environments. | Refactor to accept an optional `Client` parameter everywhere. Use a factory pattern with a WeakMap for test isolation. |
| `db/client.ts` | 69-99 | `executeWithTimeout` only accepts raw SQL string + `InArgs` — does not support `InStatement` objects used elsewhere in the codebase (e.g., `db.execute({ sql, args })`). | Add an overload that accepts `InStatement` directly. |
| `db/queries.ts` | 48-56 | `transaction()` function uses `BEGIN`/`COMMIT`/`ROLLBACK` — no support for savepoints or nested transactions. If called inside another transaction, `ROLLBACK` will roll back the outer transaction. | Add savepoint support or document that nested transactions are not supported. |
| `plans.ts` | 223 | `getAllPlanConfigs()` creates a new frozen array on every call with `Object.freeze([...])`. While cheap, this allocates memory each call. | Make it a singleton `Object.freeze([...])` at module level. |
| `plans.ts` | 187 | `normalizePlanKey()` silently returns `'free'` for unrecognized values — a typo in a plan key from a config file would be silently swallowed. | Log a warning for unrecognized values before falling back. |
| `engines.ts` | 40-43 | `normalizeManagedTtsEngine()` silently defaults to `'VECTOR'` for unknown values. Same masking risk as `normalizePlanKey`. | Log a warning for unrecognized engine values. |
| `cacheConfig.ts` | 16-18 | `ttlFromEnv` only reads env vars prefixed with `CACHE_TTL_` or `VITE_CACHE_TTL_` during module load (static initialization). Dynamic env changes are not reflected. | Fine for Workers (env is static per request), but if used in long-running Node processes, document that changes require restart. |
| `r2DataLayer.ts` | 66-73 | `readBodyAsString` uses `chunks.flatMap(c => [...c])` which creates intermediate arrays. For large payloads, this doubles memory. | Use a `Uint8Array` of known total length and `set()` method, or Keep the pattern but add a comment acknowledging the memory tradeoff. |
| `r2Keys.ts` | 146-149 | `voiceCloneSampleKeyLegacy` exported without a removal date or migration deadline. Risk of perpetual backward compat debt. | Add a comment with target removal date (e.g., "Remove after 2026-09-01"). |
| `config/constants.ts` | 1 | Single line `export * from '@/constants'` — pure re-export adds an indirection layer. | Either add value here or migrate consumers to import directly from `@/constants`. |
| `utils/safeJson.ts` | 25-28 | Uses `typeof console !== 'undefined' && console.warn` guard for safety, but rest of the codebase (e.g., `cacheService.ts`, `d1Cache.ts`) uses bare `console.error`/`console.warn` without guards. Inconsistent. | Either guard all console calls or remove the guard here for consistency (Worker runtime always has console). |

### 🟢 LOW Severity

| File | Line | Issue | Suggestion |
|------|------|-------|------------|
| `schema.ts` | 292-295 | `watermarkMetadata.expiresAt` has no index despite being used for expiry queries. | Add expiry index (already exists at line 849 in `ttsGenerationHistory` which has this pattern right). |
| `schema.ts` | 250-255 | `studioCharacterPresets.engine` default is `'PRIME'` but not typed as `ManagedTtsEngine` — could accept invalid values. | Use the `ManagedTtsEngine` type from `engines.ts` or add a check constraint. |
| `db/client.ts` | 88-95 | Retry backoff uses `500 * (attempt + 1)` ms — linear backoff. For transient failures, exponential backoff with jitter would be more effective. | Consider exponential backoff: `Math.min(1000 * 2^attempt + random(0, 1000), 10000)`. |
| `d1Cache.ts` | 234 | `nowEpochSec()` implementation is duplicated in `d1Cache.ts`. Consider extracting to a shared helper. | Extract `nowEpochSec()` or use `Date.now() / 1000` inline with `Math.floor()`. |
| `analytics.ts` | 58-68 | `useAnalytics()` hook doesn't tie into React lifecycle — no cleanup, no render optimization. Returns same function reference but creates a new object on each render. | Memoize the return value: `useMemo(() => ({ track: trackEvent }), [])`. |
| `utils/idleScheduler.ts` | 21 | `return setTimeout(task, 0) as unknown as number` — double cast is a code smell. `setTimeout` already returns `number`. | Just `return setTimeout(task, 0)`. |
| `utils/env.ts` | 24-27 | `setEnv()` mutates module-level `_env` — if two different requests (in different contexts) call setEnv concurrently, they race. | Workers don't have concurrent request handlers (single request at a time per isolate), but document this assumption. |
| `rateLimitConfig.ts` | 54 | `getWranglerRateLimitingJson()` has no consumers in the codebase — is it used anywhere? | If unused, remove or add an automated generation step in CI. |
| `errors/formatFrontendError.ts` | 79-89 | `SERVICE_ACCOUNT_CREDENTIAL_PATTERNS` references GCP-specific strings (`metadata server`, `firestore.googleapis.com`, `cloud firestore api has not been used`) — these may be legacy from a Firebase migration. | Audit whether these patterns are still relevant. If Firebase/GCP has been fully migrated, remove them. |

---

## Overall Score: **84/100**

| Category | Score | Reasoning |
|----------|-------|-----------|
| Type Safety | 80 | Some `as` casts, type mismatches in `db/types.ts`, non-null assertions in `plans.ts` |
| Error Handling | 90 | Excellent patterns: `safeJsonParse`, `sanitizeError`, `formatFrontendError` with tests |
| Documentation | 92 | Outstanding JSDoc throughout — migration plans, security notes, usage examples |
| Code Organization | 75 | 30+ tables in single `schema.ts` file, some singletons, `config/constants.ts` is a no-op |
| Testing | 70 | Only `formatFrontendError.test.ts` found — no tests for schema, db/client, cache, plans |
| Import Hygiene | 85 | Clean imports overall; `config/constants.ts` is a redundant re-export |
| Config Hardcoding | 78 | Cloudflare preview URLs hardcoded, env accessor singleton pattern, rate limits and TTLs configurable via env |
| Performance | 88 | XFetch in cache, D1 cache, FNV hash — well thought out. Minor: `getAllPlanConfigs()` allocates each call |

---

## Top 3 Recommendations

### 1. Fix `db/types.ts` Type Mismatch (🔴 HIGH)
`UserProfileRow.created_at` and `updated_at` are typed as `string` but the Drizzle schema uses `timestamp("created_at")` (which is `number` in `timestamp_ms` mode). This will produce silent type errors at runtime if consumers depend on these types.

**Fix:** Change `db/types.ts` lines 15-16 from `string` to `number`.

### 2. Resolve Account Profile Data Duplication (🔴 HIGH)
The `accountProfiles` table duplicates data from `users` (email, displayName, status) with active writes to both. Documented as "UNDER CONSOLIDATION" but no visible deadline. Data drift risk increases with every deployment.

**Fix:** Either complete the migration (add `billingProfile` column to `users`, migrate reads/writes, drop `accountProfiles`), or add a DB trigger that syncs writes between both tables as a safety net.

### 3. Split `schema.ts` into Domain Modules (🟡 MEDIUM)
The 940-line single-file schema contains 30+ tables covering auth, billing, studio, voice cloning, watermarking, TTS history, support, admin, and more. This makes it:
- Hard to find specific table definitions
- Risk of circular imports when individual domains grow
- Difficult to parallelize schema work across team members

**Fix:** Split into `schema/users.ts`, `schema/billing.ts`, `schema/studio.ts`, `schema/tts.ts`, `schema/admin.ts` with a barrel `schema/index.ts` that re-exports all tables.
