-- Migration 0013: Recreate monthly_tokens table
--
-- The monthly_tokens table was incorrectly dropped in 0009_drop_orphaned_tables.sql
-- as an "orphaned" table, but it is still actively used by:
--
--   1. src/server/middleware/apiWrapper.ts (line 384-399)
--      SELECT used FROM monthly_tokens WHERE uid = ? AND month = ?
--      → Enforces monthly text character limits (429 when exceeded)
--
--   2. src/app/routes/api.v2.tts.ts (line 149-158)
--      INSERT INTO monthly_tokens ... ON CONFLICT(uid, month) DO UPDATE SET used = used + ?
--      → Records TTS text character usage per user per month
--
--   3. src/server/account/service.ts (line 1471)
--      exportTable('monthly_tokens', 'uid')
--      → Data export for account deletion/GDPR
--
-- Without this table, all three paths silently fail (SELECT returns empty → no
-- limit enforcement, INSERT fails → no usage tracking, export returns nothing).
-- This means text character limits are completely unenforced.

--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "monthly_tokens" (
  "uid" text NOT NULL,
  "month" text NOT NULL,
  "used" integer DEFAULT 0 NOT NULL,
  PRIMARY KEY("uid", "month")
);

--> statement-breakpoint
