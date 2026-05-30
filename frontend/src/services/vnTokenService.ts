'use client';

import { authFetch } from './authHttpClient';
import { readJsonOrThrow } from '@/shared/api/httpClient';
import { resolveApiBaseUrl } from '@/shared/api/config';
import type { VnTransaction, WithdrawalRequest } from '@/types';

const toBaseUrl = (input?: string): string => resolveApiBaseUrl(input);

export const fetchVnTransactions = async (
  limit = 30,
  baseUrl?: string,
): Promise<VnTransaction[]> => {
  const payload = await readJsonOrThrow<{ transactions: VnTransaction[] }>(
    await authFetch(
      `${toBaseUrl(baseUrl)}/api/wallet/vn/transactions?limit=${Math.min(100, Math.max(1, limit))}`,
      { method: 'GET' },
      { requireAuth: true },
    ),
  );
  return payload?.transactions ?? [];
};

export const fetchVnBalance = async (
  baseUrl?: string,
): Promise<number> => {
  const payload = await readJsonOrThrow<{ vnBalance: number }>(
    await authFetch(
      `${toBaseUrl(baseUrl)}/api/wallet/vn/balance`,
      { method: 'GET' },
      { requireAuth: true },
    ),
  );
  return Math.max(0, Number(payload?.vnBalance || 0));
};

export const fetchWithdrawals = async (
  baseUrl?: string,
): Promise<WithdrawalRequest[]> => {
  try {
    const payload = await readJsonOrThrow<{ withdrawals?: WithdrawalRequest[] }>(
      await authFetch(
        `${toBaseUrl(baseUrl)}/api/v2/account/withdrawals`,
        { method: 'GET' },
        { requireAuth: true },
      ),
    );
    return payload?.withdrawals ?? [];
  } catch (error) {
    console.error('Failed to fetch withdrawals:', error);
    return [];
  }
};
