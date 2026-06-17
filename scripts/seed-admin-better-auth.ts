import { createClient } from '@libsql/client';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import path from 'node:path';
import readline from 'node:readline';

// Load .env files (try multiple locations)
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../.env.local') });

// ─── RBAC: match ALL_PERMISSIONS in scripts/reset-admins.ts ─────────────
const ALL_PERMISSIONS = [
  'users.read', 'users.write', 'coupons.read', 'coupons.write',
  'billing.read', 'billing.write', 'ops.read', 'ops.mutate',
  'guardian.read', 'guardian.mutate', 'analytics.read', 'audit.read',
  'alerts.read', 'alerts.write', 'scheduler.read', 'scheduler.write',
  'rbac.read', 'rbac.write', 'teams.read', 'teams.write',
  'support.read', 'support.reply', 'support.ai.review', 'support.ai.config',
];

function generateId(): string {
  return crypto.randomUUID();
}

/**
 * Prompt the user for input via the terminal.
 * Returns `defaultValue` if the user presses enter without typing.
 */
async function promptUser(question: string, defaultValue?: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    const msg = defaultValue ? `${question} [${defaultValue}]: ` : `${question}: `;
    rl.question(msg, (answer) => {
      rl.close();
      resolve(answer.trim() || defaultValue || '');
    });
  });
}

async function main(): Promise<void> {
  // ── 1. Database connection ──────────────────────────────────────────
  const url = process.env.TURSO_DATABASE_URL || process.env.TURSO_DB_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN || process.env.TURSO_DB_AUTH_TOKEN;

  if (!url) {
    console.error('❌ TURSO_DATABASE_URL or TURSO_DB_URL is not set.');
    console.error('   Set it in .env.local or export it in your shell.');
    process.exit(1);
  }

  // ── 2. Admin credentials ────────────────────────────────────────────
  const adminEmail =
    process.env.ADMIN_EMAIL || (await promptUser('Admin email', 'admin1@vflowai.com'));
  const adminPassword =
    process.env.ADMIN_PASSWORD || (await promptUser('Admin password'));

  if (!adminEmail || !adminPassword) {
    console.error('❌ Admin email and password are required.');
    process.exit(1);
  }

  if (adminPassword.length < 8) {
    console.error('❌ Password must be at least 8 characters long.');
    process.exit(1);
  }

  // ── 3. Connect to Turso ─────────────────────────────────────────────
  console.log(`\n🔌 Connecting to database...`);
  const client = createClient({ url, authToken });

  // ── 4. Check for existing user by email (idempotency) ───────────────
  const existingUserResult = await client.execute({
    sql: 'SELECT id FROM user WHERE email = ? LIMIT 1',
    args: [adminEmail],
  });
  const existingUser = existingUserResult.rows[0] as { id: string } | undefined;

  const adminUid = existingUser?.id || generateId();
  const isNew = !existingUser;

  console.log(
    `${isNew ? '✨ Creating' : '🔄 Updating'} admin user: ${adminEmail} (UID: ${adminUid})`,
  );

  // ── 5. Hash password with bcrypt ────────────────────────────────────
  console.log(`🔐 Hashing password...`);
  const hashedPassword = await bcrypt.hash(adminPassword, 10);

  const now = new Date(Date.now());

  // ── 6a. better-auth user table ──────────────────────────────────────
  await client.execute({
    sql: `INSERT INTO user (id, name, email, email_verified, role, created_at, updated_at)
          VALUES (?, 'Admin', ?, 1, 'admin', ?, ?)
          ON CONFLICT(id) DO UPDATE SET name = 'Admin', email = excluded.email, email_verified = 1, role = 'admin', updated_at = excluded.updated_at`,
    args: [adminUid, adminEmail, now, now],
  });

  // ── 6b. better-auth account (email/password provider) ───────────────
  const existingAccountResult = await client.execute({
    sql: 'SELECT id FROM account WHERE user_id = ? AND provider_id = ? LIMIT 1',
    args: [adminUid, 'email'],
  });
  const existingAccount = existingAccountResult.rows[0] as { id: string } | undefined;

  if (existingAccount) {
    await client.execute({
      sql: 'UPDATE account SET password = ?, updated_at = ? WHERE id = ?',
      args: [hashedPassword, now, existingAccount.id],
    });
    console.log(`   ↳ Updated password for existing email/password account.`);
  } else {
    await client.execute({
      sql: `INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at)
            VALUES (?, ?, 'email', ?, ?, ?, ?)`,
      args: [generateId(), adminEmail, adminUid, hashedPassword, now, now],
    });
  }

  // ── 6c. user_profiles ───────────────────────────────────────────────
  const nowIso = new Date().toISOString();
  try {
    await client.execute({
      sql: `INSERT INTO user_profiles (uid, email, display_name, is_admin, role, plan, status, tts_rpm, created_at, updated_at)
            VALUES (?, ?, 'Admin', 1, 'admin', 'scale', 'active', 60, ?, ?)
            ON CONFLICT(uid) DO UPDATE SET email = excluded.email, display_name = 'Admin', is_admin = 1, role = 'admin', plan = 'scale', updated_at = excluded.updated_at`,
      args: [adminUid, adminEmail, nowIso, nowIso],
    });
    console.log(`   ✓ Upserted user profile.`);
  } catch (profileErr) {
    console.log(`   ⚠ Profile upsert skipped (already exists, non-critical): ${profileErr instanceof Error ? profileErr.message : profileErr}`);
  }

  // ── Done ────────────────────────────────────────────────────────────
  console.log(`\n✅ Admin user seeded successfully!`);
  console.log(`   Email:    ${adminEmail}`);
  console.log(`   UID:      ${adminUid}`);
  console.log(`\n📝 You can now log in at the app login page with these credentials.`);

  client.close();
}

main().catch((err) => {
  console.error(`\n❌ Seeding failed:`, err instanceof Error ? err.message : err);
  process.exit(1);
});
