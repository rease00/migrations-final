#!/usr/bin/env node

/**
 * DB Backup Script — dumps Turso database content to JSON files.
 *
 * Usage:
 *   node scripts/db-backup.mjs [output-dir]
 *
 * Environment:
 *   TURSO_DB_URL       (required) — Turso database URL
 *   TURSO_AUTH_TOKEN   (required) — Turso authentication token
 *
 * Example:
 *   TURSO_DB_URL=libsql://my-db.turso.io TURSO_AUTH_TOKEN=... node scripts/db-backup.mjs
 *
 * ── Cron Worker Deployment ──────────────────────────────────────────────
 * To run this backup on a schedule, deploy it as a Cloudflare cron Worker:
 *
 *   1. Create a new Worker in the Cloudflare dashboard
 *   2. Add `CACHE` KV namespace binding (optional, for backup tracking)
 *   3. Add `TURSO_DB_URL` and `TURSO_AUTH_TOKEN` as secrets
 *   4. Use this cron trigger: `0 0 * * *` (daily at midnight)
 *
 *   wrangler.json config (add to an existing Worker or create new):
 *   ```jsonc
 *   {
 *     "name": "vf-db-backup",
 *     "main": "scripts/db-backup.mjs",
 *     "compatibility_date": "2026-04-18",
 *     "compatibility_flags": ["nodejs_compat"],
 *     "triggers": { "crons": ["0 0 * * *"] },
 *     "vars": {
 *       "BACKUP_R2_BUCKET": "vf-db-backups"
 *     },
 *     "r2_buckets": [
 *       { "binding": "BACKUP_BUCKET", "bucket_name": "vf-db-backups" }
 *     ]
 *   }
 *   ```
 *
 *   For direct cron (non-CF), add to crontab:
 *     0 0 * * * cd /path/to/project && TURSO_DB_URL=... TURSO_AUTH_TOKEN=... node scripts/db-backup.mjs
 */

import { createClient } from '@libsql/client';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const outputDir = process.argv[2] || './db-backups';
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupDir = join(outputDir, `backup-${timestamp}`);

async function main() {
  const url = process.env.TURSO_DB_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;

  if (!url || !authToken) {
    console.error('ERROR: TURSO_DB_URL and TURSO_AUTH_TOKEN env vars required');
    process.exit(1);
  }

  const db = createClient({ url, authToken });
  mkdirSync(backupDir, { recursive: true });

  // Get all tables
  const tables = await db.execute({
    sql: "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__drizzle_%' ORDER BY name",
    args: []
  });

  let totalRows = 0;
  for (const row of tables.rows) {
    const tableName = String(row.name);
    try {
      const result = await db.execute({ sql: `SELECT * FROM "${tableName}"`, args: [] });
      const data = result.rows.map(r => Object.fromEntries(
        Object.entries(r).map(([k, v]) => [k, v instanceof ArrayBuffer ? Buffer.from(v).toString('base64') : v])
      ));
      writeFileSync(join(backupDir, `${tableName}.json`), JSON.stringify(data, null, 2));
      totalRows += data.length;
      console.log(`  ✓ ${tableName}: ${data.length} rows`);
    } catch (err) {
      console.warn(`  ✗ ${tableName}: ${err.message}`);
    }
  }

  console.log(`\nBackup complete: ${backupDir}`);
  console.log(`Total tables: ${tables.rows.length}, Total rows: ${totalRows}`);
}

main().catch(err => { console.error(err); process.exit(1); });
