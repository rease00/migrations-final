# Agent 2 — Backend / Worker Deep Audit Report

**Audited by:** Agent 2 of 5 — Backend / Worker Deep Audit
**Date:** 2026-06-08
**Workspace:** `c:\Users\1wasi\OneDrive\Desktop\migrations final`

---

## 1. Overall Score: **48/100**

| Category | Score | Key Drag |
|----------|-------|----------|
| Schema & DB | 45/100 | 20+ JSON blob tables, missing indexes, FK mismatch |
| API Routes & Endpoints | 50/100 | `bypassAuth` on critical endpoints, inconsistent validation |
| Auth & Sessions | 60/100 | Better-auth properly implemented, but Firebase shim still in use |
| Error Handling & Logging | 40/100 | Logger exists but unused; bare `console.*` everywhere |
| Data Flow & Architecture | 45/100 | Single Worker bottleneck, race conditions in VF deduction |
| Security | 35/100 | Static PII salt, Firebase shim no-ops, dev bypass patterns |
| **Overall** | **48/100** | |

> Previous score (from earlier audit): 55/100 — **declined by 7 points** due to more issues found and lack of remediation on previously identified critical issues.

---

## 2. Critical Issues (Production Blockers)

### CRIT-01: Single Worker Architecture — No Route Isolation
- **Severity**: CRITICAL
- **Status**: STILL PRESENT
- **File**: `frontend/wrangler.jsonc`, `frontend/app/routes.ts`
- **Detail**: The 7 workers listed in the project overview (admin, api, app, auth, billing, landing, novel, studio) DO NOT EXIST as separate deployable units. There is ONE Cloudflare Worker (`v-flow-ai`) defined in `frontend/wrangler.jsonc`. The `workers/` directories contain only log files. All API routes, billing logic, admin functions, TTS processing, and database access run in a SINGLE Worker process. This means:
  - No fault isolation — a crash in `api.v2.tts.ts` takes down the entire billing system
  - No independent scaling — TTS-heavy traffic starves API endpoints
  - No separate deployment lifecycles — one bad deploy affects everything
  - Single 256MB memory limit (Worker default) shared across ALL routes
  - All env vars and secrets in one `wrangler.jsonc` file

### CRIT-02: `node:crypto` Usage in Worker Runtime
- **Severity**: CRITICAL
- **Status**: NEW FINDING
- **Files**: `frontend/app/routes/api.v2.ai.ts`, `frontend/app/routes/api.v2.admin.ts`, `frontend/app/routes/api.v2.account.ts`, `frontend/app/routes/api.v2.tts.ts`, `frontend/app/routes/api.v2.studio.ts`, `frontend/app/routes/api.v2.library.ts`, `frontend/app/routes/api.v2.voiceClone.ts`, `frontend/src/server/services/tts-router.ts`, `frontend/src/server/services/vertex.server.ts`
- **Detail**: 8+ route files and 2+ service files import from `node:crypto`:
  - `createHash`, `randomUUID`, `createPrivateKey`, `createSign`, `createHmac`, `timingSafeEqual`
  - `createPrivateKey` and `createSign` are used for JWT assertion generation in Vertex AI service accounts
  - `Buffer` from `node:buffer` used in `api.v2.tts.ts`, `api.v2.ai.ts`
  - While `nodejs_compat` flag is set, `createPrivateKey`/`createSign` reliability on Workers edge is NOT guaranteed. A runtime crash in JWT signing would disable ALL TTS functionality.
  - **Recommendation**: Use Web Crypto API (`crypto.subtle`) for all crypto operations instead of `node:crypto`.

