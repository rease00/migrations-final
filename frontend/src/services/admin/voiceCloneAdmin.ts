import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';
import { VoiceCloneProviderStatusPayload } from './types';

export const fetchAdminVoiceCloneProvider = async (baseUrl?: string): Promise<VoiceCloneProviderStatusPayload> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/voice-clone/provider`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const patchAdminVoiceCloneProvider = async (
  patch: { activeProvider: string },
  baseUrl?: string
): Promise<VoiceCloneProviderStatusPayload> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/voice-clone/provider`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  }, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};
