import React from 'react';
import { ChevronDown, ChevronUp, RefreshCw, CheckCircle2, Sparkles } from 'lucide-react';
import { Button } from '@/ui/Button';
import { UnifiedAudioDropzone } from '../UnifiedAudioDropzone';
import { VoiceCloneTaskProgressCard } from '../VoiceCloneTaskProgressCard';
import { formatVoiceCloneStatusRetryDelayLabel } from '../voiceCloneStatusRetry';

interface VoiceTrainingSectionProps {
  referenceAudio: File | null;
  targetAudio: File | null;
  isVoiceCloneActionBusy: boolean;
  handleReferenceChange: (files: File[]) => void;
  handleTargetChange: (files: File[]) => void;
  referencePreviewUrl: string;
  targetPreviewUrl: string;
  showRuntimeDiagnosticsUi: boolean;
  showRuntimeDiagnostics: boolean;
  setRuntimeDiagnosticsExpanded: (expanded: boolean) => void;
  isLoadingOpenVoiceStatus: boolean;
  openVoiceProviderStatus: {
    readyLabel: string;
    activeProviderLabel: string;
    device: string;
  };
  refreshVoiceCloneStatus: (force?: boolean) => Promise<void>;
  isVoiceCloneRuntimeReady: boolean;
  openVoiceStatusRetryDelayMs: number;
  openVoiceStatusError: string;
  isCloneConsentPersisted: boolean;
  cloneConsentAccepted: boolean;
  setCloneConsentAccepted: (accepted: boolean) => void;
  cloneSafetyAccepted: boolean;
  setCloneSafetyAccepted: (accepted: boolean) => void;
  voiceCloneTask: any; // Type this better
  isVoiceCloneCancelling: boolean;
  cancelVoiceCloneTask: () => void;
  handleSubmit: (e: React.FormEvent) => void;
  canStartCloning: boolean;
  isCloning: boolean;
  isWorkspaceLayout: boolean;
  errorMessage: string;
  voiceUtilityTabs: any;
}

