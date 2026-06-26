# Fix Agent 19 - Test Suite Fixes

## FIX 1: Fix empty a11y.test.ts (MEDIUM)
- [x] Replace commented-out test with real accessibility tests using @testing-library/react + jest-dom
- FILE: frontend/tests/a11y.test.ts

## FIX 2: Add testDb.ts helpers documentation (LOW)
- [x] Add JSDoc for createTestWallet
- [x] Fix incorrect import path `../../../shared/schema` → `../../src/shared/schema` (schema is at frontend/src/shared/, not root shared/)
- FILE: frontend/tests/helpers/testDb.ts

## FIX 3: Fix console noise filtering duplication (LOW)
- [x] Export `isKnownConsoleNoise` from routeHealth.ts with merged comprehensive patterns
- [x] Import it in app.smoke.spec.ts, remove duplicate definitions
- [x] Consolidate trackRouteHealth into routeHealth.ts, import in app.smoke.spec.ts
- FILES: frontend/tests/smoke/routeHealth.ts, frontend/tests/smoke/app.smoke.spec.ts

## VERIFY
- [x] Run type check — ✅ No new errors, only pre-existing admin/service.ts + unused-var errors
- [x] Verify no errors from changed files
