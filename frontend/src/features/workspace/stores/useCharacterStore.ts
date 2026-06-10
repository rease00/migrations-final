// Re-export from the canonical location for backward compatibility.
// All new code should import from '@/features/characters/stores/useCharacterStore'.
export {
  useCharacterStore,
  useCharacterUIStore,
} from "@/features/characters/stores/useCharacterStore";
export type {
  CharactersState,
  CharacterUIState,
} from "@/features/characters/stores/useCharacterStore";