export const VoiceTrainingSection: React.FC<VoiceTrainingSectionProps> = ({
  referenceAudio,
  targetAudio,
  isVoiceCloneActionBusy,
  handleReferenceChange,
  handleTargetChange,
  referencePreviewUrl,
  targetPreviewUrl,
  showRuntimeDiagnosticsUi,
  showRuntimeDiagnostics,
  setRuntimeDiagnosticsExpanded,
  isLoadingOpenVoiceStatus,
  openVoiceProviderStatus,
  refreshVoiceCloneStatus,
  isVoiceCloneRuntimeReady,
  openVoiceStatusRetryDelayMs,
  openVoiceStatusError,
  isCloneConsentPersisted,
  cloneConsentAccepted,
  setCloneConsentAccepted,
  cloneSafetyAccepted,
  setCloneSafetyAccepted,
  voiceCloneTask,
  isVoiceCloneCancelling,
  cancelVoiceCloneTask,
  handleSubmit,
  canStartCloning,
  isCloning,
  isWorkspaceLayout,
  errorMessage,
  voiceUtilityTabs,
}) => {
  return (
    <div
      className={`mt-2.5 ${isWorkspaceLayout ? 'pb-28 sm:pb-32' : ''}`}
      {...voiceUtilityTabs.getPanelProps('clone')}
    >
      <div className="max-w-[800px] mx-auto w-full space-y-2.5 sm:space-y-3">
        <div className="grid gap-3 sm:gap-4 grid-cols-1 md:grid-cols-2 max-w-[800px] mx-auto w-full">
          <UnifiedAudioDropzone
            accept="audio/*"
            file={referenceAudio}
            previewUrl={referencePreviewUrl}
            label="Drop reference audio"
            hint="Reference voice used by Seed VC for the converted tone and accent target."
            className="px-2 py-2 sm:px-3 sm:py-3"
            disabled={isVoiceCloneActionBusy}
            onFilesSelected={handleReferenceChange}
            tone="source"
            chipLabel="Source"
          />
          <UnifiedAudioDropzone
            accept="audio/*"
            file={targetAudio}
            previewUrl={targetPreviewUrl}
            label="Drop target audio"
            hint="Source clip that Seed VC will convert while preserving the content."
            className="px-2 py-2 sm:px-3 sm:py-3"
            disabled={isVoiceCloneActionBusy}
            onFilesSelected={handleTargetChange}
            tone="source"
            chipLabel="Source"
          />
        </div>

        {showRuntimeDiagnosticsUi ? (
          <section className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs leading-4 text-slate-800 sm:rounded-2xl sm:px-4 sm:py-3 sm:text-xs sm:leading-5">
            <button
              type="button"
              className="flex w-full items-center justify-between gap-2 text-left"
              onClick={() => setRuntimeDiagnosticsExpanded(!showRuntimeDiagnostics)}
              aria-expanded={showRuntimeDiagnostics}
            >
              <div>
                <div className="text-xs uppercase tracking-wide text-slate-500 sm:text-xs">Runtime diagnostics</div>
                <div className="mt-0.5 text-[12px] font-semibold text-slate-900 sm:text-[13px]">
                  {isLoadingOpenVoiceStatus ? 'Checking availability...' : openVoiceProviderStatus.readyLabel}
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 sm:text-xs">
                {showRuntimeDiagnostics ? 'Hide details' : 'Show details'}
                {showRuntimeDiagnostics ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </span>
            </button>

            {showRuntimeDiagnostics ? (
              <div className="mt-2.5 space-y-2">
                <div className="grid gap-1.5 text-xs text-slate-700 sm:grid-cols-3 sm:text-xs">
                  <div>
                    <div className="text-xs uppercase tracking-wide text-slate-500 sm:text-xs">Provider</div>
                    <div className="mt-0.5 font-semibold text-slate-900">
                      {isLoadingOpenVoiceStatus ? 'Loading...' : openVoiceProviderStatus.activeProviderLabel}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs uppercase tracking-wide text-slate-500 sm:text-xs">Readiness</div>
                    <div className="mt-0.5 font-semibold text-slate-900">{openVoiceProviderStatus.readyLabel}</div>
                  </div>
                  <div>
                    <div className="text-xs uppercase tracking-wide text-slate-500 sm:text-xs">Device</div>
                    <div className="mt-0.5 font-semibold text-slate-900">{openVoiceProviderStatus.device}</div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    variant="secondary"
                    leftIcon={<RefreshCw size={14} className={isLoadingOpenVoiceStatus ? 'animate-spin' : ''} />}
                    disabled={isLoadingOpenVoiceStatus}
                    onClick={() => {
                      void refreshVoiceCloneStatus(true);
                    }}
                  >
                    {isLoadingOpenVoiceStatus ? 'Checking Availability...' : 'Check Availability'}
                  </Button>
                  {!isVoiceCloneRuntimeReady ? (
                    <span className="text-xs text-slate-500 sm:text-xs">
                      Availability checks auto-retry every {formatVoiceCloneStatusRetryDelayLabel(openVoiceStatusRetryDelayMs)} while the provider is not ready.
                    </span>
                  ) : null}
                </div>
              </div>
            ) : null}
          </section>
        ) : null}

        {showRuntimeDiagnosticsUi && openVoiceStatusError ? (
          <div className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-2 text-xs leading-4 text-gray-700 sm:rounded-2xl sm:px-4 sm:py-3 sm:text-sm sm:leading-5">
            {openVoiceStatusError}
          </div>
        ) : null}

        {!isCloneConsentPersisted ? (
          <div className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-2 text-xs leading-4 text-gray-800 sm:rounded-2xl sm:px-4 sm:py-3 sm:text-xs sm:leading-5">
            <p className="font-semibold text-gray-900">Voice-cloning safety and consent</p>
            <p className="mt-1 leading-4 text-gray-700 sm:hidden">
              Confirm you own this voice and have permission to clone or convert it. Non-consensual use is prohibited.
            </p>
            <div className="hidden sm:block">
              <p className="mt-1 leading-6 text-gray-700">
                You must have explicit consent and legal rights to clone or convert this voice. Impersonation, fraud, and non-consensual cloning are prohibited.
              </p>
              <p className="mt-1 leading-6 text-gray-700">
                Uploaded references are used for processing and artifact generation. Delete generated artifacts from your runs/history when no longer needed.
              </p>
              <p className="mt-1 leading-6 text-gray-700">
                If a misuse incident occurs, escalate through admin moderation and disable the offending voice immediately.
              </p>
            </div>
            <div className="mt-2 grid gap-1.5 sm:mt-3 sm:grid-cols-2 sm:gap-2">
              <label
                className={`group relative flex min-h-10 cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition sm:min-h-11 sm:gap-3 sm:rounded-xl sm:px-3 sm:py-2 sm:text-sm ${
                  cloneConsentAccepted
                    ? 'border-cyan-400/55 bg-cyan-500/10 text-slate-100 shadow-[0_0_0_1px_rgba(34,211,238,0.15)]'
                    : 'border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] text-[color:var(--vf-text)] hover:border-cyan-400/35 hover:bg-[color:var(--vf-surface-soft)]'
                }`}
              >
                <input
                  checked={cloneConsentAccepted}
                  onChange={(event) => setCloneConsentAccepted(event.target.checked)}
                  type="checkbox"
                  aria-required="true"
                  className="peer absolute inset-0 z-20 h-full w-full cursor-pointer opacity-0"
                />
                <span
                  aria-hidden="true"
                  className={`pointer-events-none mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition sm:h-6 sm:w-6 ${
                    cloneConsentAccepted
                      ? 'border-cyan-400 bg-cyan-400 text-slate-950 shadow-[0_0_0_1px_rgba(34,211,238,0.24)]'
                      : 'border-[color:var(--vf-border)]/50 bg-[color:var(--vf-surface)]/80 text-transparent group-hover:border-cyan-400/55'
                  }`}
                >
                  <CheckCircle2 size={12} className={cloneConsentAccepted ? '' : 'opacity-0'} />
                </span>
                <span className="pointer-events-none relative z-10 pt-0.5 leading-4">I confirm I own this voice or have explicit permission to clone it.</span>
              </label>
              <label
                className={`group relative flex min-h-10 cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition sm:min-h-11 sm:gap-3 sm:rounded-xl sm:px-3 sm:py-2 sm:text-sm ${
                  cloneSafetyAccepted
                    ? 'border-cyan-400/55 bg-cyan-500/10 text-slate-100 shadow-[0_0_0_1px_rgba(34,211,238,0.15)]'
                    : 'border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] text-[color:var(--vf-text)] hover:border-cyan-400/35 hover:bg-[color:var(--vf-surface-soft)]'
                }`}
              >
                <input
                  checked={cloneSafetyAccepted}
                  onChange={(event) => setCloneSafetyAccepted(event.target.checked)}
                  type="checkbox"
                  aria-required="true"
                  className="peer absolute inset-0 z-20 h-full w-full cursor-pointer opacity-0"
                />
                <span
                  aria-hidden="true"
                  className={`pointer-events-none mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition sm:h-6 sm:w-6 ${
                    cloneSafetyAccepted
                      ? 'border-cyan-400 bg-cyan-400 text-slate-950 shadow-[0_0_0_1px_rgba(34,211,238,0.24)]'
                      : 'border-[color:var(--vf-border)]/50 bg-[color:var(--vf-surface)]/80 text-transparent group-hover:border-cyan-400/55'
                  }`}
                >
                  <CheckCircle2 size={12} className={cloneSafetyAccepted ? '' : 'opacity-0'} />
                </span>
                <span className="pointer-events-none relative z-10 pt-0.5 leading-4">I will not use cloned output for impersonation, fraud, or harmful deception.</span>
              </label>
            </div>
          </div>
        ) : null}

        {voiceCloneTask ? (
          <VoiceCloneTaskProgressCard
            title={voiceCloneTask.title}
            stage={voiceCloneTask.stage}
            detail={voiceCloneTask.detail}
            progress={voiceCloneTask.progress}
            tone={voiceCloneTask.kind === 'clone' ? 'clone' : 'separate'}
            isCancelling={isVoiceCloneCancelling}
            onCancel={cancelVoiceCloneTask}
          />
        ) : null}

        <form className={`flex flex-col gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 sm:rounded-2xl sm:px-3.5 sm:py-3 sm:flex-row sm:items-center sm:justify-between ${isWorkspaceLayout ? 'vf-voice-clone-actionbar' : ''}`} onSubmit={handleSubmit}>
          <div className="text-xs leading-4 text-slate-500 sm:text-xs sm:leading-5">
            Seed VC is billed by the backend and uses the same two-file conversion flow with upgraded conversion behavior.
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              className="sm:min-w-36"
              disabled={!canStartCloning}
              loading={isCloning}
              leftIcon={!isCloning ? <Sparkles size={14} /> : undefined}
              type="submit"
              variant="primary"
            >
              Start Seed VC
            </Button>
          </div>
        </form>

        {errorMessage ? (
          <div
            className={`rounded-lg px-2 py-1.5 text-xs sm:rounded-2xl sm:px-4 sm:py-3 sm:text-sm ${
              /cancelled|canceled/i.test(errorMessage)
                ? 'border border-slate-200 bg-slate-50 text-slate-700'
                : 'border border-rose-200 bg-rose-50 text-rose-800'
            }`}
            role={/cancelled|canceled/i.test(errorMessage) ? 'status' : 'alert'}
          >
            {errorMessage}
          </div>
        ) : null}
      </div>
    </div>
  );
};
