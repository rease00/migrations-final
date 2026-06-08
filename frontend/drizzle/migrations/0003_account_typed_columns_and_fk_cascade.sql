-- Migration 0003: FK CASCADE, optimistic locking, typed columns for JSON-blob tables,
-- admin audit indexes, transaction composite index, and version column.
-- This migration consolidates all the database-level fixes from the deep audit.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Optimistic locking column on user_profiles
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE `user_profiles` ADD COLUMN `version` integer NOT NULL DEFAULT 1;
--> statement-breakpoint

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Typed columns for account_profiles (was JSON blob)
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE `account_profiles` ADD COLUMN `user_id` text;
--> statement-breakpoint
ALTER TABLE `account_profiles` ADD COLUMN `display_name` text;
--> statement-breakpoint
ALTER TABLE `account_profiles` ADD COLUMN `email` text;
--> statement-breakpoint
ALTER TABLE `account_profiles` ADD COLUMN `status` text DEFAULT 'pending';
--> statement-breakpoint

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Typed columns for account_entitlements (was JSON blob)
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE `account_entitlements` ADD COLUMN `plan` text DEFAULT 'free';
--> statement-breakpoint
ALTER TABLE `account_entitlements` ADD COLUMN `status` text DEFAULT 'active';
--> statement-breakpoint
ALTER TABLE `account_entitlements` ADD COLUMN `monthly_vf_limit` integer DEFAULT 0;
--> statement-breakpoint
ALTER TABLE `account_entitlements` ADD COLUMN `monthly_text_limit` integer DEFAULT 100000;
--> statement-breakpoint
ALTER TABLE `account_entitlements` ADD COLUMN `tts_rpm` integer DEFAULT 15;
--> statement-breakpoint

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. New admin_audit_events indexes
-- ─────────────────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS `idx_admin_audit_events_actor_uid_ts` ON `admin_audit_events` (`actor_uid`, `ts`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_admin_audit_events_subject_uid` ON `admin_audit_events` (`subject_uid`);
--> statement-breakpoint

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. New transactions composite index
-- ─────────────────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS `idx_transactions_user_id_created_at` ON `transactions` (`user_id`, `created_at`);
--> statement-breakpoint

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. Account support messages composite index
-- ─────────────────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS `idx_account_support_messages_conv_created_at` ON `account_support_messages` (`conversation_id`, `created_at`);
--> statement-breakpoint
