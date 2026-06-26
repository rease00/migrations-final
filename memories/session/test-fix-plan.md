# Test Fix Plan — 134 Failing Tests

## Root Issues

### 1. Missing `drizzle-orm` in package.json devDependencies
- **Files affected**: 6 DB test files (all fail to load)
- **Error**: `Failed to resolve import "drizzle-orm/libsql"`
- **Fix**: Add `drizzle-orm` to devDependencies

### 2. Missing exports in billing test mocks
- **ErrorCode** missing from `../src/server/middleware/response` mock (7 test failures)
- **ensureRazorpayCustomer** missing from `../app/routes/helpers/billingHelpers` mock (2 test failures)
- **handleRazorpayWebhook** missing from `../app/routes/helpers/billingWebhook` mock (1 test failure)
- **db.execute is not a function** — mockDb missing `execute` method (7 test failures)

### 3. Wrong import paths (using `../../` instead of `../`)
- **api.v2.admin.test.ts**: `import('../../app/routes/api.v2.admin')` → should be `../app/routes/...`
- **api.auth.test.ts**: `import('../../app/routes/api.auth')` → should be `../app/routes/...`
- **adminStore.test.ts**: imports from `../src/features/admin/v2/adminStore` which doesn't exist

### 4. Path drift in admin tests
- Tests expect `/admin/` URLs but code now produces `/api/v2/admin/` URLs
- Tests using `toHaveBeenCalledWith` fail on string comparison
- Files: `adminServiceNotices.test.ts`, `adminVoiceCloneProviderService.test.ts`, `adminServiceTimeouts.test.ts`

### 5. Content-Type validation (403/415 instead of 401)
- `api.v2.tts.test.ts`: POST requests without `content-type` header get 415 (Unsupported Media Type) from apiWrapper's content-type validation
- `api.v2.ai.test.ts`: Same issue - POST requests get 415/403 from content-type/CSRF validation
- Fix: Add `content-type: application/json` to request headers in test

### 6. UseUiStore test failures
- `mountedWorkspaceTabs` test not setting up state properly
- `cross-field isolation` brand theme test has side effects

### 7. api.v2.tts.test.ts VF balance test
- Expects `deductVfBalance` to be called with `3` but gets `"Charge me"`

## Fix Strategy
Plan: Fix all issues in parallel via sub-agents.
