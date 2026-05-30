CREATE TABLE `books` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`cover_url` text,
	`genre` text,
	`language` text DEFAULT 'en',
	`status` text DEFAULT 'draft',
	`chapter_count` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user_profiles`(`uid`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_books_user_id` ON `books` (`user_id`);--> statement-breakpoint
CREATE TABLE `generations` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`type` text NOT NULL,
	`input` text,
	`voice_id` text,
	`output_url` text,
	`status` text DEFAULT 'pending',
	`error` text,
	`char_count` integer DEFAULT 0,
	`vf_used` real DEFAULT 0,
	`settings_json` text DEFAULT '{}',
	`created_at` integer NOT NULL,
	`completed_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `user_profiles`(`uid`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_generations_user_id` ON `generations` (`user_id`);--> statement-breakpoint
CREATE TABLE `kv_store` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`expires_at` integer,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_kv_store_expires` ON `kv_store` (`expires_at`);--> statement-breakpoint
CREATE TABLE `studio_queue` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`order` integer NOT NULL,
	`label` text,
	`status` text DEFAULT 'queued',
	`source_text` text NOT NULL,
	`char_count` integer NOT NULL,
	`audio_url` text,
	`settings_json` text DEFAULT '{}',
	`created_at` integer NOT NULL,
	`completed_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `user_profiles`(`uid`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_studio_queue_user_id` ON `studio_queue` (`user_id`);--> statement-breakpoint
CREATE TABLE `voices` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`gender` text,
	`accent` text,
	`audio_sample_url` text,
	`is_cloned` integer DEFAULT false,
	`engine` text DEFAULT 'VECTOR',
	`provider` text DEFAULT 'vflow',
	`metadata_json` text DEFAULT '{}',
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user_profiles`(`uid`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_voices_user_id` ON `voices` (`user_id`);--> statement-breakpoint
DROP INDEX "idx_account_characters_uid";--> statement-breakpoint
DROP INDEX "idx_account_notification_inbox_uid";--> statement-breakpoint
DROP INDEX "idx_account_support_conversations_uid";--> statement-breakpoint
DROP INDEX "idx_account_support_messages_uid";--> statement-breakpoint
DROP INDEX "idx_account_support_messages_conv";--> statement-breakpoint
DROP INDEX "idx_audio_novel_jobs_uid";--> statement-breakpoint
DROP INDEX "idx_billing_coupon_redemptions_uid";--> statement-breakpoint
DROP INDEX "idx_billing_operations_uid";--> statement-breakpoint
DROP INDEX "idx_billing_stripe_customers_uid";--> statement-breakpoint
DROP INDEX "idx_billing_wallet_transactions_uid";--> statement-breakpoint
DROP INDEX "idx_books_user_id";--> statement-breakpoint
DROP INDEX "idx_chapters_book_id";--> statement-breakpoint
DROP INDEX "idx_domain_jobs_uid";--> statement-breakpoint
DROP INDEX "idx_generations_user_id";--> statement-breakpoint
DROP INDEX "idx_kv_store_expires";--> statement-breakpoint
DROP INDEX "idx_library_reader_progress_uid";--> statement-breakpoint
DROP INDEX "idx_library_reader_progress_book_id";--> statement-breakpoint
DROP INDEX "idx_library_reader_sessions_uid";--> statement-breakpoint
DROP INDEX "idx_published_books_author_id";--> statement-breakpoint
DROP INDEX "idx_published_books_store_author_id";--> statement-breakpoint
DROP INDEX "idx_published_chapters_book_id";--> statement-breakpoint
DROP INDEX "idx_published_chapters_author_id";--> statement-breakpoint
DROP INDEX "idx_published_imports_uid";--> statement-breakpoint
DROP INDEX "idx_rate_counters_expires";--> statement-breakpoint
DROP INDEX "idx_rate_counters_key";--> statement-breakpoint
DROP INDEX "idx_studio_character_presets_uid";--> statement-breakpoint
DROP INDEX "idx_studio_generations_uid";--> statement-breakpoint
DROP INDEX "idx_studio_queue_user_id";--> statement-breakpoint
DROP INDEX "idx_studio_sessions_uid";--> statement-breakpoint
DROP INDEX "idx_transactions_user_id";--> statement-breakpoint
DROP INDEX "idx_users_email";--> statement-breakpoint
DROP INDEX "idx_users_status";--> statement-breakpoint
DROP INDEX "idx_users_role";--> statement-breakpoint
DROP INDEX "idx_voice_clone_artifacts_uid";--> statement-breakpoint
DROP INDEX "idx_voice_clone_jobs_uid";--> statement-breakpoint
DROP INDEX "idx_voices_user_id";--> statement-breakpoint
ALTER TABLE `rate_counters` ALTER COLUMN "expires_at" TO "expires_at" integer;--> statement-breakpoint
CREATE INDEX `idx_account_characters_uid` ON `account_characters` (`uid`);--> statement-breakpoint
CREATE INDEX `idx_account_notification_inbox_uid` ON `account_notification_inbox` (`uid`);--> statement-breakpoint
CREATE INDEX `idx_account_support_conversations_uid` ON `account_support_conversations` (`uid`);--> statement-breakpoint
CREATE INDEX `idx_account_support_messages_uid` ON `account_support_messages` (`uid`);--> statement-breakpoint
CREATE INDEX `idx_account_support_messages_conv` ON `account_support_messages` (`conversation_id`);--> statement-breakpoint
CREATE INDEX `idx_audio_novel_jobs_uid` ON `audio_novel_jobs` (`uid`);--> statement-breakpoint
CREATE INDEX `idx_billing_coupon_redemptions_uid` ON `billing_coupon_redemptions` (`uid`);--> statement-breakpoint
CREATE INDEX `idx_billing_operations_uid` ON `billing_operations` (`uid`);--> statement-breakpoint
CREATE INDEX `idx_billing_stripe_customers_uid` ON `billing_stripe_customers` (`uid`);--> statement-breakpoint
CREATE INDEX `idx_billing_wallet_transactions_uid` ON `billing_wallet_transactions` (`uid`);--> statement-breakpoint
CREATE INDEX `idx_chapters_book_id` ON `chapters` (`book_id`);--> statement-breakpoint
CREATE INDEX `idx_domain_jobs_uid` ON `domain_jobs` (`uid`);--> statement-breakpoint
CREATE INDEX `idx_library_reader_progress_uid` ON `library_reader_progress` (`uid`);--> statement-breakpoint
CREATE INDEX `idx_library_reader_progress_book_id` ON `library_reader_progress` (`book_id`);--> statement-breakpoint
CREATE INDEX `idx_library_reader_sessions_uid` ON `library_reader_sessions` (`uid`);--> statement-breakpoint
CREATE INDEX `idx_published_books_author_id` ON `published_books` (`author_id`);--> statement-breakpoint
CREATE INDEX `idx_published_books_store_author_id` ON `published_books_store` (`author_id`);--> statement-breakpoint
CREATE INDEX `idx_published_chapters_book_id` ON `published_chapters` (`book_id`);--> statement-breakpoint
CREATE INDEX `idx_published_chapters_author_id` ON `published_chapters` (`author_id`);--> statement-breakpoint
CREATE INDEX `idx_published_imports_uid` ON `published_imports` (`uid`);--> statement-breakpoint
CREATE INDEX `idx_rate_counters_expires` ON `rate_counters` (`expires_at`);--> statement-breakpoint
CREATE INDEX `idx_rate_counters_key` ON `rate_counters` (`key`);--> statement-breakpoint
CREATE INDEX `idx_studio_character_presets_uid` ON `studio_character_presets` (`uid`);--> statement-breakpoint
CREATE INDEX `idx_studio_generations_uid` ON `studio_generations` (`uid`);--> statement-breakpoint
CREATE INDEX `idx_studio_sessions_uid` ON `studio_sessions` (`uid`);--> statement-breakpoint
CREATE INDEX `idx_transactions_user_id` ON `transactions` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `idx_users_email` ON `user_profiles` (`email`);--> statement-breakpoint
CREATE INDEX `idx_users_status` ON `user_profiles` (`status`);--> statement-breakpoint
CREATE INDEX `idx_users_role` ON `user_profiles` (`role`);--> statement-breakpoint
CREATE INDEX `idx_voice_clone_artifacts_uid` ON `voice_clone_artifacts` (`uid`);--> statement-breakpoint
CREATE INDEX `idx_voice_clone_jobs_uid` ON `voice_clone_jobs` (`uid`);--> statement-breakpoint
ALTER TABLE `user_profiles` ALTER COLUMN "monthly_text_limit" TO "monthly_text_limit" integer DEFAULT 100000;--> statement-breakpoint
ALTER TABLE `user_profiles` ADD `ui_theme` text DEFAULT 'dark';--> statement-breakpoint
ALTER TABLE `user_profiles` ADD `show_scrollbars` integer DEFAULT false;