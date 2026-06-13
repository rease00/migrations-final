import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';
import { SupportConversation, SupportAiPolicy, AdminSupportQueueItem } from './types';

export const fetchAdminSupportConversations = async (baseUrl: string | undefined, options?: any): Promise<SupportConversation[]> => {
  const query = new URLSearchParams(options);
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/support/conversations?${query.toString()}`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.items || [];
};

export const fetchAdminSupportConversationById = async (baseUrl: string | undefined, id: string): Promise<SupportConversation> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/support/conversations/${encodeURIComponent(id)}`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const replyAdminSupportConversation = async (baseUrl: string | undefined, id: string, text: string): Promise<void> => {
  await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/support/conversations/${encodeURIComponent(id)}/reply`, {
    method: 'POST',
    body: JSON.stringify({ text }),
  }, { requireAuth: true });
};

export const resolveAdminSupportConversation = async (baseUrl: string | undefined, id: string): Promise<void> => {
  await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/support/conversations/${encodeURIComponent(id)}/resolve`, { method: 'POST' }, { requireAuth: true });
};

export const fetchAdminSupportAiPolicy = async (baseUrl?: string): Promise<SupportAiPolicy> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/support/ai-policy`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const patchAdminSupportAiPolicy = async (baseUrl: string | undefined, patch: any): Promise<SupportAiPolicy> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/support/ai-policy`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  }, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const fetchAdminSupportQueues = async (baseUrl?: string): Promise<AdminSupportQueueItem[]> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/support/queues`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.queues || [];
};
