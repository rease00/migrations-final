import React from 'react';
import { SectionCard } from '@/components/SectionCard';
import { Button } from '@/components/Button';
import { VoiceClonePreviewPlayer } from '../VoiceClonePreviewPlayer';
import { formatDuration, formatTrimSeconds } from '../voiceCloneUtils';

interface StemResultCardProps {
  stemResult: {
    durationSec: number;
    consumedVcUnits: number;
    chargedInr: number;
    vocalsFileName: string;
    vocalsPreviewUrl: string;
    vocalsDownloadUrl: string;
    backgroundFileName: string;
    backgroundPreviewUrl: string;
    backgroundDownloadUrl: string;
  } | null;
  activeStemResult: {
    vocalsFileName: string;
    vocalsPreviewUrl: string;
    vocalsDownloadUrl: string;
    backgroundFileName: string;
    backgroundPreviewUrl: string;
    backgroundDownloadUrl: string;
    startSec: number;
    endSec: number;
  } | null;
  isWorkspaceLayout: boolean;
  activeToolTab: string;
  isVoiceCloneActionBusy: boolean;
  stemTrimStartInput: string;
  setStemTrimStartInput: (val: string) => void;
  stemTrimEndInput: string;
  setStemTrimEndInput: (val: string) => void;
  canApplyStemTrim: boolean;
  isTrimmingStems: boolean;
  handleApplyStemTrim: () => void;
  trimmedStemResult: any;
  stemTrimValidationMessage: string;
  stemTrimErrorMessage: string;
}

export const StemResultCard: React.FC<StemResultCardProps> = ({
  stemResult,
  activeStemResult,
  isWorkspaceLayout,
  activeToolTab,
  isVoiceCloneActionBusy,
  stemTrimStartInput,
  setStemTrimStartInput,
  stemTrimEndInput,
  setStemTrimEndInput,
  canApplyStemTrim,
  isTrimmingStems,
  handleApplyStemTrim,
  trimmedStemResult,
  stemTrimValidationMessage,
  stemTrimErrorMessage,
}) => {
  if (isWorkspaceLayout || activeToolTab !== 'separate' || !stemResult) return null;

  return (
    <SectionCard className="p-3.5 sm:p-4">
      <div className="flex items-start justify-between gap-2.5 sm:gap-3">
        <div>
          <h3 className="text-[14px] font-semibold text-slate-900 sm:text-[15px]">Extraction result</h3>
          <p className="mt-0.5 text-[10px] leading-4 text-slate-600 sm:text-[11px] sm:leading-5">
            Voice and background stems are ready to preview and download.
          </p>
          <p className="mt-0.5 text-[10px] text-slate-500 sm:text-[11px]">
            Processed duration: {formatDuration(stemResult.durationSec)}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-500 sm:text-[11px]">
            VC used: {Math.max(0, Number(stemResult.consumedVcUnits || 0)).toFixed(2)} units
            {Number(stemResult.chargedInr || 0) > 0
              ? ` | Cost: Rs ${Math.max(0, Number(stemResult.chargedInr || 0)).toFixed(2)}`
              : ''}
          </p>
        </div>
        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 sm:px-2.5 sm:py-1 sm:text-[11px]">
          Ready
        </span>
      </div>

      <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 sm:rounded-2xl sm:px-4 sm:py-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[12px] font-semibold text-slate-800 sm:text-sm">Trim both stems together</div>
            <p className="mt-0.5 text-[10px] text-slate-500 sm:text-xs">
              Apply one trim range to the vocals and background outputs at the same time.
            </p>
          </div>
          <div className="text-[10px] text-slate-500 sm:text-[11px]">
            Duration: {formatDuration(stemResult.durationSec)}
          </div>
        </div>

        <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
          <label className="block">
            <span className="mb-1 block text-[10px] font-medium text-slate-600 sm:text-[11px]">Trim start (seconds)</span>
            <input
              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[12px] text-slate-900 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 focus-visible:ring-offset-2 transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 sm:rounded-xl sm:px-3 sm:py-2 sm:text-sm"
              disabled={isVoiceCloneActionBusy}
              inputMode="decimal"
              min="0"
              step="0.01"
              type="number"
              value={stemTrimStartInput}
              onChange={(event) => setStemTrimStartInput(event.target.value)}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10px] font-medium text-slate-600 sm:text-[11px]">Trim end (seconds)</span>
            <input
              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[12px] text-slate-900 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 focus-visible:ring-offset-2 transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 sm:rounded-xl sm:px-3 sm:py-2 sm:text-sm"
              disabled={isVoiceCloneActionBusy}
              inputMode="decimal"
              min="0"
              step="0.01"
              type="number"
              value={stemTrimEndInput}
              onChange={(event) => setStemTrimEndInput(event.target.value)}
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

        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[10px] text-slate-500 sm:text-[11px]">
          {trimmedStemResult ? (
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 sm:px-2.5 sm:py-1">
              Trim applied: {formatTrimSeconds(trimmedStemResult.startSec)}s - {formatTrimSeconds(trimmedStemResult.endSec)}s
            </span>
          ) : (
            <span>Trim will update both preview and download links once applied.</span>
          )}
        </div>

        {stemTrimValidationMessage || stemTrimErrorMessage ? (
          <div className="mt-2.5 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5 text-[10px] text-rose-800 sm:rounded-xl sm:text-sm" role="alert">
            {stemTrimErrorMessage || stemTrimValidationMessage}
          </div>
        ) : null}
      </div>

      <div className="mt-2.5 grid gap-2 sm:gap-2.5 lg:grid-cols-2">
        <VoiceClonePreviewPlayer
          label="Voice stem"
          name={activeStemResult?.vocalsFileName || stemResult.vocalsFileName}
          meta={formatDuration(stemResult.durationSec)}
          previewUrl={activeStemResult?.vocalsPreviewUrl || stemResult.vocalsPreviewUrl}
          fallback="Vocals are ready, but no preview URL was returned."
          tone="stem"
          downloadUrl={activeStemResult?.vocalsDownloadUrl || stemResult.vocalsDownloadUrl}
          downloadFileName={activeStemResult?.vocalsFileName || stemResult.vocalsFileName}
          downloadLabel="Download vocals"
        />
        <VoiceClonePreviewPlayer
          label="Background stem"
          name={activeStemResult?.backgroundFileName || stemResult.backgroundFileName}
          meta={formatDuration(stemResult.durationSec)}
          previewUrl={activeStemResult?.backgroundPreviewUrl || stemResult.backgroundPreviewUrl}
          fallback="Background is ready, but no preview URL was returned."
          tone="stem"
          downloadUrl={activeStemResult?.backgroundDownloadUrl || stemResult.backgroundDownloadUrl}
          downloadFileName={activeStemResult?.backgroundFileName || stemResult.backgroundFileName}
          downloadLabel="Download background"
        />
      </div>
    </SectionCard>
  );
};
