# Agent 16 — Fix Plan: Billing & Account Feature Bugs

## FIX 1: checkoutLock.ts — Race condition check
- **File**: `frontend/src/shared/billing/checkoutLock.ts`
- **Finding**: No race conditions found. File is synchronous, stateless, and correct.
- **Action**: No changes needed. ✅

## FIX 2: AccountShared.tsx — File duplication
- **Files**: 
  - `frontend/src/components/AccountShared.tsx` (older, orphaned)
  - `frontend/src/features/account/components/AccountShared.tsx` (newer, actively used)
- **Differences**: Feature-level has `cn()`, `React.memo()`, CSS variable. Root-level is older.
- **Action**: Delete root-level `src/components/AccountShared.tsx` — no imports reference it.

## FIX 3: vfConsumptionTracker.ts — Interval destroyed by dep changes
- **File**: `frontend/src/features/wallet/vfConsumptionTracker.ts`
- **Bug**: `useEffect` deps include `vfUsedThisSession` and `vfBalance` which change every TTS tick. Each change clears and recreates the interval, so the 60-second check never fires.
- **Fix**: Add refs for `vfUsedThisSession` and `vfBalance`. Use refs inside interval. Remove from deps (keep only `isPlaying`).

## FIX 4: useAccountData.ts — Support load & delete confirmation

### F4a: Support load doesn't retry (F3 in audit)
- **Bug**: `supportLoadAttemptedRef.current` is set to `true` even in catch block. No `force` flag accepted.
- **Fix**: Accept options with `force` flag. Only set attempted ref on success, not in catch.

### F4b: Delete confirmation phrase mismatch (F1 in audit)
- **Bug**: `AccountCommandCenter.tsx` hardcodes `"DELETE MY ACCOUNT"` (spaces) but handler checks `'DELETE_MY_ACCOUNT'` (underscores)
- **Fix**: Import `ACCOUNT_DELETE_CONFIRM_PHRASE` from `@services/accountService` and use the constant.
