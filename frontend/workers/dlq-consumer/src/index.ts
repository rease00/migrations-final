/**
 * DLQ Consumer Worker
 *
 * Standalone Cloudflare Worker that consumes messages from the
 * dead-letter queue (`vf-tts-jobs-dlq`). Deployed separately from
 * the Pages Functions project because Cloudflare Pages only supports
 * one `queue()` handler and there is no way to differentiate queue
 * sources within a single handler.
 *
 * Deploy:
 *   cd frontend/workers/dlq-consumer
 *   wrangler deploy
 */

import { createLogger } from '../../src/server/observability/logger';

const dlqLog = createLogger('dlq.consumer');

/**
 * The main queue consumer (in the Pages project) is configured with
 * `dead_letter_queue: "vf-tts-jobs-dlq"` in wrangler.jsonc. After
 * `max_retries: 5` are exhausted, Cloudflare routes the message here.
 */

import { handleDlqBatch } from '../../src/server/workers/dlq-consumer';

interface Env {
  CACHE: {
    get: (key: string) => Promise<string | null>;
    put: (key: string, value: string, opts?: { expirationTtl?: number }) => Promise<void>;
  };
  TURSO_DATABASE_URL?: string;
  TURSO_AUTH_TOKEN?: string;
}

export default {
  async queue(
    batch: { messages: { id: string; timestamp: Date; body: unknown }[] },
    env: Env,
    ctx: { waitUntil: (promise: Promise<unknown>) => void },
  ): Promise<void> {
    // Initialize DB client if credentials are available
    let db: import('@libsql/client/web').Client | undefined;
    if (env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN) {
      try {
        const { createClient } = await import('@libsql/client/web');
        db = createClient({
          url: env.TURSO_DATABASE_URL,
          authToken: env.TURSO_AUTH_TOKEN,
        });
      } catch (e) {
        dlqLog.error('db_client_creation_failed', { error: e instanceof Error ? e.message : String(e) });
      }
    }

    await handleDlqBatch(batch, db, env as unknown as Record<string, unknown>);
  },
};
