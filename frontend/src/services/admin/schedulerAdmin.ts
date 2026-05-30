import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';
import { ScheduledTask, ScheduledTaskRun } from './types';

export const fetchSchedulerRuns = async (baseUrl?: string): Promise<ScheduledTaskRun[]> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/scheduler/runs`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.items || [];
};

export const fetchSchedulerTasks = async (baseUrl?: string): Promise<ScheduledTask[]> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/scheduler/tasks`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.items || [];
};

export const createSchedulerTask = async (input: any, baseUrl?: string): Promise<ScheduledTask> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/scheduler/tasks`, {
    method: 'POST',
    body: JSON.stringify(input),
  }, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const patchSchedulerTask = async (id: string, patch: any, baseUrl?: string): Promise<ScheduledTask> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/scheduler/tasks/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  }, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const runSchedulerTask = async (id: string, baseUrl?: string): Promise<void> => {
  await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/scheduler/tasks/${encodeURIComponent(id)}/run`, { method: 'POST' }, { requireAuth: true });
};
