# B2 Database Security Fix Report

## Files Audited
1. `frontend/src/server/services/billing/walletService.ts` — SQL injection via bucket interpolation
2. `frontend/src/server/account/service.ts` — Wrong column name (ownerUid → owner_uid)
3. `frontend/src/server/workers/studio-cleanup.ts` — `rows.length` misuse on DELETE queries
4. `frontend/app/routes/helpers/billingHelpers.ts` — Additional `$.${field}` interpolation (found, not in scope)

## Issues Found & Fixed

### 1. SQL Injection Vectors in walletService.ts — ✅ FIXED
- **Risk**: `$.${bucket}`, `$.${fromBucket}`, `$.${toBucket}` interpolated directly into SQL json_set/json_extract paths
- **Guard added**: `assertValidBucket()` validates against:
  - Regex `^[a-zA-Z0-9_-]+$` — rejects unsafe characters
  - Whitelist `WALLET_BUCKET_WHITELIST` with exact allowed bucket names
- **Applied in**: `walletCredit()`, `walletDebit()`, `walletConvert()` — all 3 functions

### 2. Wrong Column Name in account/service.ts — ✅ FIXED
- **Bug**: `WHERE ownerUid = ?` on voice_clone_jobs and voice_clone_artifacts
- **Schema**: Column is `owner_uid` (snake_case) per migrations 0004 and 0006
- **Impact**: DELETE queries silently matched no rows → user voice clone data persisted after account deletion
- **Fix**: Changed to `WHERE owner_uid = ?`

### 3. rows.length Misuse in studio-cleanup.ts — ✅ FIXED
- **Bug**: `result.rows.length` on DELETE queries (lines 60, 81)
- **Why wrong**: Turso/libsql returns empty `rows[]` for mutations — only `rowsAffected` has meaningful data
- **Impact**: Always reported 0 deleted even when rows were deleted
- **Fix**: Changed to `result.rowsAffected ?? 0`

### 4. Bucket Whitelist in walletService.ts — ✅ FIXED
- **Added**: `WALLET_BUCKET_WHITELIST` (Set of "paidVF", "freeVF", "vcPaid", "vcSpendable")
- **Double validation**: Regex pattern check + whitelist membership check
- **Runtime guard**: Works even if TypeScript types are bypassed

## Verification
- `get_errors`: Zero errors in all 3 modified files
- All changes compile cleanly

## Additional Finding (Not In Scope)
- `billingHelpers.ts:atomicUpdateEntitlementsBalance()` has similar `$.${field}` interpolation where `field` comes from `Object.entries(updates: Record<string, number>)`. Consider adding field name validation there too.
- Studio cleanup `SELECT` query on line 140 correctly uses `rows.length` (SELECT returns rows).
