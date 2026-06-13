# Phase 1: Remove VN from Billing — Execution Plan

## Files to modify (6 user-specified + 1 types file):
1. `shared/plans.ts` - Remove VN types + data
2. `frontend/src/features/billing/catalog.ts` - Remove VN imports/types/exports
3. `frontend/src/features/billing/checkoutIntent.ts` - Remove VN checkout intent handling
4. `frontend/src/features/billing/api/billingApi.ts` - Remove VN exports
5. `frontend/src/features/billing/hooks/useBillingActions.ts` - Remove VN callbacks
6. `frontend/src/features/billing/surface/BillingSurface.tsx` - Remove ALL VN UI code
7. `frontend/src/features/billing/surface/BillingSurface.types.ts` - Remove 'vn' from BillingSurfaceTab

## Status
- [ ] shared/plans.ts
- [ ] catalog.ts
- [ ] checkoutIntent.ts
- [ ] billingApi.ts
- [ ] useBillingActions.ts
- [ ] BillingSurface.tsx
- [ ] BillingSurface.types.ts
- [ ] TypeScript check
