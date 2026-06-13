# Motion Level Removal Plan

## Files to edit (17 total)

1. ✅ `frontend/src/shared/theme/themeDom.ts` - Remove types, functions, exports
2. ✅ `frontend/src/shared/storage/keys.ts` - Remove storage key
3. ✅ `frontend/src/types.ts` - Remove from GenerationSettings
4. ✅ `shared/types.ts` - Remove from GenerationSettings
5. ✅ `frontend/app/cookies.ts` - Remove imports, constants, cookies, type guard
6. ✅ `frontend/app/root.tsx` - Remove imports, loader field, action, hydration, storage listener
7. ✅ `frontend/src/features/workspace/stores/useUiStore.ts` - Remove from state/actions
8. ✅ `frontend/src/app/providers/ThemeWatcher.tsx` - Remove effect and imports
9. ✅ `frontend/src/features/workspace/ui/AppearancePopover.tsx` - Remove props, UI section, imports
10. ✅ `frontend/src/app/workspace/components/WorkspaceModals.tsx` - Remove destructuring, props
11. ✅ `frontend/src/features/workspace/ui/WorkspaceHeader.tsx` - Remove destructuring, props
12. ✅ `frontend/src/app/workspace/studioTypes.ts` - Remove type, DEFAULT_SETTINGS field
13. ✅ `frontend/src/app/workspace/MainApp.tsx` - Remove destructuring, wallpaper mode
14. ✅ `frontend/src/app/workspace/components/SettingsPanel.tsx` - Remove imports, props, destructuring
15. ✅ `frontend/app/routes/layouts/app-shell-layout.tsx` - Simplify LiveWallpaper
16. ✅ `frontend/src/shared/theme/themeCookie.ts` - Remove motion references
17. ✅ `frontend/src/features/workspace/ui/MobileNavDrawer.tsx` - Remove useReducedMotion, simplify