### CRIT-03: Firebase Admin Shim Silently No-Ops
- **Severity**: CRITICAL
- **Status**: STILL PRESENT
- **Files**: `frontend/src/server/firebaseAdmin.ts`, `frontend/src/server/admin/service.ts`, `frontend/src/server/account/service.ts`, `frontend/src/server/library/service.ts`
- **Detail**: The Firebase Admin shim (`firebaseAdmin.ts`) returns no-op implementations for `getFirebaseAdminAuth()` and `getFirebaseAdminFirestore()`. Yet these are STILL imported and called in:
  - `admin/service.ts` — calls `getFirebaseAdminAuth().updateUser()` and `revokeRefreshTokens()` — these silently do nothing
  - `account/service.ts` — calls `getFirebaseAdminFirestore()` for notification preferences, support conversations, user profiles — these return empty data
  - `library/service.ts` — calls `getFirebaseAdminFirestore()` — same issue
  - **Impact**: Admin user management (disable, password reset, token revocation) silently fails. Profile reads/writes via Firestore return empty/no-op.
  - All Firebase usage should have been migrated to better-auth + Drizzle.

### CRIT-04: 20+ JSON Blob Tables Defeat SQL Optimization
- **Severity**: CRITICAL
- **Status**: STILL PRESENT
- **File**: `shared/schema.ts`
- **Detail**: The `jsonTable()` helper creates tables with a single `payload_json TEXT` column — all data is opaque JSON with ZERO queryable columns or indexes at scale for:
  - `billing_operations`, `billing_webhook_events`, `billing_stripe_customers`, `billing_coupons`, `billing_coupon_redemptions`, `billing_wallet_transactions`
  - `admin_rbac_assignments`, `admin_config`
  - `studio_generations`, `studio_sessions`, `studio_character_presets`
  - `account_generation_history`, `account_notification_preferences`, `library_books_cache`, `library_reader_sessions`
  - `domain_jobs`, `published_imports`, `account_support_conversations`
  - `reader_legal_ack` (jsonTable), `account_user_id_index` (jsonTable)
  - At 10M users, EVERY query against these tables triggers a full sequential scan of the JSON column. No WHERE pushdown, no indexed access, no partial reads.
  - **Impact**: As user count grows, all billing, admin, studio, and account operations degrade to O(n) table scans.

### CRIT-05: PII Encryption Uses Static Salt
- **Severity**: CRITICAL
- **Status**: NEW FINDING
- **File**: `frontend/src/server/auth/encryption.ts`
- **Detail**: The PBKDF2 key derivation uses `'vf-pii-salt-static'` as the salt — a hardcoded, publicly-known value. This breaks the purpose of PBKDF2 salting:
  ```typescript
  salt: enc.encode('vf-pii-salt-static'), // In a more complex system, use a per-user salt
  ```
  The comment acknowledges this but the fix is not implemented. A static salt means:
  - Same password + same salt = same derived key
  - Rainbow table attacks feasible if the secret is compromised
  - No per-user key diversification
  - Also: `decryptPII()` silently returns original text on decryption failure (`return encryptedText`), creating a downgrade attack where an attacker can replace ciphertext with plaintext.

### CRIT-06: Billing Webhook bypassAuth with No Auth
- **Severity**: CRITICAL
- **Status**: NEW FINDING
- **File**: `frontend/app/routes/api.v2.billing.ts` (line 771)
- **Detail**: The Stripe webhook handler is wrapped in `{ bypassAuth: true }`. While it validates the Stripe webhook signature, ANY request reaching this handler before signature verification could cause excessive processing. The CORS headers are set regardless of authentication. An attacker could trigger repeated webhook processing attempts, potentially causing resource exhaustion.

### CRIT-07: VF Balance Deduction Has TOCTOU Race Condition
- **Severity**: CRITICAL
- **Status**: NEW FINDING
- **File**: `frontend/src/server/services/vf-service.ts`
- **Detail**: The `deductVfFromBalance()` function reads entitlements into memory, computes new balances, and writes back the entire JSON blob. Between read and write, a concurrent request could also read the old balance, leading to double-spending:
  ```typescript
  const entitlements = await readAccountEntitlements(db, uid)
  // ... compute new balances in memory ...
  await writeAccountEntitlements(db, uid, { ...entitlements, ...newBalance })
  ```
  The `version` column exists on the `user_profiles` table (optimistic locking) but is NOT used in the entitlements read/write path. At scale, this WILL cause balance corruption under concurrent TTS requests.
  - **Warmly recommended**: Use SQL `UPDATE ... SET balance = balance - cost WHERE balance >= cost RETURNING *` for atomicity.

