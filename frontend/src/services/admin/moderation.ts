import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';
import type { ModerationReport } from './types';

export const fetchAdminModerationReports = async (baseUrl?: string): Promise<ModerationReport[]> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/moderation/reports`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.items || payload.reports || [];
};
