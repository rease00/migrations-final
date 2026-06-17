# Sub-agent Task: Convert billing service from Drizzle to raw SQL

## File to convert
`c:\Users\rease\Desktop\vflowai\frontend\src\server\billing\service.ts` (~1044 lines)

## What to do
Read the ENTIRE file, then replace ALL Drizzle ORM imports and queries with raw SQL using `getTursoClient` + `queryRow/queryRows/execute` helpers.

## Import changes

### BEFORE (remove these):
```typescript
import { eq, sql } from 'drizzle-orm';
import { db } from '../db/drizzleClient';
import * as schema from '../db/schema';
```

### AFTER (add these):
```typescript
import { getTursoClient } from '@vflow/shared/db/client';
import { queryRow, queryRows, execute } from '@vflow/shared/db/queries';
```

## Drizzle query patterns to convert

### 1. TRANSACTION with select+insert:
```typescript
// BEFORE:
await db.transaction(async (tx) => {
  const rows = await tx.select().from(schema.accountEntitlements).where(eq(schema.accountEntitlements.uid!, uid)).limit(1);
  await tx.insert(schema.accountEntitlements).values({ ... }).onConflictDoUpdate({ target: schema.accountEntitlements.uid!, set: { ... } });
});

// AFTER:
const db = getTursoClient();
await db.execute('BEGIN');
try {
  const rows = await queryRows(db, 'SELECT * FROM account_entitlements WHERE uid = ? LIMIT 1', [uid]);
  await execute(db, 'INSERT INTO account_entitlements (uid, payload_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(uid) DO UPDATE SET payload_json = ?, updated_at = ?', [uid, JSON.stringify(payload), now, JSON.stringify(payload), now]);
  await db.execute('COMMIT');
} catch (e) {
  await db.execute('ROLLBACK');
  throw e;
}
```

### 2. INSERT with onConflictDoUpdate:
```typescript
// BEFORE:
db.insert(schema.billingStripeCustomers).values({ uid, customerId, ... }).onConflictDoUpdate({ target: schema.billingStripeCustomers.customerId!, set: { ... } });

// AFTER:
await execute(db, 'INSERT INTO billing_stripe_customers (uid, customer_id, payload_json, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(customer_id) DO UPDATE SET payload_json = ?, updated_at = ?', [uid, customerId, JSON.stringify(payload), now, JSON.stringify(payload), now]);
```

### 3. SELECT with where:
```typescript
// BEFORE:
const rows = await db.select().from(schema.billingStripeCustomers).where(eq(schema.billingStripeCustomers.uid!, uid));

// AFTER:
const rows = await queryRows(db, 'SELECT * FROM billing_stripe_customers WHERE uid = ?', [uid]);
```

### 4. SELECT + limit 1 for coupon:
```typescript
// BEFORE:
const couponRows = await db.select().from(schema.billingCoupons).where(eq(schema.billingCoupons.code!, code)).limit(1);

// AFTER:
const couponRows = await queryRow(db, 'SELECT * FROM billing_coupons WHERE code = ? LIMIT 1', [code]);
```

### Table name mapping:
- schema.accountEntitlements → account_entitlements
- schema.billingStripeCustomers → billing_stripe_customers
- schema.billingCoupons → billing_coupons
- schema.billingCouponRedemptions → billing_coupon_redemptions

### Column name mapping:
- uid! → uid (just use the column name)
- customerId! → customer_id
- code! → code
- redemptionId! → redemption_id
- All camelCase → snake_case

## Keep these imports:
```typescript
import { createHmac, timingSafeEqual } from 'node:crypto';
import { encodeUtf8 } from '../bytes';
import { safeJsonParse } from '../../shared/utils/safeJson';
// ... all the billing-related imports ...
import { withDbRetry } from '../db/retryHelper';
import { getAccountEntitlements, getAccountProfile, updateAccountEntitlements } from '../account/service';
```

## CRITICAL RULES
1. Keep ALL business logic, Stripe API calls, helper functions, type coercions exactly as-is
2. Use `const db = getTursoClient();` at the top of each function
3. .limit(1) → queryRow
4. .onConflictDoUpdate → ON CONFLICT(...) DO UPDATE SET ... in raw SQL
5. All column names in snake_case
6. The `schema.` prefix must be removed entirely
7. Keep `withDbRetry` import and usage unchanged

## Output
Return the complete converted file content.