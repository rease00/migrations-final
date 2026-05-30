import type { UserProfile } from '@/types';

export const VOICE_CLONE_CONSENT_STORAGE_KEY = 'vf_voice_clone_consent_v1';

type VoiceCloneConsentStore = Record<string, number>;

export const isAbortError = (error: unknown): boolean => {
  if (!error) return false;
  const name = String((error as { name?: unknown } | null | undefined)?.name || '').trim().toLowerCase();
  const message = String((error as { message?: unknown } | null | undefined)?.message || '').trim().toLowerCase();
  return name === 'aborterror' || message.includes('aborted') || message.includes('cancelled') || message.includes('canceled');
};

export const resolveVoiceCloneConsentUserKey = (user: UserProfile | null | undefined): string => {
  const uid = String(user?.uid || '').trim().toLowerCase();
  if (uid) return `uid:${uid}`;
  const userId = String(user?.userId || '').trim().toLowerCase();
  if (userId) return `user:${userId}`;
  const username = String(user?.username || '').trim().toLowerCase();
  if (username) return `username:${username}`;
  const email = String(user?.email || '').trim().toLowerCase();
  if (email) return `email:${email}`;
  return 'guest';
};

export const readVoiceCloneConsentStore = (): VoiceCloneConsentStore => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = String(window.localStorage.getItem(VOICE_CLONE_CONSENT_STORAGE_KEY) || '').trim();
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    return Object.entries(parsed).reduce<VoiceCloneConsentStore>((acc, [key, value]) => {
      const safeKey = String(key || '').trim();
      const acceptedAt = Number(value);
      if (!safeKey || !Number.isFinite(acceptedAt) || acceptedAt <= 0) return acc;
      acc[safeKey] = acceptedAt;
      return acc;
    }, {});
  } catch {
    return {};
  }
};

export const writeVoiceCloneConsentStore = (store: VoiceCloneConsentStore): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(VOICE_CLONE_CONSENT_STORAGE_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
};

export const hasPersistedVoiceCloneConsent = (userKey: string): boolean => {
  const safeUserKey = String(userKey || '').trim();
  if (!safeUserKey) return false;
  const acceptedAt = Number(readVoiceCloneConsentStore()[safeUserKey] || 0);
  return Number.isFinite(acceptedAt) && acceptedAt > 0;
};

export const persistVoiceCloneConsentAcceptance = (userKey: string): boolean => {
  const safeUserKey = String(userKey || '').trim();
  if (!safeUserKey) return false;
  const store = readVoiceCloneConsentStore();
  store[safeUserKey] = Date.now();
  return writeVoiceCloneConsentStore(store);
};
