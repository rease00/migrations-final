/**
 * Daily Maintenance Cron Worker
 *
 * Runs at 6:00 UTC every day via Cloudflare Pages Cron Trigger.
 * Handles all periodic maintenance tasks automatically.
 *
 * Tasks:
 *  1. R2 cleanup — delete expired objects from ALL R2 buckets
 *  2. Abuse score decay — auto-unsuspend users after 50+ days of good behavior
 *  3. Payment dunning — retry failed payments, up to 3 attempts
 *  4. Queue health check — verify queue consumer is processing messages
 *  5. Studio cleanup — clean orphaned sessions, expired presets, orphaned R2 artifacts
 *
 * All operations are fire-and-forget and non-blocking within the cron.
 * Each task is independently try-caught so one failure doesn't block others.
 * Results are logged as structured JSON for observability dashboard.
 */

import { getTursoClient } from '@/shared/db/client';
import { getEdgeDB } from '../d1/client';
import { safeJsonParse } from '@/shared/utils/safeJson';
import { cleanupExpiredObjects } from '../services/r2-lifecycle';
import { createLogger } from '../observability/logger';

// ── Types ─────────────────────────────────────────────────────────────

export interface TaskResult {
  name: string;
  status: 'ok' | 'error' | 'skipped';
  detail: string;
  durationMs: number;
  itemsProcessed?: number;
  error?: string;
}

export interface DailyMaintenanceResult {
  tasks: TaskResult[];
  totalDurationMs: number;
  allOk: boolean;
  summary: string;
}

// ── Helpers ───────────────────────────────────────────────────────────

/** Structured log helper that outputs JSON for Workers Analytics. */
const cronLog = createLogger('cron.daily');

function logStructured(event: string, data: Record<string, unknown>): void {
  cronLog.info(event, data);
}

/** Timer wrapper that measures and logs a task. */
async function runTask(
  name: string,
  fn: () => Promise<{ detail: string; itemsProcessed?: number }>,
): Promise<TaskResult> {
  const start = Date.now();
  try {
    const result = await fn();
    const durationMs = Date.now() - start;
    logStructured('cron_task_completed', {
      task: name,
      status: 'ok',
      detail: result.detail,
      itemsProcessed: result.itemsProcessed ?? 0,
      durationMs,
    });
    return { name, status: 'ok', detail: result.detail, durationMs, itemsProcessed: result.itemsProcessed };
  } catch (e) {
    const durationMs = Date.now() - start;
    const errMsg = (e as Error).message;
    logStructured('cron_task_failed', {
      task: name,
      status: 'error',
      error: errMsg,
      durationMs,
    });
    return { name, status: 'error', detail: 'error', durationMs, error: errMsg };
  }
}

// ── R2 Bucket List ────────────────────────────────────────────────────
// All R2 buckets that may contain expirable objects.
const ALL_BUCKETS = ['AUDIO_BUCKET', 'VF_ARTIFACTS', 'BILLING_RECEIPTS'];

// ── Task 1: R2 Cleanup (ALL buckets) ──────────────────────────────────
async function taskR2Cleanup(env: any): Promise<{ detail: string; itemsProcessed: number }> {
  let totalDeleted = 0;
  const errors: string[] = [];

  for (const bucketName of ALL_BUCKETS) {
    try {
      const result = await cleanupExpiredObjects(env, {
        bucketBinding: bucketName,
        maxIterations: 50,
      });
      totalDeleted += result.deleted;
      logStructured('r2_bucket_cleanup', {
        bucket: bucketName,
        deleted: result.deleted,
        checkedAt: result.checkedAt,
      });
    } catch (e) {
      const errMsg = `Bucket ${bucketName}: ${(e as Error).message}`;
      errors.push(errMsg);
      logStructured('r2_bucket_cleanup_error', {
        bucket: bucketName,
        error: (e as Error).message,
      });
    }
  }

  const detail = `${totalDeleted}deleted${errors.length > 0 ? `,${errors.length}bucketErrors` : ''}`;
  if (errors.length > 0) {
    throw new Error(errors.join('; '));
  }
  return { detail, itemsProcessed: totalDeleted };
}

