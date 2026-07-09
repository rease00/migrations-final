import { create } from "zustand";
import { devtools, persist } from "zustand/middleware";
import type { CharacterProfile } from "@/types";
import type {
  VoiceCloneTarget,
  SpeakerVcReference,
} from "@/app/workspace/studioTypes";
import { VOICES } from "@/constants";
import { guessGenderFromName } from "@services/speakerScriptService";
import { authFetch } from "@services/authHttpClient";
import { STORAGE_KEYS } from "../../../shared/storage/keys";
import {
  readStorageJson,
  writeStorageJson,
  removeStorageKey,
} from "../../../shared/storage/localStore";

const DEFAULT_CHARACTERS: CharacterProfile[] = [
  {
    id: "def_narrator",
    name: "Narrator",
    voiceId: "v1",
    gender: "Male",
    age: "Adult",
    avatarColor: "#3b82f6",
    description: "Standard storytelling voice, neutral tone.",
  },
  {
    id: "def_host",
    name: "Host",
    voiceId: "v2",
    gender: "Female",
    age: "Young Adult",
    avatarColor: "#ec4899",
    description: "Energetic podcast host.",
  },
];

const readStoredCharacterLibrary = (): CharacterProfile[] => {
  const stored = readStorageJson<CharacterProfile[]>(
    STORAGE_KEYS.characterLibrary,
  );
  if (!Array.isArray(stored) || stored.length === 0) return DEFAULT_CHARACTERS;
  const normalized = stored
    .filter((item): item is CharacterProfile =>
      Boolean(item && item.name && item.voiceId),
    )
    .map((item) => ({
      ...item,
      id: String(item.id || "").trim() || crypto.randomUUID(),
      name: String(item.name || "").trim(),
      voiceId: String(item.voiceId || "").trim(),
    }))
    .filter((item) => item.name && item.voiceId);
  return normalized.length > 0 ? normalized : DEFAULT_CHARACTERS;
};

const writeStoredCharacterLibrary = (characters: CharacterProfile[]): void => {
  writeStorageJson(STORAGE_KEYS.characterLibrary, characters);
};

const USER_CONTEXT_CHARACTER_SYNC_WARNING_EVENT =
  "voiceflow:user-character-sync-warning";

const emitCharacterSyncWarning = (message: string): void => {
  if (typeof window === "undefined") return;
  const safeMessage = String(message || "").trim();
  if (!safeMessage) return;
  try {
    window.dispatchEvent(
      new CustomEvent(USER_CONTEXT_CHARACTER_SYNC_WARNING_EVENT, {
        detail: { message: safeMessage },
      }),
    );
  } catch {
    // no-op
  }
};

const runD1WriteWithRetry = async (
  operation: () => Promise<void>,
): Promise<{ ok: true } | { ok: false; error: unknown }> => {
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

  setCharacterLibrary: (
    characters:
      | CharacterProfile[]
      | ((prev: CharacterProfile[]) => CharacterProfile[]),
  ) => void;
  hydrateCharacterLibrary: () => void;
  updateCharacter: (character: CharacterProfile) => void;
  deleteCharacter: (id: string) => void;
  syncCast: (cast: string[] | CharacterProfile[]) => void;
  getVoiceForCharacter: (name: string) => string | undefined;
  bootstrapCharacterSync: (uid: string) => Promise<void>;
  resetCharacterLibrary: () => void;
}

// ──────────────────────────────────────────────
// UI Slice — tab selection, voice search, modals, auto-assign
// ──────────────────────────────────────────────

export interface CharacterUIState {
  charTab: "CAST" | "GALLERY";
  voiceSearch: string;
  voiceFilterGender: "All" | "Male" | "Female";
  voiceFilterAccent: string;
  speakerVcReferenceMap: Record<string, SpeakerVcReference>;
  isVoiceCloneModalOpen: boolean;
  voiceCloneTarget: VoiceCloneTarget | null;
  characterModalOpen: boolean;
  editingChar: CharacterProfile | null;
  charForm: CharacterProfile;

