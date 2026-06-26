#!/usr/bin/env node

/**
 * Turso → R2 Compressed Backup Script
 *
 * Connects to Turso, exports auth/entitlement tables as JSON, compresses
 * with gzip level-9, uploads to R2 at backups/turso/YYYY-MM-DD.json.gz,
 * and prunes backups older than 90 days.
 *
 * Can run standalone (Node) or be imported by the Cloudflare cron worker.
 *
 * Usage (standalone):
 *   TURSO_DB_URL=libsql://xxx.turso.io \
 *   TURSO_AUTH_TOKEN=xxx \
 *   node scripts/turso-backup.mjs
 *
 * Env vars accepted:
 *   TURSO_DB_URL        – libsql URL (required)
 *   TURSO_AUTH_TOKEN    – auth token (required, also accepts TURSO_DB_TOKEN)
 *   BACKUP_R2_BUCKET    – R2 bucket name for standalone uploads (optional)
 *   BACKUP_RETENTION_DAYS – days to keep (default 90)
 */

import { createClient } from '@libsql/client';
import { gzipSync } from 'node:zlib';

// ── Tables to export (ALL user-facing tables — covers every table in schema) ─
// NOTE: admin_records, admin_config, kv_store, and rate_counters are excluded
// as they contain system/config data, not user data. Add them back if needed.
const TABLES = [
  // ── Better-Auth core ─────────────────────────────────────────
  'user',
  'session',
  'account',
  'verification',

  // ── Account & profiles ───────────────────────────────────────
  'user_profiles',
  'account_profiles',
  'account_entitlements',
  'account_generation_history',
  'account_characters',
  'account_notification_preferences',
  'account_notification_inbox',
  'account_support_conversations',
  'account_support_messages',
  'account_user_id_index',

  // ── Studio & generation ──────────────────────────────────────
  'studio_sessions',
  'studio_generations',
  'studio_character_presets',
  'studio_queue',
  'generations',
  'tts_generation_history',

  // ── Voices & voice clone ─────────────────────────────────────
  'voices',
  'voice_clone_jobs',
  'voice_clone_artifacts',
  'voice_clone_consent',
  'watermark_metadata',
  'watermark_branding',

  // ── Billing & payments ───────────────────────────────────────
  'billing_operations',
  'billing_coupon_redemptions',
  'billing_coupons',
  'billing_stripe_customers',
  'billing_wallet_transactions',
  'billing_webhook_events',
  'wallets',
  'transactions',
  'monthly_tokens',

  // ── Content & publishing ─────────────────────────────────────
  'books',
  'chapters',
  'published_books',
  'published_books_store',
  'published_chapters',
  'published_imports',

  // ── Library ──────────────────────────────────────────────────
  'library_books_cache',
  'library_reader_preferences',
  'library_reader_progress',
  'library_reader_sessions',
  'reader_legal_ack',

  // ── Jobs & domains ───────────────────────────────────────────
  'domain_jobs',
  'audio_novel_jobs',

  // ── Admin (RBAC + audit) ────────────────────────────────────
  'admin_rbac_assignments',
  'admin_audit_events',
];

const RETENTION_DAYS = Number(process.env.BACKUP_RETENTION_DAYS || 90);

// ── Helpers ──────────────────────────────────────────────────────────────

/**
 * Serialise a single libsql row, converting binary columns to base64.
 */
function serialiseRow(row) {
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    if (v instanceof ArrayBuffer || v instanceof Uint8Array) {
      out[k] = Buffer.from(v).toString('base64');
    } else {
      out[k] = v;
    }
  }
  return out;
}

/**
 * Export all target tables from Turso. Returns { payload, stats }.
 * payload is the full JSON-ready object; stats per table.
 */
export async function exportTables(db) {
  const payload = {};
  const stats = [];

  for (const table of TABLES) {
    try {
      const result = await db.execute({ sql: `SELECT * FROM "${table}"`, args: [] });
      const rows = result.rows.map(serialiseRow);
      payload[table] = rows;
      stats.push({ table, rows: rows.length, ok: true });
    } catch (err) {
      payload[table] = [];
      stats.push({ table, rows: 0, ok: false, error: err.message });
    }
  }

  return { payload, stats };
}

/**
 * Compress a JSON payload to gzip (level 9). Returns Buffer.
 */
export function compressPayload(payload) {
  const json = JSON.stringify(payload);
  const originalSize = Buffer.byteLength(json, 'utf8');
  const compressed = gzipSync(Buffer.from(json, 'utf8'), { level: 9 });
  return { compressed, originalSize, compressedSize: compressed.length };
}

