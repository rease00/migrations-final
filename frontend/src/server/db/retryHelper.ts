/**
 * Retry helper for transient database errors (libsql/Turso).
 * Wraps operations with exponential backoff and structured error logging.
 */

const MAX_RETRIES = 3;
const BASE_DELAY = 100; // ms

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
 * Wraps a database operation with retry logic for transient errors.
 * Logs errors with structured context string for debugging.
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
        console.error(`[DB] ${context} failed after ${attempt} attempt(s):`, error);
        throw error;
      }
      console.warn(`[DB] ${context} attempt ${attempt} failed, retrying in ${BASE_DELAY * Math.pow(2, attempt - 1)}ms...`, error);
      await sleep(BASE_DELAY * Math.pow(2, attempt - 1));
    }
  }
  throw lastError;
}
