import { createClient } from '@libsql/client';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const ALL_PERMISSIONS = [
  "users.read", "users.write", "coupons.read", "coupons.write",
  "billing.read", "billing.write", "ops.read", "ops.mutate",
  "guardian.read", "guardian.mutate", "analytics.read", "audit.read",
  "alerts.read", "alerts.write", "scheduler.read", "scheduler.write",
  "rbac.read", "rbac.write", "teams.read", "teams.write",
  "support.read", "support.reply", "support.ai.review", "support.ai.config",
];

async function main() {
  const url = process.env.TURSO_DB_URL || 'file:backend/dev.db';
  const authToken = process.env.TURSO_DB_AUTH_TOKEN;

  if (!url) {
    console.error('TURSO_DB_URL is not set');
    process.exit(1);
  }

  const client = createClient({ url, authToken });

  console.log('Cleaning up existing admins...');
  
  // 1. Get existing admin UIDs
  const existingAdminsResult = await client.execute({
    sql: 'SELECT id FROM user WHERE role = ?',
    args: ['admin'],
  });
  const adminUids = existingAdminsResult.rows.map((r: any) => r.id as string);

  if (adminUids.length > 0) {
    // 2. Delete from related Better Auth tables
    for (const uid of adminUids) {
      await client.execute({ sql: 'DELETE FROM session WHERE user_id = ?', args: [uid] });
      await client.execute({ sql: 'DELETE FROM account WHERE user_id = ?', args: [uid] });
    }
  }

  // 3. Delete existing admins from user_profiles
  await client.execute({
    sql: "DELETE FROM user_profiles WHERE role = 'admin' OR is_admin = 1",
    args: [],
  });

  // 4. Delete existing admins from Better Auth user table
  await client.execute({
    sql: "DELETE FROM user WHERE role = 'admin'",
    args: [],
  });

  const admins = [
    { email: 'admin1@vflow.ai', uid: 'admin_1' },
    { email: 'admin2@vflow.ai', uid: 'admin_2' },
    { email: 'admin3@vflow.ai', uid: 'admin_3' },
    { email: 'admin4@vflow.ai', uid: 'admin_4' },
  ];

  console.log('Adding 4 new admins with full permissions...');

  const now = new Date();
  const nowIso = now.toISOString();

  for (const adm of admins) {
    console.log(`Adding ${adm.email}...`);
    
    // Insert into user_profiles
    await client.execute({
      sql: `INSERT INTO user_profiles (uid, email, display_name, is_admin, role, status, plan, vff_balance, paid_vf_balance, vc_free_balance, vc_paid_balance, monthly_free_remaining, tts_rpm, created_at, updated_at)
            VALUES (?, ?, ?, 1, 'admin', 'active', 'scale', 1000, 0, 0, 0, 0, 15, ?, ?)`,
      args: [adm.uid, adm.email, `Admin ${adm.uid.split('_')[1]}`, now, now],
    });

    // Insert into Better Auth user table
    await client.execute({
      sql: `INSERT INTO user (id, name, email, email_verified, role, created_at, updated_at)
            VALUES (?, ?, ?, 1, 'admin', ?, ?)`,
      args: [adm.uid, `Admin ${adm.uid.split('_')[1]}`, adm.email, now, now],
    });

    // Insert into RBAC assignments
    await client.execute({
      sql: `INSERT INTO admin_rbac_assignments (uid, payload_json, updated_at) VALUES (?, ?, ?)`,
      args: [
        adm.uid,
        JSON.stringify({
          uid: adm.uid,
          role: 'super_admin',
          permissions: ALL_PERMISSIONS,
          assignedAt: nowIso,
        }),
        nowIso,
      ],
    });

    // Read admin password from environment (MUST be set)
    const adminPassword = process.env.ADMIN_PASSWORD;
    if (!adminPassword) {
      console.error('ADMIN_PASSWORD environment variable is required. Set it before running this script.');
      process.exit(1);
    }
    const hashedPassword = await bcrypt.hash(adminPassword, 10);
    await client.execute({
      sql: `INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at)
            VALUES (?, ?, 'email', ?, ?, ?, ?)`,
      args: [crypto.randomUUID(), adm.email, adm.uid, hashedPassword, now, now],
    });
  }

  console.log('Admin reset complete. Passwords were set from ADMIN_PASSWORD env var.');
  client.close();
}

main().catch((err) => {
  console.error('Reset failed:', err);
  process.exit(1);
});
