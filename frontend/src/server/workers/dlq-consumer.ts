/**
 * DLQ Consumer — Dead Letter Queue Handler
 *
 * Consumes messages from `vf-tts-jobs-dlq` (the Dead Letter Queue for
 * the TTS job pipeline). Messages land here after exhausting 5 retries
 * in the main `vf-tts-jobs` queue consumer.
 *
 * Responsibilities:
 *  1. Log failed job details with structured error info
 *  2. Notify via Sentry (captureException with context)
 *  3. Update Turso `domain_jobs` table with failed status
 *     (persistent audit trail — survives cold starts)
 *  4. Acknowledge all messages (ack_batch = true) to remove from DLQ
 *
 * NOTE: This consumer does NOT retry. By the time a message reaches
 * the DLQ, it has exhausted all retries. We log, persist, and move on.
 */

import type { Client } from '@libsql/client/web';
import { getTursoClient } from '@/shared/db/client';
import { createLogger } from '../observability/logger';

const dlqLogger = createLogger('dlq-consumer');

// ── Types ─────────────────────────────────────────────────────────────

export interface DlqMessageBody {
  type: 'tts:batch' | 'billing:webhook' | 'studio:cleanup' | 'watermark:apply';
  uid: string;
  payload: Record<string, unknown>;
  createdAt: string;
  error?: string;
  retryCount?: number;
}

export interface DlqBatch {
  queue: string;
  messages: {
    id: string;
    timestamp: Date;
    body: DlqMessageBody;
  }[];
  ackAll: () => void;
  retryAll: () => void;
}

// ── Sentry Reporting ──────────────────────────────────────────────────

/**
 * Report an error to Sentry with structured context.
 * Gracefully handles Sentry not being configured.
 */
async function reportToSentry(
  error: Error,
  context: Record<string, unknown>,
): Promise<void> {
  try {
    const Sentry = await import('@sentry/node');
    Sentry.captureException(error, {
      tags: { source: 'dlq-consumer' },
      extra: context,
    });
  } catch {
    // Sentry not configured — non-blocking
  }
}

// ── DB Helpers ────────────────────────────────────────────────────────

/**
 * Persist a failed DLQ message to Turso `domain_jobs`.
 * Uses the existing schema: id, uid, type, status, payload_json,
 * error_message, created_at, completed_at, updated_at.
 */
async function persistFailedJob(
  db: Client,
  job: DlqMessageBody,
  errorMessage: string,
): Promise<void> {
  const id = `dlq_${job.uid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const now = new Date().toISOString();
  const fullPayload = {
    ...job,
    dlqReceivedAt: now,
  };

  try {
    await db.execute({
      sql: `INSERT INTO domain_jobs (id, uid, type, status, payload_json, error_message, created_at, updated_at)
            VALUES (?, ?, ?, 'failed', ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              status = 'failed',
              payload_json = excluded.payload_json,
              error_message = excluded.error_message,
              updated_at = excluded.updated_at`,
      args: [
        id,
        job.uid,
        job.type || 'unknown',
        JSON.stringify(fullPayload),
        errorMessage,
        job.createdAt || now,
        now,
      ],
    });
  } catch (dbError) {
    dlqLogger.error('db_write_failed', { jobUid: job.uid, error: String(dbError) });
  }
}

// ── Structured Logging ────────────────────────────────────────────────

interface DlqMetrics {
  type: 'dlq_metrics';
  queue: string;
  processed: number;
  errorCount: number;
  jobTypes: Record<string, number>;
  timestamp: string;
  durationMs: number;
}

// ── Main Handler ──────────────────────────────────────────────────────

/**
 * Handle a batch of messages from the DLQ.
 *
 * Each message has exhausted all retries. We:
 *  1. Log structured error info
 *  2. Report to Sentry (if configured)
 *  3. Persist to Turso domain_jobs as 'failed'
 *  4. Ack all messages (remove from DLQ)
 *
 * @param batch - The DLQ message batch from Cloudflare Queues
 */
export async function handleDlqQueue(batch: DlqBatch): Promise<void> {
  const startTime = Date.now();
  const jobTypeCounts: Record<string, number> = {};
  let processed = 0;
  let errorCount = 0;

  for (const message of batch.messages) {
    const job = message.body;

    // Track job types for metrics
    const jt = job.type || 'unknown';
    jobTypeCounts[jt] = (jobTypeCounts[jt] || 0) + 1;

    const errorMessage = job.error || 'Exhausted all retries — landed in DLQ';

    // 1. Structured error log
    dlqLogger.error('dlq_message', {
      queue: batch.queue || 'vf-tts-jobs-dlq',
      jobType: jt,
      uid: job.uid,
      error: errorMessage,
      retryCount: job.retryCount ?? 0,
      messageId: message.id,
    });

    // 2. Sentry notification
    const dlqError = new Error(errorMessage);
    dlqError.name = 'DlqMessageError';
    await reportToSentry(dlqError, {
      jobType: jt,
      uid: job.uid,
      retryCount: job.retryCount ?? 0,
      messageId: message.id,
      queue: batch.queue,
      payload: job.payload,
    });

    // 3. Persist to Turso
    try {
      const db = getTursoClient();
      await persistFailedJob(db, job, errorMessage);
      processed++;
    } catch (err) {
      errorCount++;
      dlqLogger.error('persist_failed', { messageId: message.id, error: String(err) });
    }
  }

  // 4. Acknowledge all messages — remove from DLQ
  try {
    batch.ackAll();
  } catch (ackError) {
    dlqLogger.error('ack_all_failed', { error: String(ackError) });
  }

  // 5. Emit metrics
  const metrics: DlqMetrics = {
    type: 'dlq_metrics',
    queue: batch.queue || 'vf-tts-jobs-dlq',
    processed,
    errorCount,
    jobTypes: jobTypeCounts,
    timestamp: new Date().toISOString(),
    durationMs: Date.now() - startTime,
  };
  dlqLogger.info('dlq_metrics', metrics as any);
}
