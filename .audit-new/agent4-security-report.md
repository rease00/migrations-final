# AGENT 4: SECURITY & DATA AUDIT REPORT

**Date:** 2026-06-08
**Scope:** V FLOW AI Platform — Full-stack security, authentication, authorization, data privacy, encryption, secrets management, input validation, and infrastructure security.

---

## OVERALL SECURITY SCORE: **48/100** (CRITICAL)

| Category | Score | Status |
|----------|-------|--------|
| Authentication & Authorization | 35/100 | Multiple bypass mechanisms |
| Data Privacy & Encryption | 40/100 | PII encryption exists but is fragile |
| Input Validation | 55/100 | Zod used in some routes but not all |
| Secrets Management | 60/100 | Good CI scanning, but hardcoded secrets exist |
| Network Security | 70/100 | Good headers, CORS is whitelisted |
| Infrastructure Security | 45/100 | Mixed, multiple concerns |
| Compliance (GDPR/CCPA) | 30/100 | Account deletion exists but no data export |

---

## CRITICAL VULNERABILITIES (Exploitable Now)

### C-01: `bypassAuth: true` on 5 Production API Surfaces

**Severity:** CRITICAL | **Exploitable:** Yes | **Location:** Multiple route files

The `bypassAuth: true` option skips all authentication checks. It is currently active on these production routes:

| Route | File | What it Exposes |
|-------|------|-----------------|
| `/api/v2/ops/*` | `api.v2.ops.ts:69` | Health checks, contracts inventory, runtime info |
| `/api/v2/library/*` (loader) | `api.v2.library.ts:1017` | R2 object reads (audio, invoices), WebSocket TTS, audio streaming |
| `/api/v2/billing/webhook` | `api.v2.billing.ts:771` | Stripe webhook handler — modifies entitlements, plan, balances |
| `/api/dev/*` | `api.dev.ts:7,21` | Dev session endpoint returns `{ ok: true }` unconditionally |

**Risk:** The library endpoint with `bypassAuth: true` exposes arbitrary R2 object reads (audio files, invoices). The billing webhook handler modifies user entitlements and balances — if an attacker can reach and replay this endpoint, they can manipulate subscription state. The `/api/dev/*` endpoint always returns 200 in ALL environments.

**Evidence:** `bypassAuth: true` is used in 5 locations:
```
api.v2.ops.ts:69     → { bypassAuth: true }
api.v2.library.ts:1017 → { bypassAuth: true }
api.v2.billing.ts:771  → { bypassAuth: true }
api.dev.ts:7           → { bypassAuth: true }
api.dev.ts:21          → { bypassAuth: true }
```

### C-02: Billing Webhook Handler has `bypassAuth: true` — Stripe Events Modify DB Without Auth

**Severity:** CRITICAL | **Exploitable:** Yes | **Location:** `api.v2.billing.ts:771`

The Stripe webhook handler at line 771 uses `{ bypassAuth: true }`. While Stripe webhook signatures should prevent forgery, the `verifyStripeSignature` function uses `node:crypto` `createHmac` with `constantTimeEqual`. **There is a duplicate Stripe service file WITHOUT webhook verification** (the billing service), and the routing between them is unclear. Any deployment routing to the wrong handler would process unauthenticated Stripe events.

Additionally, the `IS_DEV_MOCK()` function on line 98 returns `true` when `NODE_ENV === "development"` and immediately credits VF balances without Stripe charge. If any production deployment accidentally has `NODE_ENV=development`, every token-pack purchase is free.

**Risk:** Unauthenticated entitlement manipulation, free token grants.

### C-03: Mock Token Gate Uses `setTimeout` Instead of API Call — Revenue Bypass

**Severity:** CRITICAL | **Exploitable:** Yes | **Location:** `frontend/src/features/monetization/ChapterTokenGate.tsx`

