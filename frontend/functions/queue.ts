/**
 * Queue Consumer Handler (Pages Function)
 *
 * Processes TTS job batches from the Cloudflare Queue (vf-tts-jobs)
 * or via HTTP POST for testing / external integrations.
 *
 * Features:
 *  - Batch processing: handles up to N messages per invocation
 *  - DLQ handling: detects Dead Letter Queue messages and logs failures
 *  - Idempotent processing: each job can be safely processed more than once
 *  - Structured metrics logging for observability dashboard
 *
 * NOTE: Retries are delegated to Cloudflare Queue (`max_retries: 5` in
 *       wrangler.jsonc). The consumer throws on failure so CF Queue
 *       handles retry + DLQ routing automatically.
 *
 * NOTE: max_batch_size is configured in wrangler.jsonc under queue.consumers.
 *       Increase from 1 to 10 to process up to 10 messages per batch.
 */

import { createLogger } from '../src/server/observability/logger';
import type { Client } from '@libsql/client/web';

const queueLog = createLogger('queue');

// ── Types ─────────────────────────────────────────────────────────────

interface QueueJobPayload {
  type: 'tts:batch' | 'billing:webhook' | 'studio:cleanup' | 'watermark:apply';
  uid: string;
  payload: Record<string, unknown>;
  createdAt: string;
  error?: string;
  retryCount?: number;
}

interface QueueMessage {
  id: string;
  timestamp: Date;
  body: QueueJobPayload;
}

interface QueueBatch {
  messages: QueueMessage[];
}

interface QueueMetrics {
  type: 'queue_metrics';
  queue: string;
  isDlq: boolean;
  processed: number;
  failed: number;
  dlqHandled: number;
  batchSize: number;
  timestamp: string;
  durationMs: number;
}

// ── DLQ Detection ────────────────────────────────────────────────────
const DLQ_QUEUE_NAME = 'vf-tts-jobs-dlq';

function isDlqMessage(request: Request, env: Record<string, unknown>): boolean {
  const queueName = (env as Record<string, string>).QUEUE_NAME || '';
  if (queueName.toLowerCase().includes('dlq')) return true;
  const headerQueue = request.headers.get('X-Queue-Name') || '';
  if (headerQueue.toLowerCase().includes('dlq')) return true;
  return false;
}

// ── DB Helpers ────────────────────────────────────────────────────────
// domain_jobs schema: { id, uid, payload_json, created_at, updated_at }
// type, status, error_message are stored inside payload_json since the
// DB schema uses JSON-blob columns.

async function getDb(): Promise<Client> {
  const { getTursoClient } = await import('../src/shared/db/client');
  return getTursoClient();
}

async function persistFailedJob(
  job: QueueJobPayload,
  errorMessage: string,
  source: 'dlq' | 'permanent_failure',
): Promise<void> {
  const id = `${source}_${job.uid}_${Date.now()}`;
  const now = Date.now();
  const fullPayload = {
    ...job,
    type: job.type || 'unknown',
    status: 'failed',
    errorMessage,
    persistedAt: new Date().toISOString(),
  };
  try {
    const db = await getDb();
    await db.execute({
      sql: `INSERT INTO domain_jobs (id, uid, payload_json, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              payload_json = ?,
              updated_at = ?`,
      args: [
        id,
        job.uid,
        JSON.stringify(fullPayload),
        job.createdAt || new Date(now).toISOString(),
        now,
        JSON.stringify(fullPayload),
        now,
      ],
    });
  } catch (dbError) {
    queueLog.error('db_write_failed', { source, jobUid: job.uid, error: String(dbError) });
  }
}

// ── DLQ Handler ───────────────────────────────────────────────────────
async function handleDlqMessages(messages: QueueMessage[]): Promise<void> {
  for (const message of messages) {
    const job = message.body;

    queueLog.error('dlq_message', {
      queue: DLQ_QUEUE_NAME,
      jobType: job.type,
      uid: job.uid,
      error: job.error || 'Unknown DLQ error',
      retryCount: job.retryCount ?? 0,
      messageId: message.id,
    });

    // Update job status to failed in DB with full context
    await persistFailedJob(job, job.error || 'Exhausted all retries — landed in DLQ', 'dlq');
  }
}

// ── Main Handler ─────────────────────────────────────────────────────

export async function onRequest(context: {
  request: Request;
  env: Record<string, unknown>;
}) {
  const { env, request } = context;
  if (request.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  const startTime = Date.now();
  const isDlq = isDlqMessage(request, env);
  const batch: QueueBatch = await request.json();

  // ── DLQ branch: log failures, update DB, do not retry ────────────────
  if (isDlq) {
    await handleDlqMessages(batch.messages);

    const metrics: QueueMetrics = {
      type: 'queue_metrics',
      queue: DLQ_QUEUE_NAME,
      isDlq: true,
      processed: 0,
      failed: 0,
      dlqHandled: batch.messages.length,
      batchSize: batch.messages.length,
      timestamp: new Date().toISOString(),
      durationMs: Date.now() - startTime,
    };
    queueLog.info('dlq_metrics', metrics as unknown as Record<string, unknown>);

    return new Response(JSON.stringify({ handled: batch.messages.length, queue: DLQ_QUEUE_NAME }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // ── Normal queue processing: delegate to handleTtsQueue ──────────────
  // Retries are delegated to Cloudflare Queue (max_retries: 5).
  // If any message fails, we throw so CF Queue retries the batch.
  // After max_retries is exhausted, CF Queue routes to the DLQ where
  // handleDlqMessages persists the permanent failures.
  const { handleTtsQueue } = await import('../src/server/workers/tts-consumer');

  let processed = 0;
  let failed = 0;
  let lastError: Error | null = null;

  // ── Batch processing with concurrency limit of 3 ──────────────
  // Uses Promise.allSettled so that one failure does not stop others.
  // The batch is split into chunks of 3, processed sequentially.
  const CONCURRENCY_LIMIT = 3;

  for (let i = 0; i < batch.messages.length; i += CONCURRENCY_LIMIT) {
    const chunk = batch.messages.slice(i, i + CONCURRENCY_LIMIT);
    const results = await Promise.allSettled(
      chunk.map(async (message) => {
        await handleTtsQueue({ messages: [message] }, env);
      }),
    );

    for (let j = 0; j < results.length; j++) {
      const result = results[j];
      const message = chunk[j]!;
      if (result.status === 'fulfilled') {
        processed++;
      } else {
        const error = result.reason;
        const errMsg = error instanceof Error ? error.message : String(error);
        queueLog.error('queue_error', {
          jobType: message.body.type,
          uid: message.body.uid,
          error: errMsg,
        });
        failed++;
        lastError = error instanceof Error ? error : new Error(errMsg);
      }
    }
  }

  // If any messages failed, throw so CF Queue sees the batch as failed
  // and retries according to max_retries: 5. All messages in the batch
  // will be retried together (idempotent processing is assumed).
  if (lastError) {
    throw lastError;
  }

  // ── Structured Metrics ─────────────────────────────────────────────
  const metrics: QueueMetrics = {
    type: 'queue_metrics',
    queue: 'vf-tts-jobs',
    isDlq: false,
    processed,
    failed,
    dlqHandled: 0,
    batchSize: batch.messages.length,
    timestamp: new Date().toISOString(),
    durationMs: Date.now() - startTime,
  };
  queueLog.info('queue_metrics', metrics as unknown as Record<string, unknown>);

  return new Response(JSON.stringify({ processed, failed }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}
