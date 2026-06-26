import { getTursoClient } from "@/shared/db/client";
import type { Client } from '@libsql/client/web';
import { createLogger } from '../observability/logger';

const jobStoreLog = createLogger('domain-job-store');

const memoryDomainJobs = new Map<string, DomainJobRecord<any, any, any>>();
let coldStartLoaded = false;

/**
 * Load all active/in-progress jobs from Turso into the memory Map on cold start.
 * This ensures the write-through cache is populated after a Worker cold boot.
 */
async function ensureColdStartLoaded(): Promise<void> {
  if (coldStartLoaded) return;
  coldStartLoaded = true;
  try {
    const db = getTursoClient();
    const result = await db.execute({
      sql: `SELECT id, uid, type, status, payload_json, error_message,
                   created_at, completed_at, updated_at
            FROM domain_jobs
            WHERE status IN ('queued', 'running')
            ORDER BY created_at DESC
            LIMIT 200`,
      args: [],
    });
    for (const row of result.rows) {
      const parsed = rebuildRecordFromRow(row);
      if (parsed) {
        memoryDomainJobs.set(parsed.id, parsed);
      }
    }
  } catch (err) {
    jobStoreLog.warn('cold_start_load_failed', { error: String(err) });
  }
}

/**
 * Reconstruct a DomainJobRecord from a Turso row.
 * The full record is stored in payload_json, with top-level columns
 * (status, error_message) taking precedence for the latest state.
 */
function rebuildRecordFromRow(row: Record<string, unknown>): DomainJobRecord | null {
  const payloadJson = String(row.payload_json || '{}');
  let base: Record<string, unknown> = {};
  try {
    base = JSON.parse(payloadJson);
    if (typeof base !== 'object' || Array.isArray(base)) base = {};
  } catch {
    base = {};
  }

  // Top-level columns override payload_json values
  const id = String(row.id || base.id || '');
  if (!id) return null;

  return {
    ...(base as Record<string, unknown>),
    id,
    ownerUid: String(row.uid || base.ownerUid || ''),
    domain: String(row.type || base.domain || ''),
    status: String(row.status || base.status || 'queued'),
    error: String(row.error_message || base.error || '') || undefined,
    createdAt: String(row.created_at || base.createdAt || new Date().toISOString()),
    completedAt: String(row.completed_at || base.completedAt || '') || undefined,
    updatedAt: String(row.updated_at || base.updatedAt || new Date().toISOString()),
  } as unknown as DomainJobRecord;
}

/**
 * Serialize a DomainJobRecord into Turso column values.
 * The full record goes into payload_json; key fields are promoted
 * to top-level columns for indexing and querying.
 */
function recordToRow(record: DomainJobRecord): {
  id: string;
  uid: string;
  type: string;
  status: string;
  payloadJson: string;
  errorMessage: string | null;
  createdAt: string;
  completedAt: string | null;
  updatedAt: string;
} {
  const now = new Date().toISOString();
  return {
    id: record.id,
    uid: record.ownerUid || '',
    type: record.domain || 'unknown',
    status: record.status || 'queued',
    payloadJson: JSON.stringify(record),
    errorMessage: record.error || null,
    createdAt: record.createdAt || now,
    completedAt: record.completedAt || null,
    updatedAt: record.updatedAt || now,
  };
}

// ── Turso Adapter Functions ──────────────────────────────────────────

const getDb = (): Client => getTursoClient();

const readTursoDomainJob = async (id: string): Promise<DomainJobRecord | null> => {
  try {
    const db = getDb();
    const result = await db.execute({
      sql: `SELECT id, uid, type, status, payload_json, error_message,
                   created_at, completed_at, updated_at
            FROM domain_jobs WHERE id = ? LIMIT 1`,
      args: [id],
    });
    if (result.rows.length === 0) return null;
    return rebuildRecordFromRow(result.rows[0] as Record<string, unknown>);
  } catch (err) {
    jobStoreLog.warn('turso_read_failed', { id, error: String(err) });
    return null;
  }
};

