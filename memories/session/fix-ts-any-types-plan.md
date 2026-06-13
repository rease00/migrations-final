# Fix TypeScript `any` Types - Execution Plan

## Files to modify:

### Phase 1: Add `updatedAt` to `billingCoupons` schema
- [ ] **shared/schema.ts** — Add `updatedAt: text('updated_at').notNull()` to `billingCoupons`
- [ ] **packages/shared/schema.ts** — Same change

### Phase 2: C9 — Remove `as any` on schema imports in admin route
- [ ] **frontend/app/routes/api.v2.admin.ts** — Remove `as base*` import aliases and remove the 5 `as any` re-assignment lines

### Phase 3: C14 — Fix `DecodedIdToken` + `userRef`/`userData` types in requestAuth.ts
- [ ] **frontend/src/server/auth/requestAuth.ts** — Proper interface for DecodedIdToken, fix userRef/userData types
- [ ] **apps/studio/src/server/auth/requestAuth.ts** — Same changes

### Phase 4: C14 — Fix `Proxy({} as any)` in better-auth.ts
- [ ] **frontend/src/server/auth/better-auth.ts** — Type the proxy as `BetterAuth` with `Partial<BetterAuth>` target

### Phase 5: C14 — Fix `as any` in apiWrapper.ts middleware
- [ ] **frontend/src/server/middleware/apiWrapper.ts** — Fix `context as any` and `session.user as any` patterns

### Phase 6: Verify
- [ ] Run `npm run typecheck` — confirm all changes compile
