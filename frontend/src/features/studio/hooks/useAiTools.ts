import { useCallback } from "react";
import { GenerationSettings, StudioEditorMode } from "@/types";
import { describeStudioDirectorModeState } from "@/app/workspace/studioUtils";
import { injectDirectorTagsPreservingFormat } from "@/app/workspace/mainAppHelpers";
import {
  STUDIO_CUSTOM_MUSIC_MAX_FILE_BYTES,
  STUDIO_CUSTOM_MUSIC_TRACK_ID,
  DEFAULT_SETTINGS,
} from "@/app/workspace/studioTypes";

interface UseAiToolsProps {
  requireSignedInForAiTool: (actionLabel: string) => boolean;
  text: string;
  setText: React.Dispatch<React.SetStateAction<string>>;
  settings: GenerationSettings;
  setSettings: React.Dispatch<React.SetStateAction<GenerationSettings>>;
  activeScriptLanguageCode: string;
  isAiWriting: boolean;
  setIsAiWriting: (b: boolean) => void;
  showToast: (msg: string, type?: "success" | "error" | "info") => void;
  syncRuntimeBlockedStateFromError: (engine: any, error: any) => void;
  loadGeminiService: () => Promise<any>;
  studioDirectorModeState: any;
  setStudioDirectorPreview: (p: any) => void;
  setStudioEditorMode: (m: StudioEditorMode) => void;
  setDetectedSpeakers: (speakers: string[]) => void;
  syncCast: (cast: any) => void;
  characterLibrary: any[];
  setIsStudioImporting: (b: boolean) => void;
  toUserFriendlySystemMessage: (msg: any, fallback: string) => string;
  setCustomMusicTrackUploadManaged: (upload: any) => void;
  customMusicTrackInputRef: React.RefObject<HTMLInputElement | null>;
}