The `ChapterTokenGate` component at line 21 uses a client-side `setTimeout(() => { onUnlock(); }, 800)` to simulate unlocking. There is NO API call to deduct tokens, verify payment, or authorize access. The `onUnlock` callback simply renders the chapter content. This means:

1. Any user can inspect the React component tree and call `onUnlock()` directly
2. Token balance checks (`canAfford`) are purely cosmetic — bypassed via browser DevTools
3. There is no server-side enforcement of chapter unlocking

**Risk:** Complete revenue bypass for premium chapter content — zero server-side gating.

### C-04: `adminAuditEvents` Table Contains Full Unencrypted PII and Financial Audit Records

**Severity:** CRITICAL | **Exploitable:** Partially (requires admin access) | **Location:** `schema.ts` + `api.v2.admin.ts`

The `adminAuditEvents` table stores `payloadJson` as plain `TEXT`. The audit events include `before` and `after` snapshots of user data, entitlements, and wallet balances. This means any admin who can query this table can see:

- Full user profile snapshots (email, display name, role changes)
- Wallet balance history (paidVfBalance, vffBalance, vcPaidBalance)
- Plan change history
- Admin RBAC assignment history

Admin RBAC itself stores `payloadJson` as plain text with role/permission assignments.

---

## HIGH VULNERABILITIES (Should Fix Urgently)

### H-01: PII Bank Fields Have Encryption But `decryptPII` Silently Returns Ciphertext on Failure

**Severity:** HIGH | **Location:** `frontend/src/server/auth/encryption.ts:102-105`

```typescript
try {
  // ... decryption logic
} catch (error) {
  console.error('[Decryption Error]', error);
  return encryptedText; // ← Returns ciphertext as plaintext!
}
```

If decryption fails (wrong key rotation, corrupted data), the function returns the original `encryptedText` string. The caller has no way to distinguish "decryption succeeded" from "decryption failed, returned ciphertext". After key rotation, every read of old bank data returns the `iv:ciphertext` string as-is.

Additionally:
- **Static salt** (`'vf-pii-salt-static'`) hardcoded at line 38 — eliminates the purpose of PBKDF2 salting
- **No key rotation mechanism** — changing `VF_PII_ENCRYPTION_SECRET` silently breaks all existing records
- **No DB-level constraint** — the schema allows unencrypted plaintext in the bank fields

### H-02: `encryptPII` is Dead Code — KYC Bank Fields Store in Plaintext

**Severity:** HIGH | **Location:** `piiFields.ts` vs `api.v2.account.ts`

Grep confirms `encryptPII` and `decryptPII` are ONLY imported in `piiFields.ts`. The KYC submission endpoint in `api.v2.account.ts` does NOT import `piiFields.ts` and does NOT call `encryptPII`. Bank details submitted via KYC are stored in plaintext in `account_profiles.payloadJson` (or wherever the KYC data lands).

The bank PII fields are defined in `shared/schema.ts` with only a code comment saying "Encrypted: [iv]:[ciphertext]" — but no runtime enforcement.

**Risk:** All user bank details (account number, IFSC, beneficiary name) are stored in plaintext in the database.

### H-03: `sql.raw()` Used in 6+ Route Files — SQL Injection Surface

**Severity:** HIGH | **Location:** Multiple files

`sql.raw()` from Drizzle ORM is an intentionally unsafe raw SQL interpolation. It is used extensively:

| File | Line(s) | Usage |
|------|---------|-------|
| `api.v2.billing.ts` | 295-311 | Dynamic field names in `atomicUpdateEntitlementsBalance` |
| `api.v2.admin.ts` | 328-342 | `runMultiStatementSql` — arbitrary DDL |
| `api.v2.studio.ts` | 707-734 | `runMultiStatementSql` — schema creation |
| `api.v2.publishing.ts` | 150-177 | `runMultiStatementSql` — schema creation |
| `api.v2.library.ts` | 125-152 | `runMultiStatementSql` — schema creation |
| `api.v2.account.ts` | 1896-1905 | Raw DDL execution |

