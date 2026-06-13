import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';
import { AdminRuntimeSummary, AdminAutomationRun, ScheduledTask, ScheduledTaskRun } from './types';

export const fetchAdminRuntimeSummary = async (baseUrl?: string): Promise<AdminRuntimeSummary> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/runtime/summary`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const fetchAdminAutomationRuns = async (baseUrl?: string): Promise<AdminAutomationRun[]> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/runtime/automation-runs`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.runs || [];
};

export const fetchSchedulerTasks = async (baseUrl?: string): Promise<ScheduledTask[]> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/runtime/scheduler/tasks`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.tasks || [];
};

export const createSchedulerTask = async (baseUrl: string | undefined, input: any): Promise<ScheduledTask> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/runtime/scheduler/tasks`, {
    method: 'POST',
    body: JSON.stringify(input),
  }, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const patchSchedulerTask = async (baseUrl: string | undefined, id: string, patch: any): Promise<ScheduledTask> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/runtime/scheduler/tasks/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  }, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const runSchedulerTask = async (baseUrl: string | undefined, id: string, dryRun?: boolean): Promise<void> => {
  await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/runtime/scheduler/tasks/${encodeURIComponent(id)}/run`, {
    method: 'POST',
    body: JSON.stringify({ dryRun }),
  }, { requireAuth: true });
};

export const fetchSchedulerRuns = async (baseUrl?: string): Promise<ScheduledTaskRun[]> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/runtime/scheduler/runs`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.runs || [];
};
