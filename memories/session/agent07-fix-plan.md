# Agent 07 Fix Plan — Shared Core Module Bugs

## FIX 1: indexedDbCache.ts — Optimize `enforceCacheSizeLimit()`
- **Issue**: `enforceCacheSizeLimit()` does a full scan of all IndexedDB keys (Phase 1) to calculate total size on every eviction check. Even with `openKeyCursor()`, iterating 1000+ entries is wasteful.
- **Fix**: Maintain a running total in `localStorage`. On write → increment. On clear → reset. `enforceCacheSizeLimit()` reads from `localStorage` instead of scanning.
- **Files**: `frontend/src/shared/audio/indexedDbCache.ts`

## FIX 2: safeJson.ts — Improve error handling
- **Issue**: Error messages don't distinguish JSON parse errors from schema validation errors. Console check is overly defensive.
- **Fix**: Differentiate error messages, clean up console guard.

## FIX 3: sessionRefreshService.ts — Fix refresh scheduling bug
- **Issue #1**: After successful refresh from expired state, no next timer is scheduled → monitoring stops permanently.
- **Issue #2**: `no-cookie` / `no-session` stops monitoring permanently even if session appears later.
- **Issue #3**: Missing try/catch around `validateSessionClient()` and `msUntilSessionExpiry()` can break monitor chain.
- **Fix**: After successful refresh, re-schedule next check. Add try/catch wrapper. Schedule periodic retry for no-session case.