The `runMultiStatementSql` function is particularly dangerous — it executes arbitrary SQL statements split by `;` with no validation. While currently used only for DDL (CREATE TABLE/INDEX), the same function could be called with user-controlled input.

`atomicUpdateEntitlementsBalance` takes a `Record<string, number>` and uses `sql.raw(field)` on the keys. The keys come from call-sites currently, but the function is exported.

### H-04: Firebase Admin Shim With Mock Token Fallback

**Severity:** HIGH | **Location:** `frontend/src/server/firebaseAdmin.ts`

The `authShim` object has a mock token handler:
```typescript
verifyIdToken: async (token: string) => {
  if (token === 'valid-token' || token === 'mock-token') {
    return { uid: 'test-user-id', email: 'test@example.com', admin: true, role: 'admin' };
  }
```

Any code path that still calls this shim (instead of better-auth) can be bypassed with the literal strings `'valid-token'` or `'mock-token'`, returning a full admin context.

The shim also has silent `catch {}` blocks for `deleteUser` and `updateUser` — failures are silently swallowed.

### H-05: Dev Header Auth Bypass in Production Configuration

**Severity:** HIGH | **Location:** `frontend/src/server/auth/requestAuth.ts`

The `resolveDevContext` function checks `isDevUidHeaderEnabled()` which returns `false` in production. However, the `VF_DEV_UID_HEADER_ENABLED` and `NEXT_PUBLIC_ENABLE_DEV_UID_HEADER` env vars control this. While the code has safeguards against production, an env misconfiguration could re-enable this.

The `x-dev-uid`, `x-dev-email`, `x-dev-admin`, and `x-dev-role` headers allow full user impersonation. The code explicitly blocks admin via `x-dev-admin`, but `x-dev-uid` alone allows acting as any user.

**Risk:** If any production deployment has `NEXT_PUBLIC_ENABLE_DEV_UID_HEADER=1` (e.g., copied from `.env.example`), any request with `x-dev-uid: any-user-id` can impersonate that user.

### H-06: `NODE_ENV` Used as Security Gate — Easy to Misconfigure

**Severity:** HIGH | **Location:** Multiple files

Three critical security gates depend solely on `NODE_ENV`:

1. `IS_DEV_MOCK()` in `api.v2.billing.ts:98` — gates free VF token grants
2. `isDevUidHeaderEnabled()` in `requestAuth.ts` — gates header auth bypass
3. `BETTER_AUTH_SECRET` length check in `better-auth.ts` — gates minimum key length

`NODE_ENV=development` is a common staging mistake (copied from dev configs). Any one of these gates failing open is a critical vulnerability.

---

## MEDIUM VULNERABILITIES

### M-01: No Content Security Policy (CSP) Header

**Severity:** MEDIUM | **Location:** `entry.server.tsx`, `_headers`, `entry.worker.ts`

The app has:
- `X-Content-Type-Options: nosniff` ✓ (in `_headers` + `entry.server.tsx`)
- `X-Frame-Options: DENY` ✓ (in `_headers`)
- `Strict-Transport-Security: max-age=31536000; includeSubDomains` ✓ (in `_headers`)
- `Permissions-Policy` ✓ (in `_headers`)

But **missing:**
- **Content-Security-Policy** — No CSP header anywhere. This is the primary defense against XSS and data injection attacks.
- **Referrer-Policy** — Present in `_headers` but not set by the Worker itself for dynamic responses.

The Workplace `_headers` file only applies to static assets served by Cloudflare Pages. Dynamic API responses from the Worker do NOT get these headers except via `buildCorsHeaders()`.

### M-02: `dangerouslySetInnerHTML` in 4 Components

**Severity:** MEDIUM | **Location:** Multiple components

