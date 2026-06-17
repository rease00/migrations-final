# Monorepo Consolidation Plan

**Target packages:**
- `@vflow/ui` (`packages/ui/`) — confirmed from `packages/ui/package.json`
- `@vflow/shared` (`packages/shared/`) — confirmed from `packages/shared/package.json`

---

## Phase 1: UI Kit (4h)

| Directory | Action | Target Package |
|-----------|--------|---------------|
| `apps/landing/src/ui/` | DELETE | `@vflow/ui` |
| `apps/studio/src/ui/` | DELETE | `@vflow/ui` |

**Commands:**
```bash
rm -rf apps/landing/src/ui apps/studio/src/ui
```

**Changes required:**
1. Audit all imports from `apps/landing/src/ui/*` → change to `@vflow/ui/*`
2. Audit all imports from `apps/studio/src/ui/*` → change to `@vflow/ui/*`
3. Ensure all components used by both apps are exported from `packages/ui/src/index.ts`
4. Verify build in `apps/landing` and `apps/studio`

---

## Phase 2: Services (4h)

| Directory | Action | Target Package |
|-----------|--------|---------------|
| `apps/landing/src/services/` | DELETE | `frontend/src/services/` or `packages/shared/` |
| `apps/studio/src/services/` | DELETE | `frontend/src/services/` or `packages/shared/` |

**Commands:**
```bash
rm -rf apps/landing/src/services apps/studio/src/services
```

**Changes required:**
1. Audit all imports from `apps/landing/src/services/*` — redirect to `frontend/src/services/` for client-side services
2. Audit all imports from `apps/studio/src/services/*` — redirect to `frontend/src/services/` for client-side services
3. Extract any shared service types/logic into `packages/shared/`
4. Update `tsconfig.json` path aliases in both apps to point to canonical locations

---

## Phase 3: Server Code (8h)

| Directory | Action | Target Package |
|-----------|--------|---------------|
| `apps/studio/src/server/` | DELETE | `frontend/src/server/` is canonical |

**Commands:**
```bash
rm -rf apps/studio/src/server
```

**Changes required:**
1. Audit all imports from `apps/studio/src/server/*` — redirect to `frontend/src/server/`
2. If `frontend/src/server/` doesn't export everything studio needs, extract common logic to `packages/shared/`
3. Update `wrangler.jsonc` and function routing if server endpoints rely on studio-specific paths
4. Verify all API routes work in both apps after consolidation

---

## Phase 4: Shared Utilities (2h)

| Directory | Action | Target Package |
|-----------|--------|---------------|
| `apps/landing/src/shared/` | DELETE | `packages/shared/` |
| `apps/studio/src/shared/` | DELETE | `packages/shared/` |

**Commands:**
```bash
rm -rf apps/landing/src/shared apps/studio/src/shared
```

**Changes required:**
1. Audit all imports from `apps/landing/src/shared/*` — change to `@vflow/shared`
2. Audit all imports from `apps/studio/src/shared/*` — change to `@vflow/shared`
3. Consolidate all shared types, constants, and utilities into `packages/shared/`
4. Note: `apps/studio/src/shared/billing/catalog.ts` and `apps/landing/src/shared/billing/catalog.ts` are duplicates of `frontend/src/features/billing/catalog.ts` — these should be removed and all consumers pointed to the canonical frontend catalog
5. Verify build in all apps

---

## Summary of Commands

```bash
# Phase 1
rm -rf apps/landing/src/ui apps/studio/src/ui

# Phase 2
rm -rf apps/landing/src/services apps/studio/src/services

# Phase 3
rm -rf apps/studio/src/server

# Phase 4
rm -rf apps/landing/src/shared apps/studio/src/shared
```

## Post-Consolidation Verification Checklist

- [ ] `npm run typecheck` passes in all apps
- [ ] `npm run build` succeeds in all apps
- [ ] No dangling imports to deleted directories
- [ ] All route imports (React Router) updated
- [ ] `wrangler.jsonc` configs reference correct paths
- [ ] Dev server starts without errors in each app
