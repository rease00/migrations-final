# Phase 4 Execution Plan

## Task 1: Migrate AppScreen enum → RRv7 declarative routing

### Phase 1.1: Create individual workspace route files
Create thin route files in `frontend/app/routes/` for each workspace section:
- `workspace-studio.tsx` — `/app/studio`
- `workspace-billing.tsx` — `/app/billing`
- `workspace-voices.tsx` — `/app/voices`
- `workspace-admin.tsx` — `/app/admin`
- `workspace-settings.tsx` — `/app/settings`
- `workspace-runs.tsx` — `/app/runs`
- `workspace-reader.tsx` — `/app/reader`
- `workspace-reader-v2.tsx` — `/app/reader-v2`

Each renders `WorkspaceRouteEntryScreen` with section-specific props.

### Phase 1.2: Update routes.ts
Replace `route("*", ...)` with explicit routes + a catchall 404.

### Phase 1.3: Update workspace-catchall.tsx → 404
Replace content with a "Coming Soon" 404 page for truly unknown routes.

### Phase 1.4: Clean up navigation.ts
- Remove `resolveAppPath()` (AppScreen→path mapping)
- Remove `resolveAppScreenFromPathname()` 
- Remove `shouldBootstrapAccountDataForPath()`
- Keep `APP_ROUTE_PATHS`, `resolveLoginPath()`, `INTERNAL_NEXT_ALLOWLIST`

### Phase 1.5: Update WorkspaceScreen.tsx and WorkspaceRouteEntryScreen.tsx
- Remove AppScreen imports and `setScreen` callbacks
- Use `useNavigate()` directly where needed

## Task 2: Environment separation

### Phase 2.1: Add env overrides to wrangler.jsonc
### Phase 2.2: Create .dev.vars.example
### Phase 2.3: TypeScript verification
