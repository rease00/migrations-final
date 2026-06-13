import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';
import type { AdminFeatureFlag } from './types';

export const fetchAdminFeatureFlags = async (baseUrl?: string): Promise<AdminFeatureFlag[]> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/flags`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.items || payload.flags || [];
};

export const patchAdminFeatureFlag = async (key: string, patch: Partial<AdminFeatureFlag>, baseUrl?: string): Promise<AdminFeatureFlag> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/flags/${encodeURIComponent(key)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  }, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.flag || payload.item || {};
};
