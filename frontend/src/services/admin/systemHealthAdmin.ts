/**
 * systemHealthAdmin.ts
 *
 * Admin system health API service — component health checks, cache operations,
 * and account cleanup tools.
 */

import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';

export const fetchAdminSystemHealth = async (
  baseUrl?: string,
): Promise<any[]> => {
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/system/health`,
    undefined,
    { requireAuth: true },
  );
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.components || [];
};

export const invalidateAdminSystemCache = async (
  baseUrl: string | undefined,
  cacheKey?: string,
): Promise<any> => {
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/system/cache/invalidate`,
    {
      method: 'POST',
      body: JSON.stringify({ cacheKey }),
    },
    { requireAuth: true },
  );
  return (await readJsonOrThrow(response)) as any;
};

export const runAdminAccountCleanup = async (
  baseUrl: string | undefined,
  options?: { dryRun?: boolean; olderThanDays?: number },
): Promise<any> => {
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/actions/account/cleanup`,
    {
      method: 'POST',
      body: JSON.stringify(options || {}),
    },
    { requireAuth: true },
  );
  return (await readJsonOrThrow(response)) as any;
};

export const fetchAdminFeatureFlagsList = async (
  baseUrl?: string,
): Promise<Array<{ key: string; enabled: boolean; description: string }>> => {
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/feature-flags`,
    undefined,
    { requireAuth: true },
  );
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.items || [];
};

export const toggleAdminFeatureFlag = async (
  baseUrl: string | undefined,
  key: string,
  enabled: boolean,
  description?: string,
): Promise<any> => {
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/feature-flags/toggle`,
    {
      method: 'POST',
      body: JSON.stringify({ key, enabled, description }),
    },
    { requireAuth: true },
  );
  return (await readJsonOrThrow(response)) as any;
};

export const exportAdminAuditLog = async (
  baseUrl?: string,
  options?: { actorUid?: string; action?: string; from?: string; to?: string },
): Promise<Blob> => {
  const params = new URLSearchParams();
  if (options?.actorUid) params.set('actorUid', options.actorUid);
  if (options?.action) params.set('action', options.action);
  if (options?.from) params.set('from', options.from);
  if (options?.to) params.set('to', options.to);
  const query = params.toString();
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/audit/events/export${query ? `?${query}` : ''}`,
    undefined,
    { requireAuth: true },
  );
  return response.blob();
};

export const fetchAdminCronJobHistory = async (
  baseUrl?: string,
  limit = 50,
): Promise<any[]> => {
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/scheduler/runs?limit=${limit}`,
    undefined,
    { requireAuth: true },
  );
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.items || [];
};

// ── Detailed System Metrics ───────────────────────────────────────────

export const fetchAdminSystemDetailedMetrics = async (
  baseUrl?: string,
): Promise<{
  workers: { cpuMs: number; requestCount: number; errorRate: number };
  r2: Array<{ bucket: string; bytesUsed: number; classAOps: number; classBOps: number }>;
  turso: { rowReads: number; rowWrites: number; activeConnections: number };
  d1: { rowReads: number; rowWrites: number; storageBytes: number };
  gemini: { quotaUsedPct: number; dailyRequests: number; region: string };
  queue: { pending: number; inFlight: number; completed: number; dlq: number };
  durableObjects: { activeWebSockets: number };
}> => {
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/system/metrics`,
    undefined,
    { requireAuth: true },
  );
  const payload = (await readJsonOrThrow(response)) as any;
  return payload as any;
};

// ── Feature Flag Audit Trail ──────────────────────────────────────────

export const fetchAdminFeatureFlagAuditTrail = async (
  baseUrl?: string,
  flagKey?: string,
  limit = 50,
): Promise<any[]> => {
  const params = new URLSearchParams({ limit: String(limit) });
  if (flagKey) params.set('key', flagKey);
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/flags/audit?${params.toString()}`,
    undefined,
    { requireAuth: true },
  );
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.items || [];
};

export const patchAdminFeatureFlagWithScope = async (
  baseUrl: string | undefined,
  key: string,
  patch: { enabled: boolean; scope?: 'global' | 'plan' | 'user'; scopeValue?: string; description?: string },
): Promise<any> => {
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/flags/${encodeURIComponent(key)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    },
    { requireAuth: true },
  );
  return (await readJsonOrThrow(response)) as any;
};
