import React from 'react';
import { Mic2, Coins, Sparkles } from 'lucide-react';
import { Button } from '@/components/Button';
import { SectionCard } from '@/components/SectionCard';
import { UnifiedAudioDropzone } from '../UnifiedAudioDropzone';
import { VoiceCloneTaskProgressCard } from '../VoiceCloneTaskProgressCard';
import { useVoiceCloning } from '../hooks/useVoiceCloning';

interface CloningInterfaceProps {
  backendBaseUrl?: string;
  referenceAudio: File | null;
  targetAudio: File | null;
  handleReferenceChange: (files: File[]) => void;
  handleTargetChange: (files: File[]) => void;
  referencePreviewUrl: string;
  targetPreviewUrl: string;
  isVoiceCloneActionBusy: boolean;
  isVoiceCloneRuntimeReady: boolean;
  cloneConsentAccepted: boolean;
  setCloneConsentAccepted: (val: boolean) => void;
  cloneSafetyAccepted: boolean;
  setCloneSafetyAccepted: (val: boolean) => void;
  isCloneConsentPersisted: boolean;
  vcSpendableBalance: number;
  getVoiceCloneAccessBlockMessage: () => string;
  refreshEntitlements: () => Promise<void>;
  isCloneWorkspaceHydrated: boolean;
  isWorkspaceLayout: boolean;
  voiceUtilityTabs: any;
}

export const CloningInterface: React.FC<CloningInterfaceProps> = (props) => {
  const {
    backendBaseUrl,
    referenceAudio,
    targetAudio,
    handleReferenceChange,
    handleTargetChange,
    referencePreviewUrl,
    targetPreviewUrl,
    isVoiceCloneActionBusy,
    isVoiceCloneRuntimeReady,
    cloneConsentAccepted,
    setCloneConsentAccepted,
    cloneSafetyAccepted,
    setCloneSafetyAccepted,
    isCloneConsentPersisted,
    vcSpendableBalance,
    getVoiceCloneAccessBlockMessage,
    refreshEntitlements,
    isCloneWorkspaceHydrated,
    isWorkspaceLayout,
    voiceUtilityTabs,
  } = props;

  const {
    isCloning,
    voiceCloneTask,
    isVoiceCloneCancelling,
    errorMessage,
    handleSubmit,
    cancelVoiceCloneTask,
  } = useVoiceCloning({
    backendBaseUrl,
    referenceAudio,
    targetAudio,
    cloneConsentAccepted,
    cloneSafetyAccepted,
    refreshEntitlements,
    getVoiceCloneAccessBlockMessage,
    isVoiceCloneRuntimeReady,
    isCloneWorkspaceHydrated,
  });

  const canStartCloning = Boolean(
    referenceAudio &&
    targetAudio &&
    !isVoiceCloneActionBusy &&
    isVoiceCloneRuntimeReady &&
    cloneConsentAccepted &&
    cloneSafetyAccepted
  );

  return (
    <div {...voiceUtilityTabs.getPanelProps('clone')}>
      <SectionCard className="p-4 sm:p-5 lg:p-6 space-y-4 sm:space-y-5">
        <div className="flex items-start gap-2 sm:gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 via-indigo-500 to-fuchsia-500 text-white shadow-[0_18px_40px_rgba(99,102,241,0.28)] ring-1 ring-white/10 sm:h-10 sm:w-10 sm:rounded-[1rem]">
            <Mic2 size={17} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <h2 className="text-[14px] font-semibold text-slate-900 sm:text-[15px]">
                Seed VC v2
              </h2>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-100 bg-indigo-50/60 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 backdrop-blur-sm sm:px-3 sm:py-1 transition-all duration-300 hover:bg-indigo-100/80 shadow-sm" data-testid="vc-balance-badge">
                <Coins size={12} className="text-indigo-500 animate-pulse" />
                <span>VC Balance:</span>
                <span className="font-bold font-mono text-indigo-900">{vcSpendableBalance.toLocaleString()} VC</span>
              </div>
            </div>
            <p className="mt-0.5 max-w-2xl text-[10px] leading-4 text-slate-600 sm:text-[11px] sm:leading-5">
              Seed VC v2 keeps the same two-file workflow and is tuned for stronger source-trait suppression with better accent transfer.
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:gap-4 grid-cols-1 md:grid-cols-2 w-full">
          <UnifiedAudioDropzone
            accept="audio/*"
            file={referenceAudio}
            previewUrl={referencePreviewUrl}
            label="Drop reference audio"
            hint="Reference voice used by Seed VC v2 for the converted tone and accent target."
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
            hint="Source clip that Seed VC v2 will convert while preserving the content."
            className="px-2 py-2 sm:px-3 sm:py-3"
            disabled={isVoiceCloneActionBusy}
            onFilesSelected={handleTargetChange}
            tone="source"
            chipLabel="Source"
          />
        </div>

        {!isCloneConsentPersisted ? (
          <div className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-2 text-[10px] leading-4 text-gray-800 sm:rounded-2xl sm:px-4 sm:py-3 sm:text-xs sm:leading-5">
            <p className="font-semibold text-gray-900">Voice-cloning safety and consent</p>
            <div className="hidden sm:block">
              <p className="mt-1 leading-6 text-gray-700">
                You must have explicit consent and legal rights to clone or convert this voice. Impersonation, fraud, and non-consensual cloning are prohibited.
              </p>
            </div>
            <div className="mt-2 grid gap-1.5 sm:mt-3 sm:grid-cols-2 sm:gap-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cloneConsentAccepted}
                  onChange={(e) => setCloneConsentAccepted(e.target.checked)}
                />
                <span>I confirm I own this voice or have explicit permission to clone it.</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cloneSafetyAccepted}
                  onChange={(e) => setCloneSafetyAccepted(e.target.checked)}
                />
                <span>I will not use cloned output for impersonation, fraud, or harmful deception.</span>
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

        <form className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pt-2" onSubmit={handleSubmit}>
          <div className="text-[10px] leading-4 text-slate-500 sm:text-[11px] sm:leading-5">
            Seed VC v2 is billed by the backend and uses the same two-file conversion flow.
          </div>
          <Button
            className="sm:min-w-36"
            disabled={!canStartCloning}
            isLoading={isCloning}
            icon={!isCloning ? <Sparkles size={14} /> : undefined}
            type="submit"
            variant="primary"
          >
            Start Seed VC v2
          </Button>
        </form>

        {errorMessage ? (
          <div className="rounded-lg px-2 py-1.5 text-[10px] sm:rounded-2xl sm:px-4 sm:py-3 sm:text-sm border border-rose-200 bg-rose-50 text-rose-800" role="alert">
            {errorMessage}
          </div>
        ) : null}
      </SectionCard>
    </div>
  );
};
