/**
 * Structured logger for V-Flow AI server-side code.
 *
 * Replaces ad-hoc `console.log/console.error` calls with a single source of
 * truth that emits JSON log lines with consistent fields. Cloudflare
 * Logpush can ingest these directly for log aggregation.
 *
 * Usage:
 *   const logger = createLogger('api.billing');
 *   logger.info('webhook_received', { eventId, type: event.type });
 *   logger.error('webhook_failed', { error: err.message });
 */

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogContext {
  [key: string]: unknown;
}

/**
 * Generate a short, unique request identifier for log correlation.
 * Format: `req_<8-hex>` — lightweight, sortable-ish, collision-resistant
 * enough for per-request tracing inside a single Worker isolate.
 */
export function generateRequestId(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  return `req_${Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")}`;
}

export interface Logger {
  debug(event: string, context?: LogContext): void;
  info(event: string, context?: LogContext): void;
  warn(event: string, context?: LogContext): void;
  error(event: string, context?: LogContext): void;
  child(additionalContext: LogContext): Logger;
  /** Create a child logger with requestId pre-bound. */
  withRequestId(requestId: string): Logger;
  /** Create a child logger with both requestId and userId pre-bound. */
  withUser(requestId: string, userId: string): Logger;
  /**
   * Create a child logger with a correlation ID for cross-service tracing.
   * Use this when propagating a trace context across async boundaries
   * (e.g., Queue consumers, cron triggers, downstream API calls).
   */
  withCorrelationId(correlationId: string): Logger;
}

const LOG_LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const resolveMinLevel = (): LogLevel => {
  const level = String(
    process.env.LOG_LEVEL || process.env.VF_LOG_LEVEL || "info",
  ).toLowerCase();
  if (
    level === "debug" ||
    level === "info" ||
    level === "warn" ||
    level === "error"
  )
    return level;
  return "info";
};

const getMinLevel = (): LogLevel => resolveMinLevel();
const getIsProd = (): boolean =>
  (process.env.NODE_ENV || "").toLowerCase() === "production" ||
  (process.env.ENVIRONMENT || "").toLowerCase() === "production";

const emit = (
  level: LogLevel,
  namespace: string,
  baseContext: LogContext,
  event: string,
  context: LogContext | undefined,
): void => {
  if (LOG_LEVEL_PRIORITY[level] < LOG_LEVEL_PRIORITY[getMinLevel()]) return;
  const payload = {
    ts: new Date().toISOString(),
    level,
    namespace,
    event,
    ...baseContext,
    ...(context || {}),
  };
  // Production: emit JSON for log aggregation. Dev: emit human-readable.
  const line = getIsProd()
    ? JSON.stringify(payload)
    : `${payload.ts} [${level.toUpperCase()}] ${namespace}: ${event} ${JSON.stringify(context || {})}`;
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else if (level === "debug") {
    console.debug(line);
  } else {
    console.log(line);
  }
};

export function createLogger(
  namespace: string,
  baseContext: LogContext = {},
): Logger {
  const make = (ctx: LogContext): Logger => ({
    debug: (event, context) => emit("debug", namespace, ctx, event, context),
    info: (event, context) => emit("info", namespace, ctx, event, context),
    warn: (event, context) => emit("warn", namespace, ctx, event, context),
    error: (event, context) => emit("error", namespace, ctx, event, context),
    child: (additionalContext) => make({ ...ctx, ...additionalContext }),
    withRequestId: (requestId) => make({ ...ctx, requestId }),
    withUser: (requestId, userId) => make({ ...ctx, requestId, userId }),
    withCorrelationId: (correlationId) => make({ ...ctx, correlationId }),
  });
  return make(baseContext);
}

/** Default application-level logger. */
export const appLogger = createLogger("app");
