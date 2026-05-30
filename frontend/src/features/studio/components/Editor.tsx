import React, { Suspense, lazy } from 'react';
import { SectionCard } from '@/components/SectionCard';
import { EMOTIONS, LANGUAGES } from '@/constants';
import type { StudioEditorMode } from '@/types';
import type { StudioDirectorPreviewState } from '../../../app/workspace/studioTypes';
import { describeStudioDirectorModeState } from '../../../app/workspace/studioUtils';
import { StudioTranslateBar } from '@/components/StudioTranslateBar';

const BlockScriptEditor = lazy(async () => {
  const module = await import('@/components/studio/BlockScriptEditor');
  return { default: module.BlockScriptEditor };
});

const DirectorPreview = lazy(async () => {
  const module = await import('@/components/studio/DirectorPreview');
  return { default: module.DirectorPreview };
});

interface EditorProps {
  text: string;
  setText: (text: string | ((prev: string) => string)) => void;
  studioEditorMode: StudioEditorMode;
  setStudioEditorMode: (mode: StudioEditorMode | ((prev: StudioEditorMode) => StudioEditorMode)) => void;
  studioDirectorPreview: StudioDirectorPreviewState | null;
  studioDirectorModeState: any;
  isDarkUi: boolean;
  isPhone: boolean;
  isStudioEditorFullscreen: boolean;
  setIsStudioEditorFullscreen: (fullscreen: boolean | ((prev: boolean) => boolean)) => void;
  castSpeakers: string[];
  normalizeStudioSpeakerHeaders: (text: string) => string;
  maxCharsPerGeneration: number;
  setIsChatOpen: (isOpen: boolean | ((prev: boolean) => boolean)) => void;
  handleDirectorAI: (text: string) => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  studioTextHardCapNoticeAtRef: React.MutableRefObject<number>;
  studioEditorHeightClass: string;
  isStudioQueueModeEnabled: boolean;
  isGenerating: boolean;
  studioQueueState: any;
  studioQueueDraftPartCount: number;
  setStudioQueueModeEnabled: (enabled: boolean) => void;
  handleApplyStudioDirectorPreview: () => void;
  handleDiscardStudioDirectorPreview: () => void;
}

export const Editor: React.FC<EditorProps> = ({
  text,
  setText,
  studioEditorMode,
  setStudioEditorMode,
  studioDirectorPreview,
  studioDirectorModeState,
  isDarkUi,
  isPhone,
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
}) => {
  const handleOverflow = ({ maxChars }: { maxChars: number }) => {
    const now = Date.now();
    if (now - studioTextHardCapNoticeAtRef.current < 1800) return;
    studioTextHardCapNoticeAtRef.current = now;
    showToast(`Input is capped at ${maxChars.toLocaleString()} characters.`, 'info');
  };

  return (
    <SectionCard
      className={`vf-editor-shell rounded-3xl overflow-hidden flex flex-col ${studioEditorHeightClass} relative ${
        isStudioEditorFullscreen
          ? 'vf-editor-shell--fullscreen z-[58]'
          : 'group transition-[background-color,border-color,color,box-shadow,transform,opacity,filter] hover:shadow-md'
      }`}
    >
      <div className="flex-1 min-h-0">
        {studioDirectorPreview ? (
          <Suspense fallback={<div className={`flex h-full items-center justify-center text-sm ${isDarkUi ? 'text-slate-400' : 'text-gray-500'}`}>Loading director preview...</div>}>
            <DirectorPreview
              sourceText={studioDirectorPreview.sourceText}
              previewText={studioDirectorPreview.previewText}
              modeLabel={studioDirectorPreview.modeLabel}
              speakerCount={studioDirectorPreview.castNames.length}
              patchedLineCount={studioDirectorPreview.patchedLineCount}
              onApply={handleApplyStudioDirectorPreview}
              onDiscard={handleDiscardStudioDirectorPreview}
              {...(studioDirectorPreview.mood ? { mood: studioDirectorPreview.mood } : {})}
            />
          </Suspense>
        ) : (
          <Suspense fallback={<div className={`flex h-full items-center justify-center text-sm ${isDarkUi ? 'text-slate-400' : 'text-gray-500'}`}>Loading editor...</div>}>
            <BlockScriptEditor
              value={text}
              mode={studioEditorMode}
              emotions={EMOTIONS}
              speakerSuggestions={castSpeakers}
              onChange={setText}
              onRawBlurNormalize={normalizeStudioSpeakerHeaders}
              maxChars={maxCharsPerGeneration}
              assistantActionLabel={isPhone ? 'Assist' : 'Assistant'}
              assistantActionTitle="Open creative assistant"
              onAssistantAction={() => setIsChatOpen(true)}
              directorActionLabel="AI Director"
              directorActionTitle={`Analyze the current text and apply an AI Director pass. Current mode: ${describeStudioDirectorModeState(studioDirectorModeState)}.`}
              onDirectorAction={() => handleDirectorAI(text)}
              directorActionBusy={false}
              onOverflow={handleOverflow}
              onModeChange={setStudioEditorMode}
              placeholder="Write your script here... Use [Speaker Name]: tags or let AI Director add them."
              className="h-full"
              isFullscreen={isStudioEditorFullscreen}
              onToggleFullscreen={() => setIsStudioEditorFullscreen((current) => !current)}
            />
          </Suspense>
        )}
      </div>
    </SectionCard>
  );
};
