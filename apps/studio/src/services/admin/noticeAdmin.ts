import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl, ADMIN_READ_TIMEOUT_MS } from './base';
import { AdminNotice } from './types';

export const fetchAdminNotices = async (baseUrl?: string): Promise<AdminNotice[]> => {
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/notices`,
    undefined,
    { requireAuth: true }
  );
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.notices || payload.items || [];
};

export const createAdminNotice = async (input: any, baseUrl?: string): Promise<AdminNotice> => {
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/notices`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    { requireAuth: true }
  );
  return (await readJsonOrThrow(response)) as any;
};

export const deleteAdminNotice = async (id: string, baseUrl?: string): Promise<void> => {
  await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/notices/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    { requireAuth: true }
  );
};

// Aliases for UI compatibility
export const fetchAdminBroadcastNotices = fetchAdminNotices;
export const createAdminBroadcastNotice = createAdminNotice;
export const deleteAdminBroadcastNotice = async (id: string, baseUrl?: string): Promise<void> => {
  await deleteAdminNotice(id, baseUrl);
};
