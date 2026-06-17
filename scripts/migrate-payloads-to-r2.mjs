#!/usr/bin/env node

/**
 * migrate-payloads-to-r2.mjs
 *
 * Migrates payload_json data from Turso to Cloudflare R2 (vflow-payloads bucket).
 * Each row's payload_json is stored as a JSON file in R2, and the r2_key column
 * in Turso is updated to point to it.
 *
 * ── Tables Migrated ──────────────────────────────────────────────────
 *  admin_records            PK: (collection, record_id)
 *  admin_audit_events       PK: event_id
 *  billing_webhook_events   PK: id
 *  voice_clone_jobs         PK: id
 *  studio_generations       PK: id
 *  tts_generation_history   PK: id  (key pattern: uid/id)
 *  account_support_conversations PK: conversation_id
 *  account_profiles         PK: uid
 *  account_characters       PK: (uid, char_id)
 *  billing_operations       PK: id
 *
 * ── Prerequisites ────────────────────────────────────────────────────
 *  1. Run scripts/add-r2-key-columns.sql on Turso first
 *  2. Set env vars (see bottom of file for --help)
 *
 * ── Usage ────────────────────────────────────────────────────────────
 *   node scripts/migrate-payloads-to-r2.mjs                    # forward migrate
 *   node scripts/migrate-payloads-to-r2.mjs --dry-run           # preview only
 *   node scripts/migrate-payloads-to-r2.mjs --rollback          # R2 → Turso
 *   node scripts/migrate-payloads-to-r2.mjs --table admin_records  # single table
 *   node scripts/migrate-payloads-to-r2.mjs --batch-size 50       # custom batch
 *   node scripts/migrate-payloads-to-r2.mjs --table '*'           # all tables
 */

import { createClient } from '@libsql/client/web';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';

// ─── CLI Flags ──────────────────────────────────────────────────────

const DRY_RUN = process.argv.includes('--dry-run');
const ROLLBACK = process.argv.includes('--rollback');
const HELP = process.argv.includes('--help') || process.argv.includes('-h');

const tableFlagIdx = process.argv.indexOf('--table');
const SINGLE_TABLE = tableFlagIdx !== -1 ? process.argv[tableFlagIdx + 1] : null;

const batchSizeFlagIdx = process.argv.indexOf('--batch-size');
const BATCH_SIZE = batchSizeFlagIdx !== -1 ? parseInt(process.argv[batchSizeFlagIdx + 1], 10) : 100;

if (HELP) {
  console.log(`
╔══════════════════════════════════════════════════════════════════════╗
║  V-Flow AI — Turso → R2 Payload Migration Script                   ║
╚══════════════════════════════════════════════════════════════════════╝

Usage:
  node scripts/migrate-payloads-to-r2.mjs [flags]

Flags:
  --dry-run         Preview what would be migrated without writing
  --rollback        Read from R2, write back to Turso payload_json
  --table <name>    Migrate only a specific table (or '*' for all)
  --batch-size <n>  Rows per batch (default: 100)
  --help, -h        Show this help

Required env vars:
  TURSO_DB_URL            Turso database URL (libsql://...)
  TURSO_DB_TOKEN          Turso auth token
  CLOUDFLARE_ACCOUNT_ID   Cloudflare account ID
  CLOUDFLARE_API_TOKEN    Cloudflare API token with R2 write permissions
  R2_BUCKET_NAME          R2 bucket name (default: vflow-payloads)
  R2_ACCESS_KEY_ID        R2 S3-compatible access key ID
  R2_SECRET_ACCESS_KEY    R2 S3-compatible secret access key

Examples:
  node scripts/migrate-payloads-to-r2.mjs --dry-run
  node scripts/migrate-payloads-to-r2.mjs --table admin_records
  node scripts/migrate-payloads-to-r2.mjs --rollback --table billing_webhook_events
`);
  process.exit(0);
}

// ─── Environment Validation ─────────────────────────────────────────

const TURSO_DB_URL = process.env.TURSO_DB_URL;
const TURSO_DB_TOKEN = process.env.TURSO_DB_TOKEN;
const CF_ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID;
const CF_API_TOKEN = process.env.CLOUDFLARE_API_TOKEN;
const R2_BUCKET = process.env.R2_BUCKET_NAME || 'vflow-payloads';
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID;
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY;