const writeTursoDomainJob = async (record: DomainJobRecord): Promise<void> => {
  try {
    const db = getDb();
    const row = recordToRow(record);
    await db.execute({
      sql: `INSERT INTO domain_jobs (id, uid, type, status, payload_json, error_message, created_at, completed_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              uid = excluded.uid,
              type = excluded.type,
              status = excluded.status,
              payload_json = excluded.payload_json,
              error_message = excluded.error_message,
              completed_at = excluded.completed_at,
              updated_at = excluded.updated_at`,
      args: [
        row.id, row.uid, row.type, row.status,
        row.payloadJson, row.errorMessage,
        row.createdAt, row.completedAt, row.updatedAt,
      ],
    });
  } catch (err) {
    jobStoreLog.warn('turso_write_failed', { id: record.id, error: String(err) });
  }
};

const deleteTursoDomainJob = async (id: string): Promise<void> => {
  try {
    const db = getDb();
    await db.execute({
      sql: 'DELETE FROM domain_jobs WHERE id = ?',
      args: [id],
    });
  } catch (err) {
    jobStoreLog.warn('turso_delete_failed', { id, error: String(err) });
  }
};

const listTursoDomainJobsForUid = async (uid: string): Promise<DomainJobRecord[]> => {
  try {
    const db = getDb();
    const result = await db.execute({
      sql: `SELECT id, uid, type, status, payload_json, error_message,
                   created_at, completed_at, updated_at
            FROM domain_jobs WHERE uid = ?
            ORDER BY created_at DESC LIMIT 100`,
      args: [uid],
    });
    return result.rows
      .map((row) => rebuildRecordFromRow(row as Record<string, unknown>))
      .filter((r): r is DomainJobRecord => r !== null);
  } catch (err) {
    jobStoreLog.warn('turso_list_uid_failed', { uid, error: String(err) });
    return [];
  }
};

const listAllTursoDomainJobs = async (): Promise<DomainJobRecord[]> => {
  try {
    const db = getDb();
    const result = await db.execute({
      sql: `SELECT id, uid, type, status, payload_json, error_message,
                   created_at, completed_at, updated_at
            FROM domain_jobs
            ORDER BY created_at DESC LIMIT 200`,
      args: [],
    });
    return result.rows
      .map((row) => rebuildRecordFromRow(row as Record<string, unknown>))
      .filter((r): r is DomainJobRecord => r !== null);
  } catch (err) {
    jobStoreLog.warn('turso_list_all_failed', { error: String(err) });
    return [];
  }
};

const countTursoDomainJobs = async (days: number): Promise<number> => {
  try {
    const db = getDb();
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    const result = await db.execute({
      sql: 'SELECT COUNT(*) as cnt FROM domain_jobs WHERE created_at >= ?',
      args: [since],
    });
    const cnt = Number((result.rows[0] as Record<string, unknown>)?.cnt ?? 0);
    return Number.isFinite(cnt) ? cnt : 0;
  } catch (err) {
    jobStoreLog.warn('turso_count_failed', { error: String(err) });
    return 0;
  }
};

type NativeDomainJobStoreAdapter = {
  getRecord: (
    id: string,
  ) => Promise<DomainJobRecord | null> | DomainJobRecord | null;
  saveRecord: (
    record: DomainJobRecord,
  ) => Promise<DomainJobRecord> | DomainJobRecord;
  createRecordIfAbsent: (
    record: DomainJobRecord,
  ) =>
    | Promise<{ record: DomainJobRecord; created: boolean }>
    | { record: DomainJobRecord; created: boolean };
};

type RuntimeBindings = {
  domainJobStore?: NativeDomainJobStoreAdapter | null;
};

export type DomainJobStatus =
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "cancelled";

export interface DomainJobRecord<
  TPayload = Record<string, unknown>,
  TResult = Record<string, unknown>,
  TProgress = Record<string, unknown>,
> {
  id: string;
  domain: string;
  status: DomainJobStatus;
  ownerUid?: string | undefined;
  payload?: TPayload | undefined;
  progress?: TProgress | undefined;
  result?: TResult | undefined;
  error?: string | undefined;
  createdAt: string;
  updatedAt: string;
  startedAt?: string | undefined;
  completedAt?: string | undefined;
  cancelledAt?: string | undefined;
}

