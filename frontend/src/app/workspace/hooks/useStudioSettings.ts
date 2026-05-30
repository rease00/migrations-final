import { useEffect, useRef, useDeferredValue } from 'react';
import { useStudioStore } from '@/features/studio/stores/useStudioStore';
import { useUser } from '@/contexts/UserContext';
import { STORAGE_KEYS } from '@/shared/storage/keys';
import { writeStorageJson } from '@/shared/storage/localStore';
import { stripSensitiveSettingsForStorage } from '../studioUtils';

export const useStudioSettings = () => {
  const { settings, setSettings } = useStudioStore();
  const { user } = useUser();
  
  const deferredSettings = useDeferredValue(settings);
  const authenticatedUserId = String(user.uid || '').trim();
  
  const settingsAuthOwnerRef = useRef<string>('');
  const settingsAuthInitializedRef = useRef(false);

  useEffect(() => {
    if (settingsAuthInitializedRef.current && settingsAuthOwnerRef.current !== authenticatedUserId) {
      return;
    }
    writeStorageJson(STORAGE_KEYS.settings, deferredSettings);
  }, [authenticatedUserId, deferredSettings]);

  useEffect(() => {
    if (!settingsAuthInitializedRef.current) {
      settingsAuthOwnerRef.current = authenticatedUserId;
      settingsAuthInitializedRef.current = true;
      return;
    }
    if (settingsAuthOwnerRef.current === authenticatedUserId) return;
    settingsAuthOwnerRef.current = authenticatedUserId;
    setSettings((previous) => stripSensitiveSettingsForStorage(previous));
  }, [authenticatedUserId, setSettings]);

  return {
    settings,
    setSettings,
  };
};