### CRIT-08: Dev Mode Sign-In Intercept Destroys User Records
- **Severity**: CRITICAL
- **Status**: NEW FINDING
- **File**: `frontend/app/routes/api.auth.ts`
- **Detail**: The `handleSignInIntercept` function DELETES and recreates user records on every sign-in:
  ```typescript
  await db.delete(sessionTable).where(eq(...))
  await db.delete(accountTable).where(eq(...))
  await db.delete(authUser).where(eq(...))
  ```
  In production, if this path is triggered (e.g., the sign-in intercept catches the request), ALL user sessions, linked accounts, and the auth user record are destroyed. The function creates a new user with `isAdmin` determined by email pattern matching (`email.includes("admin")`) — any user with "admin" in their email gets admin privileges.

---

## 3. High Issues (Fix Before Next Release)

### HIGH-01: `drizzleClient.ts` Environment File Loading
- **Status**: PARTIALLY FIXED (was fs.readFileSync at top level, now lazy-loaded)
- **File**: `frontend/src/server/db/drizzleClient.ts`
- **Detail**: The original critical issue was `fs.readFileSync` at module top-level — this is now wrapped in lazy `loadNodeModules()` + `loadEnvFiles()` with runtime guards. However, the code path STILL calls `fs.readFileSync(envPath, 'utf8')` inside `loadEnvFiles()`, which will throw on Workers if a .env file were present. In production, `initEnv()` is called first, so this path is never reached — but the risky code still exists.

### HIGH-02: Library Route WebSocket/bypassAuth
- **Status**: NEW FINDING
- **File**: `frontend/app/routes/api.v2.library.ts` (line ~1017)
- **Detail**: The library route's `loader` uses `{ bypassAuth: true }` to handle WebSocket upgrades for TTS streaming. No auth check on the WebSocket connection itself. While the `action` handler checks auth, the WebSocket path could allow unauthenticated streaming.

### HIGH-03: Account Profiles Table Redundancy
- **Status**: STILL PRESENT
- **Files**: `shared/schema.ts` — `user_profiles` vs `account_profiles`
- **Detail**: There are TWO user profile tables: `user_profiles` (with typed columns: `uid` PK, email, displayName, plan, balances, etc.) and `account_profiles` (jsonTable: `uid` PK, `payload_json`). These represent the same concept with different schemas. Code references both inconsistently. The `apiWrapper.ts` inserts into `user_profiles`, while `account` services read from `account_profiles`.

### HIGH-04: Entitlements Cache 30-Second Staleness
- **Status**: NEW FINDING
- **File**: `frontend/src/server/middleware/entitlements.ts`
- **Detail**: In-memory cache with 30-second TTL. Plan changes, admin role grants, and balance updates take up to 30 seconds to propagate. The cache eviction is aggressive (deletes 1000 random keys when over 10,000 entries). Under heavy load, valid cache entries are purged while stale ones remain.

### HIGH-05: Migration 0002 Uses Wrong Foreign Key Behavior
- **Status**: NEW FINDING
- **File**: `frontend/drizzle/migrations/0002_better_auth.sql`
- **Detail**: The migration SQL for `session` and `account` tables uses `ON DELETE no action`, but `shared/schema.ts` defines them as `ON DELETE CASCADE`. This mismatch means the live database schema and the Drizzle ORM schema are out of sync. Cascading deletes won't work as expected if the database was migrated using this SQL. The Drizzle schema will try to apply CASCADE behavior, but the underlying DB doesn't support it.

