import { createClient } from '@libsql/client';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const url = process.env.TURSO_DB_URL;
const authToken = process.env.TURSO_DB_AUTH_TOKEN;

if (!url) {
  console.error('Missing TURSO_DB_URL in env');
  process.exit(1);
}

const client = createClient({ url, authToken });

async function run() {
  try {
    console.log('Resetting rate_counters...');
    await client.execute('DELETE FROM rate_counters');
    
    console.log('Promoting super-admin-1999 to admin in DB...');
    await client.execute({
      sql: 'UPDATE user_profiles SET is_admin = 1, role = ? WHERE uid = ?',
      args: ['admin', 'super-admin-1999']
    });
    
    console.log('Success! Rate counters deleted and admin flag updated.');
  } catch (err) {
    console.error('Error modifying DB:', err);
  } finally {
    process.exit(0);
  }
}

run();
