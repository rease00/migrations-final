import { requestJson } from '../api/httpClient';
import { readEnvBoolean, readEnvNumber } from '../runtime/env';

type FrontendErrorSeverity = 'info' | 'warning' | 'error' | 'critical' | 'warn' | 'fatal';

interface FrontendErrorPayload {
  message: string;
  route?: string;
  component?: string;
  severity?: FrontendErrorSeverity;
  stack?: string;
  metadata?: Record<string, unknown>;
}

const isTelemetryEnabled = (): boolean => {
  const enabled = readEnvBoolean(
    import.meta.env.VITE_FRONTEND_OBSERVABILITY_ENABLED,
  );
  return enabled ?? true;
};

const errorSampleRate = (): number => {
  const raw = readEnvNumber(
    import.meta.env.VITE_FRONTEND_ERROR_SAMPLE_RATE,
  );
  if (!Number.isFinite(raw)) return 1;
  return Math.max(0, Math.min(1, raw || 1));
};

const shouldSample = (): boolean => {
  const rate = errorSampleRate();
  if (rate >= 1) return true;
  if (rate <= 0) return false;
  return Math.random() < rate;
};

const normalizeSeverity = (severity: FrontendErrorSeverity | undefined): 'info' | 'warning' | 'error' | 'critical' => {
  if (severity === 'warn') return 'warning';
  if (severity === 'fatal') return 'critical';
  if (severity === 'info' || severity === 'warning' || severity === 'critical') return severity;
  return 'error';
};

// Breadcrumb ring buffer for API call tracing
const MAX_BREADCRUMBS = 50;
const breadcrumbs: Array<{ ts: string; event: string; meta?: Record<string, unknown> }> = [];

/**
 * Record a breadcrumb for API call tracing.
 * Breadcrumbs are included with error reports for debugging context.
 */
export function addBreadcrumb(event: string, meta?: Record<string, unknown>): void {
  breadcrumbs.push({ ts: new Date().toISOString(), event, meta });
  if (breadcrumbs.length > MAX_BREADCRUMBS) {
    breadcrumbs.shift();
  }
}

/**
 * Get the current breadcrumb trail for inclusion in error reports.
 */
function getBreadcrumbTrail(): Array<{ ts: string; event: string; meta?: Record<string, unknown> }> {
  return [...breadcrumbs];
}

export const reportFrontendError = async (payload: FrontendErrorPayload): Promise<void> => {
  if (!isTelemetryEnabled() || !shouldSample()) return;
  const route = typeof window !== 'undefined' ? window.location.pathname : '';
  const crumbs = getBreadcrumbTrail();

  // Build metadata object — merge payload metadata with breadcrumbs if present
  let metadata: Record<string, unknown> | undefined = payload.metadata ? { ...payload.metadata } : undefined;
  if (crumbs.length > 0) {
    metadata = { ...(metadata || {}), breadcrumbs: crumbs.map(c => ({ ts: c.ts, event: c.event })) };
  }

  const normalized: FrontendErrorPayload = {
    message: String(payload.message || 'Unknown frontend error'),
    ...(payload.route || route ? { route: payload.route || route } : {}),
    ...(payload.component ? { component: payload.component } : {}),
    severity: normalizeSeverity(payload.severity),
    ...(payload.stack ? { stack: payload.stack } : {}),
    ...(metadata ? { metadata } : {}),
  };
  try {
    await requestJson<{ ok: boolean }>(
      '/ops/guardian/frontend-errors',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(normalized),
      },
      { requireAuth: true }
    );
  } catch {
    // Telemetry is best-effort.
  }
};

export const reportFrontendSignal = async (payload: Omit<FrontendErrorPayload, 'severity'> & { severity?: FrontendErrorSeverity }): Promise<void> => {
  await reportFrontendError({
    ...payload,
    severity: payload.severity || 'info',
  });
};
