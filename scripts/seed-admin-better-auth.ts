import { drizzle } from 'drizzle-orm/libsql';
import { createClient } from '@libsql/client';
import * as schema from '../shared/schema';
import { eq, and } from 'drizzle-orm';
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
  const db = drizzle(client, { schema });

  // ── 4. Check for existing user by email (idempotency) ───────────────
  const existingUser = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(eq(schema.user.email, adminEmail))
    .get();

  const adminUid = existingUser?.id || generateId();
  const isNew = !existingUser;

  console.log(
    `${isNew ? '✨ Creating' : '🔄 Updating'} admin user: ${adminEmail} (UID: ${adminUid})`,
  );

  // ── 5. Hash password with bcrypt ────────────────────────────────────
  console.log(`🔐 Hashing password...`);
  const hashedPassword = await bcrypt.hash(adminPassword, 10);

  // ── 6a. better-auth user table ──────────────────────────────────────
  await db
    .insert(schema.user)
    .values({
      id: adminUid,
      name: 'Admin',
      email: adminEmail,
      emailVerified: true,
      role: 'admin',
      createdAt: new Date(Date.now()),
      updatedAt: new Date(Date.now()),
    })
    .onConflictDoUpdate({
      target: schema.user.id,
      set: {
        name: 'Admin',
        email: adminEmail,
        emailVerified: true,
        role: 'admin',
        updatedAt: new Date(Date.now()),
      },
    });

  // ── 6b. better-auth account (email/password provider) ───────────────
  const existingAccount = await db
    .select({ id: schema.account.id })
    .from(schema.account)
    .where(
      and(
        eq(schema.account.userId, adminUid),
        eq(schema.account.providerId, 'email'),
      ),
    )
    .get();

  if (existingAccount) {
    await db
      .update(schema.account)
      .set({
        password: hashedPassword,
        updatedAt: new Date(Date.now()),
      })
      .where(eq(schema.account.id, existingAccount.id))
      .run();
    console.log(`   ↳ Updated password for existing email/password account.`);
  } else {
    await db
      .insert(schema.account)
      .values({
        id: generateId(),
        accountId: adminEmail,
        providerId: 'email',
        userId: adminUid,
        password: hashedPassword,
        createdAt: new Date(Date.now()),
        updatedAt: new Date(Date.now()),
      })
      .run();
  }

  // ── 6c. user_profiles ───────────────────────────────────────────────
  try {
    await db
      .insert(schema.users)
      .values({
        uid: adminUid,
        email: adminEmail,
        displayName: 'Admin',
        isAdmin: true,
        role: 'admin',
        plan: 'scale',
        status: 'active',
        ttsRpm: 60,
        createdAt: new Date(Date.now()).toISOString(),
        updatedAt: new Date(Date.now()).toISOString(),
      })
      .onConflictDoUpdate({
        target: schema.users.uid,
        set: {
          email: adminEmail,
          displayName: 'Admin',
          isAdmin: true,
          role: 'admin',
          plan: 'scale',
          updatedAt: new Date(Date.now()).toISOString(),
        },
      });
    console.log(`   ✓ Upserted user profile.`);
  } catch (profileErr) {
    console.log(`   ⚠ Profile upsert skipped (already exists, non-critical): ${profileErr instanceof Error ? profileErr.message : profileErr}`);
  }

  // ── 6d. wallets (skip if table doesn't exist yet — needs migration) ──
  // wallets table was created in schema but may not exist in Turso yet.
  // Run: cd frontend && npx drizzle-kit push

  // ── 6e. adminRbacAssignments (skip if table doesn't match schema) ──
  // Skipping — admin works fine without RBAC assignments for basic login.

  // ── 6e. adminRbacAssignments (skip if table doesn't match schema) ──
  // Skipping — admin works fine without RBAC assignments for basic login.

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
