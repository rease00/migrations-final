import { create } from 'zustand';
import type { CharacterProfile } from '@/types';
import type { VoiceCloneTarget, SpeakerVcReference } from '@/app/workspace/studioTypes';

export interface CharacterState {
  charTab: 'CAST' | 'GALLERY';
  voiceSearch: string;
  voiceFilterGender: 'All' | 'Male' | 'Female';
  voiceFilterAccent: string;
  speakerVcReferenceMap: Record<string, SpeakerVcReference>;
  isVoiceCloneModalOpen: boolean;
  voiceCloneTarget: VoiceCloneTarget | null;
  characterModalOpen: boolean;
  editingChar: CharacterProfile | null;
  charForm: CharacterProfile;

  setCharTab: (tab: 'CAST' | 'GALLERY' | ((prev: 'CAST' | 'GALLERY') => 'CAST' | 'GALLERY')) => void;
  setVoiceSearch: (search: string | ((prev: string) => string)) => void;
  setVoiceFilterGender: (gender: 'All' | 'Male' | 'Female' | ((prev: 'All' | 'Male' | 'Female') => 'All' | 'Male' | 'Female')) => void;
  setVoiceFilterAccent: (accent: string | ((prev: string) => string)) => void;
  setSpeakerVcReferenceMap: (map: Record<string, SpeakerVcReference> | ((prev: Record<string, SpeakerVcReference>) => Record<string, SpeakerVcReference>)) => void;
  setIsVoiceCloneModalOpen: (isOpen: boolean | ((prev: boolean) => boolean)) => void;
  setVoiceCloneTarget: (target: VoiceCloneTarget | null | ((prev: VoiceCloneTarget | null) => VoiceCloneTarget | null)) => void;
  setCharacterModalOpen: (isOpen: boolean | ((prev: boolean) => boolean)) => void;
  setEditingChar: (char: CharacterProfile | null | ((prev: CharacterProfile | null) => CharacterProfile | null)) => void;
  setCharForm: (form: CharacterProfile | ((prev: CharacterProfile) => CharacterProfile)) => void;

  isAutoAssigningCast: boolean;
  setIsAutoAssigningCast: (assigning: boolean | ((prev: boolean) => boolean)) => void;
}

const DEFAULT_CHAR_FORM: CharacterProfile = {
  id: '', name: '', voiceId: '', gender: 'Unknown', age: 'Adult', avatarColor: '#6366f1'
};

export const useCharacterStore = create<CharacterState>((set) => ({
  charTab: 'CAST',
  voiceSearch: '',
  voiceFilterGender: 'All',
  voiceFilterAccent: 'All',
  speakerVcReferenceMap: {},
  isVoiceCloneModalOpen: false,
  voiceCloneTarget: null,
  characterModalOpen: false,
  editingChar: null,
  charForm: DEFAULT_CHAR_FORM,

  setCharTab: (tab) => set((state) => ({ charTab: typeof tab === 'function' ? tab(state.charTab) : tab })),
  setVoiceSearch: (search) => set((state) => ({ voiceSearch: typeof search === 'function' ? search(state.voiceSearch) : search })),
  setVoiceFilterGender: (gender) => set((state) => ({ voiceFilterGender: typeof gender === 'function' ? gender(state.voiceFilterGender) : gender })),
  setVoiceFilterAccent: (accent) => set((state) => ({ voiceFilterAccent: typeof accent === 'function' ? accent(state.voiceFilterAccent) : accent })),
  setSpeakerVcReferenceMap: (map) => set((state) => ({ speakerVcReferenceMap: typeof map === 'function' ? map(state.speakerVcReferenceMap) : map })),
  setIsVoiceCloneModalOpen: (isOpen) => set((state) => ({ isVoiceCloneModalOpen: typeof isOpen === 'function' ? isOpen(state.isVoiceCloneModalOpen) : isOpen })),
  setVoiceCloneTarget: (target) => set((state) => ({ voiceCloneTarget: typeof target === 'function' ? target(state.voiceCloneTarget) : target })),
  setCharacterModalOpen: (isOpen) => set((state) => ({ characterModalOpen: typeof isOpen === 'function' ? isOpen(state.characterModalOpen) : isOpen })),
  setEditingChar: (char) => set((state) => ({ editingChar: typeof char === 'function' ? char(state.editingChar) : char })),
  setCharForm: (form) => set((state) => ({ charForm: typeof form === 'function' ? form(state.charForm) : form })),
  isAutoAssigningCast: false,
  setIsAutoAssigningCast: (assigning) => set((state) => ({ isAutoAssigningCast: typeof assigning === 'function' ? assigning(state.isAutoAssigningCast) : assigning })),
}));
