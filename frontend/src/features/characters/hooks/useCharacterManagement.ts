import { useCallback } from 'react';
import { useUser } from '@/contexts/UserContext';
import { CharacterProfile } from '@/types';

export function useCharacterManagement(showToast: (msg: string, type?: 'success' | 'error' | 'info') => void) {
  const { updateCharacter, deleteCharacter } = useUser();

  const handleSaveCharacter = useCallback((character: CharacterProfile, isEditing: boolean) => {
    if (!character.name.trim()) {
      showToast("Character Name required", "error");
      return;
    }
    updateCharacter(character);
    showToast(isEditing ? "Character Updated" : "Character Added", "success");
  }, [updateCharacter, showToast]);

  const handleDeleteCharacter = useCallback((id: string) => {
    if (window.confirm("Delete this character?")) {
      deleteCharacter(id);
      showToast("Character Deleted", "info");
    }
  }, [deleteCharacter, showToast]);

  return {
    handleSaveCharacter,
    handleDeleteCharacter,
  };
}
