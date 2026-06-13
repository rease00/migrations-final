import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';
import { AdminMoneySummary, AdminBudget } from './types';

export const fetchAdminMoneySummary = async (baseUrl?: string): Promise<AdminMoneySummary> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/money/summary`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const createAdminMoneyBudget = async (baseUrl: string | undefined, input: any): Promise<AdminBudget> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/money/budgets`, {
    method: 'POST',
    body: JSON.stringify(input),
  }, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const patchAdminMoneyBudget = async (baseUrl: string | undefined, budgetId: string, patch: any): Promise<AdminBudget> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/money/budgets/${encodeURIComponent(budgetId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  }, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const patchAdminMoneyCash = async (baseUrl: string | undefined, accountId: string, patch: any): Promise<any> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/money/cash/${encodeURIComponent(accountId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  }, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const syncAdminMoneyProviders = async (baseUrl: string | undefined, target: string): Promise<void> => {
  await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/money/sync`, {
    method: 'POST',
    body: JSON.stringify({ target }),
  }, { requireAuth: true });
};
