import { useCallback, useRef } from 'react';
import { useStudioStore } from '@/features/studio/stores/useStudioStore';
import { useShallow } from 'zustand/react/shallow';
import { useRuntimeStore } from '@/features/studio/stores/useRuntimeStore';
import { GenerationSettings, VoiceOption } from '@/types';
import { getEngineDisplayName } from '@services/engineDisplay';
import { mergeRuntimeStatus, normalizeEngineRuntimeState, throwIfSignalAborted } from '@/app/workspace/studioUtils';
import { ENGINE_ORDER } from '@/app/workspace/studioTypes';

const getEngineLabel = getEngineDisplayName;

interface UseEngineOnlineProps {
  isPrimeEngineAllowed: (engine: any) => boolean;
  getRuntimeUrlForEngine: (engine: any) => string;
  refreshTtsAccessState: (force?: boolean) => Promise<any>;
  normalizeRuntimeUrl: (url: string | undefined) => string;
  refreshEngineVoiceCatalog: (engine: any, url: string) => Promise<any[]>;
  getEngineVoiceCatalog: (engine: any) => any[];
  selectVoiceIdFromCatalog: (engine: any, catalog: any[], voiceId: string) => string;
  loadMediaBackendService: () => Promise<any>;
  getRuntimeNotConfiguredMessage: (engine: any) => string;
  getRuntimeOfflineMessage: (engine: any) => string;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  refreshTtsRuntimeStatus: () => Promise<void>;
}

