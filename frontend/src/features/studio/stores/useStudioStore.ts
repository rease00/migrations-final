import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import type {
  ActiveTtsEngineKey,
  GenerationSettings,
  StudioEditorMode,
} from '@/types';
import type {
  StudioDirectorModeState,
  StudioDirectorPreviewState,
  EngineRuntimeStatus,
  TtsAccessState,
  CustomStudioMusicTrackUpload,
  GenerationTimingSnapshot,
} from '@/app/workspace/studioTypes';
import { STORAGE_KEYS } from '@/shared/storage/keys';
import { readStorageJson, readStorageString, writeStorageString } from '@/shared/storage/localStore';
import { DEFAULT_SETTINGS, DEFAULT_STUDIO_DIRECTOR_MODE_STATE } from '@/app/workspace/studioTypes';
import { normalizeSettings } from '@/app/workspace/studioUtils';

export interface StudioState {
  text: string;
  settings: GenerationSettings;
  isGenerating: boolean;
  progress: number;
  generationTiming: GenerationTimingSnapshot | null;
  engineSwitchInProgress: GenerationSettings['engine'] | null;
  managedActiveEngine: GenerationSettings['engine'] | null;
  ttsRuntimeStatus: Record<ActiveTtsEngineKey, EngineRuntimeStatus>;
  ttsAccessState: TtsAccessState;
  studioMobilePanels: {
    speaker: boolean;
    mix: boolean;
    multiSpeaker: boolean;
    cast: boolean;
    queue: boolean;
    live: boolean;
  };
  studioEditorMode: StudioEditorMode;
  studioDirectorModeState: StudioDirectorModeState;
  studioDirectorPreview: StudioDirectorPreviewState | null;
  isStudioEditorFullscreen: boolean;
  customMusicTrackUpload: CustomStudioMusicTrackUpload | null;
  activeTab: string;
  studioRailTab: string;
  isStudioQueueModeEnabled: boolean;

  // Actions
  setText: (text: string | ((prev: string) => string)) => void;
  setSettings: (settings: GenerationSettings | ((prev: GenerationSettings) => GenerationSettings)) => void;
  setIsGenerating: (isGenerating: boolean | ((prev: boolean) => boolean)) => void;
  setProgress: (progress: number | ((prev: number) => number)) => void;
  setGenerationTiming: (timing: GenerationTimingSnapshot | null | ((prev: GenerationTimingSnapshot | null) => GenerationTimingSnapshot | null)) => void;
  setEngineSwitchInProgress: (engine: GenerationSettings['engine'] | null) => void;
  setManagedActiveEngine: (engine: GenerationSettings['engine'] | null) => void;
  setTtsRuntimeStatus: (status: Record<ActiveTtsEngineKey, EngineRuntimeStatus> | ((prev: Record<ActiveTtsEngineKey, EngineRuntimeStatus>) => Record<ActiveTtsEngineKey, EngineRuntimeStatus>)) => void;
  setTtsAccessState: (state: TtsAccessState | ((prev: TtsAccessState) => TtsAccessState)) => void;
  setStudioMobilePanels: (panels: Partial<StudioState['studioMobilePanels']> | ((prev: StudioState['studioMobilePanels']) => Partial<StudioState['studioMobilePanels']>)) => void;
  setStudioEditorMode: (mode: StudioEditorMode | ((prev: StudioEditorMode) => StudioEditorMode)) => void;
  setStudioDirectorModeState: (state: StudioDirectorModeState | ((prev: StudioDirectorModeState) => StudioDirectorModeState)) => void;
  setStudioDirectorPreview: (preview: StudioDirectorPreviewState | null | ((prev: StudioDirectorPreviewState | null) => StudioDirectorPreviewState | null)) => void;
  setIsStudioEditorFullscreen: (isFullscreen: boolean | ((prev: boolean) => boolean)) => void;
  setCustomMusicTrackUpload: (upload: CustomStudioMusicTrackUpload | null | ((prev: CustomStudioMusicTrackUpload | null) => CustomStudioMusicTrackUpload | null)) => void;
  setActiveTab: (tab: string) => void;
  setStudioRailTab: (tab: string) => void;
  setStudioQueueModeEnabled: (enabled: boolean) => void;

  // Editor tools state
  targetLang: string;
  isAiWriting: boolean;
  isStudioImporting: boolean;
  detectedLang: string | null;
  detectedSpeakers: string[];
  previewState: { id: string; status: 'loading' | 'playing' } | null;

  setTargetLang: (lang: string | ((prev: string) => string)) => void;
  setIsAiWriting: (writing: boolean | ((prev: boolean) => boolean)) => void;
  setIsStudioImporting: (importing: boolean | ((prev: boolean) => boolean)) => void;
  setDetectedLang: (lang: string | null | ((prev: string | null) => string | null)) => void;
  setDetectedSpeakers: (speakers: string[] | ((prev: string[]) => string[])) => void;
  setPreviewState: (state: { id: string; status: 'loading' | 'playing' } | null | ((prev: { id: string; status: 'loading' | 'playing' } | null) => { id: string; status: 'loading' | 'playing' } | null)) => void;
}

