import { create } from 'zustand';
import type { CharacterProfile } from '@/types';
import { VOICES } from '@/constants';
import { guessGenderFromName } from '@services/speakerScriptService';
import { authFetch } from '@services/authHttpClient';
import { STORAGE_KEYS } from '../../../shared/storage/keys';
import { readStorageJson, writeStorageJson, removeStorageKey } from '../../../shared/storage/localStore';

const DEFAULT_CHARACTERS: CharacterProfile[] = [
  {
    id: 'def_narrator',
    name: 'Narrator',
    voiceId: 'v1',
    gender: 'Male',
    age: 'Adult',
    avatarColor: '#3b82f6',
    description: 'Standard storytelling voice, neutral tone.',
  },
  {
    id: 'def_host',
    name: 'Host',
    voiceId: 'v2',
    gender: 'Female',
    age: 'Young Adult',
    avatarColor: '#ec4899',
    description: 'Energetic podcast host.',
  },
];

const readStoredCharacterLibrary = (): CharacterProfile[] => {
  const stored = readStorageJson<CharacterProfile[]>(STORAGE_KEYS.characterLibrary);
  if (!Array.isArray(stored) || stored.length === 0) return DEFAULT_CHARACTERS;
  const normalized = stored
    .filter((item): item is CharacterProfile => Boolean(item && item.name && item.voiceId))
    .map((item) => ({
      ...item,
      id: String(item.id || '').trim() || crypto.randomUUID(),
      name: String(item.name || '').trim(),
      voiceId: String(item.voiceId || '').trim(),
    }))
    .filter((item) => item.name && item.voiceId);
  return normalized.length > 0 ? normalized : DEFAULT_CHARACTERS;
};

const writeStoredCharacterLibrary = (characters: CharacterProfile[]): void => {
  writeStorageJson(STORAGE_KEYS.characterLibrary, characters);
};

const USER_CONTEXT_CHARACTER_SYNC_WARNING_EVENT = 'voiceflow:user-character-sync-warning';

const emitCharacterSyncWarning = (message: string): void => {
  if (typeof window === 'undefined') return;
  const safeMessage = String(message || '').trim();
  if (!safeMessage) return;
  try {
    window.dispatchEvent(new CustomEvent(USER_CONTEXT_CHARACTER_SYNC_WARNING_EVENT, { detail: { message: safeMessage } }));
  } catch {
    // no-op
  }
};

const runD1WriteWithRetry = async (operation: () => Promise<void>): Promise<{ ok: true } | { ok: false; error: unknown }> => {
  try {
    await operation();
    return { ok: true };
  } catch (error) {
    try {
      await operation();
      return { ok: true };
    } catch (retryError) {
      return { ok: false, error: retryError };
    }
  }
};

export interface CharactersState {
  characterLibrary: CharacterProfile[];
  isSyncing: boolean;

  setCharacterLibrary: (characters: CharacterProfile[] | ((prev: CharacterProfile[]) => CharacterProfile[])) => void;
  hydrateCharacterLibrary: () => void;
  updateCharacter: (character: CharacterProfile) => void;
  deleteCharacter: (id: string) => void;
  syncCast: (cast: string[] | CharacterProfile[]) => void;
  getVoiceForCharacter: (name: string) => string | undefined;
  bootstrapCharacterSync: (uid: string) => Promise<void>;
  resetCharacterLibrary: () => void;
}