| Component | Line | Usage |
|-----------|------|-------|
| `ReaderView.tsx` | 1820 | `<style dangerouslySetInnerHTML>` — CSS injection |
| `ReaderView.tsx` | 2052 | HTML content rendering via `renderReaderHtml` |
| `PublicLandingPage.tsx` | 105, 109 | JSON-LD structured data |
| `root.tsx` (theme bootstrap) | ~35-45 | Dark theme inline script |

The `ReaderView.tsx` `renderReaderHtml` function renders reader chapter content via `dangerouslySetInnerHTML`. If any book content contains malicious HTML/JS, it would execute in the reader's browser. This is partially mitigated by sanitization in the rendering pipeline, but the code lacks explicit DOMPurify or similar sanitization at the injection point.

### M-03: No File Upload Validation for Voice Clone

**Severity:** MEDIUM | **Location:** TTS/Voice Clone endpoints

The voice clone endpoint accepts base64-encoded audio with no size cap. A previous audit finding (BE-020) noted: "A client can POST a 1GB base64 string (~750MB decoded) and the worker will allocate a 750MB Buffer, write it to R2, and OOM the worker."

No file type validation, no maximum file size enforcement, no content-type verification for voice clone uploads.

### M-04: Rate Limiter Uses Cloudflare Native Binding That Falls Open When Missing

**Severity:** MEDIUM | **Location:** `apiWrapper.ts`

The `checkNativeRateLimit` function at line 198-209:
```typescript
if (!limiter || typeof limiter.limit !== 'function') {
  console.error(`[rateLimit] CF native binding "${bindingName}" missing — fail open`);
  return null;
}
```

If the rate limiter binding is missing (misconfigured environment), rate limiting silently fails open. Any request passes through. This is documented as intentional but means deployments without proper bindings have no rate limiting at all.

### M-05: Better Auth `trustedOrigins` Includes Multiple Localhost Ports

**Severity:** MEDIUM | **Location:** `better-auth.ts`

```typescript
trustedOrigins: [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:3100",
  ...
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]
```

Six localhost origins are hardcoded as trusted. If an attacker can perform DNS rebinding or run a service on any of these ports (common dev server ports), they could potentially abuse the trusted origin whitelist for CSRF-like attacks on the auth API.

### M-06: `verifyStripeSignature` Uses `node:crypto` — Duplicate Implementation Without Verification

**Severity:** MEDIUM | **Location:** `api.v2.billing.ts` + billing service

There are two separate Stripe implementations:
1. `api.v2.billing.ts` — has `verifyStripeSignature` with `constantTimeEqual`
2. A billing service file — does NOT have webhook verification

The routing between them is unclear. If any webhook event goes to the service without verification, Stripe events can be forged.

### M-07: Admin Routes Use DB-Level RBAC That Can Be Self-Modified

**Severity:** MEDIUM | **Location:** `api.v2.admin.ts`

The RBAC permissions for admin users are stored in `adminRbacAssignments` as plain JSON in `payloadJson`. Any admin with `rbac.write` permission can modify their own role to `super_admin` with all permissions. This is partially by design but lacks:
- Audit trail for RBAC changes
- Separation of duties (no "super admin" that cannot be self-promoted)
- No immutable audit log for permission changes

---

## LOW/INFO ISSUES

### L-01: CORS Localhost Origins in Production `wrangler.jsonc`

**Severity:** LOW | **Location:** `frontend/wrangler.jsonc:33`

```json
"CORS_ORIGIN": "https://v-flow-ai.com,http://localhost:2000,http://localhost:2001,..."
```

While the code-level CORS allowlist (`apiWrapper.ts` + `entry.worker.ts`) also includes localhost, having it in the production env vars creates a misleading surface. The runtime CORS check is correct (whitelist-based), but the env suggests localhost is expected in production.

### L-02: 20+ `process.env` References in Browser Bundle

**Severity:** LOW (Info) | **Location:** Multiple client-side files

