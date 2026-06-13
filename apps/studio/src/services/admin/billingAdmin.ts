import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';
import { AdminCoupon, CouponAnalyticsSummary, CouponAnalyticsPoint } from './types';

export const createAdminCoupon = async (input: any, baseUrl?: string): Promise<AdminCoupon> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/coupons`, {
    method: 'POST',
    body: JSON.stringify(input),
  }, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const generateAdminCouponCode = async (input: any, baseUrl?: string): Promise<{ code: string }> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/coupons/generate-code`, {
    method: 'POST',
    body: JSON.stringify(input),
  }, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const fetchAdminCoupons = async (baseUrl?: string, limit?: number): Promise<AdminCoupon[]> => {
  const query = limit ? `?limit=${limit}` : '';
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/coupons${query}`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.items || [];
};

export const patchAdminCoupon = async (id: string, patch: any, baseUrl?: string): Promise<AdminCoupon> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/coupons/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  }, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const fetchCouponAnalyticsSummary = async (baseUrl?: string, options?: any): Promise<any> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/analytics/coupons/summary`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};

export const fetchCouponAnalyticsTimeseries = async (baseUrl?: string, options?: any): Promise<any> => {
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/analytics/coupons/timeseries`, undefined, { requireAuth: true });
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.items || [];
};

export const fetchCouponAnalyticsImpact = async (baseUrl: string | undefined, code: string, options?: any): Promise<any> => {
  const query = new URLSearchParams(options);
  const response = await adminAuthFetch(`${toBaseUrl(baseUrl)}/admin/analytics/coupons/${encodeURIComponent(code)}/impact?${query.toString()}`, undefined, { requireAuth: true });
  return (await readJsonOrThrow(response)) as any;
};
