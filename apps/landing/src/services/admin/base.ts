import { authFetch } from '../authHttpClient';
import { resolveApiBaseUrl } from '../../shared/api/config';
import { getAdminUnlockToken } from './sessionUnlock';

export const ADMIN_READ_TIMEOUT_MS = 12_000;


const normalizeAdminApiRoot = (value: string): string => {
  let normalized = String(value || '').trim().replace(/\/+$/, '');
  if (!normalized) return '/api/v2';
  normalized = normalized
    .replace(/\/api\/backend(?:\/(?:admin|ops))?$/i, '/api/v2')
    .replace(/\/api\/v1\/(?:admin|ops)$/i, '/api/v2')
    .replace(/\/api\/v2\/(?:admin|ops)$/i, '/api/v2')
    .replace(/\/admin$/i, '/api/v2')
    .replace(/\/ops$/i, '/api/v2');

  if (!normalized.includes('/api/v2') && !normalized.includes('/api/v1')) {
    normalized = `${normalized}/api/v2`;
  }
  return normalized;
};

export const toBaseUrl = (baseUrl?: string): string => {
  return normalizeAdminApiRoot(resolveApiBaseUrl(baseUrl));
};

export const adminAuthFetch = async (
  url: string,
  init?: RequestInit,
  options?: { requireAuth?: boolean; timeoutMs?: number }
): Promise<Response> => {
  const token = getAdminUnlockToken();
  let nextInit = init;
  if (token) {
    nextInit = { ...init };
    const headers = new Headers(nextInit.headers || {});
    if (!headers.has('X-Admin-Unlock')) {
      headers.set('X-Admin-Unlock', `Bearer ${token}`);
    }
    nextInit.headers = headers;
  }

  const method = (init?.method || 'GET').toUpperCase();
  const nextOptions = { ...options };
  if (method === 'GET' && nextOptions.timeoutMs === undefined) {
    nextOptions.timeoutMs = ADMIN_READ_TIMEOUT_MS;
  }

  return authFetch(url, nextInit, nextOptions);
};
