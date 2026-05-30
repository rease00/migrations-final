import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';
import type { AdminIncident } from './types';

export const fetchAdminIncidents = async (baseUrl?: string): Promise<AdminIncident[]> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/incidents`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.items || payload.incidents || [];
};