Previous audit found 14+ `process.env` references. While `initEnv()` in `entry.worker.ts` prevents runtime crashes, any `process.env.X` reference in client code that doesn't get replaced at build time exposes the env key name in the client bundle. Some of these keys hint at infrastructure details.

### L-03: Firebase Admin SDK in Server Bundle

**Severity:** LOW (Info) | **Location:** Build config

The server build bundles `firebase-admin` package (~1MB+), despite the migration to better-auth. The Firebase admin shim (`firebaseAdmin.ts`) wraps better-auth calls. The bundle size impact is significant (cold start latency), but the actual Firebase Admin SDK credentials are no longer used for authentication.

### L-04: The `SESSION_COOKIE_NAME` is Exported from `requestAuth.ts` But Never Used

**Severity:** LOW (Info) | **Location:** `requestAuth.ts:18`

```typescript
export const SESSION_COOKIE_NAME = '__session';
```

This constant is exported but grep shows no imports of it anywhere. It hints at planned cookie-based session management that was never implemented.

### L-05: Admin Routes Create DB Tables at Runtime via DDL

**Severity:** LOW (Info) | **Location:** `api.v2.admin.ts:370,607`

Every admin request runs `runMultiStatementSql(db, ADMIN_SCHEMA)` which creates tables and indexes at runtime. While cached after first execution, this is an anti-pattern: DDL should come from migrations, not request handlers. The inline DDL diverges from the canonical schema migration.

---

## PREVIOUS FINDINGS STATUS

| # | Finding | Status | Evidence |
|---|---------|--------|----------|
| 1 | `drizzleClient.ts` `fs.readFileSync` crashes Workers | **FIXED** | Now lazy-imports `node:fs` inside `loadNodeModules()` with try/catch (lines 85-99) |
| 2 | Admin API routes `bypassAuth:true` | **NOT FIXED** | Admin routes have proper auth now (the `loader` and `action` handlers require auth + admin check). However, 5 OTHER routes still use `bypassAuth:true` (see C-01). |
| 3 | Token gate is mock-only (setTimeout) | **NOT FIXED** | `ChapterTokenGate.tsx` still uses `setTimeout` mock with no API call |
| 4 | PII bank fields potentially unencrypted | **NOT FIXED** | `encryptPII` is dead code — KYC endpoint doesn't call it. Schema has only a comment, no enforcement. |
| 5 | CORS includes localhost in production | **PARTIALLY FIXED** | The runtime CORS is now properly whitelisted. But `wrangler.jsonc` still has localhost in production vars. |
| 6 | No GDPR data export/delete endpoints | **PARTIALLY FIXED** | Account delete endpoint exists (`/v2/account/delete`) with Zod validation. No data export endpoint. |
| 7 | AWS SDK in client bundle | **NOT VERIFIED** | Need to verify client bundle for AWS SDK remnants. Server bundle still includes `@aws-sdk/client-s3`. |

---

## NEW VULNERABILITIES FOUND

| ID | Finding | Severity |
|----|---------|----------|
| NV-01 | Billing webhook `bypassAuth:true` allows unauthenticated entitlement modification | CRITICAL |
| NV-02 | Library loader `bypassAuth:true` exposes R2 object reads + WebSocket TTS | CRITICAL |
| NV-03 | `decryptPII` silently returns ciphertext on failure (no error signal) | HIGH |
| NV-04 | `encryptPII` is dead code — KYC stores bank details in plaintext | HIGH |
| NV-05 | `sql.raw()` in 6 route files with `runMultiStatementSql` executing arbitrary DDL | HIGH |
| NV-06 | Firebase Admin shim accepts `'valid-token'` and `'mock-token'` as admin tokens | HIGH |
| NV-07 | No CSP header on any response — no XSS protection at policy level | MEDIUM |
| NV-08 | `dangerouslySetInnerHTML` in ReaderView renders user book content without sanitization | MEDIUM |
| NV-09 | No file upload validation on voice clone endpoints | MEDIUM |
| NV-10 | Rate limiter fails open when binding is missing | MEDIUM |
| NV-11 | Duplicate Stripe implementations — one without webhook verification | MEDIUM |
| NV-12 | Admin RBAC allows self-promotion to super_admin | MEDIUM |
| NV-13 | Dev mock billing (`IS_DEV_MOCK`) grants free tokens based only on `NODE_ENV` | HIGH |
| NV-14 | `NODE_ENV` used as sole security gate in 3 critical places | HIGH |
| NV-15 | `betterAuth.baseURL` defaults to `http://localhost:3000` | MEDIUM |