### HIGH-06: No Input Validation on Several API Routes
- **Status**: STILL PRESENT
- **Detail**: Zod validation schemas exist in `requestSchemas.ts` but are only used by `api.v2.account.ts`. The following routes accept raw `request.json().catch(() => ({}))` without validation:
  - `api.v2.publishing.ts`, `api.v2.studio.ts`, `api.v2.billing.ts`, `api.v2.tts.ts`, `api.v2.voiceClone.ts`, `api.v2.library.ts`
  - All use helper functions (`asString`, `asNumber`, etc.) that silently default on failure — a misspelled field name compiles and runs with no error.
### HIGH-07: Billing Service Duplicates Plan Config
- **Status**: PARTIALLY FIXED (shared/plans.ts is the SST, but billing service has own copy)
- **File**: `frontend/src/server/billing/service.ts` (lines ~228-245)
- **Detail**: `billing/service.ts` defines its own `billingPlanMeta` object duplicating plan limits from `shared/plans.ts`. Some values slightly differ:
  - `scale` token pack discount: 15% in billing vs 10% in shared/plans.ts
  - This means users on Scale plan see different discount percentages through the billing service vs the shared catalog.

### HIGH-08: No Idempotency for Critical Billing Operations
- **Status**: NEW FINDING
- **Files**: `frontend/src/server/billing/service.ts`, `frontend/app/routes/api.v2.billing.ts`
- **Detail**: While `stripeReq` accepts an `idempotencyKey`, many billing mutations (plan changes, entitlement updates, wallet balance changes) do NOT enforce idempotency. A network retry could apply the same operation twice, leading to balance corruption or double-charging.

---

## 4. Medium Issues (Fix This Quarter)

### MED-01: Structured Logger Exists But Unused
- **Status**: NEW FINDING
- **File**: `frontend/src/server/observability/logger.ts`
- **Detail**: A well-designed structured logger with JSON output, log levels, and child loggers exists. Zero route or service files import it. All code uses raw `console.log`/`console.error`/`console.warn`. This means:
  - No structured logging in production
  - No log correlation (no request IDs, trace IDs)
  - Can't easily ingest into log aggregation
  - The logger supports child contexts for per-request tracing — unused

### MED-02: No GDPR Data Export/Delete Endpoints
- **Status**: STILL PRESENT
- **Detail**: Account deletion functionality appears to exist in `api.v2.account.ts`, but no dedicated GDPR data export endpoint was found. Users cannot request a copy of their data. The account delete confirmation phrase is hardcoded (`DELETE_MY_ACCOUNT`) and doesn't trigger a full data cascade across all jsonTables.

### MED-03: No Rate Limiting on Webhook Endpoint
- **Status**: NEW FINDING
- **File**: `frontend/app/routes/api.v2.billing.ts` (bypassAuth webhook handler)
- **Detail**: The Stripe webhook endpoint is marked `{ bypassAuth: true }` with `rateLimitType` defaulting to 'general'. The general rate limit may not protect against webhook replay attacks. Stripe webhooks should have a separate, stricter rate limiter potentially at the edge (WAF level).

### MED-04: Voice Clone Runtime Config Deep Fallback Chain
- **Status**: NEW FINDING
- **File**: `frontend/src/server/voiceClone/service.ts` (`readRuntimeConfig`)
- **Detail**: 4+ levels of fallback for URLs and tokens make it impossible to know which values are active. The same env var `VF_VOICE_CLONE_RUNTIME_URL` is used for clone, separation, AND watermark base URLs in the fallback chain. A misconfiguration could route watermark requests to the clone runtime.

### MED-05: `account_profiles` Still Has `userId` Without Unique Index
- **Status**: STILL PRESENT
- **File**: `shared/schema.ts`
- **Detail**: The `account_user_id_index` table exists as a jsonTable, but there's no database-level UNIQUE constraint on `userId` in `user_profiles` or `account_profiles`. Two accounts could claim the same userId.

### MED-06: Admin Route Uses Manual Permissions Check Instead of Middleware
- **Status**: NEW FINDING
- **File**: `frontend/app/routes/api.v2.admin.ts`
- **Detail**: RBAC permissions are defined inline in the admin route file (`ROLE_PERMISSIONS`, `hasPermission()`). This should be extracted into a reusable middleware. The admin route also has inline SQL for table creation (`ADMIN_SCHEMA`), which should be in proper migrations.

