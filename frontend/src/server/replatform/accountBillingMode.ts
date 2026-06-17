import { readEnvValue } from '../../shared/runtime/env';
import { getEnv } from '../utils/env';

export type AccountBillingMode = 'native' | 'proxy';

const normalizeMode = (value: string): AccountBillingMode => {
  const token = String(value || '').trim().toLowerCase();
  return token === 'proxy' ? 'proxy' : 'native';
};

export const getAccountBillingMode = (): AccountBillingMode => normalizeMode(
  readEnvValue(
    getEnv('VF_ACCOUNT_BILLING_MODE'),
  ) || 'native'
);

export const isAccountBillingProxyMode = (): boolean => getAccountBillingMode() === 'proxy';
