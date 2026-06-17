import { createClient } from '@libsql/client/web';

const { TURSO_DB_URL, TURSO_DB_TOKEN } = process.env;
if (!TURSO_DB_URL || !TURSO_DB_TOKEN) {
  console.error('TURSO_DB_URL and TURSO_DB_TOKEN required');
  process.exit(1);
}

const db = createClient({ url: TURSO_DB_URL, authToken: TURSO_DB_TOKEN });

const statements = [
  `DROP TABLE IF EXISTS monthly_tokens`,
  `CREATE TABLE IF NOT EXISTS user_profiles (
    uid TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    display_name TEXT,
    photo_url TEXT,
    is_admin INTEGER DEFAULT 0,
    role TEXT DEFAULT 'user',
    status TEXT DEFAULT 'active',
    plan TEXT DEFAULT 'free',
    version INTEGER NOT NULL DEFAULT 1,
    kyc_status TEXT DEFAULT 'none' NOT NULL,
    tts_rpm INTEGER DEFAULT 15,
    monthly_text_limit INTEGER DEFAULT 100000,
    ui_theme TEXT DEFAULT 'dark',
    show_scrollbars INTEGER DEFAULT 0,
    intro_offer_claimed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_users_email ON user_profiles(email)`,
  `CREATE INDEX IF NOT EXISTS idx_users_status ON user_profiles(status)`,
  `CREATE INDEX IF NOT EXISTS idx_users_role ON user_profiles(role)`,
];

for (const sql of statements) {
  try {
    await db.execute(sql);
    console.log(`OK: ${sql.slice(0, 60)}...`);
  } catch (e) {
    console.error(`FAIL: ${e.message}`);
  }
}

console.log('Migration complete.');
db.close();
