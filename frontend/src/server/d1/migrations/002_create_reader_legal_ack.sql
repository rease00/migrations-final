-- Migration 002: Create reader legal acknowledgement table
-- Schema aligned with backend migration 0001_initial.sql
-- Stores per-user acceptance of reader upload-rights legal notice.
-- This is intentionally separate from the library_reader_* tables
-- (progress / sessions / preferences) since it lives on the account
-- service surface and is read by /api/v1/account/reader-legal-ack.

CREATE TABLE IF NOT EXISTS reader_legal_ack (
  uid TEXT PRIMARY KEY NOT NULL,
  accepted INTEGER NOT NULL DEFAULT 0,
  accepted_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS reader_legal_ack_updated_at_idx
  ON reader_legal_ack (updated_at DESC);
