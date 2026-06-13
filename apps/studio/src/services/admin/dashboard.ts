import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';
import type { AdminDashboardSummary, AdminRuntimeSummary } from './types';

export const fetchAdminDashboardSummary = async (baseUrl?: string): Promise<AdminDashboardSummary> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/dashboard/summary`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.summary || payload;
};

export const fetchAdminRuntimeSummary = async (baseUrl?: string): Promise<AdminRuntimeSummary> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/runtime/summary`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.summary || payload;
};
