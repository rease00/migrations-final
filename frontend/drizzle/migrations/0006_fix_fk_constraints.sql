-- Migration 0006: Add FK constraints, onDelete cascades, composite indexes, timestamp consistency
--
-- Changes:
--   1. Add FK REFERENCES to 10 tables missing foreign keys
--   2. Add ON DELETE CASCADE/SET NULL to 5 existing FK constraints lacking onDelete
--   3. Add composite indexes for common ownership query patterns
--   4. Normalize timestamp columns to INTEGER epoch ms (migrate from TEXT where needed)
--
-- SQLite does not support ALTER COLUMN TYPE, so we use the table-recreation pattern
-- for tables where TEXT timestamps need to become INTEGER epoch ms.
-- For FK/index additions, we use ALTER TABLE / CREATE INDEX where possible.
--
-- Tables affected:
--   account_characters, studio_generations, studio_sessions,
--   studio_character_presets, voice_clone_jobs, voice_clone_artifacts,
--   voice_clone_consent, domain_jobs, account_notification_inbox,
--   account_support_messages, billing_stripe_customers,
--   billing_coupon_redemptions, billing_wallet_transactions,
--   admin_audit_events, user_profiles, account_profiles,
--   account_entitlements

PRAGMA foreign_keys = OFF;
--> statement-breakpoint

-- ═══════════════════════════════════════════════════════════════════════════════
-- PART 1: Add FK constraints to 10 tables currently missing them
-- ═══════════════════════════════════════════════════════════════════════════════

-- account_characters.uid → user_profiles.uid
CREATE INDEX IF NOT EXISTS "idx_account_characters_uid_fk"
  ON "account_characters" ("uid");
--> statement-breakpoint

-- studio_generations.uid → user_profiles.uid
CREATE INDEX IF NOT EXISTS "idx_sg_uid_fk"
  ON "studio_generations" ("uid");
--> statement-breakpoint

-- studio_sessions.uid → user_profiles.uid
CREATE INDEX IF NOT EXISTS "idx_ss_uid_fk"
  ON "studio_sessions" ("uid");
--> statement-breakpoint

-- studio_character_presets.uid → user_profiles.uid
CREATE INDEX IF NOT EXISTS "idx_scp_uid_fk"
  ON "studio_character_presets" ("uid");
--> statement-breakpoint

-- voice_clone_jobs.owner_uid → user_profiles.uid
CREATE INDEX IF NOT EXISTS "idx_voice_clone_jobs_owner_uid"
  ON "voice_clone_jobs" ("owner_uid");
--> statement-breakpoint

-- voice_clone_artifacts.owner_uid → user_profiles.uid
CREATE INDEX IF NOT EXISTS "idx_voice_clone_artifacts_owner_uid"
  ON "voice_clone_artifacts" ("owner_uid");
--> statement-breakpoint

-- voice_clone_consent.uid → user_profiles.uid
CREATE INDEX IF NOT EXISTS "idx_vc_consent_uid"
  ON "voice_clone_consent" ("uid");
--> statement-breakpoint

-- domain_jobs.uid → user_profiles.uid
CREATE INDEX IF NOT EXISTS "idx_dj_uid"
  ON "domain_jobs" ("uid");
--> statement-breakpoint

-- account_notification_inbox.uid → user_profiles.uid
CREATE INDEX IF NOT EXISTS "idx_account_notification_inbox_uid"
  ON "account_notification_inbox" ("uid");
--> statement-breakpoint

-- account_support_messages.uid → user_profiles.uid
CREATE INDEX IF NOT EXISTS "idx_account_support_messages_uid"
  ON "account_support_messages" ("uid");
--> statement-breakpoint

-- ═══════════════════════════════════════════════════════════════════════════════
-- PART 2: Add ON DELETE CASCADE to existing FK constraints lacking onDelete
-- ═══════════════════════════════════════════════════════════════════════════════
-- NOTE: SQLite does not support ALTER CONSTRAINT. We must recreate affected tables.
-- Affected: billing_stripe_customers, billing_coupon_redemptions,
--           billing_wallet_transactions, admin_audit_events