export function useEngineOnline({
  isPrimeEngineAllowed,
  getRuntimeUrlForEngine,
  refreshTtsAccessState,
  normalizeRuntimeUrl,
  refreshEngineVoiceCatalog,
  getEngineVoiceCatalog,
  selectVoiceIdFromCatalog,
  loadMediaBackendService,
  getRuntimeNotConfiguredMessage,
  getRuntimeOfflineMessage,
  showToast,
  refreshTtsRuntimeStatus,
}: UseEngineOnlineProps) {
  const {
    settings,
    setSettings,
    engineSwitchInProgress,
    setEngineSwitchInProgress,
    managedActiveEngine,
    setManagedActiveEngine,
    setTtsRuntimeStatus,
  } = useStudioStore(
    useShallow((s) => ({
      settings: s.settings,
      setSettings: s.setSettings,
      engineSwitchInProgress: s.engineSwitchInProgress,
      setEngineSwitchInProgress: s.setEngineSwitchInProgress,
      managedActiveEngine: s.managedActiveEngine,
      setManagedActiveEngine: s.setManagedActiveEngine,
      setTtsRuntimeStatus: s.setTtsRuntimeStatus,
    }))
  );

  const { runtimeVoiceCatalogs } = useRuntimeStore();

  const ttsRuntimeStatusRef = useRef<any>({}); // Updated by caller if needed

  const ensureEngineOnline = useCallback(async (
    engine: GenerationSettings['engine'],
    options?: {
      timeoutMs?: number;
      silent?: boolean;
      syncVoiceId?: string;
      requireAccess?: boolean;
      preferBrowserRuntime?: boolean;
      waitForOnline?: boolean;
      commitSettings?: boolean;
      signal?: AbortSignal;
    }
  ): Promise<{ runtimeUrl: string; catalog: VoiceOption[]; syncedVoiceId?: string }> => {
    throwIfSignalAborted(options?.signal);
    const engineLabel = getEngineDisplayName(engine);
    const shouldCommitSettings = options?.commitSettings !== false;
    if (!isPrimeEngineAllowed(engine)) {
      throw new Error(`${engineLabel} is not enabled for your current plan.`);
    }
    let runtimeUrl = getRuntimeUrlForEngine(engine);
    if (options?.requireAccess) {
      const access = await refreshTtsAccessState(true);
      if (!access.ok) {
        throw new Error(access.detail || 'Sign in again to enable AI/TTS requests.');
      }
    }
    const currentStatus = ttsRuntimeStatusRef.current[engine];
    const currentRuntimeUrl = normalizeRuntimeUrl(currentStatus?.runtimeUrl);
    if (currentRuntimeUrl) {
      runtimeUrl = currentRuntimeUrl;
    }
    const canReuseCurrentRuntime = Boolean(
      !engineSwitchInProgress
      && (managedActiveEngine === engine || settings.engine === engine)
      && currentStatus
      && currentStatus.state !== 'offline'
      && currentStatus.state !== 'not_configured'
    );
    if (canReuseCurrentRuntime) {
      const cachedCatalog = runtimeVoiceCatalogs[engine] || [];
      const shouldRefreshCatalog = cachedCatalog.length === 0;
      const refreshedCatalog = shouldRefreshCatalog
        ? await refreshEngineVoiceCatalog(engine, runtimeUrl).catch(() => cachedCatalog)
        : cachedCatalog;
      setManagedActiveEngine(engine);
      setTtsRuntimeStatus(prev => {
        const next = { ...prev };
        next[engine] = mergeRuntimeStatus(next[engine], {
          state: currentStatus?.state || 'standby',
          detail: currentStatus?.detail || 'Runtime status checks are disabled in compatibility mode.',
        });
        ENGINE_ORDER.forEach((other) => {
          if (other === engine) return;
          if (next[other].state === 'not_configured') return;
          next[other] = mergeRuntimeStatus(next[other], { state: 'standby', detail: 'Idle (switch engine to activate).' });
        });
        return next;
      });
      let syncedVoiceId: string | undefined;
      if (options?.syncVoiceId) {
        const candidateVoiceId = options.syncVoiceId || settings.voiceId;
        const fallbackCatalog = refreshedCatalog.length > 0
          ? refreshedCatalog
          : getEngineVoiceCatalog(engine);
        const validVoiceId = selectVoiceIdFromCatalog(engine, fallbackCatalog, candidateVoiceId);
        syncedVoiceId = validVoiceId;
        if (shouldCommitSettings) {
          setSettings((prev) => (
            prev.engine === engine && prev.voiceId === validVoiceId
              ? prev
              : { ...prev, engine, voiceId: validVoiceId }
          ));
        }
      }
      return {
        runtimeUrl,
        catalog: refreshedCatalog.length > 0 ? refreshedCatalog : getEngineVoiceCatalog(engine),
        ...(syncedVoiceId ? { syncedVoiceId } : {}),
      };
    }

    if (engineSwitchInProgress && engineSwitchInProgress !== engine) {
      throw new Error('Another TTS engine is currently starting. Please retry in a moment.');
    }

    setEngineSwitchInProgress(engine);
    setTtsRuntimeStatus(prev => ({
      ...prev,
      [engine]: mergeRuntimeStatus(prev[engine], { state: 'starting', detail: 'Starting runtime...' }),
    }));

    try {
      let switchResult;
      try {
        const { switchTtsEngineRuntime } = await loadMediaBackendService();
        switchResult = await switchTtsEngineRuntime('/api/v2', engine);
      } catch (switchError: any) {
        const detail = String(switchError?.message || switchError || '').toLowerCase();
        if (
          detail.includes('x-admin-unlock') ||
          detail.includes('admin-unlock') ||
          detail.includes('admin session unlock')
        ) {
          throw new Error(`${engineLabel} activation is restricted by backend policy.`);
        }
        if (
          detail.includes('unreachable') ||
          detail.includes('fetch failed') ||
          detail.includes('failed to fetch') ||
          detail.includes('networkerror') ||
          detail.includes('econnrefused')
        ) {
          throw new Error(`Studio control plane is unreachable. Check service health and retry.`);
        }
        throw new Error(switchError?.message || `Failed to switch ${engineLabel} runtime.`);
      }

      const switchState = normalizeEngineRuntimeState(switchResult?.state, 'starting');
      if (switchState === 'not_configured') {
        throw new Error(switchResult?.detail || getRuntimeNotConfiguredMessage(engine));
      }
      if (switchState === 'offline') {
        throw new Error(switchResult?.detail || getRuntimeOfflineMessage(engine));
      }
      const switchHealthUrl = normalizeRuntimeUrl(switchResult?.healthUrl);
      if (switchHealthUrl) {
        runtimeUrl = switchHealthUrl;
      }
      setManagedActiveEngine(engine);
      setTtsRuntimeStatus(prev => {
        const next = { ...prev };
        next[engine] = mergeRuntimeStatus(next[engine], {
          state: switchState === 'online' ? 'online' : 'starting',
          detail: switchResult?.detail || (switchState === 'online' ? 'Runtime online' : 'Starting runtime...'),
        });
        ENGINE_ORDER.forEach((other) => {
          if (other === engine) return;
          if (next[other].state === 'not_configured') return;
          next[other] = mergeRuntimeStatus(next[other], { state: 'standby', detail: 'Standby (auto-start on switch)' });
        });
        return next;
      });
      const refreshedCatalog = await refreshEngineVoiceCatalog(engine, runtimeUrl).catch(
        () => (
          runtimeVoiceCatalogs[engine]?.length > 0
            ? runtimeVoiceCatalogs[engine]
            : getEngineVoiceCatalog(engine)
        )
      );
      const optimisticOnline = switchState === 'online';
      setTtsRuntimeStatus(prev => ({
        ...prev,
        [engine]: mergeRuntimeStatus(prev[engine], {
          state: optimisticOnline ? 'online' : 'starting',
          detail: optimisticOnline
            ? 'Runtime online'
            : (switchResult?.detail || 'Runtime activation requested. Continuing without status polling.'),
        }),
      }));
      let syncedVoiceId: string | undefined;
      if (options?.syncVoiceId) {
        const candidateVoiceId = options.syncVoiceId || settings.voiceId;
        const fallbackCatalog = refreshedCatalog.length > 0
          ? refreshedCatalog
          : getEngineVoiceCatalog(engine);
        const validVoiceId = selectVoiceIdFromCatalog(engine, fallbackCatalog, candidateVoiceId);
        syncedVoiceId = validVoiceId;
        if (shouldCommitSettings) {
          setSettings((prev) => (
            prev.engine === engine && prev.voiceId === validVoiceId
              ? prev
              : { ...prev, engine, voiceId: validVoiceId }
          ));
        }
      }
      if (!options?.silent) {
        if (optimisticOnline) {
          showToast(`${engineLabel} runtime is online.`, 'info');
        } else {
          showToast(`${engineLabel} activation requested. Continuing without runtime polling.`, 'info');
        }
      }
      return {
        runtimeUrl,
        catalog: refreshedCatalog,
        ...(syncedVoiceId ? { syncedVoiceId } : {}),
      };
    } catch (error: any) {
      if ((error as { name?: string } | null)?.name === 'AbortError') {
        setManagedActiveEngine(settings.engine);
        setTtsRuntimeStatus((prev) => ({
          ...prev,
          [engine]: mergeRuntimeStatus(prev[engine], {
            state: 'standby',
            detail: `${engineLabel} activation cancelled.`,
          }),
        }));
        throw error;
      }
      const reason = error?.message || 'Unknown runtime error';
      setTtsRuntimeStatus(prev => ({
        ...prev,
        [engine]: mergeRuntimeStatus(prev[engine], { state: 'offline', detail: reason }),
      }));
      throw new Error(reason);
    } finally {
      setEngineSwitchInProgress(null);
      void refreshTtsRuntimeStatus();
    }
  }, [
    settings,
    setSettings,
    engineSwitchInProgress,
    setEngineSwitchInProgress,
    managedActiveEngine,
    setManagedActiveEngine,
    setTtsRuntimeStatus,
    runtimeVoiceCatalogs,
    isPrimeEngineAllowed,
    getRuntimeUrlForEngine,
    refreshTtsAccessState,
    normalizeRuntimeUrl,
    refreshEngineVoiceCatalog,
    getEngineVoiceCatalog,
    selectVoiceIdFromCatalog,
    loadMediaBackendService,
    getRuntimeNotConfiguredMessage,
    getRuntimeOfflineMessage,
    showToast,
    refreshTtsRuntimeStatus,
  ]);

  return {
    ttsRuntimeStatusRef,
    ensureEngineOnline,
  };
}
