import { readEnvValue } from '../../shared/runtime/env';
import { getEnv } from '../utils/env';

export type StudioMode = 'native' | 'proxy';

const normalizeMode = (value: string): StudioMode => {
  const token = String(value || '').trim().toLowerCase();
  return token === 'proxy' ? 'proxy' : 'native';
};

export const getStudioMode = (): StudioMode => normalizeMode(
  readEnvValue(
    getEnv('VF_STUDIO_MODE'),
  ) || 'native'
);

export const isStudioProxyMode = (): boolean => getStudioMode() === 'proxy';
