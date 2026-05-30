import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';
import { ModerationReport } from './types';

export const fetchAdminModerationReports = async (baseUrl?: string): Promise<ModerationReport[]> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/moderation/reports`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.reports || [];
};

export const resolveAdminModerationReport = async (baseUrl: string | undefined, id: string, action: string): Promise<void> => {
  await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/moderation/reports/${encodeURIComponent(id)}/resolve`, {
    method: 'POST',
    body: JSON.stringify({ action }),
  }, { requireAuth: true });
};
