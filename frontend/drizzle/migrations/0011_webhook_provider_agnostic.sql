-- Migration 0011: Make billing_webhook_events provider-agnostic
--
-- The billing_webhook_events table currently only stores Razorpay webhook
-- events with the primary key (id) set to the Razorpay event ID. To support
-- potential future payment providers, we add:
--   - event_id (nullable TEXT): generic event identifier
--   - provider (TEXT, default 'razorpay'): which payment provider the event
--     came from
--
-- Existing Razorpay webhook rows will keep their `id` as the PK (which is
-- already the Razorpay event ID). New code paths should populate both `id`
-- and `event_id` for consistency.
--
-- Migration path for new webhook writes:
--   INSERT INTO billing_webhook_events (id, event_id, provider, type, payload_json, created_at)
--   VALUES (?, ?, ?, ?, ?, ?)
--   ON CONFLICT(id) DO NOTHING

--> statement-breakpoint
ALTER TABLE billing_webhook_events ADD COLUMN event_id TEXT;

--> statement-breakpoint
ALTER TABLE billing_webhook_events ADD COLUMN provider TEXT NOT NULL DEFAULT 'razorpay';

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_bwe_event_id" ON "billing_webhook_events" ("event_id");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_bwe_provider" ON "billing_webhook_events" ("provider");
