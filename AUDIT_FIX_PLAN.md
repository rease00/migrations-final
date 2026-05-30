# Execution Plan — Schema Consolidation, God Files & Circular Deps

## Overview
Three remaining workstreams after audit fixes. Organized by risk & dependency.

---

## Workstream 1: Schema Consolidation (DB-004, DB-016, DB-023)

**Goal**: Single source of truth at `shared/schema.ts`, backend & frontend re-export from it.

### Current State

| Table | shared/ | backend/ | frontend/ | Winner |
|-------|:-------:|:--------:|:---------:|:------:|
| users (9 core) | ✅ | ✅ (+userId) | ✅ | backend (has `userId`) |
| voices, books, chapters, generations, transactions, studioQueue | ✅ | ✅ | ✅ | shared (identical) |
| rateCounters | ✅ (+2 indexes) | ✅ (+2 indexes) | ✅ (no indexes) | shared (with indexes) |
| monthlyTokens | ✅ | ✅ | ✅ | shared |
| kvStore | ✅ (+expiresIdx) | ✅ (+expiresIdx) | ❌ | shared |
| 18 legacy compat tables | ✅ | ✅ (+updatedAt) | ✅ | backend (has `updatedAt`) |
| accountCharacters, readerLegalAck, adminAuditEvents, adminRbacAssignments, adminRecords, voiceCloneJobs, voiceCloneArtifacts, domainJobs, publishedImports, studioGenerations, studioSessions, studioCharacterPresets, libraryBooksCache, audioNovelJobs | ❌ | ✅ | ❌ | backend |

### Drift to Reconcile
| Table | shared/frontend | backend | Decision |
|-------|----------------|---------|----------|
| billingWalletTransactions | pk: `id` | pk: `transactionId` | Use `transactionId` (matches DB) |
| billingCouponRedemptions | pk: `id` | pk: `redemptionId` | Use `redemptionId` (matches DB) |
| accountGenerationHistory | pk: `id` | pk: `uid` | Use `uid` (matches DB) |
| accountNotificationInbox | pk: `id` | pk: `notificationId` | Use `notificationId` (matches DB) |
| Legacy tables missing `updatedAt` | ❌ | ✅ | Add from backend |

### Steps (estimated: 4-5 hours)
1. **Audit drift** — catalog every difference between the 3 files
2. **Build canonical `shared/schema.ts`** — start from backend (has most tables), fix PK names to match DB, add `kvStore` + all indexes, add all 5 missing new tables
3. **Rewrite `backend/app/db/schema.ts`** — `export * from '../../shared/schema'` + any backend-specific extras
4. **Rewrite `frontend/src/server/db/schema.ts`** — `export * from '../../../shared/schema'` + any frontend-specific extras
5. **Fix import paths** — grep for all files importing from `backend/app/db/schema` or `frontend/src/server/db/schema`, update to `shared/schema` where appropriate
6. **Generate migration** — `drizzle-kit generate` to capture final schema
7. **Typecheck** — `npx tsc --noEmit` in both frontend and backend

### Risks
- PK name changes could break queries if code references `row.id` instead of `row.transactionId`
- Export collisions if both schema files export same names
- Need to verify drizzle-kit can handle the re-export pattern

---

## Workstream 2: God File Splitting

### 2a. MainApp.tsx (7,170 lines → target: ~500-800 lines per file)

**Strategy**: Extract by concern, keeping MainApp as thin coordinator

| Extract To | Lines | What |
|-----------|:-----:|------|
| `MainApp.tsx` (remaining) | ~500 | Imports, store selectors, coordinator logic, render tree |
| `stores/useMainAppStore.ts` | NEW | Local state that doesn't belong in existing stores |
| `hooks/useGenerationEngine.ts` | ~1500 | TTS generation orchestration, abort controllers, progress |
| `hooks/useStudioVoice.ts` | ~800 | Voice management, preview, samples, VC references |
| `hooks/useStudioQueue.ts` | ~600 | Queue management, batch processing |
| `hooks/useDirectorPreview.ts` | ~400 | AI Director preview logic |
| `hooks/useWorkspaceLifecycle.ts` | ~400 | Boot hydration, settings persistence, viewport sync |
| `components/GenerationDockController.tsx` | ~500 | Dock status, audio URL registry |
| `components/StudioObjectUrlRegistry.ts` | ~200 | Object URL lifecycle management |

