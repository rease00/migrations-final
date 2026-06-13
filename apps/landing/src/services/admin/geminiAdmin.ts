import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';

export const fetchGeminiAdminConfig = async (baseUrl?: string): Promise<any> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/gemini/config`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const patchGeminiAdminConfig = async (baseUrl: string | undefined, patch: any): Promise<any> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/gemini/config`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  }, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};
