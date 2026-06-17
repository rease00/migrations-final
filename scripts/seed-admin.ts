import { createClient } from '@libsql/client';
import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

async function main() {
  const url = process.env.TURSO_DB_URL || 'file:backend/dev.db';
  const authToken = process.env.TURSO_DB_AUTH_TOKEN;

  if (!url) {
    console.error('TURSO_DB_URL is not set');
    process.exit(1);
  }

  const client = createClient({ url, authToken });

  const adminUid = process.env.ADMIN_UID || 'admin1';
  const adminEmail = process.env.ADMIN_EMAIL || 'admin1@vflowai.com';

  console.log(`Seeding super admin: ${adminEmail} (UID: ${adminUid}) into ${url}...`);

  const now = new Date().toISOString();

  // Insert user profile (without wallet fields)
  await client.execute({
    sql: `INSERT INTO user_profiles (uid, email, display_name, is_admin, role, status, plan, created_at, updated_at)
          VALUES (?, ?, ?, 1, 'admin', 'active', 'scale', ?, ?)
          ON CONFLICT(uid) DO UPDATE SET email = excluded.email, is_admin = 1, role = 'admin', plan = 'scale', updated_at = excluded.updated_at`,
    args: [adminUid, adminEmail, now, now],
  });

  // Insert wallet record
  await client.execute({
    sql: `INSERT INTO wallets (uid, vff_balance, paid_vf_balance, vc_free_balance, vc_paid_balance, monthly_free_remaining, created_at, updated_at)
          VALUES (?, 1000, 0, 0, 0, 0, ?, ?)
          ON CONFLICT(uid) DO UPDATE SET vff_balance = 1000, updated_at = excluded.updated_at`,
    args: [adminUid, now, now],
  });

  console.log('Super admin seeded successfully.');
  client.close();
}

main().catch((err) => {
  console.error('Seeding failed:', err);
  process.exit(1);
});
