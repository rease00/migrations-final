-- Migration 0012: Create billing_dunning_events table
--
-- The dunningService.ts currently writes to `billing_dunning_events` but the
-- table was never created in a migration. Writes are wrapped in try/catch and
-- silently fail when the table is missing — meaning dunning events are tracked
-- only in memory/logs, not persisted.
--
-- This migration creates the table and indexes so that dunning events are
-- properly recorded for audit, retry scheduling, and suspension decisions.
--
-- The table stores one row per dunning attempt. attempt_count tracks how many
-- times Razorpay has retried. After MAX_DUNNING_ATTEMPTS (3), the subscription
-- is suspended.
--
-- See: src/server/services/billing/dunningService.ts

--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "billing_dunning_events" (
  "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  "uid" text NOT NULL,
  "subscription_id" text NOT NULL,
  "attempt_count" integer NOT NULL DEFAULT 1,
  "payload_json" text NOT NULL DEFAULT '{}',
  "created_at" text NOT NULL
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_bde_uid" ON "billing_dunning_events" ("uid");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_bde_subscription_id" ON "billing_dunning_events" ("subscription_id");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_bde_uid_attempt" ON "billing_dunning_events" ("uid", "attempt_count");
