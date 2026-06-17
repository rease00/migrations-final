// ✅ Uses getEnv() instead of raw process.env — correct pattern.
// getEnv() is Cloudflare Workers–compatible (env.handler argument)
// and falls back to process.env for Node.js dev environments.
import { getEnv } from '../utils/env';
import { hasConfiguredLegacyBackendOrigin } from '../replatform/backendProxyConfig';

export type VoiceCloneMode = 'native' | 'proxy';

const normalizeMode = (value: string): VoiceCloneMode => {
  const token = String(value || '').trim().toLowerCase();
  return token === 'proxy' ? 'proxy' : 'native';
};

export const getVoiceCloneMode = (): VoiceCloneMode => normalizeMode(
  getEnv('VF_VOICE_CLONE_MODE', 'native')
);

export const isVoiceCloneProxyMode = (): boolean => getVoiceCloneMode() === 'proxy';

export const hasLegacyVoiceCloneProxyConfigured = (): boolean => hasConfiguredLegacyBackendOrigin();
