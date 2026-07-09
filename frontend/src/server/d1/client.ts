/**
 * D1 Edge Database Client
 *
 * Provides typed access to the EDGE_DB D1 database binding.
 * This lightweight database is used for:
 *  - webhook_dedup: Idempotency tracking for webhook events
 *  - rate_limit_counters: Burst-aware rate limit counters
 *  - admin_feature_flags: Runtime-configurable feature flags for admin panel
 *  - abuse_flags: Per-user abuse scoring with auto-decay (high-frequency writes)
 *  - audit_log: Write-once audit events (admin actions, security events, compliance)
 *
 * DATA OWNERSHIP RULES (per Sub-Agent 2 distribution plan):
 *   ✅ D1-appropriate data:
 *      - Webhook dedup (high-frequency, no FK, ephemeral)
 *      - Rate limit counters (high-frequency, ephemeral, no relations)
 *      - Feature flags (write-rare, read-often, no relations)
 *      - Abuse scoring (high-frequency writes, loss-tolerant, no FK)
 *      - Audit log (write-once, low-volume, append-only, no FK)
 *   ❌ NOT for D1:
 *      - User profiles, billing, voice clones (need FK + relational → Turso)
 *      - Auth sessions/OAuth state (need FK + transactional → Turso/libsql)
 *      - Config cache (hot read → KV, not D1)
 *
 * NOTE: D1 is a separate database from the main Turso database.
 * It is designed for high-frequency, low-latency edge operations
 * that don't require the relational features of Turso.
 *
 * IMPORTANT: Do NOT add abuse_flags or audit_log to shared/schema.ts.
 * These are intentionally D1-only — no FK, no Drizzle ORM, raw SQL only.
 * See d1/client.ts for all CRUD operations.
 */

import type { D1Database } from '@cloudflare/workers-types';

/**
 * Get the D1 binding from the environment.
 * Throws if the binding is not configured.
 */
export function getEdgeDB(env: Record<string, unknown>): D1Database {
  const db = env.EDGE_DB;
  if (!db) {
    throw new Error(
      'EDGE_DB D1 binding is not configured. ' +
      'Add a D1 database to wrangler.jsonc under "d1_databases" and ' +
      'ensure the binding name is "EDGE_DB".',
    );
  }
  return db as unknown as D1Database;
}

/**
 * Create all required tables in the D1 database.
 * This is idempotent — uses IF NOT EXISTS on all CREATE statements.
 * Call this from a migration script or from the Worker's startup.
 */