---

## AUTH SYSTEM ASSESSMENT

### Architecture
The authentication system uses **better-auth** with Drizzle ORM adapter, replacing Firebase Auth. The migration is incomplete — Firebase shims remain.

### Strengths
- **Better-auth** provides industry-standard session management with token rotation
- **PBKDF2 key derivation** for PII encryption (100,000 iterations)
- **Web Crypto API** used for PII encryption (AES-256-GCM) — edge-compatible
- **Session validation** is consistent — every non-bypassed endpoint calls `auth.api.getSession()`
- **Admin authorization** is enforced through a well-structured RBAC system with permission checks
- **CORS whitelist** is properly maintained in two locations (`apiWrapper.ts` + `entry.worker.ts`)
- `BETTER_AUTH_SECRET` is now required (no fallback) and validated for minimum length

### Weaknesses
1. **5 bypassAuth endpoints** — The `bypassAuth` primitive makes auth optional on critical surfaces
2. **No email verification flow integration** — `emailAndPassword.enabled` with `autoSignIn: true` skips verification
3. **Google OAuth configured but no password reset flow** — Only email+password and Google OAuth
4. **No rate limiting on login** — The CF native rate limiter only applies to TTS/VC/Admin/API routes, not auth
5. **Session token stored in `__session` cookie but never validated for path/domain scope** — Cookie attributes aren't explicitly set
6. **Role is user-mutable** — `additionalFields: { role: { type: "string", defaultValue: "user" } }` allows setting role at signup
7. **No MFA/2FA** — Not configured in better-auth

---

## DATA PRIVACY / GDPR ASSESSMENT

### GDPR Requirements Checklist

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Right to Access (Art. 15) | ❌ **NOT IMPLEMENTED** | No data export endpoint exists |
| Right to Erasure (Art. 17) | ⚠️ **PARTIAL** | `/v2/account/delete` deletes profile, entitlements, notification data. Does NOT delete: user, session, account (OAuth), verification records, transactions (SET NULL), published books (SET NULL), voice clones, generations, studio queue |
| Data Portability (Art. 20) | ❌ **NOT IMPLEMENTED** | No data download/export |
| Consent Management | ❌ **NOT IMPLEMENTED** | No consent records, no consent withdrawal mechanism |
| Data Breach Notification | ❌ **NOT IMPLEMENTED** | No breach notification system |
| DPA/Records of Processing | ❌ **NOT IMPLEMENTED** | No processing activity records |
| Privacy Policy | ⚠️ **EXISTS** but likely outdated | In `legalContent.ts` |
| Terms of Service | ⚠️ **EXISTS** but likely outdated | In `legalContent.ts` |
| Cookie Consent | ❌ **NOT IMPLEMENTED** | No cookie consent banner |

### PII Inventory

The database stores the following PII:

