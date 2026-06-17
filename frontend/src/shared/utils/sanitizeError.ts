/**
 * Error sanitization utility.
 *
 * Strips sensitive information from error messages before they reach logs,
 * the client, or Sentry. Prevents accidental leakage of:
 * - Internal filesystem paths (e.g., `C:\Users\...`, `/home/user/...`)
 * - Environment variable names (e.g., `DATABASE_URL`, `API_KEY`)
 * - Connection strings and credentials embedded in error messages
 * - Access tokens, secrets, and other PII
 *
 * @example
 *   try {
 *     await db.query(...);
 *   } catch (err) {
 *     const safe = sanitizeError(err);
 *     logger.error('db_query_failed', { error: safe.message });
 *     return new Response(safe.message, { status: 500 });
 *   }
 */

// ─── Patterns ──────────────────────────────────────────────────────

/** Filesystem paths: Windows, Linux, macOS */
const PATH_PATTERN = /[a-zA-Z]:\\(?:[^\\\s]+\\)*[^\\\s]*|\/(?:[^\s/]+\/)*[^\s/]*/g;

/** Common environment variable name patterns (uppercase + underscores, known names) */
const ENV_VAR_PATTERN =
  /\b(?:DATABASE_URL|DB_URL|TURSO_|LIBSQL_|POSTGRES_|MYSQL_|MONGODB_|REDIS_|API_KEY|API_SECRET|SECRET|TOKEN|PASSWORD|PASSWD|CREDENTIALS|AUTH_TOKEN|ACCESS_KEY|SECRET_KEY|PRIVATE_KEY|JWT_SECRET|SESSION_SECRET|TURNSTILE_SECRET|TURNSTILE_SITE|RAZORPAY_KEY|RAZORPAY_SECRET|RAZORPAY_WEBHOOK|GCP_PROJECT|GCP_API_KEY|STRIPE_|SENTRY_|CLOUDFLARE_|CF_|NODE_ENV|ENVIRONMENT|LOG_LEVEL|VF_)[a-zA-Z0-9_]*\b/g;

/** Possible connection strings: protocol://user:pass@host */
const CONNECTION_STRING_PATTERN =
  /\b\w+:\/\/[^\s:]+:[^\s@]+@[^\s]+\b/g;

/** UUIDs and similar identifiers that could be used for tracking */
const UUID_PATTERN =
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;

/** Stack trace line patterns — we keep the function name but strip the file path */
const STACK_FRAME_PATTERN = /(\s+at\s+(?:\w+(?:\.\w+)*\s+)?\()?[^\s)]+:\d+:\d+/g;

// ─── Sanitizer ─────────────────────────────────────────────────────

export interface SanitizedError {
  /** Clean error message with sensitive data redacted. */
  message: string;
  /** Clean stack trace (may be empty if original error had no stack). */
  stack: string;
  /** Error name (e.g., "TypeError", "SyntaxError"). */
  name: string;
  /** Whether the original message contained something that was sanitized. */
  wasSanitized: boolean;
}

/** Redact sensitive patterns from a single string. */
function redact(input: string): { result: string; changed: boolean } {
  let cleaned = input;
  let changed = false;

  const replaceStr = (pattern: RegExp, replacement: string): void => {
    const before = cleaned;
    cleaned = cleaned.replace(pattern, replacement);
    if (cleaned !== before) changed = true;
  };

  const replaceFn = (
    pattern: RegExp,
    replacer: (match: string) => string,
  ): void => {
    const before = cleaned;
    cleaned = cleaned.replace(pattern, replacer);
    if (cleaned !== before) changed = true;
  };

  replaceStr(CONNECTION_STRING_PATTERN, '[REDACTED_CREDENTIALS]');
  replaceStr(ENV_VAR_PATTERN, '[REDACTED_ENV_VAR]');
  replaceStr(PATH_PATTERN, '[REDACTED_PATH]');
  replaceStr(UUID_PATTERN, '[REDACTED_UUID]');
  replaceFn(STACK_FRAME_PATTERN, (match: string) => {
    // Keep the function name and "at", strip the file:line:col
    const atIndex = match.lastIndexOf('at ');
    if (atIndex >= 0) {
      return match.substring(0, atIndex + 2) + '[REDACTED_STACK]';
    }
    return '[REDACTED_STACK]';
  });

  return { result: cleaned, changed };
}

/**
 * Sanitize an error by stripping sensitive information from its message
 * and stack trace. Returns a {@link SanitizedError} object with clean fields.
 *
 * @param error - The original Error (or any thrown value).
 * @returns A sanitized error object safe for logging or client responses.
 */
export function sanitizeError(error: unknown): SanitizedError {
  if (error instanceof Error) {
    const msgRedacted = redact(error.message);
    const stackRedacted = redact(error.stack || '');

    return {
      message: msgRedacted.result,
      stack: stackRedacted.result,
      name: error.name,
      wasSanitized: msgRedacted.changed || stackRedacted.changed,
    };
  }

  // Non-Error thrown values (string, number, etc.)
  const strMessage = String(error);
  const redacted = redact(strMessage);
  return {
    message: redacted.result,
    stack: '',
    name: typeof error,
    wasSanitized: redacted.changed,
  };
}

/**
 * Strip sensitive info from an error message for client-facing responses.
 * Unlike `sanitizeError`, this only cleans the message string — no stack.
 *
 * @param message - The raw error message.
 * @returns A sanitized message safe to send to the client.
 */
export function sanitizeErrorMessage(message: string): string {
  return redact(message).result;
}
