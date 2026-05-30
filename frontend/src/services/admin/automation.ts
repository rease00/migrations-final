import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';
import type { AdminAutomationRun } from './types';

export const fetchAdminAutomationRuns = async (baseUrl?: string): Promise<AdminAutomationRun[]> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/automation/runs`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.items || payload.runs || [];
};
