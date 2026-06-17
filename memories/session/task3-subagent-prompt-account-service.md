# Sub-agent Task: Convert account service from Drizzle to raw SQL

## File to convert
`c:\Users\rease\Desktop\vflowai\frontend\src\server\account\service.ts` (~988 lines)

## What to do
Read the ENTIRE file, then replace ALL Drizzle ORM imports and queries with raw SQL using `getTursoClient` + `queryRow/queryRows/execute` helpers.

## Import changes

### BEFORE (remove these):
```typescript
import { eq, sql, and, desc, asc } from 'drizzle-orm';
import { db } from '../db/drizzleClient';
import * as schema from '../db/schema';
```

### AFTER (add these):
```typescript
import { getTursoClient } from '@vflow/shared/db/client';
import { queryRow, queryRows, execute } from '@vflow/shared/db/queries';
```

## Drizzle query patterns to convert

### SELECT with limit 1:
```typescript
// BEFORE:
const row = await db.select().from(schema.accountNotificationPreferences).where(eq(schema.accountNotificationPreferences.uid!, user.uid)).limit(1);

// AFTER:
const db = getTursoClient();
const row = await queryRow(db, 'SELECT * FROM account_notification_preferences WHERE uid = ? LIMIT 1', [user.uid]);
```

### INSERT:
```typescript
// BEFORE:
await db.insert(schema.accountProfiles).values({ ... });

// AFTER:
await execute(db, 'INSERT INTO account_profiles (uid, ...) VALUES (?, ...)', [uid, ...]);
```

### UPDATE:
```typescript
// BEFORE:
await db.update(schema.users).set({ ... }).where(eq(schema.users.uid, uid));

// AFTER:
await execute(db, 'UPDATE users SET ... WHERE uid = ?', [..., uid]);
```

### DELETE:
```typescript
// BEFORE:
await db.delete(schema.accountUserIdIndex).where(and(eq(schema.accountUserIdIndex.userId!, userId), eq(schema.accountUserIdIndex.vflowUid!, uid)));

// AFTER:
await execute(db, 'DELETE FROM account_user_id_index WHERE user_id = ? AND vflow_uid = ?', [userId, uid]);
```

### TRANSACTION:
```typescript
// BEFORE:
return await db.transaction(async (tx) => { ... });

// AFTER:
const db = getTursoClient();
await db.execute('BEGIN');
try {
  // ... use db (not tx) for all operations ...
  await db.execute('COMMIT');
} catch (e) {
  await db.execute('ROLLBACK');
  throw e;
}
```

### Table name mapping (Drizzle schema → SQL):
- schema.accountNotificationPreferences → account_notification_preferences
- schema.accountSupportConversations → account_support_conversations
- schema.accountSupportMessages → account_support_messages
- schema.accountProfiles → account_profiles
- schema.accountUserIdIndex → account_user_id_index
- schema.accountEntitlements → account_entitlements
- schema.accountGenerationHistory → account_generation_history
- schema.accountNotificationInbox → account_notification_inbox
- schema.users → users

### Column name mapping:
- camelCase in Drizzle → snake_case in SQL
- Notifications.uid! → uid (remove the `!`)
- Use keyof T patterns with snake_case column names in SELECT
- For all `schema.tableName.columnName!` references, remove the `schema.` prefix and `!` suffix, convert column name to snake_case

## Transaction retry pattern
The file imports `withDbRetry` from `'../db/retryHelper'`. Keep that import and usage — it's not Drizzle-specific.

## CRITICAL RULES
1. Keep ALL business logic, type definitions, helper functions, validation exactly as-is
2. Use `const db = getTursoClient();` at the top of each function that needs DB access
3. .limit(1) → queryRow, no limit → queryRows (unless counting)
4. .run() for insert/update/delete → execute
5. Column names in SQL must be snake_case (the actual DB column names)
6. Import the specific type from types.ts if needed for queryRows typing
7. The `schema.` prefix should be removed; use raw table names in SQL
8. Keep import paths for other modules intact

## Output
Return the complete converted file content.