import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';
import { AlertPolicy, AlertDestination, AlertEvent } from './types';

export const fetchAlertPolicies = async (baseUrl?: string): Promise<AlertPolicy[]> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/alerts/policies`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.policies || [];
};

export const createAlertPolicy = async (input: any, baseUrl?: string): Promise<AlertPolicy> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/alerts/policies`, {
    method: 'POST',
    body: JSON.stringify(input),
  }, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const patchAlertPolicy = async (id: string, patch: any, baseUrl?: string): Promise<AlertPolicy> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/alerts/policies/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  }, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const fetchAlertDestinations = async (baseUrl?: string): Promise<AlertDestination[]> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/alerts/destinations`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.destinations || [];
};

export const createAlertDestination = async (input: any, baseUrl?: string): Promise<AlertDestination> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/alerts/destinations`, {
    method: 'POST',
    body: JSON.stringify(input),
  }, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const patchAlertDestination = async (id: string, patch: any, baseUrl?: string): Promise<AlertDestination> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/alerts/destinations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  }, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const fetchAlertEvents = async (baseUrl?: string): Promise<AlertEvent[]> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/alerts/events`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.events || [];
};

export const ackAlertEvent = async (baseUrl: string | undefined, id: string, note?: string): Promise<void> => {
  await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/alerts/events/${encodeURIComponent(id)}/ack`, {
    method: 'POST',
    body: JSON.stringify({ note }),
  }, { requireAuth: true });
};

export const resolveAlertEvent = async (baseUrl: string | undefined, id: string, note?: string): Promise<void> => {
  await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/alerts/events/${encodeURIComponent(id)}/resolve`, {
    method: 'POST',
    body: JSON.stringify({ note }),
  }, { requireAuth: true });
};