// ── Task 2: Abuse Score Decay ─────────────────────────────────────────
async function taskAbuseDecay(env: any): Promise<{ detail: string; itemsProcessed: number }> {
  const d1 = getEdgeDB(env);
  const result = await d1.prepare(`
    UPDATE abuse_flags SET
      score = MAX(0, score - 1),
      auto_suspended_at = CASE WHEN score <= 1 THEN NULL ELSE auto_suspended_at END
    WHERE score > 0
  `).run();
  const count = result.meta.changes ?? 0;
  return { detail: `${count}decayed`, itemsProcessed: count };
}

// ── Task 3: D1 Cache Cleanup ─────────────────────────────────────────
async function taskD1CacheCleanup(env: any): Promise<{ detail: string; itemsProcessed: number }> {
  const d1 = getEdgeDB(env);
  const now = Math.floor(Date.now() / 1000);
  let total = 0;

  // Clean up expired webhook dedup entries
  const dedupResult = await d1.prepare(
    'DELETE FROM webhook_dedup WHERE ttl_seconds IS NOT NULL AND processed_at + ttl_seconds < ?'
  ).bind(now).run();
  total += dedupResult.meta.changes ?? 0;

  // Clean up expired TTS job cache
  const ttsResult = await d1.prepare(
    'DELETE FROM tts_job_cache WHERE expires_at < ?'
  ).bind(now).run();
  total += ttsResult.meta.changes ?? 0;

  // Clean up expired session cache
  const sessionResult = await d1.prepare(
    'DELETE FROM session_cache WHERE expires_at < ?'
  ).bind(now).run();
  total += sessionResult.meta.changes ?? 0;

  // Clean up expired spoken intro cache
  const introResult = await d1.prepare(
    'DELETE FROM spoken_intro_cache WHERE expires_at < ?'
  ).bind(now).run();
  total += introResult.meta.changes ?? 0;

  // Clean up expired rate limits
  const rateLimitResult = await d1.prepare(
    'DELETE FROM rate_limit_counters WHERE window_start + window_seconds < ?'
  ).bind(now).run();
  total += rateLimitResult.meta.changes ?? 0;

  return { detail: `${total}expiredDeleted`, itemsProcessed: total };
}

// ── Task 3: Payment Dunning ───────────────────────────────────────────
async function taskPaymentDunning(): Promise<{ detail: string; itemsProcessed: number }> {
  const turso = getTursoClient();
  const failed = await turso.execute({
    sql: `SELECT id, uid, retry_count, metadata 
          FROM billing_operations 
          WHERE status = 'failed' 
            AND (retry_count IS NULL OR retry_count < 3) 
            AND (retry_at IS NULL OR retry_at < ?)
          LIMIT 50`,
    args: [Date.now() - 86400000], // older than 1 day
  });

  if (failed.rows.length > 0) {
    for (const row of failed.rows) {
      const r = row as unknown as { id: string; uid: string; retry_count?: number };
      const retryCount = (r.retry_count || 0) + 1;

      logStructured('dunning_retry', {
        paymentId: r.id,
        uid: r.uid,
        retryCount,
        maxRetries: 3,
      });

      const nextRetry = Date.now() + (retryCount * 3 * 86400000); // 3, 6, 9 days
      await turso.execute({
        sql: `UPDATE billing_operations SET retry_count = ?, retry_at = ?, updated_at = ? WHERE id = ?`,
        args: [retryCount, nextRetry, new Date().toISOString(), r.id],
      });
    }
  }
  return { detail: `${failed.rows.length}retried`, itemsProcessed: failed.rows.length };
}

