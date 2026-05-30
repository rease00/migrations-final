CREATE TABLE `account_characters` (
	`uid` text NOT NULL,
	`char_id` text NOT NULL,
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`uid`, `char_id`)
);
--> statement-breakpoint
CREATE INDEX `idx_account_characters_uid` ON `account_characters` (`uid`);--> statement-breakpoint
CREATE TABLE `account_entitlements` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`uid` text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE `account_generation_history` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`uid` text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE `account_notification_inbox` (
	`notification_id` text PRIMARY KEY NOT NULL,
	`uid` text NOT NULL,
	`payload_json` text DEFAULT '{}' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_account_notification_inbox_uid` ON `account_notification_inbox` (`uid`);--> statement-breakpoint
CREATE TABLE `account_notification_preferences` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`uid` text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE `account_profiles` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`uid` text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE `account_support_conversations` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`conversation_id` text PRIMARY KEY NOT NULL,
	`uid` text
);
--> statement-breakpoint
CREATE INDEX `idx_account_support_conversations_uid` ON `account_support_conversations` (`uid`);--> statement-breakpoint
CREATE TABLE `account_support_messages` (
	`message_id` text PRIMARY KEY NOT NULL,
	`conversation_id` text NOT NULL,
	`uid` text,
	`payload_json` text DEFAULT '{}' NOT NULL,
	`created_at` text,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_account_support_messages_uid` ON `account_support_messages` (`uid`);--> statement-breakpoint
CREATE INDEX `idx_account_support_messages_conv` ON `account_support_messages` (`conversation_id`);--> statement-breakpoint
CREATE TABLE `account_user_id_index` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`user_id` text PRIMARY KEY NOT NULL,
	`uid` text
);
--> statement-breakpoint
CREATE TABLE `admin_audit_events` (
	`event_id` text PRIMARY KEY NOT NULL,
	`payload_json` text DEFAULT '{}' NOT NULL,
	`sequence` integer,
	`ts` text,
	`actor_uid` text,
	`action` text,
	`resource_type` text,
	`subject_uid` text
);
--> statement-breakpoint
CREATE TABLE `admin_config` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`config_key` text PRIMARY KEY NOT NULL,
	`uid` text
);
--> statement-breakpoint
CREATE TABLE `admin_rbac_assignments` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`uid` text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE `admin_records` (
	`record_id` text NOT NULL,
	`collection` text NOT NULL,
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`collection`, `record_id`)
);
--> statement-breakpoint
CREATE TABLE `audio_novel_jobs` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`id` text PRIMARY KEY NOT NULL,
	`uid` text
);
--> statement-breakpoint
CREATE INDEX `idx_audio_novel_jobs_uid` ON `audio_novel_jobs` (`uid`);--> statement-breakpoint
CREATE TABLE `billing_coupon_redemptions` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`redemption_id` text PRIMARY KEY NOT NULL,
	`uid` text
);
--> statement-breakpoint
CREATE INDEX `idx_billing_coupon_redemptions_uid` ON `billing_coupon_redemptions` (`uid`);--> statement-breakpoint
CREATE TABLE `billing_coupons` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`code` text PRIMARY KEY NOT NULL,
	`uid` text
);
--> statement-breakpoint
CREATE TABLE `billing_operations` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`id` text PRIMARY KEY NOT NULL,
	`uid` text
);
--> statement-breakpoint
CREATE INDEX `idx_billing_operations_uid` ON `billing_operations` (`uid`);--> statement-breakpoint
CREATE TABLE `billing_stripe_customers` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`customer_id` text PRIMARY KEY NOT NULL,
	`uid` text
);
--> statement-breakpoint
CREATE INDEX `idx_billing_stripe_customers_uid` ON `billing_stripe_customers` (`uid`);--> statement-breakpoint
CREATE TABLE `billing_wallet_transactions` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`transaction_id` text PRIMARY KEY NOT NULL,
	`uid` text
);
--> statement-breakpoint
CREATE INDEX `idx_billing_wallet_transactions_uid` ON `billing_wallet_transactions` (`uid`);--> statement-breakpoint
CREATE TABLE `billing_webhook_events` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`id` text PRIMARY KEY NOT NULL,
	`uid` text
);
--> statement-breakpoint
CREATE TABLE `chapters` (
	`id` text PRIMARY KEY NOT NULL,
	`book_id` text NOT NULL,
	`idx` integer NOT NULL,
	`title` text NOT NULL,
	`drive_doc_id` text,
	`summary` text,
	`audio_r2_key` text,
	`price` real DEFAULT 0 NOT NULL,
	`char_count` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`book_id`) REFERENCES `published_books`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_chapters_book_id` ON `chapters` (`book_id`);--> statement-breakpoint
CREATE TABLE `domain_jobs` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`id` text PRIMARY KEY NOT NULL,
	`uid` text
);
--> statement-breakpoint
CREATE INDEX `idx_domain_jobs_uid` ON `domain_jobs` (`uid`);--> statement-breakpoint
CREATE TABLE `library_books_cache` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`id` text PRIMARY KEY NOT NULL,
	`uid` text
);
--> statement-breakpoint
CREATE TABLE `library_reader_preferences` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`uid` text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE `library_reader_progress` (
	`uid` text NOT NULL,
	`book_id` text NOT NULL,
	`payload_json` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`uid`, `book_id`)
);
--> statement-breakpoint
CREATE INDEX `idx_library_reader_progress_uid` ON `library_reader_progress` (`uid`);--> statement-breakpoint
CREATE INDEX `idx_library_reader_progress_book_id` ON `library_reader_progress` (`book_id`);--> statement-breakpoint
CREATE TABLE `library_reader_sessions` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`session_id` text PRIMARY KEY NOT NULL,
	`uid` text
);
--> statement-breakpoint
CREATE INDEX `idx_library_reader_sessions_uid` ON `library_reader_sessions` (`uid`);--> statement-breakpoint
CREATE TABLE `monthly_tokens` (
	`uid` text NOT NULL,
	`month` text NOT NULL,
	`used` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`uid`, `month`)
);
--> statement-breakpoint
CREATE TABLE `published_books` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`genre` text,
	`language` text,
	`cover_url` text,
	`author_id` text NOT NULL,
	`author_name` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`chapter_price` real DEFAULT 0 NOT NULL,
	`full_novel_price` real DEFAULT 0 NOT NULL,
	`aggregated_rating` real DEFAULT 0 NOT NULL,
	`total_ratings` integer DEFAULT 0 NOT NULL,
	`total_reads` integer DEFAULT 0 NOT NULL,
	`published_at` integer,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`author_id`) REFERENCES `user_profiles`(`uid`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_published_books_author_id` ON `published_books` (`author_id`);--> statement-breakpoint
