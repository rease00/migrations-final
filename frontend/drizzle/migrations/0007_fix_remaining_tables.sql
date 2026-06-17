-- Migration 0007: Create missing tables, add FK constraints, composite indexes
--
-- Changes:
--   1. CREATE TABLE IF NOT EXISTS for 3 tables created outside Drizzle:
--      voice_clone_consent, watermark_metadata, watermark_branding
--   2. Recreate account_support_conversations with FK on uid, typed columns,
--      and missing columns (subject, status, last_message_at)
--   3. Recreate admin_rbac_assignments with FK on uid and missing columns
--      (role, permissions, granted_by)
--   4. Recreate tts_generation_history with FK on user_id (column types
--      already fixed in 0005)
--   5. Add composite indexes for common query patterns
--
-- SQLite does not support ALTER TABLE ADD CONSTRAINT for FK constraints,
-- so we use the table-recreation pattern where needed.

PRAGMA foreign_keys = OFF;
--> statement-breakpoint

-- ═══════════════════════════════════════════════════════════════════════════════
-- PART 1: Create tables that were created manually outside Drizzle
-- ═══════════════════════════════════════════════════════════════════════════════

-- ── 1a. voice_clone_consent ─────────────────────────────────────────
-- BIPA/GDPR consent audit trail for voice biometric data collection.
-- Some instances may have been created manually; IF NOT EXISTS is safe.
CREATE TABLE IF NOT EXISTS `voice_clone_consent` (
  `id` text PRIMARY KEY NOT NULL,
  `uid` text NOT NULL REFERENCES `user_profiles`(`uid`) ON DELETE CASCADE,
  `consented_at` integer NOT NULL,
  `consent_text` text NOT NULL,
  `consent_version` text NOT NULL,
  `audio_sample_hash` text,
  `audio_content_type` text,
  `ip_address` text,
  `user_agent` text,
  `withdrawn_at` integer
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_vc_consent_uid"
  ON "voice_clone_consent" ("uid");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_vc_consent_uid_consented"
  ON "voice_clone_consent" ("uid", "consented_at");
--> statement-breakpoint

-- ── 1b. watermark_metadata ──────────────────────────────────────────
-- Watermark audit records for legally compliant TTS/VC audio output.
CREATE TABLE IF NOT EXISTS `watermark_metadata` (
  `id` text PRIMARY KEY NOT NULL,
  `user_id` text NOT NULL REFERENCES `user_profiles`(`uid`) ON DELETE CASCADE,
  `audio_key` text NOT NULL,
  `model` text NOT NULL,
  `generated_at` integer NOT NULL,
  `expires_at` integer NOT NULL,
  `content_fingerprint` text NOT NULL,
  `branding_overlay_key` text,
  `branding_mix_level` real NOT NULL DEFAULT 0.15,
  `license_id` text NOT NULL,
  `verification_status` text NOT NULL DEFAULT 'pending',
  `extra_json` text DEFAULT '{}'
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_watermark_user_id"
  ON "watermark_metadata" ("user_id");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_watermark_audio_key"
  ON "watermark_metadata" ("audio_key");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_watermark_expires"
  ON "watermark_metadata" ("expires_at");
--> statement-breakpoint

-- ── 1c. watermark_branding ──────────────────────────────────────────
-- Watermark branding audio overlay definitions (admin-managed, no FK).
CREATE TABLE IF NOT EXISTS `watermark_branding` (
  `id` text PRIMARY KEY NOT NULL,
  `name` text NOT NULL,
  `audio_key` text NOT NULL,
  `duration_seconds` real NOT NULL DEFAULT 1,
  `default_mix_level` real NOT NULL DEFAULT 0.15,
  `language` text DEFAULT 'en-US',
  `is_default` integer DEFAULT false,
  `created_at` integer NOT NULL,
  `jurisdictions` text DEFAULT '[]'
);
--> statement-breakpoint

-- ═══════════════════════════════════════════════════════════════════════════════
-- PART 2: Recreate account_support_conversations with FK + typed columns
-- ═══════════════════════════════════════════════════════════════════════════════
-- Original migration 0000 created this table without FK on uid and with
-- TEXT timestamps. We must recreate to add the FK constraint and convert
-- TEXT → INTEGER (epoch ms) timestamps, and add missing columns.
CREATE TABLE `account_support_conversations_new` (
  `conversation_id` text PRIMARY KEY NOT NULL,
  `uid` text NOT NULL REFERENCES `user_profiles`(`uid`) ON DELETE CASCADE,
  `subject` text,
  `status` text DEFAULT 'open',
  `last_message_at` integer,
  `payload_json` text NOT NULL DEFAULT '{}',
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint

INSERT INTO `account_support_conversations_new` (
  `conversation_id`, `uid`, `subject`, `status`, `last_message_at`,
  `payload_json`, `created_at`, `updated_at`
)
SELECT
  `conversation_id`,
  `uid`,
  NULL AS `subject`,
  'open' AS `status`,
  NULL AS `last_message_at`,
  COALESCE(`payload_json`, '{}'),
  CASE WHEN typeof(`created_at`) = 'text' THEN CAST(strftime('%s', `created_at`) AS INTEGER) * 1000 ELSE CAST(COALESCE(`created_at`, '0') AS INTEGER) END,
  CASE WHEN typeof(`updated_at`) = 'text' THEN CAST(strftime('%s', `updated_at`) AS INTEGER) * 1000 ELSE CAST(`updated_at` AS INTEGER) END
FROM `account_support_conversations`;
--> statement-breakpoint

DROP TABLE `account_support_conversations`;
--> statement-breakpoint

ALTER TABLE `account_support_conversations_new` RENAME TO `account_support_conversations`;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_asc_uid"
  ON "account_support_conversations" ("uid");
--> statement-breakpoint

-- ═══════════════════════════════════════════════════════════════════════════════
-- PART 3: Recreate admin_rbac_assignments with FK + missing columns
-- ═══════════════════════════════════════════════════════════════════════════════
-- Original migration 0000 created this table without FK on uid, without
-- role/permissions/granted_by columns, and with TEXT timestamps.
CREATE TABLE `admin_rbac_assignments_new` (
  `uid` text PRIMARY KEY NOT NULL REFERENCES `user_profiles`(`uid`) ON DELETE CASCADE,
  `role` text NOT NULL DEFAULT 'admin',
  `permissions` text NOT NULL DEFAULT '[]',
  `granted_by` text,
  `payload_json` text NOT NULL DEFAULT '{}',
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint

INSERT INTO `admin_rbac_assignments_new` (
  `uid`, `role`, `permissions`, `granted_by`,
  `payload_json`, `created_at`, `updated_at`
)
SELECT
  `uid`,
  COALESCE(NULLIF(`payload_json`, '{}'), 'admin') AS `role`,
  '[]' AS `permissions`,
  NULL AS `granted_by`,
  `payload_json`,
  CASE WHEN typeof(`created_at`) = 'text' THEN CAST(strftime('%s', `created_at`) AS INTEGER) * 1000 ELSE CAST(COALESCE(`created_at`, '0') AS INTEGER) END,
  CASE WHEN typeof(`updated_at`) = 'text' THEN CAST(strftime('%s', `updated_at`) AS INTEGER) * 1000 ELSE CAST(`updated_at` AS INTEGER) END
FROM `admin_rbac_assignments`;
--> statement-breakpoint

DROP TABLE `admin_rbac_assignments`;
--> statement-breakpoint

ALTER TABLE `admin_rbac_assignments_new` RENAME TO `admin_rbac_assignments`;
--> statement-breakpoint

-- ═══════════════════════════════════════════════════════════════════════════════
-- PART 4: Recreate tts_generation_history with FK on user_id
-- ═══════════════════════════════════════════════════════════════════════════════
-- Migration 0005 already recreated this table with integer timestamps and
-- all typed columns. We only need to add the FK constraint on user_id.
CREATE TABLE `tts_generation_history_new` (
  `id` text PRIMARY KEY,
  `user_id` text NOT NULL REFERENCES `user_profiles`(`uid`) ON DELETE CASCADE,
  `type` text NOT NULL DEFAULT 'tts',
  `input_text` text,
  `voice_id` text,
  `audio_key` text,
  `duration_seconds` real,
  `char_count` integer DEFAULT 0,
  `vf_cost` integer DEFAULT 0,
  `status` text DEFAULT 'completed',
  `content_fingerprint` text,
  `watermark_id` text,
  `error_message` text,
  `created_at` integer NOT NULL,
  `expires_at` integer,
  `is_expired` integer DEFAULT false,
  `r2_bucket` text DEFAULT 'AUDIO_BUCKET'
);
--> statement-breakpoint

INSERT INTO `tts_generation_history_new`
SELECT
  `id`, `user_id`, `type`, `input_text`, `voice_id`, `audio_key`,
  `duration_seconds`, `char_count`, `vf_cost`,
  `status`, `content_fingerprint`, `watermark_id`, `error_message`,
  `created_at`, `expires_at`, `is_expired`, `r2_bucket`
FROM `tts_generation_history`;
--> statement-breakpoint

DROP TABLE `tts_generation_history`;
--> statement-breakpoint

ALTER TABLE `tts_generation_history_new` RENAME TO `tts_generation_history`;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_tts_gen_history_user_id"
  ON "tts_generation_history" ("user_id");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_tts_gen_history_created_at"
  ON "tts_generation_history" ("created_at");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_tts_gen_history_expires"
  ON "tts_generation_history" ("expires_at");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_tts_gen_user_created"
  ON "tts_generation_history" ("user_id", "created_at");
--> statement-breakpoint

PRAGMA foreign_keys = ON;
--> statement-breakpoint
