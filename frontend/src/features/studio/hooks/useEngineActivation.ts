import { useCallback, useRef } from 'react';
import { GenerationSettings, ActiveTtsEngineKey } from '@/types';
import { resolveEngineToken } from '@/app/workspace/mainAppHelpers';
import { getEngineDisplayName } from '@services/engineDisplay';
import { mergeRuntimeStatus } from '@/app/workspace/studioUtils';
import { useStudioStore } from '@/features/studio/stores/useStudioStore';
import { useShallow } from 'zustand/react/shallow';

const getEngineLabel = getEngineDisplayName;

interface UseEngineActivationProps {
  hasUnlimitedAccess: boolean;
  isPaidBillingPlan: boolean;
  walletPaidVfBalance: number;
  setShowSubscriptionModal: (show: boolean) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  isPrimeEngineAllowed: (engine: ActiveTtsEngineKey) => boolean;
  getEngineVoiceCatalog: (engine: ActiveTtsEngineKey) => any[];
  getValidVoiceIdForEngine: (engine: ActiveTtsEngineKey, voiceId: string) => string;
  selectVoiceIdFromCatalog: (engine: ActiveTtsEngineKey, catalog: any[], voiceId: string) => string;
  ensureEngineOnline: (engine: ActiveTtsEngineKey, opts: any) => Promise<any>;
  cancelRuntimeAutoSelectProbe: (opts?: any) => void;
}

export function useEngineActivation({
  hasUnlimitedAccess,
  isPaidBillingPlan,
  walletPaidVfBalance,
  setShowSubscriptionModal,
  showToast,
  isPrimeEngineAllowed,
  getEngineVoiceCatalog,
  getValidVoiceIdForEngine,
  selectVoiceIdFromCatalog,
  ensureEngineOnline,
  cancelRuntimeAutoSelectProbe,
}: UseEngineActivationProps) {
  const {
    settings,
    setSettings,
    engineSwitchInProgress,
    managedActiveEngine,
    setManagedActiveEngine,
    ttsRuntimeStatus,
    setTtsRuntimeStatus,
  } = useStudioStore(
    useShallow((s) => ({
      settings: s.settings,
      setSettings: s.setSettings,
      engineSwitchInProgress: s.engineSwitchInProgress,
      managedActiveEngine: s.managedActiveEngine,
      setManagedActiveEngine: s.setManagedActiveEngine,
      ttsRuntimeStatus: s.ttsRuntimeStatus,
      setTtsRuntimeStatus: s.setTtsRuntimeStatus,
    }))
  );

  const runtimeActivationRequestIdRef = useRef(0);

  const activateTtsEngine = useCallback(async (engine: GenerationSettings['engine']) => {
    const targetEngine = resolveEngineToken(engine) as GenerationSettings['engine'];
    if (engineSwitchInProgress) return;
    const previousActiveEngine = managedActiveEngine || settings.engine;
    const activationRequestId = runtimeActivationRequestIdRef.current + 1;
    runtimeActivationRequestIdRef.current = activationRequestId;
    
    if (!isPrimeEngineAllowed(targetEngine)) {
      if (!hasUnlimitedAccess && !isPaidBillingPlan && walletPaidVfBalance <= 0) {
        setShowSubscriptionModal(true);
        showToast(`${getEngineDisplayName(targetEngine)} is available on paid subscriptions or with paid token balance. Upgrade to continue.`, 'info');
      } else {
        showToast(`${getEngineLabel(targetEngine)} is not enabled for this account.`, 'info');
      }
      return;
    }
    
    if (targetEngine === settings.engine && ttsRuntimeStatus[targetEngine].state === 'online') return;
    cancelRuntimeAutoSelectProbe({ lockSession: true });

    const nextVoiceId = getValidVoiceIdForEngine(targetEngine, settings.voiceId);

    try {
      setTtsRuntimeStatus((prev) => ({
        ...prev,
        [targetEngine]: mergeRuntimeStatus(prev[targetEngine], { state: 'starting', detail: 'Starting runtime...' }),
      }));

      const activation = await ensureEngineOnline(targetEngine, {
        syncVoiceId: nextVoiceId,
        waitForOnline: true,
        commitSettings: true,
      });
      if (runtimeActivationRequestIdRef.current !== activationRequestId) return;
      const runtimeCatalog = activation.catalog.length > 0
        ? activation.catalog
        : getEngineVoiceCatalog(targetEngine);
      const preferredVoiceId = activation.syncedVoiceId
        || selectVoiceIdFromCatalog(targetEngine, runtimeCatalog, nextVoiceId);
      const resolvedVoiceId = getValidVoiceIdForEngine(targetEngine, preferredVoiceId);
      setSettings((prev) => {
        const fallbackVoiceId = getValidVoiceIdForEngine(
          targetEngine,
          runtimeCatalog[0]?.id || resolvedVoiceId || prev.voiceId
        );
        const refreshedMapping: Record<string, string> = {};
        Object.entries(prev.speakerMapping || {}).forEach(([speaker, mappedVoiceId]) => {
          refreshedMapping[speaker] = getValidVoiceIdForEngine(targetEngine, mappedVoiceId || fallbackVoiceId);
        });
        return {
          ...prev,
          engine: targetEngine,
          voiceId: getValidVoiceIdForEngine(targetEngine, resolvedVoiceId || prev.voiceId),
          speakerMapping: refreshedMapping,
        };
      });
    } catch (error: any) {
      if (runtimeActivationRequestIdRef.current !== activationRequestId) return;
      showToast(`${getEngineLabel(targetEngine)} could not start right now. Please try again.`, 'error');
      setManagedActiveEngine(previousActiveEngine);
    }
  }, [
    engineSwitchInProgress,
    managedActiveEngine,
    settings,
    setSettings,
    setManagedActiveEngine,
    ttsRuntimeStatus,
    setTtsRuntimeStatus,
    isPrimeEngineAllowed,
    hasUnlimitedAccess,
    isPaidBillingPlan,
    walletPaidVfBalance,
    setShowSubscriptionModal,
    showToast,
    cancelRuntimeAutoSelectProbe,
    getValidVoiceIdForEngine,
    ensureEngineOnline,
    getEngineVoiceCatalog,
    selectVoiceIdFromCatalog,
  ]);

  return {
    runtimeActivationRequestIdRef,
    activateTtsEngine,
  };
}