export async function ensureEdgeDbTables(env: Record<string, unknown>): Promise<void> {
  const db = getEdgeDB(env);

  await db.exec(`
    -- Webhook deduplication table
    -- Prevents duplicate processing of idempotent webhook events
    CREATE TABLE IF NOT EXISTS webhook_dedup (
      event_id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      source TEXT NOT NULL DEFAULT 'razorpay',
      processed_at INTEGER NOT NULL DEFAULT (unixepoch()),
      ttl_seconds INTEGER NOT NULL DEFAULT 86400
    );

    -- TTS job cache (replaces KV tts-cache:v1:*)
    CREATE TABLE IF NOT EXISTS tts_job_cache (
      job_id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      audio_key TEXT,
      engine TEXT,
      char_count INTEGER DEFAULT 0,
      payload_json TEXT DEFAULT '{}',
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_tts_job_cache_uid ON tts_job_cache (uid);
    CREATE INDEX IF NOT EXISTS idx_tts_job_cache_expires ON tts_job_cache (expires_at);

    -- Session cache (reduces better-auth DB reads)
    CREATE TABLE IF NOT EXISTS session_cache (
      session_id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      user_data TEXT NOT NULL DEFAULT '{}',
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS idx_session_cache_uid ON session_cache (uid);
    CREATE INDEX IF NOT EXISTS idx_session_cache_expires ON session_cache (expires_at);

    -- Spoken intro cache
    CREATE TABLE IF NOT EXISTS spoken_intro_cache (
      intro_key TEXT PRIMARY KEY,
      audio_data BLOB NOT NULL,
      duration_ms INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      expires_at INTEGER NOT NULL
    );

    -- Rate limit counters
    -- Used for burst-aware rate limiting with D1-backed persistence
    CREATE TABLE IF NOT EXISTS rate_limit_counters (
      counter_key TEXT PRIMARY KEY,
      count INTEGER NOT NULL DEFAULT 0,
      window_start INTEGER NOT NULL DEFAULT (unixepoch()),
      window_seconds INTEGER NOT NULL DEFAULT 60
    );

    -- Admin feature flags
    -- Runtime-configurable flags that take effect without redeployment
    CREATE TABLE IF NOT EXISTS admin_feature_flags (
      flag_key TEXT PRIMARY KEY,
      flag_value TEXT NOT NULL DEFAULT 'false',
      description TEXT DEFAULT '',
      updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
      updated_by TEXT DEFAULT 'system'
    );

    -- Abuse scoring table
    -- Tracks per-user abuse scores with automatic decay. No FK to users table
    -- because this is ephemeral analytics data, not relational entity data.
    -- Loss is acceptable (worst case: delayed auto-suspension).
    -- Index on uid for admin lookup queries; index on score for decay queries.
    CREATE TABLE IF NOT EXISTS abuse_flags (
      uid TEXT PRIMARY KEY,
      score INTEGER NOT NULL DEFAULT 0,
      auto_suspended_at INTEGER,
      reason TEXT DEFAULT '',
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE INDEX IF NOT EXISTS idx_abuse_flags_score ON abuse_flags (score);

    -- Audit log table
    -- Write-once, append-only log for admin actions, security events, and
    -- compliance-relevant operations. Low volume (typically < 1000 writes/day).
    -- No FK to users table — loss is acceptable and the uid is purely informational.
    -- Index on (actor_uid, ts) for admin lookup queries.
    -- Index on (action, ts) for security incident investigation.
    CREATE TABLE IF NOT EXISTS audit_log (
      event_id TEXT PRIMARY KEY,
      actor_uid TEXT NOT NULL DEFAULT 'system',
      action TEXT NOT NULL,
      resource_type TEXT DEFAULT '',
      subject_uid TEXT DEFAULT '',
      payload_json TEXT NOT NULL DEFAULT '{}',
      ip_address TEXT DEFAULT '',
      ts INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE INDEX IF NOT EXISTS idx_audit_log_actor_ts ON audit_log (actor_uid, ts);
    CREATE INDEX IF NOT EXISTS idx_audit_log_action_ts ON audit_log (action, ts);
    CREATE INDEX IF NOT EXISTS idx_audit_log_subject ON audit_log (subject_uid);
  `);

  // Seed default feature flags if the table was just created (empty)
  const existingFlags = await db.prepare(
    'SELECT COUNT(*) as cnt FROM admin_feature_flags',
  ).first<{ cnt: number }>();

  if (existingFlags && existingFlags.cnt === 0) {
    const defaultFlags = [
      ['maintenance_mode', 'false', 'Enable maintenance mode for all users'],
      ['disable_signups', 'false', 'Block new user registration'],
      ['force_dlq_drain', 'false', 'Force drain of dead letter queue'],
      ['billing_paused', 'false', 'Pause all billing operations'],
      ['debug_logging', 'false', 'Enable verbose debug logging'],
    ];

    const stmt = db.prepare(
      'INSERT OR IGNORE INTO admin_feature_flags (flag_key, flag_value, description) VALUES (?, ?, ?)',
    );

    await db.batch(
      defaultFlags.map(([key, value, description]) =>
        stmt.bind(key, value, description),
      ),
    );
  }
}

/**
 * Check if a webhook event has already been processed.
 * Returns true if the event_id exists in the dedup table.
 */
export async function isWebhookProcessed(
  env: Record<string, unknown>,
  eventId: string,
): Promise<boolean> {
  const db = getEdgeDB(env);
  const row = await db.prepare(
    'SELECT 1 FROM webhook_dedup WHERE event_id = ? AND processed_at > unixepoch() - ttl_seconds',
  ).bind(eventId).first();
  return row !== null;
}

