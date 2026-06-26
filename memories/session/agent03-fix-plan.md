# Agent 03 Fix Plan

## FIX 1: Queue consumer calling .ack() on plain HTTP objects (CRITICAL)
- File: `frontend/functions/queue.ts`
- Problem: HTTP POST body parsed as JSON → plain objects → handleTtsQueue calls .ack()/.retry() → TypeError
- Fix: Wrap parsed messages with no-op ack/retry methods
- Since queue.ts controls the HTTP response (200 = ack, throw = retry), individual message ack/retry is redundant here

## FIX 2: Drizzle migration journal entries (HIGH)
- ALREADY RESOLVED: All 11 migrations (0000-0010) exist as SQL files AND are registered in meta/_journal.json
- Report this as no-action-needed

## FIX 3: domain_jobs table - logFailedJob column mismatch (CRITICAL)
- File: `frontend/src/server/workers/tts-consumer.ts`
- Problem: logFailedJob inserts into type/status/error_message columns that don't exist in the actual DB table
- Migration 0000 only created: id, uid, payload_json, created_at, updated_at
- Fix: Change INSERT to use only existing columns, storing type/status/errorMessage inside payload_json
- This matches the pattern already used by persistFailedJob in queue.ts
