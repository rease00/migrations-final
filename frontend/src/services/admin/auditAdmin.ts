import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';
import { AuditEvent, AudioMetadataRecord, AuditVerifyPayload } from './types';

export const fetchAdminAuditEvents = async (baseUrl?: string, options?: any): Promise<AuditEvent[]> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/audit/events`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.events || [];
};

export const exportAdminAudioMetadataCsv = async (baseUrl?: string, options?: any): Promise<Blob> => {
  const query = new URLSearchParams();
  if (options) {
    for (const [key, val] of Object.entries(options)) {
      if (val !== undefined && val !== null) {
        query.append(key, String(val));
      }
    }
  }
  const queryString = query.toString() ? `?${query.toString()}` : '';
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/audio/metadata/export${queryString}`,
    undefined,
    { requireAuth: true }
  );
  return await response.blob();
};

export const fetchAdminAudioMetadata = async (baseUrl?: string, options?: any): Promise<AudioMetadataRecord[]> => {
  const query = new URLSearchParams();
  if (options) {
    for (const [key, val] of Object.entries(options)) {
      if (val !== undefined && val !== null) {
        query.append(key, String(val));
      }
    }
  }
  const queryString = query.toString() ? `?${query.toString()}` : '';
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/audio/metadata/records${queryString}`,
    undefined,
    { requireAuth: true }
  );
  const payload = (await readJsonOrThrow(response)) as any;
  const records = payload.records || payload.items || [];
  if (Array.isArray(records)) {
    (records as any).items = records;
  }
  return records;
};

export const fetchAdminAudioMetadataById = async (id: string, baseUrl?: string): Promise<AudioMetadataRecord> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/audio/metadata/${encodeURIComponent(id)}`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.record || payload;
};

export const verifyAdminAuditChain = async (baseUrl: string | undefined, options?: any): Promise<AuditVerifyPayload> => {
  const query = options ? `?limit=${options.limit || 2000}` : '';
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/audit/verify${query}`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};
