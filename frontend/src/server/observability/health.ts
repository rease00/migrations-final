/**
 * Lightweight health check handler for Cloudflare Workers.
 *
 * Returns a 200 JSON response with service status.
 * Use in route handlers or Pages Functions as a quick liveness probe.
 *
 * Usage:
 *   import { handleHealthCheck } from '../observability/health';
 *
 *   // In a Pages Function:
 *   export async function onRequest(context) {
 *     if (context.request.url.includes('/health')) {
 *       return handleHealthCheck();
 *     }
 *   }
 */

import { createLogger } from './logger';

const log = createLogger('health');

export interface HealthCheckResult {
  ok: true;
  service: string;
  timestamp: string;
  uptime?: number;
  version?: string;
}

/**
 * Generate a standard health check response.
 * Always returns 200 OK — use for load balancer probes and monitoring.
 */
export function handleHealthCheck(
  options?: {
    service?: string;
    version?: string;
    startupTime?: number;
  },
): Response {
  const body: HealthCheckResult = {
    ok: true,
    service: options?.service || 'v-flow-ai',
    timestamp: new Date().toISOString(),
    ...(options?.startupTime ? { uptime: Math.floor((Date.now() - options.startupTime) / 1000) } : {}),
    ...(options?.version ? { version: options.version } : {}),
  };

  log.debug('health_check', { service: body.service });

  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
    },
  });
}

/**
 * Create a health check response for a Cloudflare Worker request context.
 * Call this from `[[path]].ts` or route handlers.
 *
 * @example
 *   // In functions/[[path]].ts
 *   import { handleWorkerHealthCheck } from '../src/server/observability/health';
 *
 *   if (url.pathname === '/health') {
 *     return handleWorkerHealthCheck(context);
 *   }
 */
export function handleWorkerHealthCheck(context: { request: Request; env?: Record<string, unknown> }): Response {
  const url = new URL(context.request.url);
  const service = url.searchParams.get('service') || undefined;

  return handleHealthCheck({
    service,
    version: (context.env?.CF_PAGES_VERSION as string) || undefined,
  });
}
