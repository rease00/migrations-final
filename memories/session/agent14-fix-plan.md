# Agent 14 — Fix Plan

## FIX 1: admin/service.ts — No @ts-nocheck exists
- The file has `// NOTE:` comment on line 1, NOT `// @ts-nocheck`
- `AnyRecord` is already properly defined as `Record<string, unknown>` in `permissions.ts`
- **Status: Already fixed / No action needed**

## FIX 2: admin/types.ts — any types
- 30+ interfaces use `{ [key: string]: any }` as their body
- These are re-exported via `adminService.ts`
- **Action: Replace `{ [key: string]: any }` with `Record<string, unknown>`** for all interfaces
- This makes them type-safe while preserving their dictionary nature

## FIX 3: loginLockout.ts — Algorithm BUG
- `getLockDurationMs()` has a critical logic bug
- Thresholds are checked ascending (4, 5, 6) with `>=` comparison
- For 6 attempts: matches `>= 4` first → returns 1 min instead of 15 min
- For 5 attempts: matches `>= 4` first → returns 1 min instead of 5 min
- **Action: Reverse THRESHOLDS array to check highest threshold first**
