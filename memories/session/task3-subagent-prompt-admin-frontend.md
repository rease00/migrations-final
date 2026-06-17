# Sub-agent Task: Convert frontend admin route from Drizzle to raw SQL

## File to convert
`c:\Users\rease\Desktop\vflowai\frontend\app\routes\api.v2.admin.ts` (~900 lines)

## What to do
Read the ENTIRE file, then replace ALL Drizzle ORM imports and queries with raw SQL using `getTursoClient` + `queryRow/queryRows/execute` helpers.

## Import changes

### BEFORE (remove these):
```typescript
import { db } from "../../src/server/db/drizzleClient";
import { eq, and, desc, sql, inArray } from "drizzle-orm";
import { adminAuditEvents, adminRbacAssignments, adminRecords, accountEntitlements, userProfiles, billingCoupons, accountSupportConversations, transactions, voiceCloneJobs } from "../../src/server/db/schema";
```

### AFTER (add these):
```typescript
import { getTursoClient } from '@vflow/shared/db/client';
import { queryRow, queryRows, execute, transaction } from '@vflow/shared/db/queries';
```

## Drizzle query conversion patterns

### SELECT with columns:
```typescript
// BEFORE:
await db.select({ payloadJson: adminRbacAssignments.payloadJson })
  .from(adminRbacAssignments)
  .where(eq(adminRbacAssignments.uid, uid))
  .get();

// AFTER:
const db = getTursoClient();
const row = await queryRow<{ payload_json: string }>(db,
  'SELECT payload_json FROM admin_rbac_assignments WHERE uid = ?', [uid]);
```

### SELECT with count:
```typescript
// BEFORE:
db.select({ count: sql<number>`count(*)` }).from(adminRecords).where(eq(adminRecords.collection, "users")).get()

// AFTER:
const countRow = await queryRow<{ count: number }>(db,
  "SELECT COUNT(*) as count FROM admin_records WHERE collection = ?", ["users"])
```

### SELECT all columns:
```typescript
// BEFORE:
db.select().from(userProfiles).where(inArray(userProfiles.uid, uids)).all()

// AFTER:
await queryRows(db, `SELECT * FROM user_profiles WHERE uid IN (${uids.map(() => '?').join(',')})`, uids)
```

### INSERT:
```typescript
// BEFORE:
await db.insert(accountEntitlements).values({ uid, payloadJson: JSON.stringify(payload), updatedAt: now }).run();

// AFTER:
await execute(db,
  'INSERT INTO account_entitlements (uid, payload_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(uid) DO UPDATE SET payload_json = ?, updated_at = ?',
  [uid, JSON.stringify(payload), now, JSON.stringify(payload), now])
```

### UPDATE:
```typescript
// BEFORE:
await db.update(adminRecords).set({ payloadJson: JSON.stringify(next), updatedAt: now })
  .where(and(eq(adminRecords.collection, collection), eq(adminRecords.recordId, key))).run();

// AFTER:
await execute(db,
  'UPDATE admin_records SET payload_json = ?, updated_at = ? WHERE collection = ? AND record_id = ?',
  [JSON.stringify(next), now, collection, key])
```

### DELETE:
```typescript
// BEFORE:
await db.delete(adminRecords).where(and(eq(adminRecords.collection, collection), eq(adminRecords.recordId, key))).run();

// AFTER:
await execute(db,
  'DELETE FROM admin_records WHERE collection = ? AND record_id = ?',
  [collection, key])
```

### Table name mapping (Drizzle → SQL):
- adminAuditEvents → admin_audit_events
- adminRbacAssignments → admin_rbac_assignments
- adminRecords → admin_records
- accountEntitlements → account_entitlements
- userProfiles → user_profiles
- billingCoupons → billing_coupons
- accountSupportConversations → account_support_conversations
- transactions → transactions (same)
- voiceCloneJobs → voice_clone_jobs

### Column name mapping (Drizzle → SQL - camelCase to snake_case):
- payloadJson → payload_json
- updatedAt → updated_at
- createdAt → created_at
- recordId → record_id
- eventId → event_id
- userId → user_id
- introOfferClaimed → intro_offer_claimed

## CRITICAL RULES
1. Keep ALL business logic, validation, constants, helper functions exactly as-is
2. Only swap the DB import + query layer
3. Use `const db = getTursoClient();` at the start of each handler function or once at module level
4. For SELECT with `.get()` → use `queryRow`
5. For SELECT with `.all()` → use `queryRows`
6. For INSERT/UPDATE/DELETE with `.run()` → use `execute`
7. Column names in SQL should be snake_case (the actual DB column names)
8. The `as any` casts and type coercions should remain unchanged
9. The `_db` variable for the `typeof db` parameter type should be changed to just use `Client` type
10. The `readCollectionRecord`, `writeCollectionRecord`, `deleteCollectionRecord`, `listCollectionRecords` functions use `dbInstance: typeof db` — change to `dbInstance: Client` and import `Client` from `@libsql/client/web`

## Output
Return the complete converted file content. Make sure every Drizzle query is replaced.