const getRuntimeBindings = (): RuntimeBindings | null => {
  const bindings = (globalThis as Record<string, unknown>).__vfRuntimeBindings;
  if (!bindings || typeof bindings !== "object") {
    return null;
  }

  return bindings as RuntimeBindings;
};

const resolveNativeDomainJobStore = (): NativeDomainJobStoreAdapter | null => {
  const store = getRuntimeBindings()?.domainJobStore;
  if (!store || typeof store !== "object") {
    return null;
  }

  if (
    typeof store.getRecord !== "function" ||
    typeof store.saveRecord !== "function" ||
    typeof store.createRecordIfAbsent !== "function"
  ) {
    return null;
  }

  return store;
};

const isDomainJobRecordLike = (value: unknown): value is DomainJobRecord => {
  if (!value || typeof value !== "object") {
    return false;
  }

  const record = value as Partial<DomainJobRecord>;
  return Boolean(
    typeof record.id === "string" &&
    typeof record.domain === "string" &&
    typeof record.status === "string" &&
    typeof record.createdAt === "string" &&
    typeof record.updatedAt === "string",
  );
};

const isCreateRecordResultLike = (
  value: unknown,
): value is { record: DomainJobRecord; created: boolean } => {
  if (!value || typeof value !== "object") {
    return false;
  }

  const result = value as { record?: unknown; created?: unknown };
  return Boolean(
    isDomainJobRecordLike(result.record) && typeof result.created === "boolean",
  );
};

const normalizeJobRecord = <
  TPayload = Record<string, unknown>,
  TResult = Record<string, unknown>,
  TProgress = Record<string, unknown>,
>(
  record: DomainJobRecord<TPayload, TResult, TProgress>,
): DomainJobRecord<TPayload, TResult, TProgress> => ({
  ...record,
  id: String(record.id || "").trim(),
  domain: String(record.domain || "").trim(),
  updatedAt: record.updatedAt || new Date().toISOString(),
});

const readLegacyDomainJobRecord = async <
  TPayload = Record<string, unknown>,
  TResult = Record<string, unknown>,
  TProgress = Record<string, unknown>,
>(
  safeId: string,
): Promise<DomainJobRecord<TPayload, TResult, TProgress> | null> => {
  await ensureColdStartLoaded();

  const tursoRecord = await readTursoDomainJob(safeId);
  if (tursoRecord) {
    memoryDomainJobs.set(safeId, tursoRecord);
    return tursoRecord as DomainJobRecord<TPayload, TResult, TProgress>;
  }

  return (
    (memoryDomainJobs.get(safeId) as
      | DomainJobRecord<TPayload, TResult, TProgress>
      | undefined) || null
  );
};

const saveLegacyDomainJobRecord = async <
  TPayload = Record<string, unknown>,
  TResult = Record<string, unknown>,
  TProgress = Record<string, unknown>,
>(
  safeRecord: DomainJobRecord<TPayload, TResult, TProgress>,
): Promise<DomainJobRecord<TPayload, TResult, TProgress>> => {
  await ensureColdStartLoaded();
  await writeTursoDomainJob(safeRecord as DomainJobRecord);
  memoryDomainJobs.set(safeRecord.id, safeRecord);
  return safeRecord;
};

const createLegacyDomainJobRecordIfAbsent = async <
  TPayload = Record<string, unknown>,
  TResult = Record<string, unknown>,
  TProgress = Record<string, unknown>,
>(
  safeRecord: DomainJobRecord<TPayload, TResult, TProgress>,
): Promise<{
  record: DomainJobRecord<TPayload, TResult, TProgress>;
  created: boolean;
}> => {
  await ensureColdStartLoaded();

  const existing = memoryDomainJobs.get(safeRecord.id) as
    | DomainJobRecord<TPayload, TResult, TProgress>
    | undefined;
  if (existing) {
    return { record: existing, created: false };
  }

  const tursoExisting = await readTursoDomainJob(safeRecord.id);
  if (tursoExisting) {
    memoryDomainJobs.set(safeRecord.id, tursoExisting);
    return {
      record: tursoExisting as DomainJobRecord<TPayload, TResult, TProgress>,
      created: false,
    };
  }

  await writeTursoDomainJob(safeRecord as DomainJobRecord);
  memoryDomainJobs.set(safeRecord.id, safeRecord);
  return { record: safeRecord, created: true };
};

