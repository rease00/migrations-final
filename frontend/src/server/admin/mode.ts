// ✅ Uses getEnv() instead of raw process.env — correct pattern.
// getEnv() is Cloudflare Workers–compatible (env.handler argument)
// and falls back to process.env for Node.js dev environments.
import { getEnv } from '../utils/env';
import { hasConfiguredLegacyBackendOrigin } from '../replatform/backendProxyConfig';

export type AdminOpsMode = 'native' | 'proxy';

const normalizeMode = (value: string): AdminOpsMode => {
  const token = String(value || '').trim().toLowerCase();
  return token === 'proxy' ? 'proxy' : 'native';
};

export const getAdminOpsMode = (): AdminOpsMode => normalizeMode(
  getEnv('VF_ADMIN_OPS_MODE', 'native')
);

export const isAdminOpsProxyMode = (): boolean => getAdminOpsMode() === 'proxy';

export const hasLegacyAdminOpsProxyConfigured = (): boolean => hasConfiguredLegacyBackendOrigin();
