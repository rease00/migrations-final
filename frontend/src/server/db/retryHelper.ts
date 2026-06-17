/**
 * Retry helper for transient database errors (libsql/Turso).
 * Wraps operations with exponential backoff, jitter, and structured error logging.
 */

import { createLogger } from '../observability/logger';

const MAX_RETRIES = 5;
const BASE_DELAY = 100; // ms
const JITTER_RANGE = 0.2; // ±20%

const log = createLogger('db.retry');

function isTransientError(error: unknown): boolean {
  const msg = String(error).toLowerCase();
  return (
    msg.includes('timeout') ||
    msg.includes('closed') ||
    msg.includes('connection') ||
    msg.includes('reset') ||
    msg.includes('busy') ||
    msg.includes('locked') ||
    msg.includes('server error') ||
    msg.includes('network') ||
    msg.includes('econnrefused') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout')
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Calculate delay with exponential backoff and random jitter.
 * Delay = BASE_DELAY * 2^(attempt-1) with ±20% jitter.
 */
function calculateDelay(attempt: number): number {
  const base = BASE_DELAY * Math.pow(2, attempt - 1);
  const jitter = base * JITTER_RANGE * (Math.random() * 2 - 1); // ±20%
  return Math.max(0, Math.round(base + jitter));
}

/**
 * Wraps a database operation with retry logic for transient errors.
 * Uses exponential backoff with jitter and structured logging.
 *
 * @param operation - Async DB operation to retry
 * @param context - Human-readable description for error logs (e.g. "updateAccountEntitlements uid=abc123")
 * @returns Result of the operation
 * @throws The last error if all retries are exhausted or the error is non-transient
 */
export async function withDbRetry<T>(
  operation: () => Promise<T>,
  context: string
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (!isTransientError(error) || attempt === MAX_RETRIES) {
        log.error('db_operation_failed', {
          context,
          attempt,
          maxRetries: MAX_RETRIES,
          error: (error as Error).message,
        });
        throw error;
      }
      const delay = calculateDelay(attempt);
      log.warn('db_operation_retrying', {
        context,
        attempt,
        nextDelayMs: delay,
        error: (error as Error).message,
      });
      await sleep(delay);
    }
  }
  throw lastError;
}