// ── Task 4: Queue Health Check ────────────────────────────────────────
// Verifies the queue consumer is processing messages by checking queue
// depth via KV-stored metrics. If no messages have been processed in
// the last 24 hours, logs a warning.
async function taskQueueHealthCheck(env: any): Promise<{ detail: string; itemsProcessed: number }> {
  try {
    const kv = env.CACHE as { get: (key: string) => Promise<string | null> } | undefined;
    if (!kv) {
      logStructured('queue_health', { status: 'no_kv_binding', message: 'KV binding not available for health check' });
      return { detail: 'noKV', itemsProcessed: 0 };
    }

    // Read the last queue metrics stored by the queue consumer
    const lastMetricsJson = await kv.get('queue:last_metrics');
    let stalled = true;
    let detail = 'unknown';

    if (lastMetricsJson) {
      const lastMetrics = safeJsonParse<Record<string, unknown>>(lastMetricsJson, {});
      if (lastMetrics && typeof lastMetrics === 'object' && 'timestamp' in lastMetrics) {
        const lastProcessed = new Date(String(lastMetrics.timestamp)).getTime();
        const hoursSinceLastProcessed = (Date.now() - lastProcessed) / (1000 * 60 * 60);

        if (hoursSinceLastProcessed < 25) {
          stalled = false;
          detail = `active(lastProcessed=${Math.round(hoursSinceLastProcessed)}hAgo)`;
        } else {
          detail = `stalled(${Math.round(hoursSinceLastProcessed)}hSinceLastMsg)`;
        }

        logStructured('queue_health', {
          status: stalled ? 'stalled' : 'active',
          hoursSinceLastProcessed: Math.round(hoursSinceLastProcessed * 10) / 10,
          lastBatchProcessed: Number(lastMetrics.processed ?? 0),
          lastBatchFailed: Number(lastMetrics.failed ?? 0),
          lastTimestamp: String(lastMetrics.timestamp),
        });
      } else {
        detail = 'parseError';
      }
    } else {
      detail = 'noMetrics';
      logStructured('queue_health', { status: 'no_metrics', message: 'No queue metrics found in KV' });
    }

    if (stalled && lastMetricsJson) {
      // Log a warning but don't throw — queue health is informational
      logStructured('queue_health_warning', {
        warning: 'Queue consumer appears stalled — no messages processed in >24h',
        detail,
      });
    }

    return { detail, itemsProcessed: stalled ? 0 : 1 };
  } catch (e) {
    logStructured('queue_health_error', { error: (e as Error).message });
    return { detail: `error(${(e as Error).message})`, itemsProcessed: 0 };
  }
}

// ── Task 5: Studio Cleanup ────────────────────────────────────────────
async function taskStudioCleanup(env: any): Promise<{ detail: string; itemsProcessed: number }> {
  const { studioCleanup } = await import('../workers/studio-cleanup');
  const result = await studioCleanup(env);
  return { detail: `${result.deleted}deleted`, itemsProcessed: result.deleted };
}

// ── Task 6: Trial Expiry Notification ─────────────────────────────────
/**
 * Check for users whose trial is expiring within the next 3 days
 * and send a warning email. This runs once per day in the daily cron.
 */
