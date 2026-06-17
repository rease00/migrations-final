const { createClient } = require('@libsql/client');

if (!process.env.TURSO_DB_URL || !process.env.TURSO_DB_TOKEN) {
  console.error('ERROR: TURSO_DB_URL and TURSO_DB_TOKEN must be set');
  process.exit(1);
}

const client = createClient({
  url: process.env.TURSO_DB_URL || '',
  authToken: process.env.TURSO_DB_TOKEN || '',
});

(async () => {
  try {
    console.log('Adding version column...');
    const result = await client.execute("ALTER TABLE user_profiles ADD COLUMN version INTEGER NOT NULL DEFAULT 1");
    console.log('ALTER TABLE OK:', JSON.stringify(result));
  } catch (e) {
    console.log('ALTER TABLE error (may be safe to ignore if column exists):', e.message);
  }

  // Verify
  const cols = await client.execute("PRAGMA table_info(user_profiles)");
  console.log('Current columns:', cols.rows.map(r => r.name).join(', '));
  process.exit(0);
})();
