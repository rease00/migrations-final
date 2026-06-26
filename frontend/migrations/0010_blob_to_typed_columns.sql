-- Migration 0010: Expand typed columns from payloadJson/metadataJson blobs
-- Follows the expand-contract pattern for SQLite:
--   EXPAND: Add typed columns alongside existing blob columns
--   CONTRACT (future): Remove payloadJson/metadataJson once all read paths are migrated
--
-- NOTE: This migration is SAFE to run on existing data.
-- New columns are added as nullable (or with defaults) so existing rows are not invalidated.
-- Backfill UPDATE statements extract existing data from JSON blobs into the new typed columns.

-- 1. accountProfiles
-- Backfill: avatar_url was previously only in payload_json.avatar_url
ALTER TABLE account_profiles ADD COLUMN avatar_url TEXT;
UPDATE account_profiles SET avatar_url = json_extract(payload_json, '$.avatar_url') WHERE avatar_url IS NULL AND json_extract(payload_json, '$.avatar_url') IS NOT NULL;

-- 2. studioSessions
-- Backfill: language and voice_id were previously only in payload_json
ALTER TABLE studio_sessions ADD COLUMN language TEXT DEFAULT 'en';
ALTER TABLE studio_sessions ADD COLUMN voice_id TEXT;
UPDATE studio_sessions SET language = json_extract(payload_json, '$.language') WHERE language IS NULL AND json_extract(payload_json, '$.language') IS NOT NULL;
UPDATE studio_sessions SET voice_id = json_extract(payload_json, '$.voice_id') WHERE voice_id IS NULL AND json_extract(payload_json, '$.voice_id') IS NOT NULL;

-- 3. studioCharacterPresets
-- Backfill: pitch and speed were previously only in payload_json
ALTER TABLE studio_character_presets ADD COLUMN pitch REAL DEFAULT 1.0;
ALTER TABLE studio_character_presets ADD COLUMN speed REAL DEFAULT 1.0;
UPDATE studio_character_presets SET pitch = CAST(json_extract(payload_json, '$.pitch') AS REAL) WHERE pitch IS NULL AND json_extract(payload_json, '$.pitch') IS NOT NULL;
UPDATE studio_character_presets SET speed = CAST(json_extract(payload_json, '$.speed') AS REAL) WHERE speed IS NULL AND json_extract(payload_json, '$.speed') IS NOT NULL;

-- 4. voiceCloneJobs
-- Backfill: progress, model_url, and error_message were previously only in payload_json
ALTER TABLE voice_clone_jobs ADD COLUMN progress INTEGER DEFAULT 0;
ALTER TABLE voice_clone_jobs ADD COLUMN model_url TEXT;
ALTER TABLE voice_clone_jobs ADD COLUMN error_message TEXT;
UPDATE voice_clone_jobs SET progress = CAST(json_extract(payload_json, '$.progress') AS INTEGER) WHERE progress IS NULL AND json_extract(payload_json, '$.progress') IS NOT NULL;
UPDATE voice_clone_jobs SET model_url = json_extract(payload_json, '$.model_url') WHERE model_url IS NULL AND json_extract(payload_json, '$.model_url') IS NOT NULL;
UPDATE voice_clone_jobs SET error_message = json_extract(payload_json, '$.error_message') WHERE error_message IS NULL AND json_extract(payload_json, '$.error_message') IS NOT NULL;

-- 5. adminConfig
-- Backfill: config_type and updated_by were previously only in payload_json
ALTER TABLE admin_config ADD COLUMN config_type TEXT DEFAULT 'string';
ALTER TABLE admin_config ADD COLUMN updated_by TEXT;
UPDATE admin_config SET config_type = json_extract(payload_json, '$.type') WHERE config_type IS NULL AND json_extract(payload_json, '$.type') IS NOT NULL;
UPDATE admin_config SET updated_by = json_extract(payload_json, '$.updated_by') WHERE updated_by IS NULL AND json_extract(payload_json, '$.updated_by') IS NOT NULL;

-- 6. voices (metadataJson — note: column is metadata_json, not payload_json)
-- Backfill: language and tags were previously only in metadata_json
ALTER TABLE voices ADD COLUMN language TEXT;
ALTER TABLE voices ADD COLUMN tags TEXT;
UPDATE voices SET language = json_extract(metadata_json, '$.language') WHERE language IS NULL AND json_extract(metadata_json, '$.language') IS NOT NULL;
UPDATE voices SET tags = json_extract(metadata_json, '$.tags') WHERE tags IS NULL AND json_extract(metadata_json, '$.tags') IS NOT NULL;

-- ─── TYPOGRAPHICAL NOTE ──────────────────────────────────────────────
-- Tables that already had typed columns migrated from jsonTable prior to this migration:
--   account_entitlements: plan, status, monthly_vf_limit, monthly_text_limit, tts_rpm
--   domain_jobs:           type, status, error_message
--   billing_operations:    type, status, amount, description
--   billing_wallet_transactions: type, amount, currency, description, status
-- These tables needed NO additional columns beyond what already existed.
