# ✅ CSS Token/Color Fix Plan — COMPLETED

## C19 — Consolidate parallel token systems
1. ✅ `frontend/src/features/landing/landing-css-parts/_01-tokens.css` — Aliased --lp-* to --vf-*

## C20 — Fix hardcoded colors
### CSS files
2. ✅ `frontend/src/styles/login.css` — var(--vf-color-text/muted/placeholder)

### RouteErrorBoundary (4 copies) — #47d6ca → Tailwind cyan-400
3. ✅ `frontend/src/ui/RouteErrorBoundary.tsx`
4. ✅ `apps/studio/src/ui/RouteErrorBoundary.tsx`  
5. ✅ `apps/landing/src/ui/RouteErrorBoundary.tsx`
+ ✅ `packages/ui/src/RouteErrorBoundary.tsx`

### LiveWallpaper canvas (3 copies) — #060a12 etc → #0a0e14
6. ✅ `frontend/src/components/LiveWallpaper.tsx`
7. ✅ `apps/studio/src/components/LiveWallpaper.tsx`
8. ✅ `apps/landing/src/components/LiveWallpaper.tsx`
+ Also fixed getBrandColor fallback #47d6ca → #38e8d0

### wallpaperWorker (3 copies) — #060a12 → #0a0e14 + #47d6ca → #38e8d0
9. ✅ `frontend/src/shared/workers/wallpaperWorker.ts`
10. ✅ `apps/studio/src/shared/workers/wallpaperWorker.ts`
11. ✅ `apps/landing/src/shared/workers/wallpaperWorker.ts`

### FuturisticAuthScreen (3 copies) — #040b18 → var(--vf-bg)
12. ✅ `frontend/src/components/auth/FuturisticAuthScreen.tsx`
13. ✅ `apps/studio/src/components/auth/FuturisticAuthScreen.tsx`
14. ✅ `apps/landing/src/components/auth/FuturisticAuthScreen.tsx`

### brandThemes (3 copies) — #47d6ca→#38e8d0 for vflow theme
15. ✅ `apps/studio/src/shared/theme/brandThemes.ts`
16. ✅ `apps/landing/src/shared/theme/brandThemes.ts`
+ ✅ `frontend/src/shared/theme/brandThemes.ts`

### Other components
17. ✅ `SettingsPanel.tsx` (frontend + studio) — vflow palette
18. ✅ `WorkspaceLoadingShell.tsx` (frontend + studio) — #47d6ca, #0a0e14, #8a94a6, rgba
19. ✅ `AppErrorBoundary.tsx` (frontend + studio) — #47d6ca, #8a94a6, #0d1117
20. ✅ `NotificationUI.tsx` (studio + landing + frontend) — shadow
+ ✅ `AppearancePopover.tsx` (frontend + studio) — vflow palette
+ ✅ `PreferencesSection.tsx` (frontend + studio) — gradient swatch
+ ✅ `auth-onboarding.css` — gradient
+ ✅ `StudioShellV2.tsx` (frontend + studio) — box-shadow
+ ✅ `EditorPane.tsx` (frontend + studio) — box-shadow

### Landing CSS — rgba(71,214,202)→rgba(56,232,208)
+ ✅ `_02-keyframes.css` + ✅ `_03-layout.css` + ✅ `_04-typography.css`
+ ✅ `_05-navigation.css` + ✅ `_06-hero.css` + ✅ `_09-ai-direction.css`
+ ✅ `_10-how-it-works.css` + ✅ `_11-pricing.css` + ✅ `_12-faq.css`
+ ✅ `_13-cta.css`

### NOTEs
- `useCharacterLibrary.ts` — #38e8d0 kept as character avatar color data (intentional)
- `Visualizer.tsx`, `AudioPlayer.tsx` — already use var(--vf-brand-accent-primary, #38e8d0) pattern ✅
- Duplicate @theme semantic colors not found — likely already cleaned up
