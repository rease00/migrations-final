import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import type { StudioQueueState } from '@/types';
import type { LiveAudioChunkItem } from '@/app/workspace/studioTypes';
import { STORAGE_KEYS } from '@/shared/storage/keys';
import { readStorageJson, writeStorageJson } from '@/shared/storage/localStore';

// We need to import the queue normalizer from MainApp's dependencies or just rely on manual hydration.
// Using inline types to avoid circular dependencies if needed, or import if safe.
import { normalizeStoredStudioQueueState } from '@/features/studio/model/queue';

export interface AudioState {
  generatedAudioUrl: string | null;
  audioPlayerAutoplayNonce: number;
  audioPlayerSessionKey: string;
  liveAudioChunks: LiveAudioChunkItem[];
  studioQueueState: StudioQueueState | null;
  studioQueueAudioUrls: Record<string, string>;

  // Actions
  setGeneratedAudioUrl: (url: string | null | ((prev: string | null) => string | null)) => void;
  setAudioPlayerAutoplayNonce: (nonce: number | ((prev: number) => number)) => void;
  setAudioPlayerSessionKey: (key: string | ((prev: string) => string)) => void;
  setLiveAudioChunks: (chunks: LiveAudioChunkItem[] | ((prev: LiveAudioChunkItem[]) => LiveAudioChunkItem[])) => void;
  setStudioQueueState: (state: StudioQueueState | null | ((prev: StudioQueueState | null) => StudioQueueState | null)) => void;
  setStudioQueueAudioUrls: (urls: Record<string, string> | ((prev: Record<string, string>) => Record<string, string>)) => void;
}

export const useAudioStore = create<AudioState>()(
  devtools(
    (set) => ({
  generatedAudioUrl: null,
  audioPlayerAutoplayNonce: 0,
  audioPlayerSessionKey: '',
  liveAudioChunks: [],
  studioQueueState: typeof window === 'undefined' ? null : normalizeStoredStudioQueueState(readStorageJson(STORAGE_KEYS.studioQueue)),
  studioQueueAudioUrls: {},

  setGeneratedAudioUrl: (url) => set((state) => ({ generatedAudioUrl: typeof url === 'function' ? url(state.generatedAudioUrl) : url })),
  setAudioPlayerAutoplayNonce: (nonce) => set((state) => ({ audioPlayerAutoplayNonce: typeof nonce === 'function' ? nonce(state.audioPlayerAutoplayNonce) : nonce })),
  setAudioPlayerSessionKey: (key) => set((state) => ({ audioPlayerSessionKey: typeof key === 'function' ? key(state.audioPlayerSessionKey) : key })),
  setLiveAudioChunks: (chunks) => set((state) => ({ liveAudioChunks: typeof chunks === 'function' ? chunks(state.liveAudioChunks) : chunks })),
  setStudioQueueState: (queueState) => set((state) => {
    const newState = typeof queueState === 'function' ? queueState(state.studioQueueState) : queueState;
    if (newState) {
        writeStorageJson(STORAGE_KEYS.studioQueue, newState);
    }
    return { studioQueueState: newState };
  }),
  setStudioQueueAudioUrls: (urls) => set((state) => ({ studioQueueAudioUrls: typeof urls === 'function' ? urls(state.studioQueueAudioUrls) : urls })),
    }),
    { name: 'AudioStore' },
  ),
);
