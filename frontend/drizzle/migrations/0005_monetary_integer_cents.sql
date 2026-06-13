-- Migration 0005: Convert monetary REAL columns to INTEGER cents
-- Store amounts in smallest currency unit (paise/cents)
--
-- SQLite does not support ALTER COLUMN TYPE, so we use the standard
-- table-recreation pattern for each affected table:
--   1. Create new table with integer columns
--   2. Copy data with CAST (safe: existing values are already whole numbers)
--   3. Drop old table
--   4. Rename new table
--   5. Recreate indexes

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. wallets — 6 monetary columns: vn_balance, vff_balance, paid_vf_balance,
--    vc_free_balance, vc_paid_balance, monthly_free_remaining
-- ─────────────────────────────────────────────────────────────────────────────
PRAGMA foreign_keys = OFF;
--> statement-breakpoint

CREATE TABLE `wallets_new` (
  `uid` text PRIMARY KEY REFERENCES `user_profiles`(`uid`) ON DELETE CASCADE,
  `vn_balance` integer NOT NULL DEFAULT 0,
  `vff_balance` integer NOT NULL DEFAULT 0,
  `paid_vf_balance` integer NOT NULL DEFAULT 0,
  `vc_free_balance` integer NOT NULL DEFAULT 0,
  `vc_paid_balance` integer NOT NULL DEFAULT 0,
  `monthly_free_remaining` integer NOT NULL DEFAULT 0,
  `updated_at` integer NOT NULL,
  `created_at` integer NOT NULL
);
--> statement-breakpoint

INSERT INTO `wallets_new` (
  `uid`, `vn_balance`, `vff_balance`, `paid_vf_balance`,
  `vc_free_balance`, `vc_paid_balance`, `monthly_free_remaining`,
  `updated_at`, `created_at`
)
SELECT
  `uid`,
  CAST(`vn_balance` AS INTEGER),
  CAST(`vff_balance` AS INTEGER),
  CAST(`paid_vf_balance` AS INTEGER),
  CAST(`vc_free_balance` AS INTEGER),
  CAST(`vc_paid_balance` AS INTEGER),
  CAST(`monthly_free_remaining` AS INTEGER),
  `updated_at`, `created_at`
FROM `wallets`;
--> statement-breakpoint

DROP TABLE `wallets`;
--> statement-breakpoint

