import React, { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { Toolbar } from "./Toolbar";
import { Editor } from "./Editor";
import { PropertiesPanel } from "./PropertiesPanel";
import type { StudioEditorMode } from "@/types";
import type { StudioDirectorPreviewState } from "../../../app/workspace/studioTypes";

interface StudioShellProps {
  // Toolbar props
  isDarkUi: boolean;
  isPhone: boolean;
  isAiWriting: boolean;
  isStudioImporting: boolean;
  detectedLang: string | null;
  text: string;
  studioDirectorPreview: StudioDirectorPreviewState | null;
  onClear: () => void;
  onImportClick: () => void;
  onProofread: (mode: "grammar" | "flow" | "creative" | "novel") => void;

  // Editor props
  setText: (text: string | ((prev: string) => string)) => void;
  studioEditorMode: StudioEditorMode;
  setStudioEditorMode: (
    mode: StudioEditorMode | ((prev: StudioEditorMode) => StudioEditorMode),
  ) => void;
  isStudioEditorFullscreen: boolean;
  setIsStudioEditorFullscreen: (
    fullscreen: boolean | ((prev: boolean) => boolean),
  ) => void;
  castSpeakers: string[];
  normalizeStudioSpeakerHeaders: (text: string) => string;
  maxCharsPerGeneration: number;
  setIsChatOpen: (isOpen: boolean | ((prev: boolean) => boolean)) => void;
  handleDirectorAI: (text: string) => Promise<void>;
  showToast: (msg: string, type?: "success" | "error" | "info") => void;
  studioTextHardCapNoticeAtRef: React.MutableRefObject<number>;
  studioEditorHeightClass: string;
  isStudioQueueModeEnabled: boolean;
  isGenerating: boolean;
  studioQueueState: any;
  studioQueueDraftPartCount: number;
  setStudioQueueModeEnabled: (enabled: boolean) => void;
  handleApplyStudioDirectorPreview: () => void;
  handleDiscardStudioDirectorPreview: () => void;

  // PropertiesPanel props (passthrough)
  propertiesPanelProps: Omit<
    React.ComponentProps<typeof PropertiesPanel>,
    never
  >;
}

export const StudioShell: React.FC<StudioShellProps> = ({
  isDarkUi,
  isPhone,
  isAiWriting,
  isStudioImporting,
  detectedLang,
  text,
  studioDirectorPreview,
  onClear,
  onImportClick,
  onProofread,
  setText,
  studioEditorMode,
  setStudioEditorMode,
  isStudioEditorFullscreen,
  setIsStudioEditorFullscreen,
  castSpeakers,
  normalizeStudioSpeakerHeaders,
  maxCharsPerGeneration,
  setIsChatOpen,
  handleDirectorAI,
  showToast,
  studioTextHardCapNoticeAtRef,
  studioEditorHeightClass,
  isStudioQueueModeEnabled,
  isGenerating,
  studioQueueState,
  studioQueueDraftPartCount,
  setStudioQueueModeEnabled,
  handleApplyStudioDirectorPreview,
  handleDiscardStudioDirectorPreview,
  propertiesPanelProps,
}) => {
  return (
    <div className="vf-studio-focus-wrap xl:min-h-[calc(100dvh-12rem)] flex items-start justify-center">
      <div
        className={`vf-studio-grid w-full grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_18rem] ${isPhone ? "gap-3" : "gap-4 xl:gap-5"} animate-in fade-in duration-300`}
      >
        <div className="vf-studio-main min-w-0">
          <Toolbar
            isDarkUi={isDarkUi}
            isPhone={isPhone}
            isAiWriting={isAiWriting}
            isStudioImporting={isStudioImporting}
            detectedLang={detectedLang}
            text={text}
            studioDirectorPreview={studioDirectorPreview}
            onClear={onClear}
            onImportClick={onImportClick}
            onProofread={onProofread}
          />

          {isStudioEditorFullscreen && (
            <button
              type="button"
              className="vf-scrim vf-scrim--modal vf-editor-fullscreen-scrim fixed inset-0 z-[57]"
              aria-label="Exit fullscreen editor"
              onClick={() => setIsStudioEditorFullscreen(false)}
            />
          )}

          <Editor
            text={text}
            setText={setText}
            studioEditorMode={studioEditorMode}
            setStudioEditorMode={setStudioEditorMode}
            studioDirectorPreview={studioDirectorPreview}
            // TODO: fix type — Editor expects any for studioDirectorModeState
            studioDirectorModeState={undefined}
            isDarkUi={isDarkUi}
            isPhone={isPhone}
            isStudioEditorFullscreen={isStudioEditorFullscreen}
            setIsStudioEditorFullscreen={setIsStudioEditorFullscreen}
            castSpeakers={castSpeakers}
            normalizeStudioSpeakerHeaders={normalizeStudioSpeakerHeaders}
            maxCharsPerGeneration={maxCharsPerGeneration}
            setIsChatOpen={setIsChatOpen}
            handleDirectorAI={handleDirectorAI}
            showToast={showToast}
            studioTextHardCapNoticeAtRef={studioTextHardCapNoticeAtRef}
            studioEditorHeightClass={studioEditorHeightClass}
            isStudioQueueModeEnabled={isStudioQueueModeEnabled}
            isGenerating={isGenerating}
            studioQueueState={studioQueueState}
            studioQueueDraftPartCount={studioQueueDraftPartCount}
            setStudioQueueModeEnabled={setStudioQueueModeEnabled}
            handleApplyStudioDirectorPreview={handleApplyStudioDirectorPreview}
            handleDiscardStudioDirectorPreview={
              handleDiscardStudioDirectorPreview
            }
          />
        </div>

        <Suspense
          fallback={
            <div
              className={`flex items-center justify-center p-8 ${isDarkUi ? "text-slate-400" : "text-gray-500"}`}
            >
              <Loader2 size={20} className="animate-spin" />
            </div>
          }
        >
          <PropertiesPanel {...propertiesPanelProps} />
        </Suspense>
      </div>
    </div>
  );
};
