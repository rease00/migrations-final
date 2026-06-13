import { useCallback } from "react";
import { useUser } from "@/contexts/UserContext";
import { useCharacterUIStore } from "@/features/characters/stores/useCharacterStore";
import { useStudioStore } from "@/features/studio/stores/useStudioStore";
import { useRuntimeStore } from "@/features/studio/stores/useRuntimeStore";
import type { CharacterProfile } from "@/types";
import { useNotifications } from "@/shared/notifications/NotificationProvider";
import { useConfirmDialog } from "@/ui/useConfirmDialog";
import { DEFAULT_GEM_VOICE_ID } from "../studioTypes";

export const useCharacterLibrary = () => {
  const {
    characterLibrary,
    updateCharacter,
    deleteCharacter,
    getVoiceForCharacter,
    syncCast,
  } = useUser();

  const {
    setEditingChar,
    setCharForm,
    setCharacterModalOpen,
    editingChar,
    charForm,
  } = useCharacterUIStore();

  const { settings, setText, setActiveTab } = useStudioStore();
  const { runtimeVoiceCatalogs } = useRuntimeStore();
  const { showToast } = useNotifications();
  const { confirm, ConfirmDialog } = useConfirmDialog();

  // Helper from MainApp (to be passed or re-implemented)
  // For now, I'll assume we might need to pass some helpers or import them if they are in utils.
  // Many of these helpers are actually in MainApp.tsx still.

  const openCharacterModal = useCallback(
    (
      char?: CharacterProfile,
      presetVoiceId?: string,
      getValidVoiceIdForEngine?: any,
      getEngineVoiceCatalog?: any,
    ) => {
      if (char) {
        setEditingChar(char);
        setCharForm(char);
      } else {
        setEditingChar(null);
        // Auto-color assignment
        const colors = [
          "#ef4444",
          "#f97316",
          "#f59e0b",
          "#84cc16",
          "#10b981",
          "#38e8d0",
          "#3b82f6",
          "#8b5cf6",
          "#d946ef",
          "#f43f5e",
        ];
        const randomColor =
          colors[Math.floor(Math.random() * colors.length)] || "#6366f1";

        // This needs getEngineVoiceCatalog which is currently in MainApp.
        // We'll need to move that too or pass it.
        const defaultCatalog = getEngineVoiceCatalog
          ? getEngineVoiceCatalog(settings.engine)
          : [];

        setCharForm({
          id: Date.now().toString(),
          name: "",
          voiceId: getValidVoiceIdForEngine
            ? getValidVoiceIdForEngine(
                settings.engine,
                presetVoiceId || defaultCatalog[0]?.id || DEFAULT_GEM_VOICE_ID,
              )
            : presetVoiceId || DEFAULT_GEM_VOICE_ID,
          gender: "Unknown",
          age: "Adult",
          avatarColor: randomColor,
        } as CharacterProfile);
      }
      setCharacterModalOpen(true);
    },
    [setEditingChar, setCharForm, settings.engine, setCharacterModalOpen],
  );

  const handleSaveCharacter = useCallback(
    (character: CharacterProfile, isEditing: boolean) => {
      if (!character.name.trim()) {
        showToast("Character Name required", "error");
        return;
      }
      updateCharacter(character);
      showToast(isEditing ? "Character Updated" : "Character Added", "success");
    },
    [updateCharacter, showToast],
  );

  const handleDeleteCharacter = useCallback(
    async (id: string) => {
      const ok = await confirm({
        title: "Delete this character?",
        variant: "danger",
      });
      if (!ok) return;
      deleteCharacter(id);
      showToast("Character Deleted", "info");
    },
    [deleteCharacter, showToast, confirm],
  );

  const handleCreateCharacterDraft = useCallback(
    (
      presetVoiceId?: string,
      getValidVoiceIdForEngine?: any,
      getEngineVoiceCatalog?: any,
    ): CharacterProfile => {
      const colors = [
        "#ef4444",
        "#f97316",
        "#f59e0b",
        "#84cc16",
        "#10b981",
        "#38e8d0",
        "#3b82f6",
        "#8b5cf6",
        "#d946ef",
        "#f43f5e",
      ];
      const randomColor =
        colors[Math.floor(Math.random() * colors.length)] || "#6366f1";
      const defaultCatalog = getEngineVoiceCatalog
        ? getEngineVoiceCatalog(settings.engine)
        : [];
      return {
        id: Date.now().toString(),
        name: "",
        voiceId: getValidVoiceIdForEngine
          ? getValidVoiceIdForEngine(
              settings.engine,
              presetVoiceId || defaultCatalog[0]?.id || DEFAULT_GEM_VOICE_ID,
            )
          : presetVoiceId || DEFAULT_GEM_VOICE_ID,
        gender: "Unknown",
        age: "Adult",
        avatarColor: randomColor,
        description: "",
      };
    },
    [settings.engine],
  );

  return {
    characterLibrary,
    updateCharacter,
    deleteCharacter,
    getVoiceForCharacter,
    syncCast,
    openCharacterModal,
    handleSaveCharacter,
    handleDeleteCharacter,
    handleCreateCharacterDraft,
    editingChar,
    charForm,
    ConfirmDialog,
  };
};