async function taskTrialExpiryNotification(env: any): Promise<{ detail: string; itemsProcessed: number }> {
  const turso = getTursoClient();
  const threeDaysFromNow = Date.now() + 3 * 24 * 60 * 60 * 1000;
  const now = Date.now();

  // Find users with active trials that expire within 3 days
  const result = await turso.execute({
    sql: `SELECT uid, email, display_name, trial_expires_at
          FROM user_profiles
          WHERE trial_expires_at IS NOT NULL
            AND trial_expires_at > 0
            AND trial_expires_at <= ?
            AND trial_expires_at > ?
            AND (trial_expiry_notified_at IS NULL OR trial_expiry_notified_at < ?)
          LIMIT 100`,
    args: [threeDaysFromNow, now, now - 86400000], // not notified in last 24h
  });

  let notified = 0;
  for (const row of result.rows) {
      const r = row as unknown as { uid: string; email?: string; display_name?: string; trial_expires_at?: number };
    const uid = String(r.uid || '').trim();
    const email = String(r.email || '').trim();
    const name = String(r.display_name || r.email || 'Valued Customer').trim();
    const trialExpiresAt = Number(r.trial_expires_at || 0);

    if (!uid || !email) continue;

    try {
      const { sendEmail } = await import('../email/service');
      const daysLeft = Math.max(1, Math.ceil((trialExpiresAt - now) / (24 * 60 * 60 * 1000)));
      const html = `
        <h2>Your V-Flow AI Trial is Ending</h2>
        <p>Hi ${name},</p>
        <p>Your free trial will expire in <strong>${daysLeft} day${daysLeft === 1 ? '' : 's'}</strong>.</p>
        <p>To continue using V-Flow AI without interruption, choose a plan that fits your needs.</p>
        <p><a href="/app/account?tab=billing" style="display:inline-block;padding:12px 24px;background:#6366f1;color:#fff;text-decoration:none;border-radius:8px;">Choose a Plan</a></p>
        <p style="margin-top:16px;font-size:12px;color:#64748b;">If you have any questions, reply to this email or contact support@v-flow-ai.com</p>
      `;
      await sendEmail({
        to: email,
        subject: `Your V-Flow AI Trial Expires in ${daysLeft} Day${daysLeft === 1 ? '' : 's'}`,
        html,
        category: 'notification:monthly_usage',
        uid,
      });

      // Mark as notified
      await turso.execute({
        sql: "UPDATE user_profiles SET trial_expiry_notified_at = ? WHERE uid = ?",
        args: [now, uid],
      });
      notified++;
    } catch (e) {
      logStructured('trial_expiry_notification_error', {
        uid,
        error: (e as Error).message,
      });
    }
  }

  return { detail: `${notified}notified`, itemsProcessed: notified };
}

// ── Main Entry Point ─────────────────────────────────────────────────

/**
 * Run all daily maintenance tasks.
 * Each task is independently try-caught so one failure doesn't block others.
 * Results are returned as structured TaskResult[] for observability.
 */
export async function runDailyMaintenance(env: any, ctx?: any): Promise<DailyMaintenanceResult> {
  const start = Date.now();
  const results: TaskResult[] = [];

  // ── 1. R2 Cleanup (ALL R2 buckets) ────────────────────────────────
  results.push(await runTask('r2_cleanup', () => taskR2Cleanup(env)));

  // ── 2. Abuse Score Decay ──────────────────────────────────────────
  results.push(await runTask('abuse_decay', () => taskAbuseDecay(env)));

  // ── 3. D1 Cache Cleanup ──────────────────────────────────────────
  results.push(await runTask('d1_cache_cleanup', () => taskD1CacheCleanup(env)));

  // ── 3. Payment Dunning ────────────────────────────────────────────
  results.push(await runTask('payment_dunning', () => taskPaymentDunning()));

  // ── 4. Queue Health Check ─────────────────────────────────────────
  results.push(await runTask('queue_health', () => taskQueueHealthCheck(env)));

  // ── 5. Studio Cleanup ─────────────────────────────────────────────
  results.push(await runTask('studio_cleanup', () => taskStudioCleanup(env)));

  // ── 6. Trial Expiry Notification ─────────────────────────────────
  results.push(await runTask('trial_expiry_notification', () => taskTrialExpiryNotification(env)));

  const totalDurationMs = Date.now() - start;
  const allOk = results.every((r) => r.status === 'ok');
  const summary = results.map((r) => `${r.name}:${r.status}`).join(' | ');

  logStructured('cron_daily_maintenance', {
    summary,
    allOk,
    totalDurationMs,
    tasks: results,
  });

  return { tasks: results, totalDurationMs, allOk, summary };
}