/**
 * Build the R2 key for today's backup.
 */
export function buildR2Key(date = new Date()) {
  const iso = date.toISOString().slice(0, 10); // YYYY-MM-DD
  return `backups/turso/${iso}.json.gz`;
}

/**
 * Build a Date object that is `days` ago.
 */
function daysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
}

// ── Main backup logic (exported for use by the cron worker) ──────────────

/**
 * Run the full backup pipeline. Accepts a Turso client and an optional
 * R2 bucket-like object (Cloudflare R2 bucket binding).
 *
 * @param {object} db          – libsql Client
 * @param {object} [r2Bucket]  – R2Bucket binding (Cloudflare Worker env)
 * @returns {object}           – summary report
 */
export async function runBackup(db, r2Bucket) {
  const startedAt = Date.now();

  // 1. Export tables
  console.log('[backup] Exporting tables…');
  const { payload, stats } = await exportTables(db);

  // 2. Compress
  console.log('[backup] Compressing…');
  const { compressed, originalSize, compressedSize } = compressPayload(payload);
  const ratio = originalSize > 0
    ? ((1 - compressedSize / originalSize) * 100).toFixed(1)
    : '0.0';

  // 3. Upload to R2
  const key = buildR2Key();
  if (r2Bucket) {
    console.log(`[backup] Uploading to R2: ${key} (${compressedSize} bytes)`);
    await r2Bucket.put(key, compressed, {
      httpMetadata: {
        contentType: 'application/gzip',
        contentEncoding: 'gzip',
      },
    });
  } else {
    console.log(`[backup] No R2 bucket provided — skipping upload (${compressedSize} bytes in memory)`);
  }

  // 4. Prune old backups
  if (r2Bucket) {
    console.log(`[backup] Pruning backups older than ${RETENTION_DAYS} days…`);
    const cutoff = daysAgo(RETENTION_DAYS);
    const listed = await r2Bucket.list({ prefix: 'backups/turso/' });
    let pruned = 0;
    for (const obj of listed.objects) {
      // Extract date from key: backups/turso/YYYY-MM-DD.json.gz
      const match = obj.key.match(/(\d{4}-\d{2}-\d{2})\.json\.gz$/);
      if (match) {
        const fileDate = new Date(match[1] + 'T03:00:00Z');
        if (fileDate < cutoff) {
          await r2Bucket.delete(obj.key);
          pruned++;
          console.log(`  ✗ pruned ${obj.key}`);
        }
      }
    }
    console.log(`[backup] Pruned ${pruned} old backup(s)`);
  }

  const elapsedMs = Date.now() - startedAt;
  const totalRows = stats.reduce((s, t) => s + t.rows, 0);
  const failedTables = stats.filter(t => !t.ok);

  const report = {
    timestamp: new Date().toISOString(),
    r2Key: key,
    tables: stats,
    totalRows,
    originalSize,
    compressedSize,
    compressionRatio: `${ratio}%`,
    elapsedMs,
    failedTables: failedTables.length,
  };

  console.log('\n┌──────────────────────────────────────────┐');
  console.log('│         BACKUP COMPLETE                   │');
  console.log('├──────────────────────────────────────────┤');
  console.log(`│ Tables:    ${TABLES.length} target, ${failedTables.length} failed`);
  console.log(`│ Rows:      ${totalRows}`);
  console.log(`│ Original:  ${(originalSize / 1024).toFixed(1)} KB`);
  console.log(`│ Compressed:${(compressedSize / 1024).toFixed(1)} KB (${ratio}% reduction)`);
  console.log(`│ R2 key:    ${key}`);
  console.log(`│ Elapsed:   ${elapsedMs}ms`);
  console.log('└──────────────────────────────────────────┘');

  for (const t of stats) {
    const icon = t.ok ? '✓' : '✗';
    console.log(`  ${icon} ${t.table}: ${t.rows} rows${t.error ? ` (${t.error})` : ''}`);
  }

  return report;
}

// ── Standalone entry point ───────────────────────────────────────────────
const isMainModule = process.argv[1]?.includes('turso-backup');

if (isMainModule) {
  const url = process.env.TURSO_DB_URL;
  const token = process.env.TURSO_AUTH_TOKEN || process.env.TURSO_DB_TOKEN;

  if (!url || !token) {
    console.error('ERROR: TURSO_DB_URL and TURSO_AUTH_TOKEN env vars required');
    process.exit(1);
  }

  const db = createClient({ url, authToken: token });
  try {
    await runBackup(db);
  } finally {
    db.close?.();
  }
}
