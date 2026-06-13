import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';

export const fetchAdminTeamMembers = async (baseUrl?: string): Promise<any[]> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/team/members`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.items || [];
};
