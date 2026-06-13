import { drizzle } from 'drizzle-orm/libsql';
import { createClient } from '@libsql/client';
import * as schema from '../shared/schema';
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
  const db = drizzle(client, { schema });

  const adminUid = process.env.ADMIN_UID || 'admin1';
  const adminEmail = process.env.ADMIN_EMAIL || 'admin1@vflowai.com';

  console.log(`Seeding super admin: ${adminEmail} (UID: ${adminUid}) into ${url}...`);

  // Insert user profile (without wallet fields)
  await db.insert(schema.users).values({
    uid: adminUid,
    email: adminEmail,
    displayName: 'Super Admin',
    isAdmin: true,
    role: 'admin',
    status: 'active',
    plan: 'scale',
    createdAt: new Date(),
    updatedAt: new Date(),
  }).onConflictDoUpdate({
    target: schema.users.uid,
    set: {
      email: adminEmail,
      isAdmin: true,
      role: 'admin',
      plan: 'scale',
      updatedAt: new Date(),
    }
  });

  // Insert wallet record
  await db.insert(schema.wallets).values({
    uid: adminUid,
    vnBalance: 0,
    vffBalance: 1000, // 1k VF bonus
    monthlyFreeRemaining: 0,
    paidVfBalance: 0,
    vcFreeBalance: 0,
    vcPaidBalance: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  }).onConflictDoUpdate({
    target: schema.wallets.uid,
    set: {
      vffBalance: 1000,
      updatedAt: new Date(),
    }
  });

  console.log('Super admin seeded successfully.');
  client.close();
}

main().catch((err) => {
  console.error('Seeding failed:', err);
  process.exit(1);
});
