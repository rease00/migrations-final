# Admin Panel Modular Refactoring Plan

## Goal
Split the monolithic 3851-line `AdminPanel.tsx` (85 state vars, 30 data fetchers, 32 API handlers) into **fully self-contained, lazy-loaded page components** — each with its own state, data fetching, and effects. Zero feature loss, faster loading via code splitting.

---

## Architecture Overview

```
features/admin/
├── AdminShell.tsx              ← Thin orchestrator (was AdminPanel)
├── model/
│   ├── tabs.ts                 ← Unchanged
│   ├── loadPlan.ts             ← Unchanged (can be simplified)
│   └── messages.ts             ← Unchanged
├── api/
│   └── adminApi.ts             ← Unchanged
├── hooks/
│   ├── useAdminUsers.ts        ← Unchanged
│   └── useAdminCoupons.ts      ← Unchanged
├── v2/                         ← Keep as-is (parallel v2 dashboard)
└── components/
    ├── panels/                 ← KEEP all 10 panel components (pure UI)
    │   ├── AdminDashboardPanel.tsx
    │   ├── AdminSafetyPanel.tsx
    │   ├── AdminUnlockPanel.tsx
    │   ├── AdminMessagesPanel.tsx
    │   ├── AdminRbacPanel.tsx
    │   ├── AdminMoneyPanel.tsx
    │   ├── AdminDailyResetPanel.tsx
    │   ├── AdminRuntimePanel.tsx
    │   ├── AdminGeminiSlotPanel.tsx
    │   └── AdminOpsPanel.tsx
    ├── UserManagementPanel.tsx   ← Keep as-is
    └── CouponsPanel.tsx          ← Keep as-is

features/admin/pages/          ← NEW: self-contained page components
├── AdminDashboardPage.tsx       ← Owns all state for "today" tab
├── AdminUsersPage.tsx           ← Owns all state for "users" tab
├── AdminRuntimePage.tsx         ← Owns all state for "runtime" tab
├── AdminMoneyPage.tsx           ← Owns all state for "money" tab
├── AdminCouponsPage.tsx         ← Owns all state for "coupons" tab
├── AdminSafetyPage.tsx          ← Owns all state for "safety" tab
└── AdminOpsPage.tsx             ← Owns all state for the ops sub-tab content
```

---

## Phase 1: Extract Shared Permission Context

**Problem:** All pages need `can*` permission booleans, `currentActorAssignment`, `currentPermissions`, `withSaving`.

**Solution:** Create a shared `AdminPermissionContext` that computes these once and provides them via React context.

```tsx
// features/admin/context/AdminPermissionContext.tsx
interface AdminPermissionContextValue {
  can: (permission: AdminPermission) => boolean;
  canUsersRead: boolean;
  canUsersWrite: boolean;
  canCouponsRead: boolean;
  // ... all 22 permission booleans
  currentActorAssignment: AdminRoleAssignment | null;
  currentPermissions: Set<AdminPermission>;
  activeSuperAdminCount: number;
  rbacCatalog: AdminRoleCatalogPayload | null;
  rbacAssignments: AdminRoleAssignment[];
  isProtectedRbacAssignment: (a: AdminRoleAssignment) => boolean;
  markProtectedRbacAssignment: (uid: string, err: unknown) => void;
  reloadRbac: (query?: string) => Promise<void>;
  withSaving: <T>(key: string, action: () => Promise<T>, fallback?: string) => Promise<T>;
  isSaving: string;
  onToast: (msg: string, kind?: 'success' | 'error' | 'info') => void;
}
```

This eliminates duplicate permission computation. Loaded once at the shell level, pages consume via `useAdminPermissions()`.

---

## Phase 2: Build Self-Contained Page Components

Each page component:
1. **Owns its state** — useState declarations extracted from AdminPanel
2. **Owns its data fetching** — reload* functions extracted from AdminPanel
3. **Owns its effects** — useEffects extracted from AdminPanel
4. **Uses the shared permission context** instead of receiving props
5. **Uses the shared panel components** for actual JSX rendering
6. **Lazy-loaded** via React.lazy in the shell

### Page: AdminDashboardPage
- State: `dashboardSummary`, `supportQueues`, `isLoadingDashboardSummary`, `isLoadingSupportQueues`
- Fetchers: `reloadDashboardSummarySafely`, `reloadSupportQueuesSafely`
- Renders: `<AdminDashboardPanel>`

### Page: AdminUsersPage
- State: `search`, `userDrafts`, `vcGrantInputs`, `vcGrantHistoryByUid`, `isLoadingUserTimeline`, `userTimeline`, `selectedTimelineUid`
- Hooks: `useAdminUsers` (own instance)
- Renders: `<UserManagementPanel>` (existing)

