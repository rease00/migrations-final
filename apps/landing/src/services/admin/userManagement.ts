import { readJsonOrThrow } from '@/shared/api/httpClient';
import { AccountEntitlements } from '../accountService';
import { adminAuthFetch, toBaseUrl } from './base';
import { AdminUserSummary, AdminUserVcGrantRecord, AdminUserTimeline, AdminRoleAssignment } from './types';

export const fetchAdminUsers = async (
  baseUrl?: string,
  options?: { q?: string; limit?: number }
): Promise<AdminUserSummary[]> => {
  const query = new URLSearchParams();
  if (options?.q?.trim()) query.set('q', options.q.trim());
  if (Number.isFinite(options?.limit)) query.set('limit', String(options?.limit));
  const payload = (await readJsonOrThrow(await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/users${query.toString() ? `?${query.toString()}` : ''}`,
    undefined,
    { requireAuth: true }
  ))) as any;
  return Array.isArray(payload?.users) ? payload.users : [];
};

export const patchAdminUser = async (
  uid: string,
  patch: any,
  baseUrl?: string
): Promise<AccountEntitlements> => {
  const payload = (await readJsonOrThrow(await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/users/${encodeURIComponent(uid)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    },
    { requireAuth: true }
  ))) as any;
  return payload?.entitlements;
};

export const fetchAdminActor = async (baseUrl?: string): Promise<any> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/actor`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const forceAdminUserIdChange = async (baseUrl: string | undefined, uid: string, input: any) => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/users/${encodeURIComponent(uid)}/force-user-id`, {
    method: 'POST',
    body: JSON.stringify(input),
  }, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const resetAdminUserPassword = async (baseUrl: string | undefined, uid: string, newPassword: string) => {
  await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/users/${encodeURIComponent(uid)}/reset-password`, {
    method: 'POST',
    body: JSON.stringify({ newPassword }),
  }, { requireAuth: true });
};

export const revokeAdminUserSessions = async (baseUrl: string | undefined, uid: string) => {
  await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/users/${encodeURIComponent(uid)}/revoke-sessions`, { method: 'POST' }, { requireAuth: true });
};

export const deleteAdminUser = async (baseUrl: string | undefined, uid: string) => {
  await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/users/${encodeURIComponent(uid)}`, { method: 'DELETE' }, { requireAuth: true });
};

export const grantAdminUserVc = async (uid: string, input: any, baseUrl?: string) => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/users/${encodeURIComponent(uid)}/grant-vc`, {
    method: 'POST',
    body: JSON.stringify(input),
  }, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const fetchAdminUserVcGrants = async (baseUrl: string | undefined, uid: string, options?: { limit?: number }) => {
  const query = options?.limit ? `?limit=${options.limit}` : '';
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/users/${encodeURIComponent(uid)}/vc-grants${query}`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.items || [];
};

export const fetchAdminUserTimeline = async (baseUrl: string | undefined, uid: string): Promise<AdminUserTimeline> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/users/${encodeURIComponent(uid)}/timeline`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};


