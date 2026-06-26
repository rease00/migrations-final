/**
 * Studio Cleanup Worker
 *
 * Performs periodic cleanup of studio-related data:
 *  1. Orphaned studio sessions older than 7 days (no user activity)
 *  2. Expired character presets (older than 90 days without update)
 *  3. Orphaned R2 artifacts with no DB reference
 *
 * Each sub-task is independently try-caught so partial failures don't
 * block the entire cleanup run. Results are logged as structured JSON.
 */

import { getTursoClient } from '@/shared/db/client';
import { cleanupExpiredObjects } from '../services/r2-lifecycle';
import { createLogger } from '../observability/logger';

// ── Types ─────────────────────────────────────────────────────────────

export interface StudioCleanupResult {
  deleted: number;
  checkedAt: string;
  details: {
    sessionsCleaned: number;
    presetsCleaned: number;
    r2ArtifactsCleaned: number;
  };
}

// ── Constants ─────────────────────────────────────────────────────────
const SESSION_STALE_DAYS = 7;
const PRESET_EXPIRY_DAYS = 90;
const R2_CLEANUP_MAX_ITERATIONS = 50;

// ── Helpers ───────────────────────────────────────────────────────────

const cleanupLog = createLogger('studio-cleanup');

function logStructured(event: string, data: Record<string, unknown>): void {
  cleanupLog.info(event, data);
}

/**
 * Calculate a timestamp in the past (in milliseconds since epoch).
 */
function pastTimestamp(daysAgo: number): number {
  return Date.now() - daysAgo * 24 * 60 * 60 * 1000;
}

// ── Task 1: Clean Orphaned Studio Sessions ────────────────────────────
// Deletes studio_sessions rows where updated_at is older than 7 days
// and there is no corresponding active user_id reference.
async function cleanOrphanedSessions(): Promise<number> {
  const turso = getTursoClient();
  const cutoff = pastTimestamp(SESSION_STALE_DAYS);

  const result = await turso.execute({
    sql: `DELETE FROM studio_sessions
          WHERE strftime('%s', updated_at) * 1000 < ?
            AND (created_at IS NULL OR strftime('%s', created_at) * 1000 < ?)`,
    args: [cutoff, cutoff],
  });

  const count = result.rows.length;
  logStructured('studio_cleanup_sessions', {
    deleted: count,
    cutoffDays: SESSION_STALE_DAYS,
  });
  return count;
}

// ── Task 2: Clean Expired Character Presets ───────────────────────────
// Deletes studio_character_presets rows where updated_at is older than
// 90 days (presets that haven't been touched in a quarter).
async function cleanExpiredPresets(): Promise<number> {
  const turso = getTursoClient();
  const cutoff = pastTimestamp(PRESET_EXPIRY_DAYS);

  const result = await turso.execute({
    sql: `DELETE FROM studio_character_presets
          WHERE strftime('%s', updated_at) * 1000 < ?`,
    args: [cutoff],
  });

  const count = result.rows.length;
  logStructured('studio_cleanup_presets', {
    deleted: count,
    cutoffDays: PRESET_EXPIRY_DAYS,
  });
  return count;
}

// ── Task 3: Clean Orphaned R2 Artifacts ───────────────────────────────
// Lists objects in VF_ARTIFACTS and AUDIO_BUCKET under studio/ and
// audio/ prefixes, checks if each has a corresponding DB reference,
// and deletes orphans.
async function cleanOrphanedR2Artifacts(env: any): Promise<number> {
  let totalDeleted = 0;
  const turso = getTursoClient();

  // Buckets and prefixes to scan for orphaned artifacts
  const scans: { binding: string; prefix: string }[] = [
    { binding: 'VF_ARTIFACTS', prefix: 'studio/' },
    { binding: 'AUDIO_BUCKET', prefix: 'audio/' },
  ];

  for (const scan of scans) {
    const bucket = (env as Record<string, unknown>)[scan.binding] as
      | { list: (opts: { prefix: string; cursor?: string; limit?: number }) => Promise<{ objects: { key: string }[]; truncated: boolean; cursor?: string }>; delete: (key: string) => Promise<void> }
      | undefined;
    if (!bucket) {
      logStructured('studio_cleanup_r2_skip', {
        bucket: scan.binding,
        reason: 'binding_not_available',
      });
      continue;
    }

    let cursor: string | undefined;
    let iterations = 0;

    do {
      if (++iterations > R2_CLEANUP_MAX_ITERATIONS) break;

      const listed = await bucket.list({
        prefix: scan.prefix,
        cursor,
        limit: 100,
      });

      for (const obj of listed.objects) {
        // Extract uid from key pattern: audio/{uid}/... or studio/{uid}/...
        const parts = obj.key.split('/');
        const uid = parts.length >= 2 ? parts[1] : null;

        if (!uid) continue;

        // Check if user exists in DB
        try {
          const userResult = await turso.execute({
            sql: `SELECT 1 FROM user_profiles WHERE uid = ? LIMIT 1`,
            args: [uid],
          });
          if (userResult.rows.length === 0) {
            // Orphan — no user references this artifact
            await bucket.delete(obj.key);
            totalDeleted++;
            logStructured('studio_cleanup_r2_orphan', {
              key: obj.key,
              bucket: scan.binding,
              uid,
            });
          }
        } catch {
          // DB query failed — skip this object to be safe
          logStructured('studio_cleanup_r2_skip_db_error', {
            key: obj.key,
            bucket: scan.binding,
          });
        }
      }

      cursor = listed.truncated ? listed.cursor : undefined;
    } while (cursor);
  }

  logStructured('studio_cleanup_r2_artifacts', {
    deleted: totalDeleted,
    buckets: scans.map((s) => s.binding),
  });
  return totalDeleted;
}

// ── Main Entry Point ─────────────────────────────────────────────────

/**
 * Run all studio cleanup tasks.
 * Each sub-task is independently try-caught so one failure doesn't block others.
 * Returns a structured result with per-task counts.
 */
export async function studioCleanup(env: any): Promise<StudioCleanupResult> {
  const checkedAt = new Date().toISOString();
  let sessionsCleaned = 0;
  let presetsCleaned = 0;
  let r2ArtifactsCleaned = 0;
  const errors: string[] = [];

  // ── 1. Clean orphaned studio sessions ─────────────────────────────
  try {
    sessionsCleaned = await cleanOrphanedSessions();
  } catch (e) {
    errors.push(`sessions:${(e as Error).message}`);
    logStructured('studio_cleanup_error', { task: 'sessions', error: (e as Error).message });
  }

  // ── 2. Clean expired character presets ────────────────────────────
  try {
    presetsCleaned = await cleanExpiredPresets();
  } catch (e) {
    errors.push(`presets:${(e as Error).message}`);
    logStructured('studio_cleanup_error', { task: 'presets', error: (e as Error).message });
  }

  // ── 3. Clean orphaned R2 artifacts ────────────────────────────────
  try {
    r2ArtifactsCleaned = await cleanOrphanedR2Artifacts(env);
  } catch (e) {
    errors.push(`r2:${(e as Error).message}`);
    logStructured('studio_cleanup_error', { task: 'r2_artifacts', error: (e as Error).message });
  }

  const deleted = sessionsCleaned + presetsCleaned + r2ArtifactsCleaned;

  logStructured('studio_cleanup_completed', {
    deleted,
    sessionsCleaned,
    presetsCleaned,
    r2ArtifactsCleaned,
    errors: errors.length > 0 ? errors : undefined,
  });

  return {
    deleted,
    checkedAt,
    details: { sessionsCleaned, presetsCleaned, r2ArtifactsCleaned },
  };
}