export function useAiTools({
  requireSignedInForAiTool,
  text,
  setText,
  settings,
  setSettings,
  activeScriptLanguageCode,
  isAiWriting,
  setIsAiWriting,
  showToast,
  syncRuntimeBlockedStateFromError,
  loadGeminiService,
  studioDirectorModeState,
  setStudioDirectorPreview,
  setStudioEditorMode,
  setDetectedSpeakers,
  syncCast,
  characterLibrary,
  setIsStudioImporting,
  toUserFriendlySystemMessage,
  setCustomMusicTrackUploadManaged,
  customMusicTrackInputRef,
}: UseAiToolsProps) {
  const handleProofread = async (
    mode: "grammar" | "flow" | "creative" | "novel" = "flow",
  ) => {
    if (
      !requireSignedInForAiTool(
        mode === "grammar"
          ? "Grammar"
          : mode === "novel"
            ? "Audio Novel"
            : "Flow",
      )
    )
      return;
    const currentText = text;

    if (!currentText || !currentText.trim())
      return showToast("Enter text to proofread", "info");

    setIsAiWriting(true);
    showToast(
      mode === "grammar"
        ? "Fixing Grammar..."
        : mode === "novel"
          ? "Directing Audio Novel..."
          : "Optimizing...",
      "info",
    );

    try {
      const { proofreadScript } = await loadGeminiService();
      const polished = await proofreadScript(currentText, settings, mode, {
        languageCode: activeScriptLanguageCode,
      });
      setText(polished);
      showToast("Script Enhanced", "success");
    } catch (e: any) {
      syncRuntimeBlockedStateFromError(settings.engine, e);
      showToast(e.message, "error");
    } finally {
      setIsAiWriting(false);
    }
  };

  const handleDirectorAI = async (targetText: string) => {
    if (!requireSignedInForAiTool("AI Director")) return;
    const safeInput = String(targetText || "");
    if (!safeInput.trim()) {
      showToast("Enter text first", "info");
      return;
    }
    const activeDirectorModes = describeStudioDirectorModeState(
      studioDirectorModeState,
    );
    const directorOptions =
      studioDirectorModeState.expressiveEmotion ||
      studioDirectorModeState.autoRewrite
        ? {
            style: "natural" as const,
            tone: studioDirectorModeState.expressiveEmotion
              ? ("dramatic" as const)
              : ("neutral" as const),
            expressiveEmotion: studioDirectorModeState.expressiveEmotion,
            autoRewrite: studioDirectorModeState.autoRewrite,
          }
        : undefined;
    setIsAiWriting(true);
    try {
      const { autoDirectStudioScript } = await loadGeminiService();
      const { mood, cast, directedText } = await autoDirectStudioScript(
        safeInput,
        settings,
        directorOptions,
        characterLibrary,
      );
      const tagInjection = injectDirectorTagsPreservingFormat(
        safeInput,
        directedText || safeInput,
      );
      const appliedText = String(
        tagInjection.text || directedText || safeInput,
      );
      const castNames = (cast || [])
        .map((entry: any) => String(entry.name || "").trim())
        .filter((name: string) => name.length > 0);

      setStudioDirectorPreview(null);
      setStudioEditorMode("raw");
      setText(appliedText);

      if (castNames.length > 0) {
        setDetectedSpeakers(castNames);
        // TODO: fix type — syncCast should accept the cast item type from Gemini service
        syncCast(cast as any[]);
      }

      const moodLabel = String(mood || "").trim() || "Neutral";
      const speakerNote =
        castNames.length > 0
          ? `${castNames.length} speaker${castNames.length === 1 ? "" : "s"} detected.`
          : "No new speakers detected.";
      showToast(
        `AI Director applied (${activeDirectorModes}). Mood: ${moodLabel}. ${speakerNote}`,
        "success",
      );
    } catch (e: any) {
      syncRuntimeBlockedStateFromError(settings.engine, e);
      showToast(e.message, "error");
    } finally {
      setIsAiWriting(false);
    }
  };

  const handleStudioImportFiles = useCallback(
    async (incoming: FileList | File[] | null | undefined) => {
      const files = Array.from(incoming || []).filter((file): file is File =>
        Boolean(file),
      );
      if (files.length <= 0) return;
      setIsStudioImporting(true);
      try {
        const { extractNovelTextFromFile } =
          await import("@services/novelImportService");
        const settled = await Promise.allSettled(
          files.map(async (file) => {
            const extracted = await extractNovelTextFromFile(file, "auto");
            return { file, extracted };
          }),
        );

        const importedChunks: string[] = [];
        const failures: string[] = [];
        let aiFallbackCount = 0;

        for (const item of settled) {
          if (item.status === "fulfilled") {
            const fileName =
              String(item.value.file.name || "Imported File").trim() ||
              "Imported File";
            const rawText = String(item.value.extracted.rawText || "").trim();
            if (!rawText) {
              failures.push(`${fileName}: empty text`);
              continue;
            }
            if (item.value.extracted.diagnostics?.usedAiFallback) {
              aiFallbackCount += 1;
            }
            importedChunks.push(`===== ${fileName} =====\n${rawText}`);
          } else {
            const reason = item.reason as { message?: string } | undefined;
            const message = toUserFriendlySystemMessage(
              reason?.message || "Import failed",
              "Import failed",
            );
            failures.push(message);
          }
        }

        if (importedChunks.length <= 0) {
          throw new Error(
            failures[0] ||
              "No readable text was extracted from the selected files.",
          );
        }

        const mergedImport = importedChunks.join("\n\n");
        setText((previous) => {
          const current = String(previous || "").trim();
          return current ? `${current}\n\n${mergedImport}` : mergedImport;
        });
        setStudioEditorMode("raw");

        showToast(
          `Imported ${importedChunks.length}/${files.length} file(s)${aiFallbackCount > 0 ? `, AI extracted ${aiFallbackCount}` : ""}.`,
          "success",
        );

        if (failures.length > 0) {
          showToast(
            `Skipped ${failures.length} file(s): ${failures[0]}`,
            "info",
          );
        }
      } catch (error: any) {
        showToast(
          toUserFriendlySystemMessage(
            error?.message || "Import failed.",
            "Import failed.",
          ),
          "error",
        );
      } finally {
        setIsStudioImporting(false);
      }
    },
    [
      showToast,
      toUserFriendlySystemMessage,
      setText,
      setStudioEditorMode,
      setIsStudioImporting,
    ],
  );

  const handleCustomMusicTrackInputChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const selectedFile = event.target.files?.[0] || null;
      if (!selectedFile) {
        event.target.value = "";
        return;
      }
      const mimeType = String(selectedFile.type || "")
        .trim()
        .toLowerCase();
      const fileName = String(selectedFile.name || "").trim();
      const hasKnownAudioExtension = /\.(mp3|wav|m4a|aac|ogg|flac|opus)$/i.test(
        fileName,
      );
      if (!mimeType.startsWith("audio/") && !hasKnownAudioExtension) {
        showToast(
          "Please upload a valid audio file for background music.",
          "info",
        );
        event.target.value = "";
        return;
      }
      if (selectedFile.size > STUDIO_CUSTOM_MUSIC_MAX_FILE_BYTES) {
        const maxMb = Math.round(
          STUDIO_CUSTOM_MUSIC_MAX_FILE_BYTES / (1024 * 1024),
        );
        showToast(
          `Background track is too large. Use a file up to ${maxMb}MB.`,
          "info",
        );
        event.target.value = "";
        return;
      }
      const objectUrl = URL.createObjectURL(selectedFile);
      setCustomMusicTrackUploadManaged({
        name: fileName || "Uploaded track",
        url: objectUrl,
        sizeBytes: selectedFile.size,
        mimeType: mimeType || "audio/*",
      });
      setSettings((prev) => ({
        ...prev,
        musicTrackId: STUDIO_CUSTOM_MUSIC_TRACK_ID,
      }));
      showToast(
        `Background track "${fileName || "uploaded file"}" is ready.`,
        "success",
      );
      event.target.value = "";
    },
    [setCustomMusicTrackUploadManaged, showToast, setSettings],
  );

  const clearCustomMusicTrackUpload = useCallback(() => {
    if (customMusicTrackInputRef.current) {
      customMusicTrackInputRef.current.value = "";
    }
    setCustomMusicTrackUploadManaged(null);
    setSettings((prev) =>
      prev.musicTrackId === STUDIO_CUSTOM_MUSIC_TRACK_ID
        ? { ...prev, musicTrackId: DEFAULT_SETTINGS.musicTrackId }
        : prev,
    );
    showToast("Custom background track removed.", "info");
  }, [
    setCustomMusicTrackUploadManaged,
    showToast,
    setSettings,
    customMusicTrackInputRef,
  ]);

  return {
    handleProofread,
    handleDirectorAI,
    handleStudioImportFiles,
    handleCustomMusicTrackInputChange,
    clearCustomMusicTrackUpload,
  };
}