### Page: AdminCouponsPage
- State: all `newCoupon*` vars, `couponPlanRows`, `couponTab`
- Hooks: `useAdminCoupons` (own instance)
- Renders: `<CouponsPanel>` (existing)

### Page: AdminRuntimePage
- State: `runtimeSummary`, `geminiSlotStatus`, `geminiSlotUsage`, all gemini computed values
- Fetchers: `reloadRuntimeSummarySafely`, `reloadGeminiSlotStatusSafely`
- Renders: `<AdminRuntimePanel>`, `<AdminGeminiSlotPanel>`

### Page: AdminMoneyPage
- State: `moneySummary`, `moneyView`, `moneyCashDrafts`, `moneyBudgetDrafts`, `newMoneyBudgetDraft`, `isLoadingMoneySummary`
- Fee: all money handle* functions
- Renders: `<AdminMoneyPanel>`, `<AdminDailyResetPanel>`

### Page: AdminSafetyPage
- State: `incidents`, `featureFlags`, `automationRuns`, `moderationReports`, all unlock state, all support conversation state, admin notices state, AI policy state
- Fetchers: all safety-related reload* functions
- Renders: `<AdminSafetyPanel>`, `<AdminUnlockPanel>`, `<AdminMessagesPanel>`

### Page: AdminOpsPage
- State: all ops, alerts, scheduler, audit, audio metadata, analytics, accounting state (the bulk)
- Fetchers: all ops-related reload* functions
- Renders: `<AdminOpsPanel>` (replacing the inline JSX)

---

## Phase 3: The New AdminShell

The new `AdminShell.tsx` becomes a thin orchestrator:

```tsx
// AdminShell.tsx — replaces AdminPanel.tsx
export const AdminShell: React.FC<AdminPanelProps> = (props) => {
  // Only: navigation state (adminMainTab), permission context, ConfirmDialog
  
  return (
    <AdminPermissionProvider {...props}>
      <div className="flex h-[calc(100dvh-10.25rem)] ...">
        {/* Header section */}
        {/* Tab bar */}
        <Suspense fallback={<AdminPageSkeleton />}>
          {adminMainTab === 'today' && <AdminDashboardPage />}
          {adminMainTab === 'users' && <AdminUsersPage />}
          {adminMainTab === 'runtime' && <AdminRuntimePage />}
          {adminMainTab === 'money' && <AdminMoneyPage />}
          {adminMainTab === 'coupons' && <AdminCouponsPage />}
          {adminMainTab === 'safety' && <AdminSafetyPage />}
        </Suspense>
      </div>
    </AdminPermissionProvider>
  );
};
```

All pages are `React.lazy(() => import('./pages/AdminXxxPage'))`.

---

## Phase 4: Lazy Loading & Code Splitting

```tsx
const AdminDashboardPage = lazy(() => import('@/features/admin/pages/AdminDashboardPage'));
const AdminUsersPage = lazy(() => import('@/features/admin/pages/AdminUsersPage'));
const AdminRuntimePage = lazy(() => import('@/features/admin/pages/AdminRuntimePage'));
const AdminMoneyPage = lazy(() => import('@/features/admin/pages/AdminMoneyPage'));
const AdminCouponsPage = lazy(() => import('@/features/admin/pages/AdminCouponsPage'));
const AdminSafetyPage = lazy(() => import('@/features/admin/pages/AdminSafetyPage'));
```

Vite will automatically split these into separate chunks. Each page only loads when visited.

---

## Phase 5: Migrate Existing AdminPanel → AdminShell

1. Create `features/admin/pages/` directory
2. Move each section's state/handlers into its page component
3. Create permission context
4. Rewrite AdminPanel as AdminShell with lazy imports
5. Keep `AdminTabContent.tsx` wrapper working — it imports AdminPanel, update to AdminShell
6. Delete AdminPanel.tsx

---

## Shared Utilities (KEEP as-is)
- `adminPanelHelpers.ts` — `asNumber`, `formatDate`, `formatInr`, etc.
- `adminService.ts` — all API functions
- `features/admin/model/tabs.ts` — tab type definitions
- `features/admin/model/loadPlan.ts` — section loading plan
- `features/admin/model/messages.ts` — support message segmentation
- `features/admin/hooks/useAdminUsers.ts` — user management hook
- `features/admin/hooks/useAdminCoupons.ts` — coupon management hook

---

## Migration Order (safe, incremental)

Step 1: Create permission context ✅
Step 2: Create AdminDashboardPage
Step 3: Create AdminUsersPage
Step 4: Create AdminRuntimePage
Step 5: Create AdminMoneyPage
Step 6: Create AdminCouponsPage
Step 7: Create AdminSafetyPage
Step 8: Rewrite AdminPanel → AdminShell with lazy imports
Step 9: Verify all features work
Step 10: Delete AdminPanel.tsx