  setCharTab: (
    tab:
      | "CAST"
      | "GALLERY"
      | ((prev: "CAST" | "GALLERY") => "CAST" | "GALLERY"),
  ) => void;
  setVoiceSearch: (search: string | ((prev: string) => string)) => void;
  setVoiceFilterGender: (
    gender:
      | "All"
      | "Male"
      | "Female"
      | ((prev: "All" | "Male" | "Female") => "All" | "Male" | "Female"),
  ) => void;
  setVoiceFilterAccent: (accent: string | ((prev: string) => string)) => void;
  setSpeakerVcReferenceMap: (
    map:
      | Record<string, SpeakerVcReference>
      | ((
          prev: Record<string, SpeakerVcReference>,
        ) => Record<string, SpeakerVcReference>),
  ) => void;
  setIsVoiceCloneModalOpen: (
    isOpen: boolean | ((prev: boolean) => boolean),
  ) => void;
  setVoiceCloneTarget: (
    target:
      | VoiceCloneTarget
      | null
      | ((prev: VoiceCloneTarget | null) => VoiceCloneTarget | null),
  ) => void;
  setCharacterModalOpen: (
    isOpen: boolean | ((prev: boolean) => boolean),
  ) => void;
  setEditingChar: (
    char:
      | CharacterProfile
      | null
      | ((prev: CharacterProfile | null) => CharacterProfile | null),
  ) => void;
  setCharForm: (
    form: CharacterProfile | ((prev: CharacterProfile) => CharacterProfile),
  ) => void;

  isAutoAssigningCast: boolean;
  setIsAutoAssigningCast: (
    assigning: boolean | ((prev: boolean) => boolean),
  ) => void;
}

const DEFAULT_CHAR_FORM: CharacterProfile = {
  id: "",
  name: "",
  voiceId: "",
  gender: "Unknown",
  age: "Adult",
  avatarColor: "#6366f1",
};

export const useCharacterUIStore = create<CharacterUIState>()(
  persist(
    (set) => ({
  charTab: "CAST",
  voiceSearch: "",
  voiceFilterGender: "All",
  voiceFilterAccent: "All",
  speakerVcReferenceMap: {},
  isVoiceCloneModalOpen: false,
  voiceCloneTarget: null,
  characterModalOpen: false,
  editingChar: null,
  charForm: DEFAULT_CHAR_FORM,

  setCharTab: (tab) =>
    set((state) => ({
      charTab: typeof tab === "function" ? tab(state.charTab) : tab,
    })),
  setVoiceSearch: (search) =>
    set((state) => ({
      voiceSearch:
        typeof search === "function" ? search(state.voiceSearch) : search,
    })),
  setVoiceFilterGender: (gender) =>
    set((state) => ({
      voiceFilterGender:
        typeof gender === "function" ? gender(state.voiceFilterGender) : gender,
    })),
  setVoiceFilterAccent: (accent) =>
    set((state) => ({
      voiceFilterAccent:
        typeof accent === "function" ? accent(state.voiceFilterAccent) : accent,
    })),
  setSpeakerVcReferenceMap: (map) =>
    set((state) => ({
      speakerVcReferenceMap:
        typeof map === "function" ? map(state.speakerVcReferenceMap) : map,
    })),
  setIsVoiceCloneModalOpen: (isOpen) =>
    set((state) => ({
      isVoiceCloneModalOpen:
        typeof isOpen === "function"
          ? isOpen(state.isVoiceCloneModalOpen)
          : isOpen,
    })),
  setVoiceCloneTarget: (target) =>
    set((state) => ({
      voiceCloneTarget:
        typeof target === "function" ? target(state.voiceCloneTarget) : target,
    })),
  setCharacterModalOpen: (isOpen) =>
    set((state) => ({
      characterModalOpen:
        typeof isOpen === "function"
          ? isOpen(state.characterModalOpen)
          : isOpen,
    })),
  setEditingChar: (char) =>
    set((state) => ({
      editingChar: typeof char === "function" ? char(state.editingChar) : char,
    })),
  setCharForm: (form) =>
    set((state) => ({
      charForm: typeof form === "function" ? form(state.charForm) : form,
    })),
  isAutoAssigningCast: false,
  setIsAutoAssigningCast: (assigning) =>
    set((state) => ({
      isAutoAssigningCast:
        typeof assigning === "function"
          ? assigning(state.isAutoAssigningCast)
          : assigning,
    })),
}),
    { name: "character-ui-storage", version: 1 }
  )
);

// ──────────────────────────────────────────────
// Data Slice — cloud-synced character library CRUD
// ──────────────────────────────────────────────

