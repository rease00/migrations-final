import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';
import { OpsGuardianApprovalsPayload, OpsGuardianStatusPayload, DailyUsageResetStatusPayload } from './types';

export const runOpsGuardianAction = async (baseUrl: string | undefined, action: string, input?: any): Promise<void> => {
  await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/ops/guardian/run`, {
    method: 'POST',
    body: JSON.stringify({ action, ...input }),
  }, { requireAuth: true });
};

export const fetchOpsGuardianApprovals = async (baseUrl?: string): Promise<any> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/ops/guardian/approvals`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const fetchOpsGuardianStatus = async (baseUrl?: string): Promise<any> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/ops/guardian/status`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const resetDailyUsageAll = async (baseUrl?: string, dryRun?: boolean): Promise<any> => {
  await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/ops/reset-daily-usage`, { method: 'POST' }, { requireAuth: true });
};

export const fetchDailyUsageResetStatus = async (baseUrl?: string): Promise<any> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/ops/reset-daily-usage/status`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const fetchAdminIntegrationsUsage = async (baseUrl?: string): Promise<any> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/ops/integrations-usage`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const fetchAdminTtsGatewayStatus = async (baseUrl?: string): Promise<any> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/ops/tts-gateway-status`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const fetchAdminTtsQueueMetrics = async (baseUrl?: string): Promise<any> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/ops/tts-queue-metrics`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const fetchGeminiSlotStatus = async (baseUrl?: string): Promise<any> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/ops/gemini-slots/status`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const fetchGeminiSlotUsage = async (baseUrl?: string): Promise<any> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/ops/gemini-slots/usage`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};
