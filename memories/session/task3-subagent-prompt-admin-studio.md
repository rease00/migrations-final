# Sub-agent Task: Convert studio admin route from Drizzle to raw SQL

## File to convert
`c:\Users\rease\Desktop\vflowai\apps\studio\app\routes\api.v2.admin.ts` (~900 lines)

## What to do
Read the ENTIRE file, then replace ALL Drizzle ORM imports and queries with raw SQL using `getTursoClient` + `queryRow/queryRows/execute` helpers.

## Import changes

### BEFORE (remove these):
```typescript
import { db } from "../../src/server/db/drizzleClient";
import {
  adminAuditEvents as baseAdminAuditEvents,
  adminRbacAssignments as baseAdminRbacAssignments,
  adminRecords as baseAdminRecords,
  accountEntitlements as baseAccountEntitlements,
  userProfiles,
  billingCoupons as baseBillingCoupons,
  accountSupportConversations,
  transactions,
  voiceCloneJobs,
} from "../../src/server/db/schema";
// ... the `as any` assignments ...
import { eq, and, desc, sql, inArray } from "drizzle-orm";
```

### AFTER (add these):
```typescript
import { getTursoClient } from '../../packages/shared/src/db/client';
import { queryRow, queryRows, execute } from '../../packages/shared/src/db/queries';
```

Remove the `const adminAuditEvents = baseAdminAuditEvents as any;` style lines since they're no longer needed.

## Drizzle query conversion patterns

### SELECT with columns:
```typescript
// BEFORE:
await db.select({ payloadJson: adminRbacAssignments.payloadJson }).from(adminRbacAssignments).where(eq(adminRbacAssignments.uid, uid)).get();

// AFTER:
const db = getTursoClient();
const row = await queryRow<{ payload_json: string }>(db, 'SELECT payload_json FROM admin_rbac_assignments WHERE uid = ?', [uid]);
```

### SELECT with count:
```typescript
// AFTER:
const countRow = await queryRow<{ count: number }>(db, "SELECT COUNT(*) as count FROM admin_records WHERE collection = ?", ["users"])
```

### INSERT / UPDATE / DELETE:
Use `execute(db, 'SQL', [args])` pattern.

### Table name mapping (camelCase → snake_case):
- adminAuditEvents → admin_audit_events
- adminRbacAssignments → admin_rbac_assignments
- adminRecords → admin_records
- accountEntitlements → account_entitlements
- userProfiles → user_profiles
- billingCoupons → billing_coupons
- accountSupportConversations → account_support_conversations
- transactions → transactions
- voiceCloneJobs → voice_clone_jobs

### Column name mapping:
- payloadJson → payload_json, updatedAt → updated_at, recordId → record_id
- eventId → event_id, userId → user_id, introOfferClaimed → intro_offer_claimed

## CRITICAL RULES
1. Keep ALL business logic, validation, constants, helper functions exactly as-is
2. Use `const db = getTursoClient();` at the start of each handler function
3. .get() → queryRow, .all() → queryRows, .run() → execute
4. Column names in SQL must be snake_case
5. The `AnyRecord` type uses `Record<string, any>` — keep that
6. Remove ALL Drizzle-specific variables and `as any` casts

## Output
Return the complete converted file content.