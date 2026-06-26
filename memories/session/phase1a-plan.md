# Phase 1A Execution Plan

## Task 1: Sentry DSN (Production) ✅
- [x] Read entry.client.tsx — already has `enabled: !!import.meta.env.VITE_SENTRY_DSN` ✓
- [x] Read entry.server.tsx — already has lazy init with `enabled: !!process.env.VITE_SENTRY_DSN` ✓
- [x] Created `.env.production` with VITE_SENTRY_DSN placeholder
- [x] Added VITE_SENTRY_DSN to wrangler.jsonc vars (commented out for security)
- [x] Typecheck — no new errors

## Task 2: Uptime Monitoring Config ✅
- [x] Health endpoint already exists at `/api/v2/ops/health` and `/api/health` ✓
- [x] Created `docs/UPTIME_MONITORING.md` with BetterStack/UptimeRobot setup guide
- [x] Typecheck — no new errors

## Task 3: Fix R2 Cron Cleanup ✅
- [x] wrangler.jsonc HAS cron trigger: `"crons": ["0 6 * * *"]` ✓ (was already configured)
- [x] entry.worker.ts has `scheduled()` handler calling `runDailyMaintenance()` ✓
- [x] daily.ts has `taskR2Cleanup` calling `cleanupExpiredObjects` ✓
- [x] Created `functions/_scheduled.ts` — dedicated Pages Function cron handler
- [x] Updated stale comment in entry.worker.ts ("NOT YET CONFIGURED" → accurate description)
- [x] Typecheck — no new errors

## Task 4: Database Backup Script ✅
- [x] turso-backup.mjs exists at `scripts/turso-backup.mjs` — fully functional
- [x] Created `.github/workflows/backup.yml` — daily cron + manual trigger
- [x] Typecheck — no new errors

## Final Verification
- [x] npm run typecheck — only pre-existing errors (no new errors from our changes)
- [x] npm run build — fails with pre-existing `summarizeRazorpayPayment` duplicate export error in `billingHelpers.ts` (not caused by our changes)
