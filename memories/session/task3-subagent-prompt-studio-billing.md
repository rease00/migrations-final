# Sub-agent Task: Convert studio billing route from Drizzle to raw SQL

## File to convert
`c:\Users\rease\Desktop\vflowai\apps\studio\app\routes\api.v2.billing.ts` (~646 lines)

## What to do
Read the ENTIRE file, then replace ALL Drizzle ORM imports and queries with raw SQL.

## Current imports (REMOVE these):
```typescript
import { eq, and, sql } from "drizzle-orm";
import { db } from "../../src/server/db/drizzleClient";
import { userProfiles } from "../../src/server/db/schema";
```
Also REMOVE `accountEntitlements, billingCoupons, billingCouponRedemptions` from the billingHelpers import since they no longer exist there.

## NEW imports:
```typescript
import { getTursoClient } from '../../packages/shared/src/db/client';
import { queryRow, execute } from '../../packages/shared/src/db/queries';
```

## Drizzle queries to convert

### 1. Transaction blocks (~line 332 and ~line 455):
**BEFORE:**
```typescript
await db.transaction(async (tx) => {
  const couponRow = await tx.select({ payloadJson: billingCoupons.payloadJson }).from(billingCoupons).where(eq(billingCoupons.code, code)).get();
  // ... more tx operations ...
});
```

**AFTER:**
```typescript
const db = getTursoClient();
await db.execute('BEGIN');
try {
  const couponRow = await queryRow<{ payload_json: string }>(db, 'SELECT payload_json FROM billing_coupons WHERE code = ?', [code]);
  // ... more db operations ...
  await db.execute('COMMIT');
} catch (e) {
  await db.execute('ROLLBACK');
  throw e;
}
```

### 2. Simple SELECT (~line 525):
**BEFORE:**
```typescript
const profile = await db.select({ introOfferClaimed: userProfiles.introOfferClaimed }).from(userProfiles).where(eq(userProfiles.uid, user.uid)).get();
```

**AFTER:**
```typescript
const profile = await queryRow<{ intro_offer_claimed: number }>(db, 'SELECT intro_offer_claimed FROM user_profiles WHERE uid = ?', [user.uid]);
```

### 3. UPDATE with complex SET (~line 583):
**BEFORE:**
```typescript
await db.update(userProfiles).set({ introOfferClaimed: 1, updatedAt: new Date() }).where(eq(userProfiles.uid, user.uid)).run();
```

**AFTER:**
```typescript
await execute(db, 'UPDATE user_profiles SET intro_offer_claimed = 1, updated_at = ? WHERE uid = ?', [new Date().toISOString(), user.uid]);
```

### 4. Complex UPDATE with json_set (~line 466 area):
Convert the json_set expressions to raw SQL json_set equivalents.

**BEFORE:**
```typescript
await tx.update(accountEntitlements).set({
  payloadJson: sql`json_set(
    json_set(
      json_set(COALESCE(${accountEntitlements.payloadJson}, '{}'), '$.paidVfBalance', ...),
      '$.vcPaidBalance', ...
    ),
    '$.vcSpendableBalance', ...
  )`,
  updatedAt: now,
}).where(and(eq(accountEntitlements.uid, user.uid), sql`...`)).run();
```

**AFTER:**
```typescript
await execute(db, `
  UPDATE account_entitlements 
  SET payload_json = json_set(
    json_set(
      json_set(COALESCE(payload_json, '{}'), '$.paidVfBalance', json_extract(payload_json, '$.paidVfBalance') - ?),
      '$.vcPaidBalance', COALESCE(json_extract(payload_json, '$.vcPaidBalance'), 0) + ?
    ),
    '$.vcSpendableBalance', COALESCE(json_extract(payload_json, '$.vcSpendableBalance'), 0) + ?
  ),
  updated_at = ?
  WHERE uid = ? AND CAST(COALESCE(json_extract(payload_json, '$.paidVfBalance'), 0) AS REAL) >= ?`,
  [vfAmount, vcCredited, vcCredited, now, user.uid, vfAmount]
);
```

### 5. Helper function calls with `tx as any`:
Change these to use `db` (the Client) instead of `tx as any`:
```typescript
// BEFORE:
await atomicUpdateEntitlementsBalance(tx as any, user.uid, { paidVfBalance: creditedVf });
// AFTER:
await atomicUpdateEntitlementsBalance(db, user.uid, { paidVfBalance: creditedVf });
```

## CRITICAL RULES
1. Keep ALL business logic, validation, Stripe API calls, and helper function calls
2. Inside transaction blocks, use `db` client directly (not `tx`) since libsql transactions work via BEGIN/COMMIT on the same client
3. Remove `accountEntitlements, billingCoupons, billingCouponRedemptions` from the helpers import list
4. Keep all other imports from billingHelpers (asString, asUpper, etc.)
5. Snake_case for SQL column names

## Output
Return the complete converted file content.