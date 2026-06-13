-- Migration 0004: Add typed columns to voice_clone_jobs and voice_clone_artifacts
-- These tables were originally jsonTable (columns: id, uid, payload_json, created_at, updated_at)
-- and need additional typed columns to match schema.ts definitions.
--
-- Only genuinely missing columns are added here. Columns that already exist
-- from the jsonTable structure (id, uid, payload_json, created_at, updated_at)
-- are NOT re-added to avoid "duplicate column name" errors.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Typed columns for voice_clone_jobs (was JSON blob + uid only)
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE `voice_clone_jobs` ADD COLUMN `owner_uid` text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE `voice_clone_jobs` ADD COLUMN `status` text NOT NULL DEFAULT 'queued';
--> statement-breakpoint

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Typed columns for voice_clone_artifacts (was JSON blob + uid only)
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE `voice_clone_artifacts` ADD COLUMN `owner_uid` text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE `voice_clone_artifacts` ADD COLUMN `download_url` text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE `voice_clone_artifacts` ADD COLUMN `file_name` text;
--> statement-breakpoint
ALTER TABLE `voice_clone_artifacts` ADD COLUMN `content_type` text;
--> statement-breakpoint

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Missing indexes matching schema.ts for voice_clone tables
-- ─────────────────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS `idx_voice_clone_jobs_owner_uid` ON `voice_clone_jobs` (`owner_uid`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_voice_clone_jobs_status` ON `voice_clone_jobs` (`status`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_voice_clone_artifacts_owner_uid` ON `voice_clone_artifacts` (`owner_uid`);
--> statement-breakpoint

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Missing index on published_books_store(status)
--    CRITICAL: Without this index, library browse queries perform full table
--    scan on every request, causing high latency at scale.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS `idx_published_books_store_status` ON `published_books_store` (`status`);
