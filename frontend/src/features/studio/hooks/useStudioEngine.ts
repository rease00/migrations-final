import { useCallback } from 'react';
import type { GenerationSettings, VoiceOption } from '@/types';
import { useStudioStore } from '@/features/studio/stores/useStudioStore';
import { useRuntimeStore } from '@/features/studio/stores/useRuntimeStore';
import { getEngineDisplayName } from '@services/engineDisplay';
import { resolvePrimeAllowedEngines } from '@/shared/workspace/mainAppHelpers';

export function useStudioEngine() {
  const settings = useStudioStore((s) => s.settings);
  const setSettings = useStudioStore((s) => s.setSettings);
  const managedActiveEngine = useStudioStore((s) => s.managedActiveEngine);
  const setManagedActiveEngine = useStudioStore((s) => s.setManagedActiveEngine);
  const engineSwitchInProgress = useStudioStore((s) => s.engineSwitchInProgress);
  const setEngineSwitchInProgress = useStudioStore((s) => s.setEngineSwitchInProgress);
  const setTtsRuntimeStatus = useStudioStore((s) => s.setTtsRuntimeStatus);
  const ttsRuntimeStatus = useStudioStore((s) => s.ttsRuntimeStatus);

  const runtimeVoiceCatalogs = useRuntimeStore((s) => s.runtimeVoiceCatalogs);

  const isGenerating = useStudioStore((s) => s.isGenerating);

  // Use the shared resolvePrimeAllowedEngines instead of shadowing it.
  // Previously this was redefined locally as () => [settings.engine] which
  // made isPrimeEngineAllowed always return true for the current engine only,
  // completely bypassing plan gating.
  const isPrimeEngineAllowed = useCallback(
    (engine: GenerationSettings['engine']) => {
      const allowed = resolvePrimeAllowedEngines({
        hasUnlimitedAccess: false, // not available in this hook
        isPaidBillingPlan: false,  // not available in this hook
      });
      return allowed.includes(engine);
    },
    []
  );

  const getEngineVoiceCatalog = useCallback(
    (engine: GenerationSettings['engine']): VoiceOption[] => {
      return runtimeVoiceCatalogs[engine] || [];
    },
    [runtimeVoiceCatalogs]
  );

  const getValidVoiceIdForEngine = useCallback(
    (engine: GenerationSettings['engine'], preferredId: string): string => {
      const catalog = getEngineVoiceCatalog(engine);
      if (!catalog.length) return preferredId;
      const validIds = new Set(catalog.map((v) => v.id));
      const firstCatalogId = catalog[0]?.id;
      return validIds.has(preferredId) ? preferredId : (firstCatalogId || preferredId);
    },
    [getEngineVoiceCatalog]
  );

  const selectVoiceIdFromCatalog = useCallback(
    (engine: GenerationSettings['engine'], catalog: any[], preferredId: string): string => {
      if (!catalog.length) return preferredId;
      const primaryVoice = catalog.find((v) => v.id === preferredId);
      return primaryVoice?.id || catalog[0]?.id || preferredId;
    },
    []
  );

  const getEngineLabel = useCallback(
    (engine: GenerationSettings['engine']) => getEngineDisplayName(engine),
    []
  );

  return {
    isGenerating,
    settings,
    setSettings,
    managedActiveEngine,
    setManagedActiveEngine,
    engineSwitchInProgress,
    setEngineSwitchInProgress,
    ttsRuntimeStatus,
    setTtsRuntimeStatus,
    getEngineVoiceCatalog,
    getEngineLabel,
    getValidVoiceIdForEngine,
    selectVoiceIdFromCatalog,
    isPrimeEngineAllowed,
  };
}
