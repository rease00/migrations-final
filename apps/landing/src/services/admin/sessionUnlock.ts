import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';
import { AdminSessionUnlockStatusPayload } from './types';


let memoryUnlockToken = '';

export const setAdminUnlockToken = (token: string) => {
  memoryUnlockToken = token;
};

export const getAdminUnlockToken = () => {
  return memoryUnlockToken;
};

export const clearAdminUnlockToken = () => {
  memoryUnlockToken = '';
  if (typeof window !== 'undefined') {
    if (window.sessionStorage) {
      window.sessionStorage.removeItem('vf_admin_unlock_token');
    }
    if (window.localStorage) {
      window.localStorage.removeItem('admin_unlock_token');
    }
  }
};

export const fetchAdminSessionUnlockStatus = async (baseUrl?: string): Promise<AdminSessionUnlockStatusPayload> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/session/unlock-status`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const issueAdminSessionUnlock = async (password: string, baseUrl?: string): Promise<void> => {
  await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/session/unlock`, {
    method: 'POST',
    body: JSON.stringify({ password }),
  }, { requireAuth: true });
};

export const verifyAdminSessionUnlock = async (code: string, baseUrl?: string): Promise<any> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/session/unlock-verify`, {
    method: 'POST',
    body: JSON.stringify({ code }),
  }, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  if (payload && payload.unlockToken) {
    setAdminUnlockToken(payload.unlockToken);
  }
  return payload;
};
