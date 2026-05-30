export const parseJsonPayload = (value: string | null | undefined): Record<string, unknown> | null => {
  const raw = String(value || '').trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
};

export const ensureD1Schema = async (db: any, schemaSql: string): Promise<void> => {
  if (!db) return;
  await db.exec(schemaSql);
};

export const readD1JsonRecord = async (
  db: any,
  table: string,
  keyColumn: string,
  keyValue: string,
): Promise<Record<string, unknown> | null> => {
  if (!db) return null;
  const row = (await db
    .prepare(`SELECT payload_json FROM ${table} WHERE ${keyColumn} = ? LIMIT 1`)
    .bind(keyValue)
    .first()) as { payload_json?: string } | null | undefined;
  return parseJsonPayload(row?.payload_json || null);
};

export const writeD1JsonRecord = async (
  db: any,
  table: string,
  keyColumn: string,
  keyValue: string,
  payload: Record<string, unknown>,
  updatedAt?: string,
): Promise<void> => {
  if (!db) return;
  await db
    .prepare(`
      INSERT INTO ${table} (${keyColumn}, payload_json, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(${keyColumn}) DO UPDATE SET
        payload_json = excluded.payload_json,
        updated_at = excluded.updated_at
    `)
    .bind(keyValue, JSON.stringify(payload), updatedAt || new Date().toISOString())
    .run();
};

export const deleteD1JsonRecord = async (
  db: any,
  table: string,
  keyColumn: string,
  keyValue: string,
): Promise<number> => {
  if (!db) return 0;
  const existing = await readD1JsonRecord(db, table, keyColumn, keyValue);
  await db.prepare(`DELETE FROM ${table} WHERE ${keyColumn} = ?`).bind(keyValue).run();
  return existing ? 1 : 0;
};

export const readD1JsonRows = async (
  db: any,
  sql: string,
  ...values: unknown[]
): Promise<Record<string, unknown>[]> => {
  if (!db) return [];
  const response = (await db.prepare(sql).bind(...values).all()) as { results?: Record<string, unknown>[] } | null | undefined;
  return Array.isArray(response?.results) ? response.results : [];
};
