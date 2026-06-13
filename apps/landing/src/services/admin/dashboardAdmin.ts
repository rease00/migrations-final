import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';
import { AdminDashboardSummary, AdminSessionUnlockStatusPayload } from './types';

export const fetchAdminDashboardSummary = async (baseUrl?: string): Promise<AdminDashboardSummary> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/dashboard/summary`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const fetchAdminSessionUnlockStatus = async (baseUrl?: string): Promise<AdminSessionUnlockStatusPayload> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/session/unlock/status`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const issueAdminSessionUnlock = async (baseUrl: string | undefined): Promise<void> => {
  await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/session/unlock/issue`, { method: 'POST' }, { requireAuth: true });
};

export const verifyAdminSessionUnlock = async (baseUrl: string | undefined, token: string): Promise<boolean> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/session/unlock/verify`, {
    method: 'POST',
    body: JSON.stringify({ token }),
  }, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return !!payload.valid;
};