### MED-07: Vite Config Imports `node:fs` At Top Level
- **Status**: NEW FINDING
- **File**: `frontend/vite.config.ts`
- **Detail**: `import fs from 'node:fs'` at the top of vite.config.ts — while this runs at build time only, the `servicesAliasPlugin` uses `fs.existsSync()` in a custom Vite plugin. If the Worker build process triggers this plugin in a non-Node context, it could crash. Mitigated by the fact that Vite always runs in Node.js.

### MED-08: `api.dev.ts` Exists With No Development-Only Guard
- **Status**: NEW FINDING
- **File**: `frontend/app/routes/api.dev.ts`
- **Detail**: The dev API route (`/api/dev/*`) exists in the route table and is deployed to production. While both its loader and action return 404, having a dedicated dev route in production is a footgun. A future code change that adds functionality here would be immediately deployed.

---

## 5. Low/Info Issues

### LOW-01: `GET /api/v2/ops/contracts` Exposes Internal Architecture
- **File**: `frontend/app/routes/api.v2.ops.ts`
- **Detail**: Returns detailed replatforming contract domains, statuses, and migration phase info — potentially useful to attackers mapping the API surface.

### LOW-02: Watermarking Audio Pre-Emption
- **File**: `frontend/src/server/services/watermark.ts`
- **Detail**: Audio watermarking implementation exists but generates audible tones at -18dB (dual-tone) and -35dB (forensic). These could affect audio quality for legitimate users.

### LOW-03: No Test Coverage for Server Code
- **Status**: STILL PRESENT
- **Detail**: No server-side test files found. All route files have zero test coverage.

### LOW-04: Hardcoded Admin Emails in Auth Interceptor
- **File**: `frontend/app/routes/api.auth.ts` (line ~60)
- **Detail**: `isAdmin = email === "admin1@vflowai.com" || email === "admin@voiceflow.local"` — hardcoded email pattern matching for admin role assignment in dev mode.

### LOW-05: `rateCounters` Table Defined But Unused
- **File**: `shared/schema.ts`
- **Detail**: `rateCounters` table is defined in schema but the `apiWrapper.ts` uses Cloudflare native `[[rate_limiting]]` bindings instead. The table is dead code.

---

## 6. Previous Critical Issue Status

| # | Previous Issue | Status | Evidence |
|---|---|---|---|
| 1 | `drizzleClient.ts` uses `fs.readFileSync` — crashes on Workers | **PARTIALLY FIXED** | Lazy-loaded behind `isNodeRuntime()` check, but `readFileSync` code still exists in `loadEnvFiles()` |
| 2 | Admin API routes use `bypassAuth:true` — admin ops unprotected | **PARTIALLY FIXED** | Admin routes no longer use `bypassAuth`, but billing webhook and library loader do |
| 3 | AWS SDK in client bundle via vite manualChunks | **NOT VERIFIED** | Frontend bundle audit needed — no AWS SDK imports found in backend |
| 4 | Token gate is mock-only (setTimeout, no API call) — revenue bypass | **FIXED** | Rate limiting now uses Cloudflare native `[[rate_limiting]]` bindings; VF deduction uses entitlements |
| 5 | 20+ JSON blob tables defeat SQL optimization at 10M users | **STILL PRESENT** | All `jsonTable()` tables still exist unchanged |
| 6 | PII bank fields potentially unencrypted in Turso | **STILL PRESENT** | Encryption module exists but static salt; decryption silently falls back to plaintext |
| 7 | CORS includes localhost in production | **FIXED** | CORS now uses strict allowlist with production origins only |
| 8 | No GDPR data export/delete endpoints | **STILL PRESENT** | No data export endpoint found; delete is partial |

---

## 7. New Issues Found

