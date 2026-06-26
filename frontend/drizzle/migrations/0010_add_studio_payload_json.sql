-- Migration 0010: Add payload_json column to studio_generations
--
-- The studio_generations table was originally created with typed columns
-- (type, status, prompt, result_key). Adding payload_json to store the
-- full generic payload that the studio service layer works with, mirroring
-- the existing pattern in studio_sessions and studio_character_presets.

ALTER TABLE studio_generations ADD COLUMN payload_json TEXT NOT NULL DEFAULT '{}';
--> statement-breakpoint

-- Add index on uid + created_at for efficient list queries
CREATE INDEX IF NOT EXISTS "idx_sg_uid_payload" ON "studio_generations" ("uid", "created_at");