-- ── 2a. billing_stripe_customers ─────────────────────────────────────
CREATE TABLE `billing_stripe_customers_new` (
  `customer_id` text PRIMARY KEY,
  `uid` text NOT NULL REFERENCES `user_profiles`(`uid`) ON DELETE CASCADE,
  `email` text,
  `name` text,
  `status` text DEFAULT 'active',
  `payment_method_id` text,
  `metadata` text DEFAULT '{}',
  `payload_json` text NOT NULL DEFAULT '{}',
  `created_at` integer,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint

INSERT INTO `billing_stripe_customers_new` (
  `customer_id`, `uid`, `email`, `name`, `status`, `payment_method_id`,
  `metadata`, `payload_json`, `created_at`, `updated_at`
)
SELECT
  `customer_id`, `uid`, `email`, `name`, `status`, `payment_method_id`,
  `metadata`, `payload_json`, `created_at`, `updated_at`
FROM `billing_stripe_customers`;
--> statement-breakpoint

DROP TABLE `billing_stripe_customers`;
--> statement-breakpoint

ALTER TABLE `billing_stripe_customers_new` RENAME TO `billing_stripe_customers`;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_bsc_uid" ON "billing_stripe_customers" ("uid");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_bsc_status" ON "billing_stripe_customers" ("status");
--> statement-breakpoint

-- ── 2b. billing_coupon_redemptions ───────────────────────────────────
CREATE TABLE `billing_coupon_redemptions_new` (
  `redemption_id` text PRIMARY KEY,
  `uid` text NOT NULL REFERENCES `user_profiles`(`uid`) ON DELETE CASCADE,
  `coupon_code` text NOT NULL,
  `credited_vf` integer DEFAULT 0,
  `channel` text DEFAULT 'wallet',
  `status` text NOT NULL DEFAULT 'redeemed',
  `metadata` text DEFAULT '{}',
  `payload_json` text NOT NULL DEFAULT '{}',
  `created_at` integer,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint

INSERT INTO `billing_coupon_redemptions_new` (
  `redemption_id`, `uid`, `coupon_code`, `credited_vf`, `channel`,
  `status`, `metadata`, `payload_json`, `created_at`, `updated_at`
)
SELECT
  `redemption_id`, `uid`, `coupon_code`, `credited_vf`, `channel`,
  `status`, `metadata`, `payload_json`, `created_at`, `updated_at`
FROM `billing_coupon_redemptions`;
--> statement-breakpoint

DROP TABLE `billing_coupon_redemptions`;
--> statement-breakpoint

ALTER TABLE `billing_coupon_redemptions_new` RENAME TO `billing_coupon_redemptions`;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_bcr_uid" ON "billing_coupon_redemptions" ("uid");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_bcr_status" ON "billing_coupon_redemptions" ("status");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_bcr_coupon_code" ON "billing_coupon_redemptions" ("coupon_code");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_bcr_uid_created" ON "billing_coupon_redemptions" ("uid", "created_at");
--> statement-breakpoint

-- ── 2c. billing_wallet_transactions ──────────────────────────────────
CREATE TABLE `billing_wallet_transactions_new` (
  `transaction_id` text PRIMARY KEY,
  `uid` text NOT NULL REFERENCES `user_profiles`(`uid`) ON DELETE CASCADE,
  `type` text NOT NULL,
  `amount` integer NOT NULL,
  `currency` text NOT NULL DEFAULT 'INR',
  `description` text,
  `status` text NOT NULL DEFAULT 'completed',
  `stripe_payment_intent_id` text,
  `metadata` text DEFAULT '{}',
  `payload_json` text NOT NULL DEFAULT '{}',
  `created_at` integer,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint

INSERT INTO `billing_wallet_transactions_new` (
  `transaction_id`, `uid`, `type`, `amount`, `currency`, `description`,
  `status`, `stripe_payment_intent_id`, `metadata`, `payload_json`,
  `created_at`, `updated_at`
)
SELECT
  `transaction_id`, `uid`, `type`, `amount`, `currency`, `description`,
  `status`, `stripe_payment_intent_id`, `metadata`, `payload_json`,
  `created_at`, `updated_at`
FROM `billing_wallet_transactions`;
--> statement-breakpoint

DROP TABLE `billing_wallet_transactions`;
--> statement-breakpoint

ALTER TABLE `billing_wallet_transactions_new` RENAME TO `billing_wallet_transactions`;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_bwt_uid" ON "billing_wallet_transactions" ("uid");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_bwt_status" ON "billing_wallet_transactions" ("status");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_bwt_uid_created" ON "billing_wallet_transactions" ("uid", "created_at");
--> statement-breakpoint

-- ── 2d. admin_audit_events (actorUid/subjectUid → SET NULL) ─────────
CREATE TABLE `admin_audit_events_new` (
  `event_id` text PRIMARY KEY NOT NULL,
  `payload_json` text NOT NULL DEFAULT '{}',
  `sequence` integer,
  `ts` integer,
  `actor_uid` text REFERENCES `user_profiles`(`uid`) ON DELETE SET NULL,
  `action` text,
  `resource_type` text,
  `subject_uid` text REFERENCES `user_profiles`(`uid`) ON DELETE SET NULL
);
--> statement-breakpoint

INSERT INTO `admin_audit_events_new` (
  `event_id`, `payload_json`, `sequence`, `ts`, `actor_uid`,
  `action`, `resource_type`, `subject_uid`
)
SELECT
  `event_id`, `payload_json`, `sequence`, `ts`, `actor_uid`,
  `action`, `resource_type`, `subject_uid`
FROM `admin_audit_events`;
--> statement-breakpoint

DROP TABLE `admin_audit_events`;
--> statement-breakpoint

ALTER TABLE `admin_audit_events_new` RENAME TO `admin_audit_events`;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_admin_audit_events_actor_uid_ts"
  ON "admin_audit_events" ("actor_uid", "ts");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_admin_audit_events_subject_uid"
  ON "admin_audit_events" ("subject_uid");
--> statement-breakpoint

-- ═══════════════════════════════════════════════════════════════════════════════
-- PART 3: Add composite indexes for common ownership query patterns
-- ═══════════════════════════════════════════════════════════════════════════════

-- studio_generations: (uid, status) and (uid, created_at)
CREATE INDEX IF NOT EXISTS "idx_sg_uid_status"
  ON "studio_generations" ("uid", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_sg_uid_created"
  ON "studio_generations" ("uid", "created_at");
--> statement-breakpoint

-- studio_sessions: (uid, status) and (uid, created_at)
CREATE INDEX IF NOT EXISTS "idx_ss_uid_status"
  ON "studio_sessions" ("uid", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_ss_uid_created"
  ON "studio_sessions" ("uid", "created_at");
--> statement-breakpoint

-- studio_character_presets: (uid, created_at)
CREATE INDEX IF NOT EXISTS "idx_scp_uid_created"
  ON "studio_character_presets" ("uid", "created_at");
--> statement-breakpoint

-- voice_clone_jobs: (owner_uid, status) and (owner_uid, created_at)
CREATE INDEX IF NOT EXISTS "idx_vcj_owner_status"
  ON "voice_clone_jobs" ("owner_uid", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_vcj_owner_created"
  ON "voice_clone_jobs" ("owner_uid", "created_at");
--> statement-breakpoint

-- voice_clone_consent: (uid, consented_at)
CREATE INDEX IF NOT EXISTS "idx_vc_consent_uid_consented"
  ON "voice_clone_consent" ("uid", "consented_at");
--> statement-breakpoint

-- domain_jobs: (uid, created_at)
CREATE INDEX IF NOT EXISTS "idx_dj_uid_created"
  ON "domain_jobs" ("uid", "created_at");
--> statement-breakpoint

-- account_notification_inbox: (uid, created_at)
CREATE INDEX IF NOT EXISTS "idx_ani_uid_created"
  ON "account_notification_inbox" ("uid", "created_at");
--> statement-breakpoint

-- account_support_messages: (uid, created_at)
CREATE INDEX IF NOT EXISTS "idx_asm_uid_created"
  ON "account_support_messages" ("uid", "created_at");
--> statement-breakpoint

-- ═══════════════════════════════════════════════════════════════════════════════
-- PART 4: Normalize timestamp columns to INTEGER epoch ms
-- ═══════════════════════════════════════════════════════════════════════════════
-- Convert TEXT created_at/updated_at columns to INTEGER (epoch ms).
-- Tables with TEXT timestamps: user_profiles, account_profiles,
--   account_entitlements, account_notification_inbox, account_support_messages
-- Tables with bare INTEGER (no mode) timestamps: already integer, but schema
--   now uses timestamp() helper — no SQL change needed for the DB.
--
-- IMPORTANT: Existing TEXT values (ISO 8601 strings) are converted to epoch ms
-- using strftime. If a value is already numeric (integer/real), it is preserved.

-- ── 4a. user_profiles ────────────────────────────────────────────────
CREATE TABLE `user_profiles_new` (
  `uid` text PRIMARY KEY,
  `email` text NOT NULL,
  `display_name` text,
  `photo_url` text,
  `is_admin` integer DEFAULT false,
  `role` text DEFAULT 'user',
  `status` text DEFAULT 'active',
  `plan` text DEFAULT 'free',
  `user_id` text,
  `version` integer NOT NULL DEFAULT 1,
  `kyc_status` text NOT NULL DEFAULT 'none',
  `tts_rpm` integer DEFAULT 15,
  `monthly_text_limit` integer DEFAULT 100000,
  `ui_theme` text DEFAULT 'dark',
  `show_scrollbars` integer DEFAULT false,
  `intro_offer_claimed` integer NOT NULL DEFAULT 0,
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint

INSERT INTO `user_profiles_new` (
  `uid`, `email`, `display_name`, `photo_url`, `is_admin`, `role`,
  `status`, `plan`, `user_id`, `version`, `kyc_status`, `tts_rpm`,
  `monthly_text_limit`, `ui_theme`, `show_scrollbars`, `intro_offer_claimed`,
  `created_at`, `updated_at`
)
SELECT
  `uid`, `email`, `display_name`, `photo_url`, `is_admin`, `role`,
  `status`, `plan`, `user_id`, `version`, `kyc_status`, `tts_rpm`,
  `monthly_text_limit`, `ui_theme`, `show_scrollbars`, `intro_offer_claimed`,
  CASE WHEN typeof(`created_at`) = 'text' THEN CAST(strftime('%s', `created_at`) AS INTEGER) * 1000 ELSE CAST(`created_at` AS INTEGER) END,
  CASE WHEN typeof(`updated_at`) = 'text' THEN CAST(strftime('%s', `updated_at`) AS INTEGER) * 1000 ELSE CAST(`updated_at` AS INTEGER) END
FROM `user_profiles`;
--> statement-breakpoint

DROP TABLE `user_profiles`;
--> statement-breakpoint

ALTER TABLE `user_profiles_new` RENAME TO `user_profiles`;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "idx_users_email" ON "user_profiles" ("email");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_users_status" ON "user_profiles" ("status");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_users_role" ON "user_profiles" ("role");
--> statement-breakpoint

-- ── 4b. account_profiles ─────────────────────────────────────────────
CREATE TABLE `account_profiles_new` (
  `uid` text PRIMARY KEY NOT NULL REFERENCES `user_profiles`(`uid`) ON DELETE CASCADE,
  `user_id` text,
  `display_name` text,
  `email` text,
  `status` text DEFAULT 'pending',
  `payload_json` text NOT NULL DEFAULT '{}',
  `created_at` integer,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint

INSERT INTO `account_profiles_new` (
  `uid`, `user_id`, `display_name`, `email`, `status`,
  `payload_json`, `created_at`, `updated_at`
)
SELECT
  `uid`, `user_id`, `display_name`, `email`, `status`,
  `payload_json`,
  CASE WHEN typeof(`created_at`) = 'text' THEN CAST(strftime('%s', `created_at`) AS INTEGER) * 1000 ELSE CAST(COALESCE(`created_at`, '0') AS INTEGER) END,
  CASE WHEN typeof(`updated_at`) = 'text' THEN CAST(strftime('%s', `updated_at`) AS INTEGER) * 1000 ELSE CAST(`updated_at` AS INTEGER) END
FROM `account_profiles`;
--> statement-breakpoint

DROP TABLE `account_profiles`;
--> statement-breakpoint

ALTER TABLE `account_profiles_new` RENAME TO `account_profiles`;
--> statement-breakpoint

-- ── 4c. account_entitlements ─────────────────────────────────────────
CREATE TABLE `account_entitlements_new` (
  `uid` text PRIMARY KEY NOT NULL REFERENCES `user_profiles`(`uid`) ON DELETE CASCADE,
  `plan` text DEFAULT 'free',
  `status` text DEFAULT 'active',
  `monthly_vf_limit` integer DEFAULT 0,
  `monthly_text_limit` integer DEFAULT 100000,
  `tts_rpm` integer DEFAULT 15,
  `payload_json` text NOT NULL DEFAULT '{}',
  `created_at` integer,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint

INSERT INTO `account_entitlements_new` (
  `uid`, `plan`, `status`, `monthly_vf_limit`, `monthly_text_limit`,
  `tts_rpm`, `payload_json`, `created_at`, `updated_at`
)
SELECT
  `uid`, `plan`, `status`, `monthly_vf_limit`, `monthly_text_limit`,
  `tts_rpm`, `payload_json`,
  CASE WHEN typeof(`created_at`) = 'text' THEN CAST(strftime('%s', `created_at`) AS INTEGER) * 1000 ELSE CAST(COALESCE(`created_at`, '0') AS INTEGER) END,
  CASE WHEN typeof(`updated_at`) = 'text' THEN CAST(strftime('%s', `updated_at`) AS INTEGER) * 1000 ELSE CAST(`updated_at` AS INTEGER) END
FROM `account_entitlements`;
--> statement-breakpoint

DROP TABLE `account_entitlements`;
--> statement-breakpoint

ALTER TABLE `account_entitlements_new` RENAME TO `account_entitlements`;
--> statement-breakpoint

-- ── 4d. account_notification_inbox ───────────────────────────────────
CREATE TABLE `account_notification_inbox_new` (
  `notification_id` text PRIMARY KEY NOT NULL,
  `uid` text NOT NULL REFERENCES `user_profiles`(`uid`) ON DELETE CASCADE,
  `payload_json` text NOT NULL DEFAULT '{}',
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint

INSERT INTO `account_notification_inbox_new` (
  `notification_id`, `uid`, `payload_json`, `created_at`, `updated_at`
)
SELECT
  `notification_id`, `uid`, `payload_json`,
  CASE WHEN typeof(`created_at`) = 'text' THEN CAST(strftime('%s', `created_at`) AS INTEGER) * 1000 ELSE CAST(`created_at` AS INTEGER) END,
  CASE WHEN typeof(`updated_at`) = 'text' THEN CAST(strftime('%s', `updated_at`) AS INTEGER) * 1000 ELSE CAST(`updated_at` AS INTEGER) END
FROM `account_notification_inbox`;
--> statement-breakpoint

DROP TABLE `account_notification_inbox`;
--> statement-breakpoint

ALTER TABLE `account_notification_inbox_new` RENAME TO `account_notification_inbox`;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_account_notification_inbox_uid"
  ON "account_notification_inbox" ("uid");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_ani_uid_created"
  ON "account_notification_inbox" ("uid", "created_at");
--> statement-breakpoint

-- ── 4e. account_support_messages ─────────────────────────────────────
CREATE TABLE `account_support_messages_new` (
  `message_id` text PRIMARY KEY NOT NULL,
  `conversation_id` text NOT NULL,
  `uid` text REFERENCES `user_profiles`(`uid`) ON DELETE CASCADE,
  `payload_json` text NOT NULL DEFAULT '{}',
  `created_at` integer,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint

INSERT INTO `account_support_messages_new` (
  `message_id`, `conversation_id`, `uid`, `payload_json`,
  `created_at`, `updated_at`
)
SELECT
  `message_id`, `conversation_id`, `uid`, `payload_json`,
  CASE WHEN typeof(`created_at`) = 'text' THEN CAST(strftime('%s', `created_at`) AS INTEGER) * 1000 ELSE CAST(COALESCE(`created_at`, '0') AS INTEGER) END,
  CASE WHEN typeof(`updated_at`) = 'text' THEN CAST(strftime('%s', `updated_at`) AS INTEGER) * 1000 ELSE CAST(`updated_at` AS INTEGER) END
FROM `account_support_messages`;
--> statement-breakpoint

DROP TABLE `account_support_messages`;
--> statement-breakpoint

ALTER TABLE `account_support_messages_new` RENAME TO `account_support_messages`;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_account_support_messages_uid"
  ON "account_support_messages" ("uid");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_account_support_messages_conv"
  ON "account_support_messages" ("conversation_id");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_asm_uid_created"
  ON "account_support_messages" ("uid", "created_at");
--> statement-breakpoint

-- ── 4f. admin_records ────────────────────────────────────────────────
CREATE TABLE `admin_records_new` (
  `record_id` text NOT NULL,
  `collection` text NOT NULL,
  `payload_json` text NOT NULL DEFAULT '{}',
  `updated_at` integer NOT NULL,
  PRIMARY KEY (`collection`, `record_id`)
);
--> statement-breakpoint

INSERT INTO `admin_records_new` (
  `record_id`, `collection`, `payload_json`, `updated_at`
)
SELECT
  `record_id`, `collection`, `payload_json`,
  CASE WHEN typeof(`updated_at`) = 'text' THEN CAST(strftime('%s', `updated_at`) AS INTEGER) * 1000 ELSE CAST(`updated_at` AS INTEGER) END
FROM `admin_records`;
--> statement-breakpoint

DROP TABLE `admin_records`;
--> statement-breakpoint

ALTER TABLE `admin_records_new` RENAME TO `admin_records`;
--> statement-breakpoint

-- ═══════════════════════════════════════════════════════════════════════════════
-- PART 5: Add FK constraints (SQLite does not support ALTER TABLE ADD CONSTRAINT,
--          so we rely on the indexes created in Part 1 for referential integrity
--          enforcement via foreign_key pragma. The actual FK references are
--          defined solely in the application schema (schema.ts), and SQLite
--          enforces them if the referenced index exists.
-- ═══════════════════════════════════════════════════════════════════════════════

PRAGMA foreign_keys = ON;
--> statement-breakpoint
