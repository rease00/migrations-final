import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';
import { AdminRoleCatalogPayload } from './types';

export const fetchAdminRbacRoles = async (baseUrl?: string): Promise<AdminRoleCatalogPayload> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/rbac/roles`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const fetchAdminRbacUsers = async (baseUrl?: string, options?: any): Promise<any[]> => {
  const query = new URLSearchParams(options);
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/rbac/users?${query.toString()}`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.users || payload.items || [];
};

export const assignAdminRbacUser = async (uid: string, input: any, baseUrl?: string): Promise<void> => {
  await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/rbac/users/${encodeURIComponent(uid)}/assign`, {
    method: 'POST',
    body: JSON.stringify(input),
  }, { requireAuth: true });
};

export const disableAdminRbacUser = async (uid: string, note: any, baseUrl?: string): Promise<void> => {
  await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/rbac/users/${encodeURIComponent(uid)}/disable`, {
    method: 'POST',
  }, { requireAuth: true });
};

export const enableAdminRbacUser = async (uid: string, note: any, baseUrl?: string): Promise<void> => {
  await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/rbac/users/${encodeURIComponent(uid)}/enable`, {
    method: 'POST',
  }, { requireAuth: true });
};