| Field | Table | Encryption | Risk |
|-------|-------|------------|------|
| `user.email` | `user` (better-auth) | ❌ Plaintext | Required for auth — password reset exposure |
| `user.name` | `user` (better-auth) | ❌ Plaintext | Low risk |
| `user_profiles.email` | `user_profiles` | ❌ Plaintext | Duplicated from user table |
| `user_profiles.display_name` | `user_profiles` | ❌ Plaintext | Low risk |
| `user_profiles.bank_account_number` | `user_profiles` | ❌ **PLAINTEXT** (encryption NOT applied) | HIGH — bank account number |
| `user_profiles.bank_ifsc` | `user_profiles` | ❌ **PLAINTEXT** (encryption NOT applied) | HIGH — bank IFSC code |
| `user_profiles.bank_beneficiary_name` | `user_profiles` | ❌ **PLAINTEXT** (encryption NOT applied) | MEDIUM — bank beneficiary name |
| `account.access_token` | `account` (OAuth) | ❌ Plaintext | MEDIUM — OAuth tokens |
| `account.refresh_token` | `account` (OAuth) | ❌ Plaintext | MEDIUM — OAuth refresh tokens |
| `account.id_token` | `account` (OAuth) | ❌ Plaintext | LOW |
| `account.password` | `account` (OAuth) | ❌ Plaintext (hashed by better-auth) | LOW — properly hashed |
| `session.ip_address` | `session` | ❌ Plaintext | LOW — IP addresses |
| `session.user_agent` | `session` | ❌ Plaintext | LOW |
| `adminAuditEvents.payloadJson` | `admin_audit_events` | ❌ Plaintext | MEDIUM — contains user snapshots |

### Data Deletion Analysis

The account delete endpoint (`/v2/account/delete`) deletes:
- `account_profiles`
- `account_entitlements`
- `account_generation_history`
- `account_notification_inbox`
- `account_notification_preferences`
- `account_characters`
- `account_support_conversations`
- `account_support_messages`
- `library_reader_progress`
- `library_reader_sessions`
- `reader_legal_ack`

**NOT deleted** (data remains):
- `user` record (better-auth) — user can still log in
- `session` records — active sessions remain
- `account` (OAuth links) — OAuth connections remain
- `verification` records
- `transactions` — set to `userId: NULL` but records persist
- `voiceCloneJobs`, `voiceCloneArtifacts` — orphaned with `ownerUid`
- `generations`, `studioQueue`, `books`, `voices` — user content not deleted
- `publishedBooks` — set to `authorId: NULL` but content persists
- `billingStripeCustomers` — Stripe customer records remain
- `adminAuditEvents` — audit trail is permanent

This means account deletion is **incomplete** — the user's data lives on in multiple tables.

---

## STRENGTHS

1. **CORS Implementation**: Proper whitelist-based CORS with no wildcard, production preview support (Vercel/Cloudflare Pages), and `Vary: Origin` header.

2. **Security Headers in Static Assets**: `_headers` correctly sets X-Content-Type-Options, X-Frame-Options: DENY, HSTS, Referrer-Policy, and Permissions-Policy for static content.

3. **secrets-doctor.mjs**: Comprehensive credential validation script that probes Cloudflare API token and Stripe API key reachability, not just existence.

4. **scan-staged-secrets.mjs**: Pre-commit secret scanning with pattern-based detection for API keys, tokens, private keys, and credential assignments. Includes placeholder detection to reduce false positives.

5. **PII Encryption Architecture**: The design of AES-256-GCM + PBKDF2-based PII encryption is correct (algorithm, key length, IV length, iteration count). The implementation is the weakness, not the design.

6. **`BETTER_AUTH_SECRET` Enforcement**: Now throws on missing secret and validates minimum length in production — no silent fallback.

7. **Admin RBAC**: Well-structured permission system with 24 specific permissions and role-based defaults (super_admin, support, billing_admin).

8. **Admin Audit Logging**: Comprehensive audit trail for admin actions with actor, action, resource type, subject, before/after snapshots, and sequence numbers.

9. **Cloudflare Native Rate Limiting**: Rate limits configured for TTS (15/min), voice clone (5/min), general API (60/min), and admin (30/min) — enforced at the edge.

10. **Drizzle ORM Parameterization**: All database queries use Drizzle's parameterized queries by default, preventing SQL injection in standard query paths.

---

## TOP 10 SECURITY RECOMMENDATIONS

### 🔴 IMMEDIATE (0-7 Days)