export const createDomainJobRecord = <
  TPayload = Record<string, unknown>,
>(input: {
  id: string;
  domain: string;
  ownerUid?: string | undefined;
  payload?: TPayload | undefined;
}): DomainJobRecord<TPayload> => {
  const now = new Date().toISOString();
  return {
    id: String(input.id || "").trim(),
    domain: String(input.domain || "").trim(),
    status: "queued",
    ...(input.ownerUid ? { ownerUid: String(input.ownerUid).trim() } : {}),
    ...(input.payload !== undefined ? { payload: input.payload } : {}),
    createdAt: now,
    updatedAt: now,
  };
};

export const getDomainJobRecord = async <
  TPayload = Record<string, unknown>,
  TResult = Record<string, unknown>,
  TProgress = Record<string, unknown>,
>(
  id: string,
): Promise<DomainJobRecord<TPayload, TResult, TProgress> | null> => {
  const safeId = String(id || "").trim();
  if (!safeId) return null;

  const nativeStore = resolveNativeDomainJobStore();
  if (nativeStore) {
    try {
      const nativeRecord = await nativeStore.getRecord(safeId);
      if (nativeRecord == null) {
        return readLegacyDomainJobRecord(safeId);
      }
      if (isDomainJobRecordLike(nativeRecord)) {
        return nativeRecord as DomainJobRecord<TPayload, TResult, TProgress>;
      }
    } catch {
      // Fall through to the legacy store.
    }
  }

  return readLegacyDomainJobRecord(safeId);
};

export const saveDomainJobRecord = async <
  TPayload = Record<string, unknown>,
  TResult = Record<string, unknown>,
  TProgress = Record<string, unknown>,
>(
  record: DomainJobRecord<TPayload, TResult, TProgress>,
): Promise<DomainJobRecord<TPayload, TResult, TProgress>> => {
  const safeRecord = normalizeJobRecord(record);

  const nativeStore = resolveNativeDomainJobStore();
  if (nativeStore) {
    try {
      const nativeRecord = await nativeStore.saveRecord(
        safeRecord as DomainJobRecord,
      );
      if (isDomainJobRecordLike(nativeRecord)) {
        return nativeRecord as DomainJobRecord<TPayload, TResult, TProgress>;
      }
    } catch {
      // Fall through to the legacy store.
    }
  }

  return saveLegacyDomainJobRecord(safeRecord);
};

export const createDomainJobRecordIfAbsent = async <
  TPayload = Record<string, unknown>,
  TResult = Record<string, unknown>,
  TProgress = Record<string, unknown>,
>(
  record: DomainJobRecord<TPayload, TResult, TProgress>,
): Promise<{
  record: DomainJobRecord<TPayload, TResult, TProgress>;
  created: boolean;
}> => {
  const safeRecord = normalizeJobRecord(record);

  const nativeStore = resolveNativeDomainJobStore();
  if (nativeStore) {
    try {
      const result = await nativeStore.createRecordIfAbsent(
        safeRecord as DomainJobRecord,
      );
      if (isCreateRecordResultLike(result)) {
        return result as {
          record: DomainJobRecord<TPayload, TResult, TProgress>;
          created: boolean;
        };
      }
    } catch {
      // Fall through to the legacy store.
    }
  }

  return createLegacyDomainJobRecordIfAbsent(safeRecord);
};

export const createDomainJob = async <
  TPayload = Record<string, unknown>,
>(input: {
  id: string;
  domain: string;
  ownerUid?: string | undefined;
  payload?: TPayload | undefined;
}): Promise<DomainJobRecord<TPayload>> => {
  const record = createDomainJobRecord<TPayload>(input);
  await ensureColdStartLoaded();
  await writeTursoDomainJob(record as DomainJobRecord);
  memoryDomainJobs.set(record.id, record);
  return record;
};

export const getDomainJob = async <
  TPayload = Record<string, unknown>,
  TResult = Record<string, unknown>,
  TProgress = Record<string, unknown>,