export const useStudioStore = create<StudioState>()(
  devtools(
    (set) => ({
  text: '', // Will be hydrated in MainApp
  settings: typeof window === 'undefined' ? DEFAULT_SETTINGS : normalizeSettings(readStorageJson(STORAGE_KEYS.settings) || DEFAULT_SETTINGS),
  isGenerating: false,
  progress: 0,
  generationTiming: null,
  engineSwitchInProgress: null,
  managedActiveEngine: null,
  // REAL FIX: Add PRIME_V2 to the initial runtime status so the engine
  // selector shows all three engines. The type requires it.
  ttsRuntimeStatus: {
    VECTOR: { state: 'checking', detail: 'Initializing...' },
    PRIME: { state: 'checking', detail: 'Initializing...' },
    PRIME_V2: { state: 'checking', detail: 'Initializing...' },
  },
  ttsAccessState: {
    blocked: true,
    detail: 'Initializing...',
    checkedAt: 0,
  },
  studioMobilePanels: {
    speaker: true,
    mix: false,
    multiSpeaker: false,
    cast: typeof window !== 'undefined' && window.innerWidth >= 768, // approximation for !isPhone
    queue: false,
    live: false,
  },
  studioEditorMode: typeof window === 'undefined' ? 'raw' : (readStorageString(STORAGE_KEYS.studioEditorMode) === 'blocks' ? 'blocks' : 'raw'),
  studioDirectorModeState: DEFAULT_STUDIO_DIRECTOR_MODE_STATE,
  studioDirectorPreview: null,
  isStudioEditorFullscreen: false,
  customMusicTrackUpload: null,
  activeTab: 'speaker',
  studioRailTab: 'speaker',
  isStudioQueueModeEnabled: false,

  targetLang: 'Hinglish',
  isAiWriting: false,
  isStudioImporting: false,
  detectedLang: null,
  detectedSpeakers: [],
  previewState: null,

  setText: (text) => set((state) => ({ text: typeof text === 'function' ? text(state.text) : text })),
  setSettings: (settings) => set((state) => ({ settings: typeof settings === 'function' ? settings(state.settings) : settings })),
  setIsGenerating: (isGenerating) => set((state) => ({ isGenerating: typeof isGenerating === 'function' ? isGenerating(state.isGenerating) : isGenerating })),
  setProgress: (progress) => set((state) => ({ progress: typeof progress === 'function' ? progress(state.progress) : progress })),
  setGenerationTiming: (timing) => set((state) => ({ generationTiming: typeof timing === 'function' ? timing(state.generationTiming) : timing })),
  setEngineSwitchInProgress: (engine) => set({ engineSwitchInProgress: engine }),
  setManagedActiveEngine: (engine) => set({ managedActiveEngine: engine }),
  setTtsRuntimeStatus: (status) => set((state) => ({ ttsRuntimeStatus: typeof status === 'function' ? status(state.ttsRuntimeStatus) : status })),
  setTtsAccessState: (accessState) => set((state) => ({ ttsAccessState: typeof accessState === 'function' ? accessState(state.ttsAccessState) : accessState })),
  setStudioMobilePanels: (panels) => set((state) => ({
    studioMobilePanels: {
      ...state.studioMobilePanels,
      ...(typeof panels === 'function' ? panels(state.studioMobilePanels) : panels)
    }
  })),
  setStudioEditorMode: (mode) => set((state) => {
    const newMode = typeof mode === 'function' ? mode(state.studioEditorMode) : mode;
    writeStorageString(STORAGE_KEYS.studioEditorMode, newMode);
    return { studioEditorMode: newMode };
  }),
  setStudioDirectorModeState: (directorState) => set((state) => ({ studioDirectorModeState: typeof directorState === 'function' ? directorState(state.studioDirectorModeState) : directorState })),
  setStudioDirectorPreview: (preview) => set((state) => ({ studioDirectorPreview: typeof preview === 'function' ? preview(state.studioDirectorPreview) : preview })),
  setIsStudioEditorFullscreen: (isFullscreen) => set((state) => ({ isStudioEditorFullscreen: typeof isFullscreen === 'function' ? isFullscreen(state.isStudioEditorFullscreen) : isFullscreen })),
  setCustomMusicTrackUpload: (upload) => set((state) => ({ customMusicTrackUpload: typeof upload === 'function' ? upload(state.customMusicTrackUpload) : upload })),
  setActiveTab: (tab) => set({ activeTab: tab }),
  setStudioRailTab: (tab) => set({ studioRailTab: tab }),
  setStudioQueueModeEnabled: (enabled) => set({ isStudioQueueModeEnabled: enabled }),
  setTargetLang: (lang) => set((state) => ({ targetLang: typeof lang === 'function' ? lang(state.targetLang) : lang })),
  setIsAiWriting: (writing) => set((state) => ({ isAiWriting: typeof writing === 'function' ? writing(state.isAiWriting) : writing })),
  setIsStudioImporting: (importing) => set((state) => ({ isStudioImporting: typeof importing === 'function' ? importing(state.isStudioImporting) : importing })),
  setDetectedLang: (lang) => set((state) => ({ detectedLang: typeof lang === 'function' ? lang(state.detectedLang) : lang })),
  setDetectedSpeakers: (speakers) => set((state) => ({ detectedSpeakers: typeof speakers === 'function' ? speakers(state.detectedSpeakers) : speakers })),
  setPreviewState: (state) => set((prev) => ({ previewState: typeof state === 'function' ? state(prev.previewState) : state })),
}),
    { name: 'StudioStore' },
  ),
);