**Steps**:
1. Create `hooks/useGenerationEngine.ts` — extract generation logic (lines 744-837, 856-920, and all generation-related callbacks)
2. Create `hooks/useStudioQueue.ts` — extract queue state management
3. Create `hooks/useDirectorPreview.ts` — extract preview-related state and handlers
4. Create `hooks/useWorkspaceLifecycle.ts` — extract viewport sync, settings persistence, boot hydration
5. Update MainApp to import and call hooks
6. Typecheck after each extraction

### 2b. admin/service.ts (4,272 lines → target: ~800 lines per file)

**Strategy**: Split by admin domain + extract proxy client

| Extract To | What |
|-----------|------|
| `admin/permissions.ts` | AdminPermission type, ALL_PERMISSIONS, checkPermission helper |
| `admin/users.service.ts` | User management (CRUD, ban, entitlements) |
| `admin/billing.service.ts` | Billing admin (coupons, refunds, plans) |
| `admin/voice-clone.service.ts` | Voice clone admin operations |
| `admin/analytics.service.ts` | Analytics, audit log queries |
| `admin/account-deletion.ts` | Account deletion logic |

**Steps**:
1. Start by extracting `permissions.ts` (types + constants only, low risk)
2. Extract `account-deletion.ts` (isolated concern)
3. Split remaining by endpoint group
4. Update imports in the service file to delegate to sub-modules
5. Typecheck after each split

### 2c. services/adminService.ts (2,553 lines)

**Strategy**: Mirror the server-side split

| Extract To | What |
|-----------|------|
| `services/admin/users.ts` | User admin API calls |
| `services/admin/billing.ts` | Billing admin API calls |
| `services/admin/coupons.ts` | Coupon admin API calls |
| `services/admin/ops.ts` | OPS/admin operations |

### 2d. Duplicate ReaderView (ARCH-007)

**Two files** (~2117 lines each):
- `src/features/library/v2/ReaderView.tsx`
- `src/features/library/components/ReaderView.tsx`

**Steps**:
1. Diff both files to find differences
2. Pick `v2/ReaderView.tsx` as canonical (v2 is newer)
3. Delete `components/ReaderView.tsx`
4. Update all imports to point to `v2/ReaderView.tsx`

### 2e. VoiceCloningTabContent.tsx (3,938 lines)

Already has section comments from Phase 3 fixes. Next step: extract each section into separate files.

---

## Workstream 3: Circular Deps (ARCH-001/002/003/012)

### Current Circular Chain
```
src/server/studio/service.ts
  → imports from services/ttsLongTextService, services/cloudTtsService
  → which import from ../src/server/googleCredentials, ../src/server/tts/runtimePolicy
  → server → services → server (CIRCULAR!)
```

### Also:
```
frontend/services/ (top-level, outside src/)
  → uses relative imports like ../src/shared/api/httpClient
  → cannot use @/ aliases
```

### Fix Strategy

#### Phase 3a: Move services/ into src/
**Risk**: High (38 files, many importers)

1. Move `frontend/services/*` → `frontend/src/services/*`
2. Update ALL import paths in the codebase:
   - `../../../services/X` → `../../services/X` (from within src/)
   - `../../services/X` → `../services/X`  
   - etc.
3. Add `@services` alias to tsconfig.json pointing to `src/services/`
4. Update vite.config.ts alias
5. Typecheck

#### Phase 3b: Break the circular chain
1. Identify common types used by both `services/` and `src/server/`
2. Move shared types into `src/shared/`
3. Inline or abstract the googleCredentials reference
4. Verify no remaining circular imports using grep

---

## Execution Order & Dependencies

```
Phase A (Parallel — independent):
  ├── WS-1 Step 1: Audit drift (read-only, zero risk)
  ├── WS-2d: Deduplicate ReaderView (git diff, delete one)
  └── WS-2a Step 1: Plan MainApp extraction boundaries (read-only)

Phase B (Sequential — builds on Phase A):
  ├── WS-1 Step 2-3: Build canonical shared/schema.ts + backend re-export
  ├── WS-2a Step 2-4: Extract MainApp hooks one by one
  └── WS-2b Step 1: Extract admin permissions.ts

Phase C (Medium risk):
  ├── WS-1 Step 4-5: Frontend re-export + fix import paths
  ├── WS-2b Step 2-4: Split admin service
  ├── WS-2c: Split adminService
  └── WS-2e: Split VoiceCloningTabContent

Phase D (High risk — needs git tag for rollback):
  ├── WS-3a: Move services/ into src/
  ├── WS-3b: Break circular deps
  └── WS-1 Step 6-7: Generate migration + final typecheck
```

Each phase ends with `npx tsc --noEmit` verification. No phase proceeds if typecheck fails.
