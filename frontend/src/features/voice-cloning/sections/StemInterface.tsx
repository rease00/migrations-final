import React from 'react';
import { Music2, FileAudio } from 'lucide-react';
import { Button } from '@/components/Button';
import { SectionCard } from '@/components/SectionCard';
import { UnifiedAudioDropzone } from '../UnifiedAudioDropzone';
import { VoiceCloneTaskProgressCard } from '../VoiceCloneTaskProgressCard';
import { VoiceClonePreviewPlayer } from '../VoiceClonePreviewPlayer';
import { formatFileSize, formatDuration } from '../voiceCloneUtils';

interface StemInterfaceProps {
  backendBaseUrl?: string;
  sourceMixAudio: File | null;
  handleSourceMixChange: (files: File[]) => void;
  sourceMixPreviewUrl: string;
  isVoiceCloneActionBusy: boolean;
  getVoiceCloneAccessBlockMessage: () => string;
  refreshEntitlements: () => Promise<void>;
  voiceUtilityTabs: any;
  
  // Hook results passed as props
  isExtractingStems: boolean;
  stemErrorMessage: string;
  stemResult: any;
  trimmedStemResult: any;
  stemTrimStartInput: string;
  stemTrimEndInput: string;
  isTrimmingStems: boolean;
  stemTrimErrorMessage: string;
  sourceMixDurationSec: number;
  sourceTrimStartInput: string;
  sourceTrimEndInput: string;
  sourceTrimErrorMessage: string;
  isTrimmingSource: boolean;
  trimmedSourceMix: any;
  voiceCloneTask: any;
  setStemTrimStartInput: (val: string) => void;
  setStemTrimEndInput: (val: string) => void;
  setSourceTrimStartInput: (val: string) => void;
  setSourceTrimEndInput: (val: string) => void;
  handleApplySourceTrim: () => Promise<void>;
  handleExtractStems: (event: React.FormEvent<HTMLFormElement>) => Promise<void>;
  handleApplyStemTrim: () => Promise<void>;
  cancelStemExtraction: () => void;
}