/**
 * Mark a webhook event as processed (insert into dedup table).
 */
export async function markWebhookProcessed(
  env: Record<string, unknown>,
  eventId: string,
  eventType: string,
  source: string = 'razorpay',
  ttlSeconds: number = 86400,
): Promise<void> {
  const db = getEdgeDB(env);
  await db.prepare(
    `INSERT OR IGNORE INTO webhook_dedup (event_id, event_type, source, processed_at, ttl_seconds)
     VALUES (?, ?, ?, unixepoch(), ?)`,
  ).bind(eventId, eventType, source, ttlSeconds).run();
}

/**
 * Get a feature flag value. Returns null if the flag doesn't exist.
 */
export async function getFeatureFlag(
  env: Record<string, unknown>,
  flagKey: string,
): Promise<string | null> {
  const db = getEdgeDB(env);
  const row = await db.prepare(
    'SELECT flag_value FROM admin_feature_flags WHERE flag_key = ?',
  ).bind(flagKey).first<{ flag_value: string }>();
  return row?.flag_value ?? null;
}

/**
 * Get the abuse score for a user. Returns 0 if no row exists.
 */
export async function getAbuseScore(
  env: Record<string, unknown>,
  uid: string,
): Promise<number> {
  const db = getEdgeDB(env);
  const row = await db.prepare(
    'SELECT score FROM abuse_flags WHERE uid = ?',
  ).bind(uid).first<{ score: number }>();
  return row?.score ?? 0;
}

/**
 * Upsert an abuse score for a user.
 */
export async function setAbuseScore(
  env: Record<string, unknown>,
  uid: string,
  score: number,
  reason?: string,
): Promise<void> {
  const db = getEdgeDB(env);
  const now = Math.floor(Date.now() / 1000);
  await db.prepare(
    `INSERT INTO abuse_flags (uid, score, reason, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(uid) DO UPDATE SET
       score = excluded.score,
       reason = COALESCE(excluded.reason, abuse_flags.reason),
       updated_at = excluded.updated_at`,
  ).bind(uid, score, reason ?? '', now, now).run();
}

/**
 * Set a feature flag value. Creates or updates the flag.
 */
export async function setFeatureFlag(
  env: Record<string, unknown>,
  flagKey: string,
  flagValue: string,
  updatedBy: string = 'system',
): Promise<void> {
  const db = getEdgeDB(env);
  await db.prepare(
    `INSERT INTO admin_feature_flags (flag_key, flag_value, updated_at, updated_by)
     VALUES (?, ?, unixepoch(), ?)
     ON CONFLICT(flag_key) DO UPDATE SET
       flag_value = excluded.flag_value,
       updated_at = unixepoch(),
       updated_by = excluded.updated_by`,
  ).bind(flagKey, flagValue, updatedBy).run();
}

// ─── Audit Log ────────────────────────────────────────────────────────────

/**
 * Write an audit log event to D1.
 * This is a fire-and-forget operation — errors are caught and logged, never
 * propagated to the caller. Loss is acceptable (audit is best-effort).
 *
 * @param env      Cloudflare Worker env with EDGE_DB binding
 * @param event    The audit event to record
 */
export async function writeAuditLog(
  env: Record<string, unknown>,
  event: {
    eventId: string;
    actorUid: string;
    action: string;
    resourceType?: string;
    subjectUid?: string;
    payload?: Record<string, unknown>;
    ipAddress?: string;
  },
): Promise<void> {
  try {
    const db = getEdgeDB(env);
    await db.prepare(
      `INSERT OR IGNORE INTO audit_log (event_id, actor_uid, action, resource_type, subject_uid, payload_json, ip_address, ts)
       VALUES (?, ?, ?, ?, ?, ?, ?, unixepoch())`,
    ).bind(
      event.eventId,
      event.actorUid,
      event.action,
      event.resourceType ?? '',
      event.subjectUid ?? '',
      JSON.stringify(event.payload ?? {}),
      event.ipAddress ?? '',
    ).run();
  } catch (err) {
    // Audit log is best-effort — never throw
    console.error('[d1] audit_log write error:', err);
  }
}