| # | Issue | Severity | Category |
|---|---|---|---|
| N1 | Single Worker architecture — no isolation across routes | CRITICAL | Architecture |
| N2 | `node:crypto` imports in 8+ route/service files | CRITICAL | Worker Compatibility |
| N3 | Firebase Admin shim still active in 3 service files | CRITICAL | Auth Migration |
| N4 | PII encryption uses hardcoded static salt | CRITICAL | Security |
| N5 | VF balance deduction has TOCTOU race condition (no atomic UPDATE) | CRITICAL | Data Integrity |
| N6 | Dev sign-in interceptor destroys user records on every sign-in | CRITICAL | Data Loss |
| N7 | Billing webhook `bypassAuth` with no rate limiting | CRITICAL | Security |
| N8 | Structured logger exists but unused | HIGH | Observability |
| N9 | Library WebSocket route uses `bypassAuth` | HIGH | Security |
| N10 | Migration 0002 uses wrong FK behavior (no action vs cascade) | HIGH | DB Schema |
| N11 | Billing service duplicates plan config with differing values | HIGH | Consistency |
| N12 | No idempotency on billing mutations | HIGH | Data Integrity |
| N13 | `api.dev.ts` deployed to production | MEDIUM | Security |
| N14 | Admin RBAC permissions defined inline in route file | MEDIUM | Architecture |
| N15 | Voice clone config has 4+ level fallback chain | MEDIUM | Maintainability |
| N16 | Entitlements cache 30s TTL with aggressive bulk eviction | MEDIUM | Performance |
| N17 | Hardcoded admin emails in auth interceptor | LOW | Security |

---

## 8. Worker-by-Worker Assessment

### Architecture Reality Check
The system deploys as a **SINGLE Cloudflare Worker** defined in `frontend/wrangler.jsonc`. The 7 "workers" (admin, api, app, auth, billing, landing, novel, studio) exist only as logical groupings via routes. The `workers/` directories contain log files only — no deployable code.

### 8.1 Admin (api.v2.admin.ts)
- **Size**: ~500+ lines
- **Auth**: Uses `apiHandler` (authenticated by default)
- **RBAC**: Inline permission checks with `ROLE_PERMISSIONS` map
- **Issues**: Manual inline RBAC, no relationship extraction to shared middleware
- **OK**: RBAC permissions are well-defined, admin audit events logged

### 8.2 API (api.v2.*)
- **Files**: 10+ route files
- **CORS**: Centralized in `apiWrapper.ts` — good
- **Issues**: Inconsistent validation — only account routes use Zod schemas

### 8.3 App (root.tsx + entry files)
- **SSR**: Proper streaming SSR with `renderToReadableStream`
- **Theme**: Cookie-based theme resolution with `Vary: Cookie` header — excellent
- **Caching**: Cache headers properly set based on route type

### 8.4 Auth (api.auth.ts + better-auth.ts)
- **Status**: Migrated from Firebase to better-auth
- **Issues**: Firebase shim still referenced; dev sign-in interceptor is destructive
- **Good**: Session verification, cookie management, trusted origins configured

### 8.5 Billing (api.v2.billing.ts + billing/service.ts)
- **Stripe**: Direct Stripe API calls (no SDK) — reduce bundle size but no SDK safety
- **Issues**: `bypassAuth` on webhook, duplicate plan config, no idempotency on mutations
- **Good**: Constant-time webhook signature verification

### 8.6 Landing (routes/landing.tsx)
- **Not audited** — frontend page, no backend logic

### 8.7 Novel (api.v2.library.ts, api.v2.studio.ts, api.v2.publishing.ts)
- **Library**: WebSocket TTS streaming, bypassAuth on loader
- **Studio**: Vertex AI TTS with multiple service account fallback — good failover design
- **Publishing**: Book/chapter CRUD with dataJson pattern — similar jsonTable anti-pattern
- **Issues**: `node:crypto` usage, no input validation

---

## 9. Strengths

1. **CORS Implemented Correctly**: Strict origin allowlist with preview deployment support. Consistent across `apiWrapper.ts` and `entry.worker.ts`.

