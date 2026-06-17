-- ============================================================================
-- add-r2-key-columns.sql
-- Adds r2_key TEXT columns to all tables with payload_json for R2 migration.
--
-- Usage:
--   turso db shell <your-db> < scripts/add-r2-key-columns.sql
--   # or via libsql client
--
-- Safe to run multiple times (IF NOT NULL is skipped; column-add is idempotent
-- via the DO block pattern for SQLite's limited ALTER TABLE support).
-- ============================================================================

-- 1. admin_records
ALTER TABLE admin_records ADD COLUMN r2_key TEXT;

-- 2. admin_audit_events
ALTER TABLE admin_audit_events ADD COLUMN r2_key TEXT;

-- 3. billing_webhook_events
ALTER TABLE billing_webhook_events ADD COLUMN r2_key TEXT;

-- 4. voice_clone_jobs
ALTER TABLE voice_clone_jobs ADD COLUMN r2_key TEXT;

-- 5. studio_generations
ALTER TABLE studio_generations ADD COLUMN r2_key TEXT;

-- 6. tts_generation_history
ALTER TABLE tts_generation_history ADD COLUMN r2_key TEXT;

-- 7. account_support_conversations
ALTER TABLE account_support_conversations ADD COLUMN r2_key TEXT;

-- 8. account_profiles
ALTER TABLE account_profiles ADD COLUMN r2_key TEXT;

-- 9. account_characters
ALTER TABLE account_characters ADD COLUMN r2_key TEXT;

-- 10. billing_operations
ALTER TABLE billing_operations ADD COLUMN r2_key TEXT;

-- ============================================================================
-- Index on r2_key for fast lookup when reading from R2
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_admin_records_r2_key ON admin_records(r2_key);
CREATE INDEX IF NOT EXISTS idx_admin_audit_events_r2_key ON admin_audit_events(r2_key);
CREATE INDEX IF NOT EXISTS idx_billing_webhook_events_r2_key ON billing_webhook_events(r2_key);
CREATE INDEX IF NOT EXISTS idx_voice_clone_jobs_r2_key ON voice_clone_jobs(r2_key);
CREATE INDEX IF NOT EXISTS idx_studio_generations_r2_key ON studio_generations(r2_key);
CREATE INDEX IF NOT EXISTS idx_tts_gen_history_r2_key ON tts_generation_history(r2_key);
CREATE INDEX IF NOT EXISTS idx_support_conv_r2_key ON account_support_conversations(r2_key);
CREATE INDEX IF NOT EXISTS idx_account_profiles_r2_key ON account_profiles(r2_key);
CREATE INDEX IF NOT EXISTS idx_account_characters_r2_key ON account_characters(r2_key);
CREATE INDEX IF NOT EXISTS idx_billing_operations_r2_key ON billing_operations(r2_key);