export const StemInterface: React.FC<StemInterfaceProps> = (props) => {
  const {
    sourceMixAudio,
    handleSourceMixChange,
    sourceMixPreviewUrl,
    isVoiceCloneActionBusy,
    voiceUtilityTabs,
    isExtractingStems,
    stemErrorMessage,
    stemResult,
    trimmedStemResult,
    stemTrimStartInput,
    stemTrimEndInput,
    isTrimmingStems,
    stemTrimErrorMessage,
    sourceMixDurationSec,
    sourceTrimStartInput,
    sourceTrimEndInput,
    sourceTrimErrorMessage,
    isTrimmingSource,
    voiceCloneTask,
    setStemTrimStartInput,
    setStemTrimEndInput,
    setSourceTrimStartInput,
    setSourceTrimEndInput,
    handleApplySourceTrim,
    handleExtractStems,
    handleApplyStemTrim,
    cancelStemExtraction,
  } = props;

  const canApplySourceTrim = Boolean(
    sourceMixAudio &&
    sourceMixDurationSec > 0 &&
    !isTrimmingSource &&
    !isVoiceCloneActionBusy
  );

  const canExtractStems = Boolean(sourceMixAudio && !isVoiceCloneActionBusy);

  const activeStemResult = trimmedStemResult || stemResult;
  const canApplyStemTrim = Boolean(
    stemResult && !isTrimmingStems && !isVoiceCloneActionBusy
  );

  return (
    <div {...voiceUtilityTabs.getPanelProps('separate')} className="space-y-4 sm:space-y-5">
      <SectionCard className="p-4 sm:p-5 lg:p-6 space-y-4 sm:space-y-5">
        <UnifiedAudioDropzone
          accept="audio/*"
          file={sourceMixAudio}
          previewUrl={sourceMixPreviewUrl}
          label="Drop source mix audio"
          hint="Upload a single mixed track to split vocals and background."
          className="px-2 py-2 sm:px-3 sm:py-3"
          disabled={isVoiceCloneActionBusy}
          onFilesSelected={handleSourceMixChange}
          tone="source"
        />

        <div className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 sm:rounded-2xl sm:px-4 sm:py-3">
          <div className="flex items-center gap-2 text-[12px] font-semibold text-slate-800 sm:text-sm">
            <FileAudio size={15} className="text-indigo-600" />
            <span>Source mix</span>
          </div>
          <VoiceClonePreviewPlayer
            label="Source mix"
            name={sourceMixAudio?.name || 'No file selected'}
            meta={sourceMixAudio ? `${formatFileSize(sourceMixAudio)} • ${sourceMixDurationSec > 0 ? formatDuration(sourceMixDurationSec) : '--:--'}` : 'No file selected'}
            previewUrl={sourceMixPreviewUrl}
            fallback="Upload a mixed clip to preview it here."
            tone="source"
          />
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 sm:rounded-2xl sm:px-4 sm:py-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[12px] font-semibold text-slate-800 sm:text-sm">Trim source before extraction</div>
              <p className="mt-0.5 text-[10px] text-slate-500 sm:text-xs">
                Set a source range, then Demucs will run only on that trimmed section.
              </p>
            </div>
            <div className="text-[10px] text-slate-500 sm:text-[11px]">
              Source duration: {sourceMixDurationSec > 0 ? formatDuration(sourceMixDurationSec) : '--:--'}
            </div>
          </div>

          <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-[10px] font-medium text-slate-600 sm:text-[11px]">Source trim start (seconds)</span>
              <input
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[12px] text-slate-900 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 focus-visible:ring-offset-2 transition sm:rounded-xl sm:px-3 sm:py-2 sm:text-sm"
                disabled={!sourceMixAudio || isVoiceCloneActionBusy}
                type="number"
                value={sourceTrimStartInput}
                onChange={(e) => setSourceTrimStartInput(e.target.value)}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] font-medium text-slate-600 sm:text-[11px]">Source trim end (seconds)</span>
              <input
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[12px] text-slate-900 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 focus-visible:ring-offset-2 transition sm:rounded-xl sm:px-3 sm:py-2 sm:text-sm"
                disabled={!sourceMixAudio || isVoiceCloneActionBusy}
                type="number"
                value={sourceTrimEndInput}
                onChange={(e) => setSourceTrimEndInput(e.target.value)}
              />
            </label>
            <div className="flex items-end">
              <Button
                className="w-full"
                disabled={!canApplySourceTrim}
                isLoading={isTrimmingSource}
                type="button"
                variant="secondary"
                onClick={handleApplySourceTrim}
              >
                Apply source trim
              </Button>
            </div>
          </div>
          {sourceTrimErrorMessage && <div className="mt-2 text-rose-600 text-xs">{sourceTrimErrorMessage}</div>}
        </div>

        {voiceCloneTask ? (
          <VoiceCloneTaskProgressCard
            title={voiceCloneTask.title}
            stage={voiceCloneTask.stage}
            detail={voiceCloneTask.detail}
            progress={voiceCloneTask.progress}
            tone="separate"
            onCancel={cancelStemExtraction}
          />
        ) : null}

        <form className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pt-2" onSubmit={handleExtractStems}>
          <div className="text-[10px] leading-4 text-slate-500 sm:text-[11px] sm:leading-5">
            Demucs runs on the backend to generate downloadable vocals and background stems.
          </div>
          <Button
            className="sm:min-w-40"
            disabled={!canExtractStems}
            isLoading={isExtractingStems}
            icon={!isExtractingStems ? <Music2 size={14} /> : undefined}
            type="submit"
            variant="primary"
          >
            Extract Voice + BG
          </Button>
        </form>

        {stemErrorMessage && <div className="mt-2 text-rose-600 text-xs">{stemErrorMessage}</div>}
      </SectionCard>

      {stemResult ? (
        <SectionCard className="p-4 sm:p-5 lg:p-6 space-y-4 sm:space-y-5">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-[14px] font-semibold text-slate-900 sm:text-[15px]">Extraction result</h3>
              <p className="text-[10px] text-slate-500 sm:text-[11px]">
                Processed duration: {formatDuration(stemResult.durationSec)} | VC used: {stemResult.consumedVcUnits.toFixed(2)}
              </p>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-[10px] font-medium text-slate-600 sm:text-[11px]">Trim start</span>
              <input
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[12px] text-slate-900 sm:rounded-xl sm:px-3 sm:py-2 sm:text-sm"
                type="number"
                value={stemTrimStartInput}
                onChange={(e) => setStemTrimStartInput(e.target.value)}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] font-medium text-slate-600 sm:text-[11px]">Trim end</span>
              <input
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[12px] text-slate-900 sm:rounded-xl sm:px-3 sm:py-2 sm:text-sm"
                type="number"
                value={stemTrimEndInput}
                onChange={(e) => setStemTrimEndInput(e.target.value)}
              />
            </label>
            <div className="flex items-end">
              <Button
                className="w-full"
                disabled={!canApplyStemTrim}
                isLoading={isTrimmingStems}
                type="button"
                variant="primary"
                onClick={handleApplyStemTrim}
              >
                Apply trim
              </Button>
            </div>
          </div>

          <div className="grid gap-2 sm:gap-2.5 lg:grid-cols-2">
            <VoiceClonePreviewPlayer
              label="Voice stem"
              name={activeStemResult?.vocalsFileName || stemResult.vocalsFileName}
              meta={formatDuration(stemResult.durationSec)}
              previewUrl={activeStemResult?.vocalsPreviewUrl || stemResult.vocalsPreviewUrl}
              tone="stem"
              fallback="Voice stem was not generated."
              downloadUrl={activeStemResult?.vocalsDownloadUrl || stemResult.vocalsDownloadUrl}
              downloadFileName={activeStemResult?.vocalsFileName || stemResult.vocalsFileName}
            />
            <VoiceClonePreviewPlayer
              label="Background stem"
              name={activeStemResult?.backgroundFileName || stemResult.backgroundFileName}
              meta={formatDuration(stemResult.durationSec)}
              previewUrl={activeStemResult?.backgroundPreviewUrl || stemResult.backgroundPreviewUrl}
              tone="stem"
              fallback="Background stem was not generated."
              downloadUrl={activeStemResult?.backgroundDownloadUrl || stemResult.backgroundDownloadUrl}
              downloadFileName={activeStemResult?.backgroundFileName || stemResult.backgroundFileName}
            />
          </div>
        </SectionCard>
      ) : null}
    </div>
  );
};
