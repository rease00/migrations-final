# B2 Database Security Fix Plan

## Issues Found

### 1. SQL Injection Vectors in walletService.ts
- `$.${bucket}`, `$.${fromBucket}`, `$.${toBucket}` interpolated directly into SQL
- No runtime validation of bucket names (TypeScript type is compile-time only)
- Buckets used in: `json_set()` and `json_extract()` JSON path expressions

### 2. Wrong Column Name in account/service.ts
- `WHERE ownerUid = ?` should be `WHERE owner_uid = ?`
- DB schema (migrations 0004, 0006) confirms column is `owner_uid` (snake_case)
- All other usages in api.v2.voiceClone.ts use `owner_uid`
- Bug: DELETE queries silently do nothing — user voice clone data persists after account deletion

### 3. rows.length Misuse in studio-cleanup.ts (DELETE queries)
- Lines 60, 81: `const count = result.rows.length` after DELETE
- Turso/libsql returns empty rows array for mutations → always returns 0
- Should use `result.rowsAffected` for mutation queries

### 4. No Bucket Whitelist in walletService.ts
- No validation of bucket names before SQL interpolation
- Even with types, runtime can bypass with `as any` casts

## File Changes

### Fix 1: walletService.ts — Add bucket whitelist + sanitization
- Add `WALLET_BUCKET_WHITELIST` constant (Set of allowed bucket names)
- Add `sanitizeBucketName()` helper (regex ^[a-zA-Z0-9_-]+$)
- Guard all 3 operations: walletCredit, walletDebit, walletConvert
- Throw descriptive error on invalid bucket name

### Fix 2: account/service.ts — Fix column name
- Line 1414: `WHERE ownerUid = ?` → `WHERE owner_uid = ?`
- Line 1418: `WHERE ownerUid = ?` → `WHERE owner_uid = ?`

### Fix 3: studio-cleanup.ts — Fix rows.length → rowsAffected
- Line 60: `result.rows.length` → `result.rowsAffected ?? 0`
- Line 81: `result.rows.length` → `result.rowsAffected ?? 0`
