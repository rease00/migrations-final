# Phase 1B Execution Plan

## Task 1: Fix Billing Receipts Silent Failure
- **File**: `frontend/app/routes/helpers/billingWebhook.ts` line 264
- **Bug**: `storeBillingReceipt(env || {}, ...)` — passes empty object instead of real env
- **Fix**: Change to `storeBillingReceipt(env, ...)` — env is accessible from closure
- **Also**: razorpayWebhook.ts already passes `env` correctly — no change needed

## Task 2: Add DLQ Consumer
- **Create**: `frontend/src/server/workers/dlq-consumer.ts`
- **Purpose**: Dedicated consumer for `vf-tts-jobs-dlq` queue
- **Features**: Logs failed jobs, Sentry notification, Turso domain_jobs update
- **Register**: Add to wrangler.jsonc queues.consumers array

## Task 3: Fix Domain Jobs Persistence (CRITICAL)
- **File**: `frontend/src/server/jobs/domainJobStore.ts`
- **Problem**: D1 code always returns null → falls back to in-memory Map → data lost on cold start
- **Fix**: Replace D1 adapter functions with Turso (libsql) using getTursoClient()
- **Schema**: domain_jobs table has columns: id, uid, type, status, payload_json, error_message, created_at, completed_at, updated_at
- **Keep**: In-memory Map as write-through cache, load from Turso on cold start

## Task 4: Wire R2 Lifecycle Policies
- **Create**: `docs/R2_LIFECYCLE.md`
- **For**: 5 buckets: vf-audio-storage, vf-billing-receipts, vf-watermarks, vf-artifacts, vflow-payloads
- **Content**: Lifecycle rules + CLI commands to apply them
