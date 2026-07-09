import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import type { ActiveTtsEngineKey, VoiceOption } from '@/types';
import type {
  BackendHealthState,
  SelectedEngineTelemetry,
} from '@/app/workspace/studioTypes';
import { EMPTY_RUNTIME_CATALOG } from '@/app/workspace/studioTypes';
import { createInitialSelectedEngineTelemetry } from '@/app/workspace/studioUtils';

export interface RuntimeState {
  selectedEngineTelemetry: Record<ActiveTtsEngineKey, SelectedEngineTelemetry>;
  runtimeVoiceCatalogs: Record<ActiveTtsEngineKey, VoiceOption[]>;
  backendHealth: BackendHealthState | null;
  isCheckingBackend: boolean;

  setSelectedEngineTelemetry: (
    telemetry: Record<ActiveTtsEngineKey, SelectedEngineTelemetry> | ((prev: Record<ActiveTtsEngineKey, SelectedEngineTelemetry>) => Record<ActiveTtsEngineKey, SelectedEngineTelemetry>)
  ) => void;
  setRuntimeVoiceCatalogs: (
    catalogs: Record<ActiveTtsEngineKey, VoiceOption[]> | ((prev: Record<ActiveTtsEngineKey, VoiceOption[]>) => Record<ActiveTtsEngineKey, VoiceOption[]>)
  ) => void;
  setBackendHealth: (health: BackendHealthState | null | ((prev: BackendHealthState | null) => BackendHealthState | null)) => void;
  setIsCheckingBackend: (isChecking: boolean | ((prev: boolean) => boolean)) => void;
}

export const useRuntimeStore = create<RuntimeState>()(
  devtools(
    (set) => ({
  selectedEngineTelemetry: createInitialSelectedEngineTelemetry(),
  runtimeVoiceCatalogs: EMPTY_RUNTIME_CATALOG,
  backendHealth: null,
  isCheckingBackend: false,

  setSelectedEngineTelemetry: (telemetry) => set((state) => ({ selectedEngineTelemetry: typeof telemetry === 'function' ? telemetry(state.selectedEngineTelemetry) : telemetry })),
  setRuntimeVoiceCatalogs: (catalogs) => set((state) => ({ runtimeVoiceCatalogs: typeof catalogs === 'function' ? catalogs(state.runtimeVoiceCatalogs) : catalogs })),
  setBackendHealth: (health) => set((state) => ({ backendHealth: typeof health === 'function' ? health(state.backendHealth) : health })),
  setIsCheckingBackend: (isChecking) => set((state) => ({ isCheckingBackend: typeof isChecking === 'function' ? isChecking(state.isCheckingBackend) : isChecking })),
    }),
    { name: 'RuntimeStore' },
  ),
);
