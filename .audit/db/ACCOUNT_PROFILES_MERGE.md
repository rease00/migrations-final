# Account Profiles → User Profiles Merge Plan

> Created: 2026-06-11 | Phase 5b

## Current State

The schema has **two overlapping profile tables**:

### `user_profiles` (exported as `users`)
- **Primary profile table** with extensive typed columns (30+ columns)
- Stores: email, displayName, photoUrl, isAdmin, role, status, plan, userId, kycStatus, ttsRpm, agreement fields, bank fields, UI settings, timestamps
- Has `version` column for optimistic locking (but not yet used)
- PK: `uid`

### `account_profiles` (exported as `accountProfiles`)
- **Deprecated legacy table** (marked `@deprecated` in schema)
- Redundant typed columns: uid, userId, displayName, email, status
- All other data stored in `payloadJson`
- PK: `uid` (FK → user_profiles.uid with CASCADE delete)

## Code References Still Using accountProfiles

### Writes to accountProfiles
1. **`frontend/app/routes/api.v2.account.ts`**
   - `ensureAccountProfile()` function (lines ~288-335) — reads/writes accountProfiles as the primary profile store
   - Profile GET/POST handler (lines ~1105, ~1177) — writes profile data to accountProfiles
   - Account deletion handler (lines ~1665-1670) — reads then deletes from accountProfiles
   - User ID index lookup (lines ~1778-1780) — reads profile from accountProfiles

2. **`frontend/src/server/account/service.ts`**
   - `readPersistedProfileRecord()` (line ~425) — reads from accountProfiles
   - `writePersistedProfileRecord()` (line ~436) — writes to accountProfiles

### Reads from accountProfiles
- Same locations as above — accountProfiles data is parsed from `payloadJson` and returned as API responses

## Merge Strategy

### Phase 1: Redirect Reads (Safe — Immediate)
Update `ensureAccountProfile()` and `readPersistedProfileRecord()` to read from `userProfiles` (the `users` table) instead of `accountProfiles`. The `users` table already has all the typed columns needed:

```typescript
// Current (reads from accountProfiles.payloadJson):
const row = await db.select({ payloadJson: accountProfiles.payloadJson })
  .from(accountProfiles)
  .where(eq(accountProfiles.uid, user.uid))
  .get();
const record = row?.payloadJson ? JSON.parse(row.payloadJson) : null;

// After (reads from userProfiles typed columns):
const user = await db.select().from(userProfiles)
  .where(eq(userProfiles.uid, user.uid))
  .get();
// Construct profile from typed columns directly
```

### Phase 2: Redirect Writes (Medium Risk)
Replace all `INSERT/UPDATE ON accountProfiles` with equivalent writes to `userProfiles` typed columns:

```typescript
// Current (writes entire profile as JSON blob):
await db.insert(accountProfiles)
  .values({ uid: user.uid, payloadJson: JSON.stringify(profile), updatedAt: nowIso })
  .run();

// After (writes typed columns):
await db.insert(userProfiles)
  .values({
    uid: user.uid,
    email: profile.email,
    displayName: profile.displayName,
    status: profile.status,
    userId: profile.userId,
    updatedAt: nowIso,
    createdAt: profile.createdAt,
  })
  .onConflictDoUpdate({
    target: userProfiles.uid,
    set: {
      email: profile.email,
      displayName: profile.displayName,
      status: profile.status,
      userId: profile.userId,
      updatedAt: nowIso,
    },
  })
  .run();
```

### Phase 3: Drop account_profiles Table (High Risk — Requires Migration)
```sql
-- After confirming zero reads/writes:
DROP TABLE account_profiles;
```
Remove the `accountProfiles` table definition from `shared/schema.ts`.

## Data Migration SQL

```sql
-- Backfill user_profiles with any data from account_profiles that isn't already there
-- (Run after redirecting writes, before dropping account_profiles)
INSERT OR REPLACE INTO user_profiles (uid, email, display_name, status, user_id, created_at, updated_at)
SELECT 
  ap.uid,
  COALESCE(ap.email, up.email),
  COALESCE(ap.display_name, up.display_name),
  COALESCE(ap.status, up.status, 'active'),
  COALESCE(ap.user_id, up.user_id),
  COALESCE(ap.created_at, up.created_at, datetime('now')),
  COALESCE(ap.updated_at, up.updated_at, datetime('now'))
FROM account_profiles ap
LEFT JOIN user_profiles up ON ap.uid = up.uid;
```

## Risk Assessment

| Risk | Level | Mitigation |
|------|-------|-----------|
| Data loss from dropping account_profiles | HIGH | Backfill first, verify row counts match |
| In-flight requests reading stale data | LOW | Reads are per-request; atomic switchover |
| Missing typed column in user_profiles | MED | user_profiles already has all columns account_profiles has |
| Service.ts still references accountProfiles | MED | Must update all references atomically |
