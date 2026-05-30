import React from 'react';
import { FileAudio, Music2 } from 'lucide-react';
import { Button } from '@/components/Button';
import { UnifiedAudioDropzone } from '../UnifiedAudioDropzone';
import { VoiceClonePreviewPlayer } from '../VoiceClonePreviewPlayer';
import { SectionCard } from '@/components/SectionCard';
import { formatFileSize, formatDuration, formatTrimSeconds } from '../voiceCloneUtils';

interface StemExtractionSectionProps {
  sourceMixAudio: File | null;
  isVoiceCloneActionBusy: boolean;
  handleSourceMixChange: (files: File[]) => void;
  sourceMixDurationSec: number;
  sourceMixPreviewUrl: string;
  sourceTrimStartInput: string;
  setSourceTrimStartInput: (val: string) => void;
  sourceTrimEndInput: string;
  setSourceTrimEndInput: (val: string) => void;
  setSourceTrimErrorMessage: (val: string) => void;
  setTrimmedSourceMix: (val: any) => void;
  canApplySourceTrim: boolean;
  isTrimmingSource: boolean;
  handleApplySourceTrim: () => void;
  sourceTrimValidationMessage: string;
  sourceTrimErrorMessage: string;
  trimmedSourceMix: {
    previewUrl: string;
    startSec: number;
    endSec: number;
  } | null;
  handleExtractStems: (e: React.FormEvent) => void;
  isExtractingStems: boolean;
  canExtractStems: boolean;
  stemErrorMessage: string;
  voiceUtilityTabs: any;
}

export const StemExtractionSection: React.FC<StemExtractionSectionProps> = ({
  sourceMixAudio,
  isVoiceCloneActionBusy,
  handleSourceMixChange,
  sourceMixDurationSec,
  sourceMixPreviewUrl,
  sourceTrimStartInput,
  setSourceTrimStartInput,
  sourceTrimEndInput,
  setSourceTrimEndInput,
  setSourceTrimErrorMessage,
  setTrimmedSourceMix,
  canApplySourceTrim,
  isTrimmingSource,
  handleApplySourceTrim,
  sourceTrimValidationMessage,
  sourceTrimErrorMessage,
  trimmedSourceMix,
  handleExtractStems,
  isExtractingStems,
  canExtractStems,
  stemErrorMessage,
  voiceUtilityTabs,
}) => {
  return (
    <div className="mt-2.5 space-y-2.5 sm:mt-3 sm:space-y-3" {...voiceUtilityTabs.getPanelProps('separate')}>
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
              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[12px] text-slate-900 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 focus-visible:ring-offset-2 transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 sm:rounded-xl sm:px-3 sm:py-2 sm:text-sm"
              disabled={!sourceMixAudio || isVoiceCloneActionBusy}
              inputMode="decimal"
              min="0"
              step="0.01"
              type="number"
              value={sourceTrimStartInput}
              onChange={(event) => {
                setSourceTrimStartInput(event.target.value);
                setSourceTrimErrorMessage('');
                setTrimmedSourceMix(null);
              }}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10px] font-medium text-slate-600 sm:text-[11px]">Source trim end (seconds)</span>
            <input
              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[12px] text-slate-900 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 focus-visible:ring-offset-2 transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 sm:rounded-xl sm:px-3 sm:py-2 sm:text-sm"
              disabled={!sourceMixAudio || isVoiceCloneActionBusy}
              inputMode="decimal"
              min="0"
              step="0.01"
              type="number"
              value={sourceTrimEndInput}
              onChange={(event) => {
                setSourceTrimEndInput(event.target.value);
                setSourceTrimErrorMessage('');
                setTrimmedSourceMix(null);
              }}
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

        {sourceTrimValidationMessage || sourceTrimErrorMessage ? (
          <div className="mt-2.5 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5 text-[10px] text-rose-800 sm:rounded-xl sm:text-sm" role="alert">
            {sourceTrimErrorMessage || sourceTrimValidationMessage}
          </div>
        ) : null}

        {trimmedSourceMix ? (
          <div className="mt-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[10px] text-emerald-800 sm:rounded-xl sm:text-xs">
            Source trim applied locally: {formatTrimSeconds(trimmedSourceMix.startSec)}s - {formatTrimSeconds(trimmedSourceMix.endSec)}s. Extraction sends the compressed source mix plus this trim range.
          </div>
        ) : !sourceMixAudio ? (
          <p className="mt-2.5 text-[10px] text-slate-500 sm:text-xs">
            Upload a source mix to enable source trimming.
          </p>
        ) : (
          <p className="mt-2.5 text-[10px] text-slate-500 sm:text-xs">
            Leave start at 0 and end at full duration to process the full source mix.
          </p>
        )}

        {trimmedSourceMix ? (
          <div className="mt-2.5">
            <VoiceClonePreviewPlayer
              label="Trimmed source"
              name={sourceMixAudio?.name || 'Source mix'}
              meta={`Trimmed ${formatTrimSeconds(trimmedSourceMix.startSec)}s - ${formatTrimSeconds(trimmedSourceMix.endSec)}s`}
              previewUrl={trimmedSourceMix.previewUrl}
              fallback="Trimmed source preview is not available."
              tone="source"
            />
          </div>
        ) : null}
      </div>

      <form className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between" onSubmit={handleExtractStems}>
        <div className="text-[10px] leading-4 text-slate-500 sm:text-[11px] sm:leading-5">
          Demucs runs on the backend to generate downloadable vocals and background WAV stems.
        </div>
        <Button
          className="sm:min-w-40"
          disabled={!canExtractStems}
          isLoading={isExtractingStems}
          icon={!isExtractingStems ? <Music2 size={14} /> : undefined}
          type="submit"
          variant="primary"
        >
          Extract Voice + BG Music
        </Button>
      </form>

      {stemErrorMessage ? (
        <div
          className={`rounded-lg px-2 py-1.5 text-[10px] sm:rounded-2xl sm:px-4 sm:py-3 sm:text-sm ${
            /cancelled|canceled/i.test(stemErrorMessage)
              ? 'border border-slate-200 bg-slate-50 text-slate-700'
              : 'border border-rose-200 bg-rose-50 text-rose-800'
          }`}
          role={/cancelled|canceled/i.test(stemErrorMessage) ? 'status' : 'alert'}
        >
          {stemErrorMessage}
        </div>
      ) : null}
    </div>
  );
};
