import { drizzle } from 'drizzle-orm/libsql';
import { createClient } from '@libsql/client';
import * as schema from '../shared/schema';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import path from 'node:path';
import { eq, or } from 'drizzle-orm';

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
  const db = drizzle(client, { schema });

  console.log('Cleaning up existing admins...');
  
  // 1. Get existing admin UIDs
  const existingAdmins = await db.select({ uid: schema.user.id })
    .from(schema.user)
    .where(eq(schema.user.role, 'admin'))
    .all();
  const adminUids = existingAdmins.map(a => a.uid);

  if (adminUids.length > 0) {
    // 2. Delete from related Better Auth tables
    for (const uid of adminUids) {
      await db.delete(schema.session).where(eq(schema.session.userId, uid)).run();
      await db.delete(schema.account).where(eq(schema.account.userId, uid)).run();
    }
  }

  // 3. Delete existing admins from user_profiles
  await db.delete(schema.users)
    .where(or(eq(schema.users.role, 'admin'), eq(schema.users.isAdmin, true)))
    .run();

  // 4. Delete existing admins from Better Auth user table
  await db.delete(schema.user)
    .where(eq(schema.user.role, 'admin'))
    .run();

  const admins = [
    { email: 'admin1@vflow.ai', uid: 'admin_1' },
    { email: 'admin2@vflow.ai', uid: 'admin_2' },
    { email: 'admin3@vflow.ai', uid: 'admin_3' },
    { email: 'admin4@vflow.ai', uid: 'admin_4' },
  ];

  console.log('Adding 4 new admins with full permissions...');

  for (const adm of admins) {
    console.log(`Adding ${adm.email}...`);
    
    // Insert into user_profiles
    await db.insert(schema.users).values({
      uid: adm.uid,
      email: adm.email,
      displayName: `Admin ${adm.uid.split('_')[1]}`,
      isAdmin: true,
      role: 'admin',
      status: 'active',
      plan: 'scale',
      vnBalance: 0,
      vffBalance: 1000,
      monthlyFreeRemaining: 0,
      paidVfBalance: 0,
      vcFreeBalance: 0,
      vcPaidBalance: 0,
      ttsRpm: 15,
      createdAt: new Date(),
      updatedAt: new Date(),
    }).run();

    // Insert into Better Auth user table
    await db.insert(schema.user).values({
      id: adm.uid,
      name: `Admin ${adm.uid.split('_')[1]}`,
      email: adm.email,
      emailVerified: true,
      role: 'admin',
      createdAt: new Date(),
      updatedAt: new Date(),
    }).run();

    // Insert into RBAC assignments
    await db.insert(schema.adminRbacAssignments).values({
      uid: adm.uid,
      payloadJson: JSON.stringify({
        uid: adm.uid,
        role: 'super_admin',
        permissions: ALL_PERMISSIONS,
        assignedAt: new Date().toISOString(),
      }),
      updatedAt: new Date().toISOString(),
    }).run();

    // Read admin password from environment (MUST be set)
    const adminPassword = process.env.ADMIN_PASSWORD;
    if (!adminPassword) {
      console.error('ADMIN_PASSWORD environment variable is required. Set it before running this script.');
      process.exit(1);
    }
    const hashedPassword = await bcrypt.hash(adminPassword, 10);
    await db.insert(schema.account).values({
      id: crypto.randomUUID(),
      accountId: adm.email,
      providerId: 'email',
      userId: adm.uid,
      password: hashedPassword,
      createdAt: new Date(),
      updatedAt: new Date(),
    }).run();
  }

  console.log('Admin reset complete. Passwords were set from ADMIN_PASSWORD env var.');
  client.close();
}

main().catch((err) => {
  console.error('Reset failed:', err);
  process.exit(1);
});