function validateEnv() {
  const missing = [];
  if (!TURSO_DB_URL) missing.push('TURSO_DB_URL');
  if (!TURSO_DB_TOKEN) missing.push('TURSO_DB_TOKEN');
  if (!R2_ACCESS_KEY_ID) missing.push('R2_ACCESS_KEY_ID');
  if (!R2_SECRET_ACCESS_KEY) missing.push('R2_SECRET_ACCESS_KEY');

  if (missing.length > 0) {
    console.error(`\n❌ Missing required environment variables:\n   ${missing.join('\n   ')}\n`);
    console.error('Run with --help for usage info.');
    process.exit(1);
  }
}

validateEnv();

// ─── Table Definitions ──────────────────────────────────────────────
// Each entry: { tableName, idColumns, r2Prefix }
// idColumns defines how to construct the R2 key for each row.

const TABLE_DEFS = [
  {
    tableName: 'admin_records',
    idColumns: ['collection', 'record_id'],
    r2Prefix: 'payloads/admin_records',
    keyFn: (row) => `payloads/admin_records/${row.collection}/${row.record_id}.json`,
  },
  {
    tableName: 'admin_audit_events',
    idColumns: ['event_id'],
    r2Prefix: 'payloads/admin_audit_events',
    keyFn: (row) => `payloads/admin_audit_events/${row.event_id}.json`,
  },
  {
    tableName: 'billing_webhook_events',
    idColumns: ['id'],
    r2Prefix: 'payloads/billing_webhook_events',
    keyFn: (row) => `payloads/billing_webhook_events/${row.id}.json`,
  },
  {
    tableName: 'voice_clone_jobs',
    idColumns: ['id'],
    r2Prefix: 'payloads/voice_clone_jobs',
    keyFn: (row) => `payloads/voice_clone_jobs/${row.id}.json`,
  },
  {
    tableName: 'studio_generations',
    idColumns: ['id'],
    r2Prefix: 'payloads/studio_generations',
    keyFn: (row) => `payloads/studio_generations/${row.id}.json`,
  },
  {
    tableName: 'tts_generation_history',
    idColumns: ['id'],
    r2Prefix: 'payloads/tts_generation_history',
    keyFn: (row) => `payloads/tts_generation_history/${row.user_id}/${row.id}.json`,
  },
  {
    tableName: 'account_support_conversations',
    idColumns: ['conversation_id'],
    r2Prefix: 'payloads/account_support_conversations',
    keyFn: (row) => `payloads/account_support_conversations/${row.conversation_id}.json`,
  },
  {
    tableName: 'account_profiles',
    idColumns: ['uid'],
    r2Prefix: 'payloads/account_profiles',
    keyFn: (row) => `payloads/account_profiles/${row.uid}.json`,
  },
  {
    tableName: 'account_characters',
    idColumns: ['uid', 'char_id'],
    r2Prefix: 'payloads/account_characters',
    keyFn: (row) => `payloads/account_characters/${row.uid}/${row.char_id}.json`,
  },
  {
    tableName: 'billing_operations',
    idColumns: ['id'],
    r2Prefix: 'payloads/billing_operations',
    keyFn: (row) => `payloads/billing_operations/${row.id}.json`,
  },
];

// ─── S3-Compatible R2 Client ────────────────────────────────────────

