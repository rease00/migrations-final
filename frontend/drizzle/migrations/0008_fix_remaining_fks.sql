-- Migration 0008: Add FK constraints to 3 tables
--
-- Changes:
--   1. Add FK REFERENCES to 3 tables that have FK declared in schema.ts
--      but never applied in any migration:
--      - account_generation_history.uid → users(uid) ON DELETE CASCADE
--      - account_notification_preferences.uid → users(uid) ON DELETE CASCADE
--      - billing_operations.uid → users(uid) ON DELETE CASCADE
--
-- SQLite does not support ALTER TABLE ADD CONSTRAINT for FK constraints,
-- so we use the table-recreation pattern (same approach as migration 0006).

PRAGMA foreign_keys = OFF;
--> statement-breakpoint

-- ═══════════════════════════════════════════════════════════════════════════════
-- PART 1: Recreate account_generation_history with FK + typed columns
-- ═══════════════════════════════════════════════════════════════════════════════
-- Original migration 0000 created this as a jsonTable (uid, payload_json,
-- created_at, updated_at) without FK on uid. Schema.ts has been refactored
-- to typed columns (generations, last_generation_at, total_generations)
-- with no payload_json. Old payload_json data is migrated to generations.

CREATE TABLE `account_generation_history_new` (
  `uid` text PRIMARY KEY NOT NULL REFERENCES `user_profiles`(`uid`) ON DELETE CASCADE,
  `generations` text DEFAULT '[]',
  `last_generation_at` integer,
  `total_generations` integer DEFAULT 0,
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint

INSERT INTO `account_generation_history_new` (
  `uid`, `generations`, `last_generation_at`, `total_generations`,
  `created_at`, `updated_at`
)
SELECT
  `uid`,
  COALESCE(`payload_json`, '[]') AS `generations`,
  NULL AS `last_generation_at`,
  0 AS `total_generations`,
  CASE WHEN typeof(`created_at`) = 'text' THEN CAST(strftime('%s', `created_at`) AS INTEGER) * 1000 ELSE CAST(COALESCE(`created_at`, '0') AS INTEGER) END,
  CASE WHEN typeof(`updated_at`) = 'text' THEN CAST(strftime('%s', `updated_at`) AS INTEGER) * 1000 ELSE CAST(`updated_at` AS INTEGER) END
FROM `account_generation_history`;
--> statement-breakpoint

DROP TABLE `account_generation_history`;
--> statement-breakpoint

ALTER TABLE `account_generation_history_new` RENAME TO `account_generation_history`;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_agh_uid" ON "account_generation_history" ("uid");
--> statement-breakpoint

-- ═══════════════════════════════════════════════════════════════════════════════
-- PART 2: Recreate account_notification_preferences with FK + typed columns
-- ═══════════════════════════════════════════════════════════════════════════════
-- Original migration 0000 created this as a jsonTable (uid, payload_json,
-- created_at, updated_at) without FK on uid. Schema.ts now has typed columns
-- with payload_json kept for backward compatibility.

CREATE TABLE `account_notification_preferences_new` (
  `uid` text PRIMARY KEY NOT NULL REFERENCES `user_profiles`(`uid`) ON DELETE CASCADE,
  `email_notifications` integer DEFAULT 1,
  `push_notifications` integer DEFAULT 1,
  `digest_frequency` text DEFAULT 'daily',
  `marketing_opt_in` integer DEFAULT 0,
  `payload_json` text NOT NULL DEFAULT '{}',
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint

INSERT INTO `account_notification_preferences_new` (
  `uid`, `email_notifications`, `push_notifications`, `digest_frequency`,
  `marketing_opt_in`, `payload_json`, `created_at`, `updated_at`
)
SELECT
  `uid`,
  1 AS `email_notifications`,
  1 AS `push_notifications`,
  'daily' AS `digest_frequency`,
  0 AS `marketing_opt_in`,
  `payload_json`,
  CASE WHEN typeof(`created_at`) = 'text' THEN CAST(strftime('%s', `created_at`) AS INTEGER) * 1000 ELSE CAST(COALESCE(`created_at`, '0') AS INTEGER) END,
  CASE WHEN typeof(`updated_at`) = 'text' THEN CAST(strftime('%s', `updated_at`) AS INTEGER) * 1000 ELSE CAST(`updated_at` AS INTEGER) END
FROM `account_notification_preferences`;
--> statement-breakpoint

DROP TABLE `account_notification_preferences`;
--> statement-breakpoint

ALTER TABLE `account_notification_preferences_new` RENAME TO `account_notification_preferences`;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_anp_uid" ON "account_notification_preferences" ("uid");
--> statement-breakpoint

-- ═══════════════════════════════════════════════════════════════════════════════
-- PART 3: Recreate billing_operations with FK + typed columns
-- ═══════════════════════════════════════════════════════════════════════════════
-- Original migration 0000 created this as a jsonTable (id, uid, payload_json,
-- created_at, updated_at) without FK on uid. Schema.ts now has typed columns
-- (type, status, amount, description) with payload_json kept for backward
-- compatibility. Old data gets default values for missing typed columns.

CREATE TABLE `billing_operations_new` (
  `id` text PRIMARY KEY NOT NULL,
  `uid` text REFERENCES `user_profiles`(`uid`) ON DELETE CASCADE,
  `type` text NOT NULL,
  `status` text NOT NULL DEFAULT 'pending',
  `amount` integer DEFAULT 0,
  `description` text,
  `payload_json` text NOT NULL DEFAULT '{}',
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint

INSERT INTO `billing_operations_new` (
  `id`, `uid`, `type`, `status`, `amount`, `description`,
  `payload_json`, `created_at`, `updated_at`
)
SELECT
  `id`,
  `uid`,
  COALESCE(`type`, 'unknown') AS `type`,
  COALESCE(`status`, 'pending') AS `status`,
  COALESCE(`amount`, 0) AS `amount`,
  NULL AS `description`,
  `payload_json`,
  CASE WHEN typeof(`created_at`) = 'text' THEN CAST(strftime('%s', `created_at`) AS INTEGER) * 1000 ELSE CAST(COALESCE(`created_at`, '0') AS INTEGER) END,
  CASE WHEN typeof(`updated_at`) = 'text' THEN CAST(strftime('%s', `updated_at`) AS INTEGER) * 1000 ELSE CAST(`updated_at` AS INTEGER) END
FROM `billing_operations`;
--> statement-breakpoint

DROP TABLE `billing_operations`;
--> statement-breakpoint

ALTER TABLE `billing_operations_new` RENAME TO `billing_operations`;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_bo_uid" ON "billing_operations" ("uid");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_bo_status" ON "billing_operations" ("status");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_bo_uid_created" ON "billing_operations" ("uid", "created_at");
--> statement-breakpoint

PRAGMA foreign_keys = ON;
--> statement-breakpoint