>(
  jobId: string,
): Promise<DomainJobRecord<TPayload, TResult, TProgress> | null> => {
  const safeId = String(jobId || "").trim();
  if (!safeId) return null;

  await ensureColdStartLoaded();

  const tursoRecord = await readTursoDomainJob(safeId);
  if (tursoRecord) {
    memoryDomainJobs.set(safeId, tursoRecord);
    return tursoRecord as DomainJobRecord<TPayload, TResult, TProgress>;
  }

  return (
    (memoryDomainJobs.get(safeId) as
      | DomainJobRecord<TPayload, TResult, TProgress>
      | undefined) || null
  );
};

export const updateDomainJob = async <
  TPayload = Record<string, unknown>,
  TResult = Record<string, unknown>,
  TProgress = Record<string, unknown>,
>(
  jobId: string,
  patch: Partial<DomainJobRecord<TPayload, TResult, TProgress>>,
): Promise<DomainJobRecord<TPayload, TResult, TProgress> | null> => {
  const safeId = String(jobId || "").trim();
  if (!safeId) return null;

  const existing = await getDomainJob<TPayload, TResult, TProgress>(safeId);
  if (!existing) return null;

  const updated: DomainJobRecord<TPayload, TResult, TProgress> = {
    ...existing,
    ...patch,
    id: safeId,
    updatedAt: new Date().toISOString(),
  };

  await ensureColdStartLoaded();
  await writeTursoDomainJob(updated as DomainJobRecord);
  memoryDomainJobs.set(safeId, updated);
  return updated;
};

export const deleteDomainJob = async (jobId: string): Promise<boolean> => {
  const safeId = String(jobId || "").trim();
  if (!safeId) return false;

  await ensureColdStartLoaded();
  await deleteTursoDomainJob(safeId);
  return memoryDomainJobs.delete(safeId);
};

export const listDomainJobs = async <
  TPayload = Record<string, unknown>,
  TResult = Record<string, unknown>,
  TProgress = Record<string, unknown>,
>(
  ownerUid: string,
): Promise<DomainJobRecord<TPayload, TResult, TProgress>[]> => {
  const safeUid = String(ownerUid || "").trim();

  await ensureColdStartLoaded();

  const tursoRecords = await listTursoDomainJobsForUid(safeUid);
  if (tursoRecords.length > 0) {
    for (const rec of tursoRecords) {
      memoryDomainJobs.set(rec.id, rec);
    }
    return tursoRecords as DomainJobRecord<TPayload, TResult, TProgress>[];
  }

  return Array.from(memoryDomainJobs.values())
    .filter((rec) => rec.ownerUid === safeUid)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)) as DomainJobRecord<
    TPayload,
    TResult,
    TProgress
  >[];
};

export const getAllDomainJobs = async <
  TPayload = Record<string, unknown>,
  TResult = Record<string, unknown>,
  TProgress = Record<string, unknown>,
>(): Promise<DomainJobRecord<TPayload, TResult, TProgress>[]> => {
  await ensureColdStartLoaded();

  const tursoRecords = await listAllTursoDomainJobs();
  if (tursoRecords.length > 0) {
    for (const rec of tursoRecords) {
      memoryDomainJobs.set(rec.id, rec);
    }
    return tursoRecords as DomainJobRecord<TPayload, TResult, TProgress>[];
  }

  return Array.from(memoryDomainJobs.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  ) as DomainJobRecord<TPayload, TResult, TProgress>[];
};

export const countDomainJobs = async (days: number): Promise<number> => {
  const safeDays = Math.max(0, typeof days === "number" ? Math.floor(days) : 0);

  await ensureColdStartLoaded();

  const tursoCount = await countTursoDomainJobs(safeDays);
  if (tursoCount > 0) return tursoCount;

  if (safeDays === 0) return memoryDomainJobs.size;

  const since = new Date(
    Date.now() - safeDays * 24 * 60 * 60 * 1000,
  ).toISOString();
  let count = 0;
  for (const rec of memoryDomainJobs.values()) {
    if (rec.createdAt >= since) count++;
  }
  return count;
};
