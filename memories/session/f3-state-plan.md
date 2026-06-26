# F3-State-Management — Audit & Fix Plan

## Findings Summary

### Issue 1: Two `useStudioStore` (v1 + v2 same name)
- v1: `src/features/studio/stores/useStudioStore.ts` — 25+ fields, has devtools
- v2: `src/features/studio/v2/studioStore.ts` — 5 fields, NO devtools, different shape
- 16 importers on v1, 2 on v2 (StudioShellV2, GenerationIndicator)
- Same export name causes confusion

### Issue 2: UserContext God Context (34 values)
- Single context with 34 context values
- ~23 consumers
- Internally sources from 3 Zustand stores (useAuthStore, useProfileStore, useCharacterStore)
- `useLocation()` in UserProvider causes re-render on route change
- Split into sub-contexts was started but incomplete

### Issue 3: useUiStore monolith (16 fields, 3 domains)
- 6 navigation + 6 theme + 4 workspace fields in one store
- **3 split stores exist but ZERO consumers**: useNavigationStore, useThemeStore, useWorkspaceUIStore
- 9 consumers still use the monolith

### Issue 4: NotificationProvider (820 lines)
- Uses `useLocation()` → re-renders on every route change
- Exported Zustand notificationStore exists separately

### Issue 5: Missing devtools (5 stores)
- useRuntimeStore ❌
- useAudioStore ❌  
- useBillingStore ❌
- useAssistantStore ❌
- v2/studioStore ❌

## Fix Execution Order
1. **FIX: Add devtools** to 5 stores (safe, zero risk)
2. **FIX: Rename v2 studioStore** → useStudioV2Store (eliminates naming collision)
3. **REPORT:** useUiStore split (consumers not migrated), UserContext, NotificationProvider
