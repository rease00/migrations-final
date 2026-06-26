# B10-Queue-Cron Execution Plan

## Issues Found

### 1. Split-brain queue consumers
- **`functions/queue.ts`**: Attempts to handle queue messages via HTTP POST. This is NOT how CF delivers queue messages to Pages Functions — they go to the Worker's `queue()` export.
- **`entry.worker.ts` `queue()` handler**: This is the REAL queue consumer. It calls `handleTtsQueue()` directly.
- **Impact**: `functions/queue.ts` is dead code (never receives queue messages). The actual consumer works fine.

### 2. Double retry stacking
- **CF level**: `max_retries: 5` in wrangler.jsonc → up to 6 deliveries
- **App level**: `retryCount < 2` check in tts-consumer.ts with `message.retry()` calls
- **Bug**: `retryCount` is read from the job payload but NEVER incremented, so every delivery sees `retryCount=0` and always calls `message.retry()`. This creates a loop within CF's max_retries budget (6 deliveries × always retrying = exhausting all 5 retries then DLQ).
- **Fix**: Set CF `max_retries: 0`, use KV-based retry tracking.

### 3. Webhook sig verification
- NOT a bug in the queue consumer. Signature verification happens at HTTP level in `billingWebhook.ts` using `verifyRazorpaySignature()` from `billingHelpers.ts`. The queue consumer only re-processes events that already passed verification.

### 4. Cron lacks idempotency
- `runDailyMaintenance()` in `daily.ts` has no idempotency guard.
- If cron triggers twice in a day, payment dunning could re-process payments.
- **Fix**: Add KV-based idempotency check (`cron:daily:<YYYY-MM-DD>` key).

### 5. DLQ consumer — verified working
- Separate Worker at `workers/dlq-consumer/` with `max_retries: 0`
- Uses `handleDlqBatch()` from `src/server/workers/dlq-consumer.ts`
- Properly logs, persists to DB, writes KV metrics
- ✅ Working correctly

## Fixes to Apply

### Fix 1: Consolidate queue consumers
- Remove the `queue()` handler in `entry.worker.ts` (the Functions-based handler via wrangler consumers handles it)
- Wait... actually re-reading the architecture: In CF Pages, queue consumers are delivered to the Worker's `queue()` handler, NOT to Pages Functions. The `functions/queue.ts` is the wrong approach.
- Actually, let me reconsider. In Cloudflare Pages with `pages_build_output_dir`:
  - The Worker entry point (`entry.worker.ts`) handles BOTH fetch and queue events
  - `functions/*.ts` files are merged into the Worker's fetch handler
  - For queue consumption, only the Worker's `queue()` export is used
- So `functions/queue.ts` is dead code for queue consumption - it's an HTTP endpoint that masquerades as a queue handler.
- **Fix**: Remove `functions/queue.ts` since it's misleading dead code. The real consumer is in `entry.worker.ts`.

### Fix 2: Fix retry stacking
1. Change `max_retries: 5` → `max_retries: 0` in `wrangler.jsonc`
2. Replace broken payload `retryCount` with KV-based retry tracking in `tts-consumer.ts`
3. After 2 app-level retries, ack the message (permanent failure)

### Fix 3: Add cron idempotency
1. In `daily.ts` `runDailyMaintenance()`, add KV check for `cron:daily:<YYYY-MM-DD>`
2. If key exists, skip execution
3. If key doesn't exist, run and set key with 86400s TTL

## Files to Modify
1. `frontend/wrangler.jsonc` — change max_retries
2. `frontend/src/server/workers/tts-consumer.ts` — KV retry tracking
3. `frontend/src/server/cron/daily.ts` — idempotency guard
4. Remove `frontend/functions/queue.ts` — dead code consolidation
