-- Migration 0013: Add security and performance indexes

-- account: email lookup optimization for auth flows
CREATE INDEX IF NOT EXISTS "idx_account_email" ON "account" ("email");

-- billing_operations: status-by-user queries
CREATE INDEX IF NOT EXISTS "idx_billing_ops_uid_status" ON "billing_operations" ("uid", "status");

-- voice_clone_consent: consent lookup
CREATE INDEX IF NOT EXISTS "idx_vcc_uid_status" ON "voice_clone_consent" ("uid", "consent_status");
