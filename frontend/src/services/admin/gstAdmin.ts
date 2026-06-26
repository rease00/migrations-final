/**
 * gstAdmin.ts
 *
 * Admin GST compliance API service — GST invoice generation, filing records,
 * and Micro Enterprise compliance helpers for Indian Tax regime.
 */

import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';

export const fetchAdminGstRecords = async (
  baseUrl?: string,
  limit = 100,
  periodKey?: string,
): Promise<any[]> => {
  const params = new URLSearchParams({ limit: String(limit) });
  if (periodKey) params.set('periodKey', periodKey);
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/gst/records?${params.toString()}`,
    undefined,
    { requireAuth: true },
  );
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.items || [];
};

export const fetchAdminGstInvoices = async (
  baseUrl?: string,
  limit = 100,
  periodKey?: string,
): Promise<any[]> => {
  const params = new URLSearchParams({ limit: String(limit) });
  if (periodKey) params.set('periodKey', periodKey);
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/gst/invoices?${params.toString()}`,
    undefined,
    { requireAuth: true },
  );
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.items || [];
};

export const fetchAdminGstFilingSummary = async (
  baseUrl?: string,
): Promise<any[]> => {
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/gst/filing-summary`,
    undefined,
    { requireAuth: true },
  );
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.items || [];
};

export const generateAdminGstInvoice = async (
  baseUrl: string | undefined,
  invoiceData: {
    uid: string;
    amount: number;
    description: string;
    hsnSacCode?: string;
    invoiceDate?: string;
  },
): Promise<any> => {
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/gst/invoices/generate`,
    {
      method: 'POST',
      body: JSON.stringify(invoiceData),
    },
    { requireAuth: true },
  );
  return (await readJsonOrThrow(response)) as any;
};

export const exportAdminGstCsv = async (
  baseUrl?: string,
  periodKey?: string,
): Promise<Blob> => {
  const params = periodKey ? `?periodKey=${encodeURIComponent(periodKey)}` : '';
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/gst/export/csv${params}`,
    undefined,
    { requireAuth: true },
  );
  return response.blob();
};

export const fetchAdminGstHsnCodes = async (baseUrl?: string): Promise<any[]> => {
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/gst/hsn-codes`,
    undefined,
    { requireAuth: true },
  );
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.items || [];
};

export const markAdminGstPeriodFiled = async (
  baseUrl: string | undefined,
  periodKey: string,
  filingData: { gstin?: string; returnType?: string; filingDate?: string },
): Promise<any> => {
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/gst/filing-summary/filed`,
    {
      method: 'POST',
      body: JSON.stringify({ periodKey, ...filingData }),
    },
    { requireAuth: true },
  );
  return (await readJsonOrThrow(response)) as any;
};

// ── GST Turnover & Compliance ─────────────────────────────────────────

export const fetchAdminGstAnnualTurnover = async (
  baseUrl?: string,
): Promise<{ currentYear: number; totalInr: number; projectedInr: number; months: Array<{ month: string; taxableInr: number; taxInr: number }> }> => {
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/gst/turnover`,
    undefined,
    { requireAuth: true },
  );
  const payload = (await readJsonOrThrow(response)) as any;
  return payload as any;
};

export const fetchAdminGstComplianceChecklist = async (
  baseUrl?: string,
): Promise<Array<{ id: string; label: string; met: boolean; note?: string }>> => {
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/gst/compliance`,
    undefined,
    { requireAuth: true },
  );
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.items || [];
};

export const fetchAdminGstRegistrationStatus = async (
  baseUrl?: string,
): Promise<{ registered: boolean; gstin?: string; tradeName?: string; statusMessage: string }> => {
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/gst/registration`,
    undefined,
    { requireAuth: true },
  );
  const payload = (await readJsonOrThrow(response)) as any;
  return payload as any;
};
