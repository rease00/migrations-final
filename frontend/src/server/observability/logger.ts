/**
 * Structured logger for V FLOW AI server-side code.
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

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogContext {
  [key: string]: unknown;
}

export interface Logger {
  debug(event: string, context?: LogContext): void;
  info(event: string, context?: LogContext): void;
  warn(event: string, context?: LogContext): void;
  error(event: string, context?: LogContext): void;
  child(additionalContext: LogContext): Logger;
}

const LOG_LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const resolveMinLevel = (): LogLevel => {
  const level = String(process.env.LOG_LEVEL || process.env.VF_LOG_LEVEL || 'info').toLowerCase();
  if (level === 'debug' || level === 'info' || level === 'warn' || level === 'error') return level;
  return 'info';
};

const MIN_LEVEL: LogLevel = resolveMinLevel();
const IS_PROD = (process.env.NODE_ENV || '').toLowerCase() === 'production' || (process.env.ENVIRONMENT || '').toLowerCase() === 'production';

const emit = (level: LogLevel, namespace: string, baseContext: LogContext, event: string, context: LogContext | undefined): void => {
  if (LOG_LEVEL_PRIORITY[level] < LOG_LEVEL_PRIORITY[MIN_LEVEL]) return;
  const payload = {
    ts: new Date().toISOString(),
    level,
    namespace,
    event,
    ...baseContext,
    ...(context || {}),
  };
  // Production: emit JSON for log aggregation. Dev: emit human-readable.
  const line = IS_PROD ? JSON.stringify(payload) : `${payload.ts} [${level.toUpperCase()}] ${namespace}: ${event} ${JSON.stringify(context || {})}`;
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else if (level === 'debug') {
    console.debug(line);
  } else {
    console.log(line);
  }
};

export function createLogger(namespace: string, baseContext: LogContext = {}): Logger {
  return {
    debug: (event, context) => emit('debug', namespace, baseContext, event, context),
    info: (event, context) => emit('info', namespace, baseContext, event, context),
    warn: (event, context) => emit('warn', namespace, baseContext, event, context),
    error: (event, context) => emit('error', namespace, baseContext, event, context),
    child: (additionalContext) => createLogger(namespace, { ...baseContext, ...additionalContext }),
  };
}

/** Default application-level logger. */
export const appLogger = createLogger('app');