CREATE TABLE `published_books_store` (
	`id` text PRIMARY KEY NOT NULL,
	`author_id` text NOT NULL,
	`data_json` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`chapter_count` integer DEFAULT 0 NOT NULL,
	`total_characters` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_published_books_store_author_id` ON `published_books_store` (`author_id`);--> statement-breakpoint
CREATE TABLE `published_chapters` (
	`id` text PRIMARY KEY NOT NULL,
	`book_id` text NOT NULL,
	`author_id` text NOT NULL,
	`data_json` text NOT NULL,
	`index` integer NOT NULL,
	`price` real DEFAULT 0 NOT NULL,
	`char_count` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_published_chapters_book_id` ON `published_chapters` (`book_id`);--> statement-breakpoint
CREATE INDEX `idx_published_chapters_author_id` ON `published_chapters` (`author_id`);--> statement-breakpoint
CREATE TABLE `published_imports` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`id` text PRIMARY KEY NOT NULL,
	`uid` text
);
--> statement-breakpoint
CREATE INDEX `idx_published_imports_uid` ON `published_imports` (`uid`);--> statement-breakpoint
CREATE TABLE `rate_counters` (
	`key` text PRIMARY KEY NOT NULL,
	`value` integer DEFAULT 0 NOT NULL,
	`expires_at` text
);
--> statement-breakpoint
CREATE TABLE `reader_legal_ack` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`uid` text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE `studio_character_presets` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`id` text PRIMARY KEY NOT NULL,
	`uid` text
);
--> statement-breakpoint
CREATE INDEX `idx_studio_character_presets_uid` ON `studio_character_presets` (`uid`);--> statement-breakpoint
CREATE TABLE `studio_generations` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`id` text PRIMARY KEY NOT NULL,
	`uid` text
);
--> statement-breakpoint
CREATE INDEX `idx_studio_generations_uid` ON `studio_generations` (`uid`);--> statement-breakpoint
CREATE TABLE `studio_sessions` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`id` text PRIMARY KEY NOT NULL,
	`uid` text
);
--> statement-breakpoint
CREATE INDEX `idx_studio_sessions_uid` ON `studio_sessions` (`uid`);--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`type` text NOT NULL,
	`amount` real NOT NULL,
	`token_type` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`timestamp` text NOT NULL,
	`metadata` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user_profiles`(`uid`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_transactions_user_id` ON `transactions` (`user_id`);--> statement-breakpoint
CREATE TABLE `user_profiles` (
	`uid` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`display_name` text,
	`photo_url` text,
	`is_admin` integer DEFAULT false,
	`role` text DEFAULT 'user',
	`status` text DEFAULT 'active',
	`plan` text DEFAULT 'free',
	`user_id` text,
	`vn_balance` real DEFAULT 0 NOT NULL,
	`vff_balance` real DEFAULT 0 NOT NULL,
	`monthly_free_remaining` real DEFAULT 0 NOT NULL,
	`paid_vf_balance` real DEFAULT 0 NOT NULL,
	`vc_free_balance` real DEFAULT 0 NOT NULL,
	`vc_paid_balance` real DEFAULT 0 NOT NULL,
	`kyc_status` text DEFAULT 'none' NOT NULL,
	`tts_rpm` integer DEFAULT 10,
	`monthly_text_limit` integer DEFAULT 1000000,
	`favorite_books` text DEFAULT '[]',
	`agreement_signed` integer DEFAULT false,
	`agreement_version` text,
	`bank_account_number` text,
	`bank_ifsc` text,
	`bank_beneficiary_name` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_users_email` ON `user_profiles` (`email`);--> statement-breakpoint
CREATE INDEX `idx_users_status` ON `user_profiles` (`status`);--> statement-breakpoint
CREATE INDEX `idx_users_role` ON `user_profiles` (`role`);--> statement-breakpoint
CREATE TABLE `voice_clone_artifacts` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`id` text PRIMARY KEY NOT NULL,
	`uid` text
);
--> statement-breakpoint
CREATE INDEX `idx_voice_clone_artifacts_uid` ON `voice_clone_artifacts` (`uid`);--> statement-breakpoint
CREATE TABLE `voice_clone_jobs` (
	`payload_json` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`created_at` text,
	`id` text PRIMARY KEY NOT NULL,
	`uid` text
);
--> statement-breakpoint
CREATE INDEX `idx_voice_clone_jobs_uid` ON `voice_clone_jobs` (`uid`);