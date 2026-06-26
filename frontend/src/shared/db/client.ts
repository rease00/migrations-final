// ✅ Uses getEnv() instead of raw process.env — correct pattern.
// getEnv() is Cloudflare Workers–compatible (env.handler argument)
// and falls back to process.env for Node.js dev environments.
import { createClient, type Client, type InArgs, type InValue } from '@libsql/client/web';
import { getEnv } from '@/shared/utils/env';

interface DbEnv {
  TURSO_DB_URL?: string;
  TURSO_DB_TOKEN?: string;
}

/**
 * Optional configuration for the Turso client connection.
 *
 * @property timeoutMs - Query timeout in milliseconds. Queries exceeding
 *   this duration will cause the promise to reject with a TimeoutError.
 *   Default: 30_000 (30 seconds).
 * @property retryCount - Number of automatic retry attempts on transient
 *   failures (timeout, network error). Retries use a simple linear backoff
 *   (500ms × attempt). Default: 0 (no retries).
 */
export interface TursoClientOptions {
  timeoutMs?: number;
  retryCount?: number;
}

export class TimeoutError extends Error {
  constructor(sql: string, timeoutMs: number) {
    super(`Query timed out after ${timeoutMs}ms: ${sql.slice(0, 120)}`);
    this.name = 'TimeoutError';
  }
}

let client: Client | null = null;
let clientOptions: TursoClientOptions | null = null;

export function getTursoClient(env?: DbEnv, options?: TursoClientOptions): Client {
  if (client && !options) return client;
  // If options differ from cached client, create a new one
  if (client && options) {
    const sameOpts =
      clientOptions?.timeoutMs === options.timeoutMs &&
      clientOptions?.retryCount === options.retryCount;
    if (sameOpts) return client;
    // Different options — close existing and recreate
    client.close?.();
    client = null;
    clientOptions = null;
  }
  const url = env?.TURSO_DB_URL || getEnv('TURSO_DB_URL');
  const token = env?.TURSO_DB_TOKEN || getEnv('TURSO_DB_TOKEN');
  if (!url) throw new Error('TURSO_DB_URL is required');
  if (!token) throw new Error('TURSO_DB_TOKEN is required');
  client = createClient({ url, authToken: token });
  clientOptions = options ?? null;
  return client;
}

export function resetTursoClient(): void {
  if (client) {
    client.close?.();
    client = null;
  }
  clientOptions = null;
}

/**
 * Execute a query with optional timeout and retry support.
 * Wraps `client.execute()` with a race against a timeout promise.
 */
export async function executeWithTimeout(
  sql: string,
  args?: InArgs,
  options?: { timeoutMs?: number; retryCount?: number; db?: Client },
): Promise<Awaited<ReturnType<Client['execute']>>> {
  const timeoutMs = options?.timeoutMs ?? 30_000;
  const maxRetries = options?.retryCount ?? 0;
  const db = options?.db ?? getTursoClient();

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const resultPromise = db.execute({ sql, args: args ?? [] });

      // Race the query against a timeout
      const result = await Promise.race([
        resultPromise,
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new TimeoutError(sql, timeoutMs)), timeoutMs),
        ),
      ]);

      return result;
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      lastError = error;

      // Don't retry timeouts — the timeout is already generous
      if (error instanceof TimeoutError) throw error;

      if (attempt < maxRetries) {
        // Linear backoff: 500ms × attempt (1-indexed)
        await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
      }
    }
  }

  throw lastError ?? new Error('executeWithTimeout: unknown error');
}