/**
 * Get audit log events for a specific actor or subject, ordered by recency.
 * Returns up to `limit` events (default 100).
 */
export async function getAuditLogs(
  env: Record<string, unknown>,
  options: {
    actorUid?: string;
    subjectUid?: string;
    action?: string;
    limit?: number;
    since?: number; // unix timestamp
  } = {},
): Promise<Array<{
  eventId: string;
  actorUid: string;
  action: string;
  resourceType: string;
  subjectUid: string;
  payloadJson: string;
  ipAddress: string;
  ts: number;
}>> {
  const db = getEdgeDB(env);
  const conditions: string[] = [];
  const bindings: unknown[] = [];
  const limit = options.limit ?? 100;

  if (options.actorUid) {
    conditions.push('actor_uid = ?');
    bindings.push(options.actorUid);
  }
  if (options.subjectUid) {
    conditions.push('subject_uid = ?');
    bindings.push(options.subjectUid);
  }
  if (options.action) {
    conditions.push('action = ?');
    bindings.push(options.action);
  }
  if (options.since) {
    conditions.push('ts >= ?');
    bindings.push(options.since);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `SELECT * FROM audit_log ${where} ORDER BY ts DESC LIMIT ?`;
  bindings.push(limit);

  const result = await db.prepare(sql).bind(...bindings).all<{
    event_id: string;
    actor_uid: string;
    action: string;
    resource_type: string;
    subject_uid: string;
    payload_json: string;
    ip_address: string;
    ts: number;
  }>();

  return (result.results ?? []).map((r) => ({
    eventId: r.event_id,
    actorUid: r.actor_uid,
    action: r.action,
    resourceType: r.resource_type,
    subjectUid: r.subject_uid,
    payloadJson: r.payload_json,
    ipAddress: r.ip_address,
    ts: r.ts,
  }));
}

// ─── Safe D1 Helpers (graceful fallback when D1 is unavailable) ───────────

/**
 * Safely check if a webhook event has been processed, using D1 if available.
 * Returns `false` if D1 is unavailable (caller should fall back to Turso).
 */
export async function tryIsWebhookProcessed(
  env: Record<string, unknown>,
  eventId: string,
): Promise<boolean | null> {
  try {
    return await isWebhookProcessed(env, eventId);
  } catch {
    return null; // D1 unavailable — caller should use Turso fallback
  }
}

/**
 * Safely mark a webhook event as processed in D1.
 * Silently no-ops if D1 is unavailable.
 */
export async function tryMarkWebhookProcessed(
  env: Record<string, unknown>,
  eventId: string,
  eventType: string,
  source: string = 'razorpay',
  ttlSeconds: number = 86400,
): Promise<void> {
  try {
    await markWebhookProcessed(env, eventId, eventType, source, ttlSeconds);
  } catch {
    // D1 unavailable — webhook will be re-processed on next event (idempotent)
  }
}

// ─── TTS Job Cache Functions ──────────────────────────────────────────

/**
 * Get a cached TTS job by ID.
 * Returns null if not found or expired.
 */
export async function getCachedTtsJob(
  env: Record<string, unknown>,
  jobId: string,
): Promise<Record<string, unknown> | null> {
  try {
    const db = getEdgeDB(env);
    const row = await db.prepare(
      'SELECT * FROM tts_job_cache WHERE job_id = ? AND expires_at > unixepoch()'
    ).bind(jobId).first<Record<string, unknown>>();
    if (!row) return null;
    return row;
  } catch {
    return null;
  }
}

/**
 * Set a TTS job in the cache.
 */
export async function setCachedTtsJob(
  env: Record<string, unknown>,
  jobId: string,
  uid: string,
  data: Record<string, unknown>,
): Promise<void> {
  try {
    const db = getEdgeDB(env);
    const expiresAt = Math.floor(Date.now() / 1000) + 7 * 86400; // 7 days
    await db.prepare(
      `INSERT OR REPLACE INTO tts_job_cache (job_id, uid, status, audio_key, engine, char_count, payload_json, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, unixepoch(), ?)`
    ).bind(
      jobId,
      uid,
      String(data.status || 'completed'),
      String(data.audioKey || ''),
      String(data.engine || ''),
      Number(data.charCount || 0),
      JSON.stringify(data),
      expiresAt,
    ).run();
  } catch {
    // best-effort
  }
}

// ─── Session Cache Functions ─────────────────────────────────────────

/**
 * Get a cached session by ID.
 * Returns null if not found or expired.
 */
export async function getCachedSession(
  env: Record<string, unknown>,
  sessionId: string,
): Promise<{ uid: string; email?: string; name?: string; role?: string } | null> {
  try {
    const db = getEdgeDB(env);
    const row = await db.prepare(
      'SELECT uid, user_data FROM session_cache WHERE session_id = ? AND expires_at > unixepoch()'
    ).bind(sessionId).first<{ uid: string; user_data: string }>();
    if (!row) return null;
    const userData = JSON.parse(row.user_data || '{}');
    return { uid: row.uid, email: userData.email, name: userData.name, role: userData.role };
  } catch {
    return null;
  }
}

/**
 * Set a session in the cache with full user data.
 */
export async function setCachedSession(
  env: Record<string, unknown>,
  sessionId: string,
  uid: string,
  userData?: { email?: string; name?: string; role?: string },
  ttlDays: number = 7,
): Promise<void> {
  try {
    const db = getEdgeDB(env);
    const expiresAt = Math.floor(Date.now() / 1000) + ttlDays * 86400;
    const userJson = JSON.stringify(userData ?? {});
    await db.prepare(
      `INSERT OR REPLACE INTO session_cache (session_id, uid, user_data, expires_at, created_at)
       VALUES (?, ?, ?, ?, unixepoch())`
    ).bind(sessionId, uid, userJson, expiresAt).run();
  } catch {
    // best-effort
  }
}

// ─── RPM Counter Functions ──────────────────────────────────────────

/**
 * Check and increment the per-user RPM counter in D1.
 * Returns true if the request is allowed, false if rate limited.
 * Uses the rate_limit_counters table with 60s window.
 */
export async function checkAndIncrementUserRpm(
  env: Record<string, unknown>,
  uid: string,
  rpmLimit: number = 10,
  windowSeconds: number = 60,
): Promise<{ allowed: boolean; remaining: number; retryAfter?: number }> {
  try {
    const db = getEdgeDB(env);
    const counterKey = `tts:rpm:${uid}`;
    const now = Math.floor(Date.now() / 1000);

    const existing = await db.prepare(
      'SELECT count, window_start FROM rate_limit_counters WHERE counter_key = ?'
    ).bind(counterKey).first<{ count: number; window_start: number }>();

    if (!existing) {
      await db.prepare(
        `INSERT INTO rate_limit_counters (counter_key, count, window_start, window_seconds)
         VALUES (?, 1, ?, ?)`
      ).bind(counterKey, now, windowSeconds).run();
      return { allowed: true, remaining: rpmLimit - 1 };
    }

    const elapsed = now - existing.window_start;
    if (elapsed >= windowSeconds) {
      await db.prepare(
        `UPDATE rate_limit_counters SET count = 1, window_start = ? WHERE counter_key = ?`
      ).bind(now, counterKey).run();
      return { allowed: true, remaining: rpmLimit - 1 };
    }

    if (existing.count >= rpmLimit) {
      const retryAfter = windowSeconds - elapsed;
      return { allowed: false, remaining: 0, retryAfter };
    }

    await db.prepare(
      `UPDATE rate_limit_counters SET count = count + 1 WHERE counter_key = ?`
    ).bind(counterKey).run();
    return { allowed: true, remaining: rpmLimit - existing.count - 1 };
  } catch {
    return { allowed: true, remaining: 10 };
  }
}