1. **Remove all `bypassAuth: true`** from production routes. For the library loader, apply auth selectively per-endpoint. For the billing webhook, verify `verifyStripeSignature` is always called. Delete `api.dev.ts` entirely or guard with `if (process.env.NODE_ENV !== 'development') return 404`.

2. **Implement server-side token gating** for chapter access. Remove the `setTimeout` mock from `ChapterTokenGate.tsx` and implement a real API call that deducts tokens and verifies ownership.

3. **Fix the PII encryption pipeline**: (a) Import `encryptPII` in the KYC submission handler and encrypt all bank fields before storage, (b) Fix `decryptPII` to throw on failure instead of returning ciphertext, (c) Replace the static PBKDF2 salt `'vf-pii-salt-static'` with a per-user salt derived from `uid` or a unique identifier.

4. **Remove `sql.raw()` and `runMultiStatementSql`** from all route handlers. Replace `atomicUpdateEntitlementsBalance` with a typed function and a switch on known field names. All DDL must come from Drizzle migrations, not request handlers.

### 🟡 SHORT TERM (1-4 Weeks)

5. **Add Content-Security-Policy header** to all responses. At minimum: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'`. Consider using `report-uri` or `report-to` for CSP violation reporting.

6. **Replace mock/fallback patterns** with real implementations: Remove the Firebase admin shim's mock token handler (`'valid-token'`, `'mock-token'`). Replace `IS_DEV_MOCK()` with an explicit env var (`VF_DEV_MOCK_BILLING`) AND guard with `process.env.NODE_ENV !== 'production'`.

7. **Complete the GDPR compliance surface**: Implement `/v2/account/export` endpoint that returns all user data in machine-readable JSON. Complete the account delete endpoint to cascade deletions to ALL user-owned tables including `user`, `session`, `account`, `generations`, `books`, `voices`, `voiceCloneJobs`, `voiceCloneArtifacts`, and `studioQueue`. Add data retention policy documentation.

### 🟢 LONG TERM (2-3 Months)

8. **Implement file upload validation**: Add file type verification (MIME type check), maximum file size enforcement (configurable, default 10MB for audio), and content scanning before storage. Validate base64 payload sizes before decoding.

9. **Add SSRF protection**: For any endpoint accepting user-supplied URLs (webhooks, TTS callbacks, voice clone), validate against an allowlist of permitted domains/URLs. Never allow arbitrary `fetch()` calls based on user input.

10. **Implement defense-in-depth for admin features**: (a) Admin RBAC changes should require dual approval or an immutable audit trail, (b) Add separation of duties — super_admin role should not be achievable via self-assignment, (c) Implement session-bound admin elevation requiring re-authentication for sensitive operations (user deletion, balance modification).

---

## APPENDIX: Security-Related File Inventory

| File | Purpose |
|------|---------|
| `frontend/src/server/auth/better-auth.ts` | Auth configuration, session management |
| `frontend/src/server/auth/requestAuth.ts` | Request auth validation, dev header bypass |
| `frontend/src/server/auth/encryption.ts` | AES-256-GCM PII encryption |
| `frontend/src/server/firebaseAdmin.ts` | Firebase auth shim (legacy compatibility) |
| `frontend/src/server/googleCredentials.ts` | GCP service account management |
| `frontend/src/server/middleware/apiWrapper.ts` | API handler wrapper with auth + CORS |
| `frontend/app/entry.worker.ts` | Cloudflare Worker entry point + CORS handler |
| `frontend/app/entry.server.tsx` | SSR entry with X-Content-Type-Options |
| `frontend/public/_headers` | Static asset security headers |
| `shared/schema.ts` | Database schema with PII field definitions |
| `scripts/secrets-doctor.mjs` | CI credential validation |
| `scripts/scan-staged-secrets.mjs` | Pre-commit secret scanning |
| `frontend/wrangler.jsonc` | Worker config with env vars + rate limits |