export const useCharacterStore = create<CharactersState>()(
  devtools(
    (set, get) => ({
  characterLibrary: DEFAULT_CHARACTERS,
  isSyncing: false,

  setCharacterLibrary: (characters) =>
    set((state) => ({
      characterLibrary:
        typeof characters === "function"
          ? characters(state.characterLibrary)
          : characters,
    })),

  hydrateCharacterLibrary: () => {
    const stored = readStoredCharacterLibrary();
    set({ characterLibrary: stored });
  },

  updateCharacter: (character) => {
    const id = character.id || crypto.randomUUID();
    const payload: CharacterProfile = { ...character, id };
    void runD1WriteWithRetry(async () => {
      const response = await authFetch(
        "/api/v2/characters",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
        { requireAuth: true },
      );
      if (!response.ok) {
        throw new Error(`Failed to save character: ${response.status}`);
      }
    }).then((result) => {
      if (result.ok) return;
      emitCharacterSyncWarning(
        "Voice preset changed locally, but cloud sync failed. You can continue and retry later.",
      );
      // kept for prod error visibility
      console.warn(
        "[CharacterStore] updateCharacter sync failed",
        result.error,
      );
    });
  },

  deleteCharacter: (id) => {
    if (DEFAULT_CHARACTERS.some((item) => item.id === id)) return;
    void runD1WriteWithRetry(async () => {
      const response = await authFetch(
        `/api/v2/characters/${encodeURIComponent(id)}`,
        {
          method: "DELETE",
        },
        { requireAuth: true },
      );
      if (!response.ok) {
        throw new Error(`Failed to delete character: ${response.status}`);
      }
    }).then((result) => {
      if (result.ok) return;
      emitCharacterSyncWarning(
        "Character removed locally, but cloud sync failed. You can continue and retry later.",
      );
      // kept for prod error visibility
      console.warn(
        "[CharacterStore] deleteCharacter sync failed",
        result.error,
      );
    });
  },

  syncCast: (cast) => {
    if (!cast || cast.length === 0) return;
    const characterLibrary = get().characterLibrary;
    const existingByName = new Map(
      characterLibrary.map((item) => [item.name.toLowerCase(), item]),
    );
    const builtInVoiceIds = new Set(VOICES.map((voice) => voice.id));

    cast.forEach((item) => {
      const name = typeof item === "string" ? item : item.name;
      const meta = typeof item === "string" ? null : item;
      if (!name) return;
      if (existingByName.has(name.toLowerCase())) return;
      if (
        ["scene", "unknown", "sfx", "speaker", "end", "start"].includes(
          name.toLowerCase(),
        )
      )
        return;
      const explicitVoiceId = String(meta?.voiceId || "").trim();
      if (!explicitVoiceId || builtInVoiceIds.has(explicitVoiceId)) return;
      const character: CharacterProfile = {
        id: crypto.randomUUID(),
        name,
        voiceId: explicitVoiceId,
        gender: (["Male", "Female", "Unknown"].includes(meta?.gender ?? "") ? meta?.gender ?? "Unknown" : guessGenderFromName(name)) as CharacterProfile["gender"],
        age: meta?.age || "Adult",
        avatarColor: "#6366f1",
        description:
          meta?.description || "Persisted from explicit cast profile",
      };
      set((state) => ({
        characterLibrary: [...state.characterLibrary, character],
      }));
    });
  },

  getVoiceForCharacter: (name) => {
    return get().characterLibrary.find(
      (char) => char.name.toLowerCase() === name.toLowerCase(),
    )?.voiceId;
  },

  bootstrapCharacterSync: async (uid: string) => {
    set({ isSyncing: true });
    try {
      const response = await authFetch(
        "/api/v2/characters",
        undefined,
        { requireAuth: true },
      );
      if (!response.ok) {
        throw new Error(`Failed to fetch characters: ${response.status}`);
      }
      const payload = await response.json() as { ok: boolean; data?: { characters?: any[] } };
      const items = Array.isArray(payload?.data?.characters)
        ? payload.data.characters
        : [];
      const next = items.filter(
        (item: any) => item && item.name && item.voiceId,
      );
      if (next.length > 0) {
        set({ characterLibrary: next, isSyncing: false });
        return;
      }
      const localCharacters = readStorageJson<CharacterProfile[]>(
        STORAGE_KEYS.characterLibrary,
      );
      if (Array.isArray(localCharacters) && localCharacters.length > 0) {
        for (const character of localCharacters) {
          await authFetch(
            "/api/v2/characters",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                ...character,
                id: character.id || crypto.randomUUID(),
              }),
            },
            { requireAuth: true },
          );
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
    }),
    { name: 'CharacterStore' },
  ),
);
