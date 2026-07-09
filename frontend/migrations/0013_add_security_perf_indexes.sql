-- Migration 0013: Add security and performance indexes
-- These support common admin queries and improve auth performance.

-- account: email lookup optimization for auth flows and admin queries
CREATE INDEX IF NOT EXISTS "idx_account_email" ON "account" ("email");

-- billing_operations: status-by-user queries for admin dashboard
CREATE INDEX IF NOT EXISTS "idx_billing_ops_uid_status" ON "billing_operations" ("uid", "status");

-- voice_clone_consent: consent lookup by user and status
CREATE INDEX IF NOT EXISTS "idx_vcc_uid_status" ON "voice_clone_consent" ("uid", "consent_status");

-- tts_generation_history: user query with type filter
CREATE INDEX IF NOT EXISTS "idx_tts_gen_user_type" ON "tts_generation_history" ("user_id", "type");

-- account_notification_preferences: user lookup optimization
CREATE INDEX IF NOT EXISTS "idx_anp_uid" ON "account_notification_preferences" ("uid");
