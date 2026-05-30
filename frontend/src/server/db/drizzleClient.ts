import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import { createClient } from '@libsql/client';
import * as schema from './schema';

import fs from 'node:fs';
import path from 'node:path';

export type DrizzleDb = LibSQLDatabase<typeof schema>;

let _drizzle: DrizzleDb | null = null;

function loadEnvFiles() {
  const envPaths = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '.env.local'),
    path.resolve(process.cwd(), '../.env'),
    path.resolve(process.cwd(), '../.env.local'),
  ];
  for (const envPath of envPaths) {
    if (fs.existsSync(envPath)) {
      try {
        const content = fs.readFileSync(envPath, 'utf8');
        for (const line of content.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) continue;
          const idx = trimmed.indexOf('=');
          if (idx <= 0) continue;
          const key = trimmed.slice(0, idx).trim();
          const val = trimmed.slice(idx + 1).trim();
          const unquoted = (
            (val.startsWith('"') && val.endsWith('"')) ||
            (val.startsWith("'") && val.endsWith("'"))
          ) ? val.slice(1, -1) : val;
          if (!process.env[key]) {
            process.env[key] = unquoted;
          }
        }
      } catch (e) {
        console.error(`Failed to load env file ${envPath}:`, e);
      }
    }
  }
}

export function getDrizzleDb(urlOverride?: string, tokenOverride?: string): DrizzleDb {
  if (_drizzle && !urlOverride) return _drizzle;

  loadEnvFiles();

  const url = urlOverride || process.env.TURSO_DATABASE_URL || process.env.TURSO_DB_URL || '';
  const authToken = tokenOverride || process.env.TURSO_AUTH_TOKEN || process.env.TURSO_DB_AUTH_TOKEN || '';

  if (!url) {
    throw new Error('TURSO_DATABASE_URL not configured.');
  }

  const client = createClient({ url, authToken });
  const dbInstance = drizzle(client, { schema });
  if (!urlOverride) {
    _drizzle = dbInstance;
  }
  return dbInstance;
}

// Proxy-backed lazy initializer to prevent module-evaluation-time crashes on Workers
export const db = new Proxy({} as DrizzleDb, {
  get(target, prop, receiver) {
    const database = getDrizzleDb();
    return Reflect.get(database, prop, receiver);
  }
});