ALTER TABLE `wallets_new` RENAME TO `wallets`;
--> statement-breakpoint

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. billing_operations — 1 monetary column: amount
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE `billing_operations_new` (
  `id` text PRIMARY KEY,
  `uid` text,
  `type` text NOT NULL,
  `status` text NOT NULL DEFAULT 'pending',
  `amount` integer DEFAULT 0,
  `description` text,
  `payload_json` text NOT NULL DEFAULT '{}',
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint

INSERT INTO `billing_operations_new`
SELECT
  `id`, `uid`, `type`, `status`,
  CAST(`amount` AS INTEGER),
  `description`, `payload_json`, `created_at`, `updated_at`
FROM `billing_operations`;
--> statement-breakpoint

DROP TABLE `billing_operations`;
--> statement-breakpoint

ALTER TABLE `billing_operations_new` RENAME TO `billing_operations`;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS `idx_bo_uid` ON `billing_operations` (`uid`);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS `idx_bo_status` ON `billing_operations` (`status`);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS `idx_bo_uid_created` ON `billing_operations` (`uid`, `created_at`);
--> statement-breakpoint

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. billing_wallet_transactions — 1 monetary column: amount
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE `billing_wallet_transactions_new` (
  `transaction_id` text PRIMARY KEY,
  `uid` text NOT NULL REFERENCES `user_profiles`(`uid`),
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

INSERT INTO `billing_wallet_transactions_new`
SELECT
  `transaction_id`, `uid`, `type`,
  CAST(`amount` AS INTEGER),
  `currency`, `description`, `status`, `stripe_payment_intent_id`,
  `metadata`, `payload_json`, `created_at`, `updated_at`
FROM `billing_wallet_transactions`;
--> statement-breakpoint

DROP TABLE `billing_wallet_transactions`;
--> statement-breakpoint

ALTER TABLE `billing_wallet_transactions_new` RENAME TO `billing_wallet_transactions`;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS `idx_bwt_uid` ON `billing_wallet_transactions` (`uid`);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS `idx_bwt_status` ON `billing_wallet_transactions` (`status`);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS `idx_bwt_uid_created` ON `billing_wallet_transactions` (`uid`, `created_at`);
--> statement-breakpoint

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. generations — 1 monetary column: vf_used
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE `generations_new` (
  `id` text PRIMARY KEY,
  `user_id` text NOT NULL REFERENCES `user_profiles`(`uid`) ON DELETE CASCADE,
  `type` text NOT NULL,
  `input` text,
  `voice_id` text,
  `output_url` text,
  `status` text DEFAULT 'pending',
  `error` text,
  `char_count` integer DEFAULT 0,
  `vf_used` integer DEFAULT 0,
  `settings_json` text DEFAULT '{}',
  `created_at` integer NOT NULL,
  `completed_at` integer
);
--> statement-breakpoint

INSERT INTO `generations_new`
SELECT
  `id`, `user_id`, `type`, `input`, `voice_id`, `output_url`,
  `status`, `error`, `char_count`,
  CAST(`vf_used` AS INTEGER),
  `settings_json`, `created_at`, `completed_at`
FROM `generations`;
--> statement-breakpoint

DROP TABLE `generations`;
--> statement-breakpoint

ALTER TABLE `generations_new` RENAME TO `generations`;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS `idx_generations_user_id` ON `generations` (`user_id`);
--> statement-breakpoint

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. tts_generation_history — 1 monetary column: vf_cost
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE `tts_generation_history_new` (
  `id` text PRIMARY KEY,
  `user_id` text NOT NULL,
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
  `duration_seconds`, `char_count`,
  CAST(`vf_cost` AS INTEGER),
  `status`, `content_fingerprint`, `watermark_id`, `error_message`,
  `created_at`, `expires_at`, `is_expired`, `r2_bucket`
FROM `tts_generation_history`;
--> statement-breakpoint

DROP TABLE `tts_generation_history`;
--> statement-breakpoint

ALTER TABLE `tts_generation_history_new` RENAME TO `tts_generation_history`;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS `idx_tts_gen_history_user_id` ON `tts_generation_history` (`user_id`);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS `idx_tts_gen_history_created_at` ON `tts_generation_history` (`created_at`);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS `idx_tts_gen_history_expires` ON `tts_generation_history` (`expires_at`);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS `idx_tts_gen_user_created` ON `tts_generation_history` (`user_id`, `created_at`);
--> statement-breakpoint

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. transactions — 1 monetary column: amount
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE `transactions_new` (
  `id` text PRIMARY KEY,
  `user_id` text REFERENCES `user_profiles`(`uid`) ON DELETE SET NULL,
  `type` text NOT NULL,
  `amount` integer NOT NULL,
  `token_type` text NOT NULL,
  `status` text NOT NULL DEFAULT 'pending',
  `timestamp` text NOT NULL,
  `metadata` text,
  `created_at` integer NOT NULL
);
--> statement-breakpoint

INSERT INTO `transactions_new`
SELECT
  `id`, `user_id`, `type`,
  CAST(`amount` AS INTEGER),
  `token_type`, `status`, `timestamp`, `metadata`, `created_at`
FROM `transactions`;
--> statement-breakpoint

DROP TABLE `transactions`;
--> statement-breakpoint

ALTER TABLE `transactions_new` RENAME TO `transactions`;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS `idx_transactions_user_id` ON `transactions` (`user_id`);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS `idx_transactions_user_id_created_at` ON `transactions` (`user_id`, `created_at`);
--> statement-breakpoint

-- ─────────────────────────────────────────────────────────────────────────────
-- 7. billing_coupon_redemptions — 1 monetary column: credited_vf
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE `billing_coupon_redemptions_new` (
  `redemption_id` text PRIMARY KEY,
  `uid` text NOT NULL REFERENCES `user_profiles`(`uid`),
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

INSERT INTO `billing_coupon_redemptions_new`
SELECT
  `redemption_id`, `uid`, `coupon_code`,
  CAST(`credited_vf` AS INTEGER),
  `channel`, `status`, `metadata`, `payload_json`, `created_at`, `updated_at`
FROM `billing_coupon_redemptions`;
--> statement-breakpoint

DROP TABLE `billing_coupon_redemptions`;
--> statement-breakpoint

ALTER TABLE `billing_coupon_redemptions_new` RENAME TO `billing_coupon_redemptions`;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS `idx_bcr_uid` ON `billing_coupon_redemptions` (`uid`);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS `idx_bcr_status` ON `billing_coupon_redemptions` (`status`);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS `idx_bcr_coupon_code` ON `billing_coupon_redemptions` (`coupon_code`);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS `idx_bcr_uid_created` ON `billing_coupon_redemptions` (`uid`, `created_at`);
--> statement-breakpoint

PRAGMA foreign_keys = ON;
