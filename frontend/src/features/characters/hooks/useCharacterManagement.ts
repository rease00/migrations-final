import { useCallback } from 'react';
import { useUser } from '@/contexts/UserContext';
import type { CharacterProfile } from '@/types';
import { useConfirmDialog } from '@/ui/useConfirmDialog';

export function useCharacterManagement(showToast: (msg: string, type?: 'success' | 'error' | 'info') => void) {
  const { updateCharacter, deleteCharacter } = useUser();
  const { confirm, ConfirmDialog } = useConfirmDialog();

  const handleSaveCharacter = useCallback((character: CharacterProfile, isEditing: boolean) => {
    if (!character.name.trim()) {
      showToast("Character Name required", "error");
      return;
    }
    updateCharacter(character);
    showToast(isEditing ? "Character Updated" : "Character Added", "success");
  }, [updateCharacter, showToast]);

  const handleDeleteCharacter = useCallback(async (id: string) => {
    const ok = await confirm({ title: "Delete this character?", variant: "danger" });
    if (!ok) return;
    deleteCharacter(id);
    showToast("Character Deleted", "info");
  }, [deleteCharacter, showToast, confirm]);

  return {
    handleDeleteCharacter,
    ConfirmDialog,
    handleSaveCharacter,
  };
}
