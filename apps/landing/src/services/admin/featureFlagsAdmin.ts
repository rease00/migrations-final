import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';
import { AdminFeatureFlag } from './types';

export const fetchAdminFeatureFlags = async (baseUrl?: string): Promise<AdminFeatureFlag[]> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/feature-flags`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.flags || [];
};

export const patchAdminFeatureFlag = async (baseUrl: string | undefined, id: string, patch: any): Promise<AdminFeatureFlag> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/feature-flags/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  }, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};