function createR2Client() {
  return new S3Client({
    region: 'auto',
    endpoint: `https://${CF_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY,
    },
  });
}

async function r2Put(r2Client, key, body) {
  await r2Client.send(new PutObjectCommand({
    Bucket: R2_BUCKET,
    Key: key,
    Body: typeof body === 'string' ? body : JSON.stringify(body),
    ContentType: 'application/json',
    Metadata: { 'migrated-from': 'turso', 'migration-ts': new Date().toISOString() },
  }));
}

async function r2Get(r2Client, key) {
  const resp = await r2Client.send(new GetObjectCommand({ Bucket: R2_BUCKET, Key: key }));
  return await resp.Body.transformToString();
}

// ─── Turso Helpers ──────────────────────────────────────────────────

function createTursoClient() {
  return createClient({ url: TURSO_DB_URL, authToken: TURSO_DB_TOKEN });
}

// ─── Migration Logic ────────────────────────────────────────────────

function serializePayload(value) {
  if (value === null || value === undefined) return '{}';
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
}

function deserializePayload(value) {
  if (typeof value === 'string') {
    try { return JSON.parse(value); } catch { return value; }
  }
  return value;
}

async function migrateForward(db, r2Client, tableDef) {
  const { tableName, idColumns, keyFn } = tableDef;
  let offset = 0;
  let totalMigrated = 0;
  let totalSkipped = 0;
  let totalErrors = 0;
  const errors = [];

  console.log(`\n📦 Table: ${tableName}`);
  console.log(`   Key pattern: ${keyFn({ [idColumns[0]]: '<id>' })}`);
  console.log(`   Batch size: ${BATCH_SIZE}`);

  while (true) {
    // Fetch batch — only rows where r2_key IS NULL (not yet migrated)
    const result = await db.execute({
      sql: `SELECT * FROM "${tableName}" WHERE r2_key IS NULL LIMIT ? OFFSET ?`,
      args: [BATCH_SIZE, offset],
    });

    const rows = result.rows;
    if (rows.length === 0) break;

    console.log(`   📄 Batch ${Math.floor(offset / BATCH_SIZE) + 1}: ${rows.length} rows (offset ${offset})`);

    for (const row of rows) {
      try {
        const payloadRaw = row.payload_json;
        if (payloadRaw === null || payloadRaw === '{}' || payloadRaw === '""') {
          // Skip empty payloads — still mark as migrated with empty R2 key
          const r2Key = keyFn(row);
          if (!DRY_RUN) {
            await db.execute({
              sql: `UPDATE "${tableName}" SET r2_key = ? WHERE ${idColumns.map(c => `"${c}" = ?`).join(' AND ')}`,
              args: [r2Key, ...idColumns.map(c => row[c])],
            });
          }
          totalSkipped++;
          continue;
        }

        const r2Key = keyFn(row);
        const payload = serializePayload(payloadRaw);

        if (!DRY_RUN) {
          // 1. Write to R2
          await r2Put(r2Client, r2Key, payload);

          // 2. Update Turso r2_key (keep payload_json for now — cleared in separate pass)
          await db.execute({
            sql: `UPDATE "${tableName}" SET r2_key = ? WHERE ${idColumns.map(c => `"${c}" = ?`).join(' AND ')}`,
            args: [r2Key, ...idColumns.map(c => row[c])],
          });
        }

        totalMigrated++;
      } catch (err) {
        totalErrors++;
        const idVals = idColumns.map(c => row[c]).join('/');
        const errMsg = `   ❌ ${tableName}/${idVals}: ${err.message}`;
        console.error(errMsg);
        errors.push({ table: tableName, id: idVals, error: err.message });
      }
    }

    offset += BATCH_SIZE;
  }

  console.log(`   ✅ Done: ${totalMigrated} migrated, ${totalSkipped} skipped (empty), ${totalErrors} errors`);

  return { table: tableName, migrated: totalMigrated, skipped: totalSkipped, errors: totalErrors, errorDetails: errors };
}

async function migrateRollback(db, r2Client, tableDef) {
  const { tableName, idColumns, keyFn } = tableDef;
  let offset = 0;
  let totalRestored = 0;
  let totalErrors = 0;
  const errors = [];

  console.log(`\n🔄 Rollback Table: ${tableName}`);

  while (true) {
    const result = await db.execute({
      sql: `SELECT * FROM "${tableName}" WHERE r2_key IS NOT NULL AND r2_key != '' LIMIT ? OFFSET ?`,
      args: [BATCH_SIZE, offset],
    });

    const rows = result.rows;
    if (rows.length === 0) break;

    console.log(`   📄 Batch ${Math.floor(offset / BATCH_SIZE) + 1}: ${rows.length} rows (offset ${offset})`);

    for (const row of rows) {
      try {
        const r2Key = row.r2_key;
        if (!r2Key) continue;

        if (!DRY_RUN) {
          // 1. Read from R2
          const raw = await r2Get(r2Client, r2Key);
          const payload = deserializePayload(raw);

          // 2. Write back to payload_json and clear r2_key
          await db.execute({
            sql: `UPDATE "${tableName}" SET payload_json = ?, r2_key = NULL WHERE ${idColumns.map(c => `"${c}" = ?`).join(' AND ')}`,
            args: [typeof payload === 'string' ? payload : JSON.stringify(payload), ...idColumns.map(c => row[c])],
          });
        }

        totalRestored++;
      } catch (err) {
        totalErrors++;
        const idVals = idColumns.map(c => row[c]).join('/');
        console.error(`   ❌ ${tableName}/${idVals}: ${err.message}`);
        errors.push({ table: tableName, id: idVals, error: err.message });
      }
    }

    offset += BATCH_SIZE;
  }

  console.log(`   ✅ Done: ${totalRestored} restored, ${totalErrors} errors`);
  return { table: tableName, restored: totalRestored, errors: totalErrors, errorDetails: errors };
}

// ─── Report ──────────────────────────────────────────────────────────

function printReport(results, mode) {
  const divider = '═'.repeat(70);
  console.log(`\n${divider}`);
  console.log(`  📊 ${mode} Report`);
  console.log(divider);

  let totalErrors = 0;
  for (const r of results) {
    const icon = r.errors > 0 ? '⚠️ ' : '✅';
    if (mode === 'MIGRATE') {
      console.log(`  ${icon} ${r.table.padEnd(40)} migrated: ${String(r.migrated).padStart(6)}  skipped: ${String(r.skipped).padStart(4)}  errors: ${r.errors}`);
    } else {
      console.log(`  ${icon} ${r.table.padEnd(40)} restored: ${String(r.restored).padStart(6)}  errors: ${r.errors}`);
    }
    totalErrors += r.errors;
  }

  console.log(divider);
  console.log(`  Mode:      ${DRY_RUN ? '🔍 DRY RUN (no changes written)' : '⚡ LIVE'}`);
  console.log(`  Errors:    ${totalErrors}`);

  if (totalErrors > 0) {
    console.log('\n  ⚠️  Error details:');
    for (const r of results) {
      for (const e of r.errorDetails) {
        console.log(`     - ${e.table}/${e.id}: ${e.error}`);
      }
    }
  }

  console.log(`\n${divider}\n`);
}

// ─── Main ───────────────────────────────────────────────────────────

async function main() {
  const startTime = Date.now();
  const mode = ROLLBACK ? 'ROLLBACK' : 'MIGRATE';

  console.log(`\n╔══════════════════════════════════════════════════════════════════════╗`);
  console.log(`║  V-Flow AI — Turso ↔ R2 Payload ${mode}                               ║`);
  console.log(`╚══════════════════════════════════════════════════════════════════════╝`);
  console.log(`  Bucket:    ${R2_BUCKET}`);
  console.log(`  Database:  ${TURSO_DB_URL}`);
  console.log(`  Mode:      ${DRY_RUN ? '🔍 DRY RUN' : '⚡ LIVE'}`);
  console.log(`  Direction: ${ROLLBACK ? 'R2 → Turso' : 'Turso → R2'}`);
  console.log(`  Batch:     ${BATCH_SIZE} rows`);

  // Filter tables if --table is specified
  let tables = TABLE_DEFS;
  if (SINGLE_TABLE && SINGLE_TABLE !== '*') {
    tables = TABLE_DEFS.filter(t => t.tableName === SINGLE_TABLE);
    if (tables.length === 0) {
      console.error(`\n❌ Unknown table: ${SINGLE_TABLE}`);
      console.error(`   Available: ${TABLE_DEFS.map(t => t.tableName).join(', ')}`);
      process.exit(1);
    }
  }

  const db = createTursoClient();
  const r2Client = createR2Client();
  const results = [];

  try {
    // Verify r2_key columns exist
    console.log('\n🔍 Checking r2_key columns...');
    for (const t of tables) {
      try {
        await db.execute({ sql: `SELECT r2_key FROM "${t.tableName}" LIMIT 0`, args: [] });
        process.stdout.write(`   ✅ ${t.tableName}\n`);
      } catch (err) {
        console.error(`   ❌ ${t.tableName}: r2_key column missing — run add-r2-key-columns.sql first`);
        process.exit(1);
      }
    }

    // Run migration/rollback for each table
    for (const tableDef of tables) {
      try {
        const result = ROLLBACK
          ? await migrateRollback(db, r2Client, tableDef)
          : await migrateForward(db, r2Client, tableDef);
        results.push(result);
      } catch (err) {
        console.error(`\n❌ Fatal error on ${tableDef.tableName}: ${err.message}`);
        results.push({
          table: tableDef.tableName,
          migrated: 0, skipped: 0, restored: 0, errors: 1,
          errorDetails: [{ table: tableDef.tableName, id: '*', error: err.message }],
        });
      }
    }

    // Print summary
    printReport(results, mode);

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`  ⏱  Completed in ${elapsed}s\n`);
  } finally {
    db.close?.();
  }
}

main().catch((err) => {
  console.error(`\n💥 Fatal error: ${err.message}`);
  console.error(err.stack);
  process.exit(1);
});
