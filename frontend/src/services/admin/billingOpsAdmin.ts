/**
 * billingOpsAdmin.ts
 *
 * Admin billing operations API service — subscriptions, invoices, payments.
 */

import { readJsonOrThrow } from '@/shared/api/httpClient';
import { adminAuthFetch, toBaseUrl } from './base';

export const fetchAdminSubscriptions = async (
  baseUrl?: string,
  limit = 100,
  status?: string,
): Promise<any[]> => {
  const params = new URLSearchParams({ limit: String(limit) });
  if (status) params.set('status', status);
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/billing/subscriptions?${params.toString()}`,
    undefined,
    { requireAuth: true },
  );
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.items || [];
};

export const fetchAdminInvoices = async (
  baseUrl?: string,
  limit = 100,
  uid?: string,
): Promise<any[]> => {
  const params = new URLSearchParams({ limit: String(limit) });
  if (uid) params.set('uid', uid);
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/billing/invoices?${params.toString()}`,
    undefined,
    { requireAuth: true },
  );
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.items || [];
};

export const fetchAdminPayments = async (
  baseUrl?: string,
  limit = 100,
  uid?: string,
): Promise<any[]> => {
  const params = new URLSearchParams({ limit: String(limit) });
  if (uid) params.set('uid', uid);
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/billing/payments?${params.toString()}`,
    undefined,
    { requireAuth: true },
  );
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.items || [];
};

export const cancelAdminSubscription = async (
  baseUrl: string | undefined,
  subscriptionId: string,
  reason?: string,
): Promise<any> => {
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/actions/subscription/cancel`,
    {
      method: 'POST',
      body: JSON.stringify({ subscriptionId, reason }),
    },
    { requireAuth: true },
  );
  return (await readJsonOrThrow(response)) as any;
};

export const refundAdminPayment = async (
  baseUrl: string | undefined,
  transactionId: string,
  reason?: string,
): Promise<any> => {
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/actions/payment/refund`,
    {
      method: 'POST',
      body: JSON.stringify({ transactionId, reason }),
    },
    { requireAuth: true },
  );
  return (await readJsonOrThrow(response)) as any;
};

export const fetchAdminPaymentHistory = async (
  baseUrl?: string,
  uid?: string,
  limit = 50,
): Promise<any[]> => {
  const params = new URLSearchParams({ limit: String(limit) });
  if (uid) params.set('uid', uid);
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/admin/billing/payments/history?${params.toString()}`,
    undefined,
    { requireAuth: true },
  );
  const payload = (await readJsonOrThrow(response)) as any;
  return payload.items || [];
};

export const fetchAdminKycRecords = async (
  baseUrl: string | undefined,
  uid: string
): Promise<any> => {
  const response = await adminAuthFetch(
    `${toBaseUrl(baseUrl)}/billing/admin/kyc-records/${encodeURIComponent(uid)}`,
    undefined,
    { requireAuth: true }
  );
  return (await readJsonOrThrow(response)) as any;
};
