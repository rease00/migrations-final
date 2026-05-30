import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';
import { AccountingSummary, AccountingTimeseriesPoint, AccountingRecord, AccountingMonitorRun } from './types';

export const fetchAdminAccountingSummary = async (baseUrl?: string, options?: any): Promise<any> => {
  const query = new URLSearchParams(options);
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/accounting/summary?${query.toString()}`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const fetchAdminAccountingTimeseries = async (baseUrl?: string, options?: any): Promise<any> => {
  const query = new URLSearchParams(options);
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/accounting/timeseries?${query.toString()}`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.points || [];
};

export const fetchAdminAccountingRecords = async (baseUrl?: string, options?: any): Promise<any> => {
  const query = new URLSearchParams(options);
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/accounting/records?${query.toString()}`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.records || [];
};

export const runAdminAccountingMonitor = async (baseUrl?: string, options?: any): Promise<any> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/accounting/monitor/run`, {
    method: 'POST',
    body: JSON.stringify(options),
  }, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const fetchAdminAccountingMonitorRuns = async (baseUrl?: string, options?: any): Promise<any> => {
  const query = new URLSearchParams(options);
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/accounting/monitor/runs?${query.toString()}`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.runs || [];
};
