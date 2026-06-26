#!/usr/bin/env node
/**
 * backfill-typed-columns.mjs
 *
 * Backfill runtime script for Phase 2C blob-to-typed-columns migration.
 *
 * Extracts values from payloadJson/metadataJson blob columns into the new
 * typed columns added by migration 0010_blob_to_typed_columns.sql.
 *
 * SAFETY: All UPDATE statements use "WHERE new_col IS NULL" to be idempotent.
 * Running this script multiple times is safe — it will not overwrite data that
 * has already been written to typed columns by application code.
 *
 * Usage:
 *   node scripts/backfill-typed-columns.mjs
 *
 * Environment:
 *   TURSO_DB_URL      — Turso database URL (required)
 *   TURSO_DB_TOKEN    — Turso auth token   (required)
 */

import { createClient } from "@libsql/client";

// ─── CONFIG ──────────────────────────────────────────────────────────
const DB_URL = process.env.TURSO_DB_URL;
const DB_TOKEN = process.env.TURSO_DB_TOKEN;

if (!DB_URL || !DB_TOKEN) {
  console.error("FATAL: TURSO_DB_URL and TURSO_DB_TOKEN environment variables are required.");
  process.exit(1);
}

// ─── BACKFILL DEFINITIONS ────────────────────────────────────────────
// Each entry: { table, column, jsonPath, jsonColumn (optional, default: payload_json), cast (optional) }
const BACKFILLS = [
  // 1. accountProfiles
  { table: "account_profiles",    column: "avatar_url",      jsonPath: "$.avatar_url" },

  // 2. studioSessions
  { table: "studio_sessions",     column: "language",        jsonPath: "$.language" },
  { table: "studio_sessions",     column: "voice_id",        jsonPath: "$.voice_id" },

  // 3. studioCharacterPresets
  { table: "studio_character_presets", column: "pitch",      jsonPath: "$.pitch",   cast: "REAL" },
  { table: "studio_character_presets", column: "speed",      jsonPath: "$.speed",   cast: "REAL" },

  // 4. voiceCloneJobs
  { table: "voice_clone_jobs",    column: "progress",        jsonPath: "$.progress", cast: "INTEGER" },
  { table: "voice_clone_jobs",    column: "model_url",       jsonPath: "$.model_url" },
  { table: "voice_clone_jobs",    column: "error_message",   jsonPath: "$.error_message" },

  // 5. adminConfig
  { table: "admin_config",        column: "config_type",     jsonPath: "$.type" },
  { table: "admin_config",        column: "updated_by",      jsonPath: "$.updated_by" },

  // 6. voices (uses metadata_json instead of payload_json)
  { table: "voices",              column: "language",        jsonPath: "$.language",     jsonColumn: "metadata_json" },
  { table: "voices",              column: "tags",            jsonPath: "$.tags",         jsonColumn: "metadata_json" },
];

// ─── MAIN ────────────────────────────────────────────────────────────
let db;
try {
  db = createClient({ url: DB_URL, authToken: DB_TOKEN });

  let totalUpdated = 0;
  let totalErrors = 0;

  for (const bf of BACKFILLS) {
    const jsonCol = bf.jsonColumn || "payload_json";
    const castExpr = bf.cast ? `CAST(json_extract(${jsonCol}, '${bf.jsonPath}') AS ${bf.cast})` : `json_extract(${jsonCol}, '${bf.jsonPath}')`;

    // Step 1: Count rows that have a value in the blob but not yet in the typed column
    const countSql = `SELECT COUNT(*) AS cnt FROM ${bf.table} WHERE ${bf.column} IS NULL AND json_extract(${jsonCol}, '${bf.jsonPath}') IS NOT NULL`;
    const countResult = await db.execute(countSql);
    const pendingRows = Number(countResult.rows[0]?.cnt ?? 0);

    if (pendingRows === 0) {
      console.log(`  ${bf.table}.${bf.column}: 0 rows pending (already populated or no blob data)`);
      continue;
    }

    // Step 2: Backfill
    const updateSql = `UPDATE ${bf.table} SET ${bf.column} = ${castExpr} WHERE ${bf.column} IS NULL AND json_extract(${jsonCol}, '${bf.jsonPath}') IS NOT NULL`;
    const updateResult = await db.execute(updateSql);

    console.log(`  ${bf.table}.${bf.column}: ${pendingRows} rows backfilled (changes: ${updateResult.rowsAffected ?? pendingRows})`);
    totalUpdated += pendingRows;
  }

  // Step 3: Summary
  if (totalErrors > 0) {
    console.error(`\n⚠️  Completed with ${totalErrors} error(s). ${totalUpdated} rows updated across ${BACKFILLS.length} columns.`);
    process.exit(1);
  }

  console.log(`\n✅ Backfill complete. ${totalUpdated} rows updated across ${BACKFILLS.length} columns.`);
} catch (err) {
  console.error("FATAL: Backfill failed:", err);
  process.exit(1);
} finally {
  if (db) await db.close();
}
