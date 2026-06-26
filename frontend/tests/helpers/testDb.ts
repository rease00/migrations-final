/**
 * In-memory libsql + drizzle-orm test helper.
 *
 * Usage:
 *   import { createTestDb, createTestUser } from '../helpers/testDb';
 *
 *   const { db, client, cleanup } = await createTestDb();
 *   // ... run tests ...
 *   await cleanup();
 *
 * Each call to createTestDb() gives a fresh, isolated database.
 */
import { createClient, type Client } from '@libsql/client';
import { drizzle, type DrizzleD1Database } from 'drizzle-orm/libsql';
import { eq } from 'drizzle-orm';
import * as schema from '../../src/shared/schema';

// ---------------------------------------------------------------------------
// Schema SQL — creates all tables needed for query tests.
// Matches the schema.ts definitions (the source of truth for application code).
// ---------------------------------------------------------------------------

const SCHEMA_SQL = `
-- 1. user_profiles (users table)
CREATE TABLE IF NOT EXISTS user_profiles (
  uid TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  display_name TEXT,
  photo_url TEXT,
  is_admin INTEGER DEFAULT 0,
  role TEXT DEFAULT 'user',
  status TEXT DEFAULT 'active',
  plan TEXT DEFAULT 'free',
  user_id TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  kyc_status TEXT NOT NULL DEFAULT 'none',
  tts_rpm INTEGER DEFAULT 15,
  monthly_text_limit INTEGER DEFAULT 100000,
  ui_theme TEXT DEFAULT 'dark',
  show_scrollbars INTEGER DEFAULT 0,
  intro_offer_claimed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON user_profiles (email);
CREATE INDEX IF NOT EXISTS idx_users_status ON user_profiles (status);
CREATE INDEX IF NOT EXISTS idx_users_role ON user_profiles (role);

-- 2. wallets
CREATE TABLE IF NOT EXISTS wallets (
  uid TEXT PRIMARY KEY,
  vff_balance INTEGER NOT NULL DEFAULT 0,
  paid_vf_balance INTEGER NOT NULL DEFAULT 0,
  vc_free_balance INTEGER NOT NULL DEFAULT 0,
  vc_paid_balance INTEGER NOT NULL DEFAULT 0,
  monthly_free_remaining INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

-- 3. account_entitlements
CREATE TABLE IF NOT EXISTS account_entitlements (
  uid TEXT PRIMARY KEY NOT NULL,
  plan TEXT DEFAULT 'free',
  status TEXT DEFAULT 'active',
  monthly_vf_limit INTEGER DEFAULT 0,
  monthly_text_limit INTEGER DEFAULT 100000,
  tts_rpm INTEGER DEFAULT 15,
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT,
  updated_at TEXT NOT NULL
);

-- 4. billing_webhook_events
CREATE TABLE IF NOT EXISTS billing_webhook_events (
  id TEXT PRIMARY KEY,
  stripe_event_id TEXT,
  type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'received',
  payload_json TEXT NOT NULL DEFAULT '{}',
  processed_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_bwe_stripe_event_id ON billing_webhook_events (stripe_event_id);
CREATE INDEX IF NOT EXISTS idx_bwe_type ON billing_webhook_events (type);
CREATE INDEX IF NOT EXISTS idx_bwe_status ON billing_webhook_events (status);

-- 5. tts_generation_history
CREATE TABLE IF NOT EXISTS tts_generation_history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'tts',
  input_text TEXT,
  voice_id TEXT,
  audio_key TEXT,
  duration_seconds REAL,
  char_count INTEGER DEFAULT 0,
  vf_cost INTEGER DEFAULT 0,
  status TEXT DEFAULT 'completed',
  content_fingerprint TEXT,
  watermark_id TEXT,
  error_message TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER,
  is_expired INTEGER DEFAULT 0,
  r2_bucket TEXT DEFAULT 'AUDIO_BUCKET'
);
CREATE INDEX IF NOT EXISTS idx_tts_gen_history_user_id ON tts_generation_history (user_id);
CREATE INDEX IF NOT EXISTS idx_tts_gen_history_created_at ON tts_generation_history (created_at);
CREATE INDEX IF NOT EXISTS idx_tts_gen_history_expires ON tts_generation_history (expires_at);
CREATE INDEX IF NOT EXISTS idx_tts_gen_user_created ON tts_generation_history (user_id, created_at);
`;

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

export interface TestDbContext {
  db: ReturnType<typeof drizzle<typeof schema>>;
  client: Client;
  cleanup: () => Promise<void>;
}

export async function createTestDb(): Promise<TestDbContext> {
  const client = createClient({ url: ':memory:' });

  // Execute each statement individually (libsql doesn't support multi-statement)
  const statements = SCHEMA_SQL
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0 && !s.startsWith('--'));

  for (const sql of statements) {
    await client.execute(sql);
  }

  const db = drizzle(client, { schema });

  const cleanup = async () => {
    client.close();
  };

  return { db, client, cleanup };
}

// ---------------------------------------------------------------------------
// Seed helpers — create prerequisite records for FK-dependent tables
// ---------------------------------------------------------------------------

const NOW_MS = Date.now();

export async function createTestUser(
  db: TestDbContext['db'],
  overrides: Partial<schema.InferInsertModel<typeof schema.users>> = {},
): Promise<schema.InferSelectModel<typeof schema.users>> {
  const uid = overrides.uid ?? `user-${crypto.randomUUID().slice(0, 8)}`;
  const email = overrides.email ?? `${uid}@test.example.com`;
  const now = String(NOW_MS);

  const row = {
    uid,
    email,
    displayName: null,
    photoUrl: null,
    isAdmin: false,
    role: 'user',
    status: 'active',
    plan: 'free',
    userId: null,
    version: 1,
    kycStatus: 'none',
    ttsRpm: 15,
    monthlyTextLimit: 100000,
    uiTheme: 'dark',
    showScrollbars: false,
    introOfferClaimed: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };

  await db.insert(schema.users).values(row);
  return row as schema.InferSelectModel<typeof schema.users>;
}

export async function createTestWallet(
  db: TestDbContext['db'],
  uid: string,
  overrides: Partial<schema.InferInsertModel<typeof schema.wallets>> = {},
) {
  const now = new Date();
  const row = {
    uid,
    vffBalance: 0,
    paidVfBalance: 0,
    vcFreeBalance: 0,
    vcPaidBalance: 0,
    monthlyFreeRemaining: 0,
    updatedAt: now,
    createdAt: now,
    ...overrides,
  };

  await db.insert(schema.wallets).values(row);
  return row;
}

export { schema, eq, NOW_MS };
