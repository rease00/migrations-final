import { createClient } from '@libsql/client';
import dotenv from 'dotenv';
import path from 'path';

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
    const res = await client.execute('SELECT * FROM rate_counters');
    console.log('--- RATE COUNTERS ---');
    console.log(res.rows);
    
    const usersRes = await client.execute('SELECT uid, email, is_admin, role FROM user_profiles');
    console.log('--- USER PROFILES ---');
    console.log(usersRes.rows);
  } catch (err) {
    console.error('Error querying DB:', err);
  } finally {
    process.exit(0);
  }
}

run();