export const useCharacterStore = create<CharactersState>((set, get) => ({
  characterLibrary: DEFAULT_CHARACTERS,
  isSyncing: false,

  setCharacterLibrary: (characters) => set((state) => ({
    characterLibrary: typeof characters === 'function' ? characters(state.characterLibrary) : characters,
  })),

  hydrateCharacterLibrary: () => {
    const stored = readStoredCharacterLibrary();
    set({ characterLibrary: stored });
  },

  updateCharacter: (character) => {
    const id = character.id || crypto.randomUUID();
    const payload: CharacterProfile = { ...character, id };
    void runD1WriteWithRetry(async () => {
      const response = await authFetch('/api/v1/account/characters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }, { requireAuth: true });
      if (!response.ok) {
        throw new Error(`Failed to save character: ${response.status}`);
      }
    }).then((result) => {
      if (result.ok) return;
      emitCharacterSyncWarning(
        'Voice preset changed locally, but cloud sync failed. You can continue and retry later.'
      );
      // kept for prod error visibility
      console.warn('[CharacterStore] updateCharacter sync failed', result.error);
    });
  },

  deleteCharacter: (id) => {
    if (DEFAULT_CHARACTERS.some((item) => item.id === id)) return;
    void runD1WriteWithRetry(async () => {
      const response = await authFetch(`/api/v1/account/characters/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }, { requireAuth: true });
      if (!response.ok) {
        throw new Error(`Failed to delete character: ${response.status}`);
      }
    }).then((result) => {
      if (result.ok) return;
      emitCharacterSyncWarning(
        'Character removed locally, but cloud sync failed. You can continue and retry later.'
      );
      // kept for prod error visibility
      console.warn('[CharacterStore] deleteCharacter sync failed', result.error);
    });
  },

  syncCast: (cast) => {
    if (!cast || cast.length === 0) return;
    const characterLibrary = get().characterLibrary;
    const existingByName = new Map(characterLibrary.map((item) => [item.name.toLowerCase(), item]));
    const builtInVoiceIds = new Set(VOICES.map((voice) => voice.id));

    cast.forEach((item) => {
      const name = typeof item === 'string' ? item : item.name;
      const meta = typeof item === 'string' ? null : item;
      if (!name) return;
      if (existingByName.has(name.toLowerCase())) return;
      if (['scene', 'unknown', 'sfx', 'speaker', 'end', 'start'].includes(name.toLowerCase())) return;
      const explicitVoiceId = String(meta?.voiceId || '').trim();
      if (!explicitVoiceId || builtInVoiceIds.has(explicitVoiceId)) return;
      const character: CharacterProfile = {
        id: crypto.randomUUID(),
        name,
        voiceId: explicitVoiceId,
        gender: (meta?.gender as any) || guessGenderFromName(name),
        age: (meta?.age as any) || 'Adult',
        avatarColor: '#6366f1',
        description: meta?.description || 'Persisted from explicit cast profile',
      };
      set((state) => ({
        characterLibrary: [...state.characterLibrary, character],
      }));
    });
  },

  getVoiceForCharacter: (name) => {
    return get().characterLibrary.find((char) => char.name.toLowerCase() === name.toLowerCase())?.voiceId;
  },

  bootstrapCharacterSync: async (uid: string) => {
    set({ isSyncing: true });
    try {
      const response = await authFetch('/api/v1/account/characters', undefined, { requireAuth: true });
      if (!response.ok) {
        throw new Error(`Failed to fetch characters: ${response.status}`);
      }
      const payload = await response.json();
      const items = Array.isArray(payload?.characters) ? payload.characters : [];
      const next = items.filter((item: any) => item && item.name && item.voiceId);
      if (next.length > 0) {
        set({ characterLibrary: next, isSyncing: false });
        return;
      }
      const localCharacters = readStorageJson<CharacterProfile[]>(STORAGE_KEYS.characterLibrary);
      if (Array.isArray(localCharacters) && localCharacters.length > 0) {
        for (const character of localCharacters) {
          await authFetch('/api/v1/account/characters', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...character, id: character.id || crypto.randomUUID() }),
          }, { requireAuth: true });
        }
        removeStorageKey(STORAGE_KEYS.characterLibrary);
        set({ characterLibrary: localCharacters, isSyncing: false });
        return;
      }
      set({ characterLibrary: DEFAULT_CHARACTERS, isSyncing: false });
    } catch {
      const localCharacters = readStoredCharacterLibrary();
      set({ characterLibrary: localCharacters, isSyncing: false });
    }
  },

  resetCharacterLibrary: () => {
    set({ characterLibrary: DEFAULT_CHARACTERS });
  },
}));