2. **Better-auth Migration Done**: Authentication is now on better-auth with Drizzle adapter. The `BETTER_AUTH_SECRET` check enforces security in all environments.

3. **Native Cloudflare Rate Limiting**: Using `[[rate_limiting]]` bindings instead of DB counter tables — zero DB overhead for rate limiting, proper edge enforcement.

4. **Structured Logger Exists**: The logger in `observability/logger.ts` is well-designed with log levels, JSON output, and child loggers. It just needs to be adopted.

5. **Web Crypto for PII Encryption**: Using AES-GCM with PBKDF2 key derivation — correct algorithm choice. Just needs per-user salt.

6. **Multi-Project Vertex AI Fallback**: TTS routing across multiple GCP projects with automatic 429 detection and region fallback.

7. **SSR Streaming**: Proper shell-flush streaming for reduced TTFB. Cache headers with `Vary: Cookie` for theme correctness.

8. **Optimistic Locking Version Column**: The `version` column exists on `user_profiles` (though not used by `vf-service.ts`).

9. **Audio Watermarking**: Dual-tone audible + forensic inaudible watermark for copyright protection.

10. **D1 for Voice Clone Audit**: Separate D1 database for voice clone artifacts provides audit trail independent of Turso.

---

## 10. Top 10 Recommendations

### 1. Split into Multiple Workers
**Priority: IMMEDIATE**
Create separate Workers for: (a) Auth/Billing (financial), (b) TTS/Studio (compute-heavy), (c) Admin/AdminOps (privileged), (d) App/Library (user-facing). This provides fault isolation, independent scaling, and separate deployment lifecycles.

### 2. Replace `node:crypto` with Web Crypto API
**Priority: IMMEDIATE**
Replace all `createHash` → `crypto.subtle.digest`, `randomUUID` → `crypto.randomUUID()` (or web crypto), `createPrivateKey`/`createSign` → Web Crypto `subtle.importKey`/`sign`. Use the existing patterns from `encryption.ts` which already uses Web Crypto correctly.

### 3. Eliminate Firebase Admin Shim
**Priority: IMMEDIATE**
Remove all `getFirebaseAdminAuth()` and `getFirebaseAdminFirestore()` calls. Replace with better-auth API calls for auth operations and Drizzle queries for data operations.

### 4. De-JSON-the Tables
**Priority: THIS QUARTER**
Migrate the 20+ jsonTable tables to typed-column tables. Start with billing and entitlements (most query-heavy). Add proper indexes. Use partial migration strategy: add typed columns, dual-write, then drop JSON column.

### 5. Fix PII Encryption
**Priority: IMMEDIATE**
Replace static salt with per-user salt (store `salt` alongside encrypted data). Remove the `return encryptedText` fallback in `decryptPII` — it creates a decryption downgrade attack.

### 6. Fix VF Balance Deduction Race Condition
**Priority: IMMEDIATE**
Replace read-modify-write pattern with atomic SQL: `UPDATE ... SET vff_balance = vff_balance - ? WHERE uid = ? AND vff_balance >= ? RETURNING *`. Use the existing `version` column for optimistic locking.

### 7. Adopt Structured Logger
**Priority: THIS QUARTER**
Replace all `console.log`/`console.error` with structured logger calls. Add request-scoped child loggers with trace IDs for correlation. This enables log aggregation and debugging.

### 8. Fix Migration 0002 FK Mismatch
**Priority: THIS QUARTER**
Create a new migration that alters `session` and `account` table foreign keys to `ON DELETE CASCADE` to match the Drizzle schema definition.

### 9. Add Input Validation to All Routes
**Priority: THIS QUARTER**
Extend Zod schema usage to ALL API routes (publishing, billing, studio, library, voice clone, TTS). Remove the unsafe `request.json().catch(() => ({}))` pattern.

### 10. Add GDPR Data Export Endpoint
**Priority: THIS QUARTER**
Create `POST /api/v2/account/data-export` that collects all user data across tables (profiles, entitlements, billing history, generations, voice clones, library activity) and returns a JSON archive for download.
