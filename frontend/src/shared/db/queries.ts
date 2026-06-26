import type { Client, InStatement, InArgs, InValue } from '@libsql/client/web';
import { executeWithTimeout } from '../db/client';

type Db = Client;

// ── InStatement Factory ────────────────────────────────────────────────
// Creates an InStatement from a SQL string and args.
// NOTE: @libsql/client/web does NOT support .prepare() for pre-compiling
// statement objects. The libsql WASM driver has its own internal statement
// cache (based on SQL text), so maintaining a separate cache here would
// be redundant. A fresh InStatement is created each call and the driver
// handles deduplication efficiently.
function makeStatement(sql: string, args: InArgs): InStatement {
  return { sql, args };
}

// ── Query Helpers ───────────────────────────────────────────────────────

export async function queryRow<T>(db: Db, sql: string, args?: InArgs): Promise<T | undefined> {
  const result = await executeWithTimeout(sql, args, { db });
  return result.rows[0] as T | undefined;
}

export async function queryRows<T>(db: Db, sql: string, args?: InArgs): Promise<T[]> {
  const result = await executeWithTimeout(sql, args, { db });
  return result.rows as T[];
}

export async function execute(
  db: Db,
  sql: string,
  args?: InArgs,
): Promise<{ changes: number; lastInsertRowid?: bigint | undefined }> {
  const result = await executeWithTimeout(sql, args, { db });
  return { changes: Number(result.rowsAffected), lastInsertRowid: result.lastInsertRowid };
}

export async function transaction<T>(db: Db, fn: () => Promise<T>): Promise<T> {
  await db.execute('BEGIN IMMEDIATE');
  try {
    const result = await fn();
    await db.execute('COMMIT');
    return result;
  } catch (e) {
    await db.execute('ROLLBACK');
    throw e;
  }
}
