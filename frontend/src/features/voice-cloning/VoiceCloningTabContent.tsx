import React, { useState, useMemo, useEffect } from 'react';
import { useManagedTabs } from '@/shared/ui/tabs';
import { useUser } from '@/contexts/UserContext';
import { WorkspaceRail } from './sections/WorkspaceRail';
import { CloningInterface } from './sections/CloningInterface';
import { StemInterface } from './sections/StemInterface';
import { VoiceLibrarySection } from './sections/VoiceLibrarySection';
import { DiagnosticsPanel } from './sections/DiagnosticsPanel';
import { useVoiceCloning } from './hooks/useVoiceCloning';
import { useStemExtraction } from './hooks/useStemExtraction';
import { useVoiceLibrary } from './hooks/useVoiceLibrary';
import type { TtsEngineKey, VoiceOption } from '@/types';

interface VoiceCloningTabContentProps {
  backendBaseUrl?: string | undefined;
  selectedEngine?: TtsEngineKey;
  voiceLibraryVoices?: VoiceOption[];
  voicePreviewState?: { id: string; status: 'loading' | 'playing' } | null;
  onPreviewVoice?: (voiceId: string, name: string) => Promise<void> | void;
  layout?: 'stacked' | 'workspace';
  denseTabs?: boolean;
  showRail?: boolean;
  diagnosticsExpanded?: boolean;
  onDiagnosticsExpandedChange?: (expanded: boolean) => void;

  // Props for DiagnosticsPanel
  showRuntimeDiagnosticsUi?: boolean;
  isLoadingOpenVoiceStatus?: boolean;
  openVoiceProviderStatus?: {
    activeProviderLabel: string;
    readyLabel: string;
    device: string;
  };
  isVoiceCloneRuntimeReady?: boolean;
  openVoiceStatusRetryDelayMs?: number;
  openVoiceStatusError?: string;
  onRefreshStatus?: () => void;
}

export default function VoiceCloningTabContent({
  backendBaseUrl,
  selectedEngine,
  voiceLibraryVoices = [],
  voicePreviewState,
  onPreviewVoice,
  layout = 'stacked',
  denseTabs = false,
  showRail = true,
  diagnosticsExpanded = false,
  onDiagnosticsExpandedChange,
  showRuntimeDiagnosticsUi = true,
  isLoadingOpenVoiceStatus = false,
  openVoiceProviderStatus = {
    activeProviderLabel: 'OpenVoice V2',
    readyLabel: 'Ready',
    device: 'GPU'
  },
  isVoiceCloneRuntimeReady = true,
  openVoiceStatusRetryDelayMs = 0,
  openVoiceStatusError = '',
  onRefreshStatus = () => {},
}: VoiceCloningTabContentProps) {
  const { user, stats, refreshEntitlements } = useUser();
  const isWorkspaceLayout = layout === 'workspace';

  // 1. Tab Management
  const [activeTab, setActiveTab] = useState<string>('clone');
  const voiceUtilityTabs = useManagedTabs({
    items: [
      { id: 'clone' },
      { id: 'separate' },
      { id: 'library' },
    ],
    activeId: activeTab,
    onChange: setActiveTab,
    label: 'Voice utilities',
  });

  // 2. Shared State (to be passed to hooks/sections)
  const [referenceAudio, setReferenceAudio] = useState<File | null>(null);
  const [targetAudio, setTargetAudio] = useState<File | null>(null);
  const [sourceMixAudio, setSourceMixAudio] = useState<File | null>(null);

  const referencePreviewUrl = useMemo(() => (referenceAudio ? URL.createObjectURL(referenceAudio) : ''), [referenceAudio]);
  const targetPreviewUrl = useMemo(() => (targetAudio ? URL.createObjectURL(targetAudio) : ''), [targetAudio]);
  const sourceMixPreviewUrl = useMemo(() => (sourceMixAudio ? URL.createObjectURL(sourceMixAudio) : ''), [sourceMixAudio]);

  useEffect(() => {
    return () => {
      if (referencePreviewUrl) URL.revokeObjectURL(referencePreviewUrl);
      if (targetPreviewUrl) URL.revokeObjectURL(targetPreviewUrl);
      if (sourceMixPreviewUrl) URL.revokeObjectURL(sourceMixPreviewUrl);
    };
  }, [referencePreviewUrl, targetPreviewUrl, sourceMixPreviewUrl]);

  const [cloneConsentAccepted, setCloneConsentAccepted] = useState(false);
  const [cloneSafetyAccepted, setCloneSafetyAccepted] = useState(false);

  const getVoiceCloneAccessBlockMessage = () => '';

  // 3. Custom Hooks for Logic
  const cloning = useVoiceCloning({
    backendBaseUrl,
    referenceAudio,
    targetAudio,
    cloneConsentAccepted,
    cloneSafetyAccepted,
    refreshEntitlements,
    getVoiceCloneAccessBlockMessage,
    isVoiceCloneRuntimeReady,
    isCloneWorkspaceHydrated: true,
  });

  const stem = useStemExtraction({
    backendBaseUrl,
    sourceMixAudio,
    refreshEntitlements,
    getVoiceCloneAccessBlockMessage,
  });

  const voiceLibrary = useVoiceLibrary({
    voiceLibraryVoices,
    selectedEngine,
  });

  // 4. Render
  return (
    <div className={`flex h-full w-full ${isWorkspaceLayout ? 'flex-row' : 'flex-col'}`}>
      {showRail && isWorkspaceLayout && (
        <WorkspaceRail 
          shouldShowWorkspaceRail={showRail && isWorkspaceLayout}
          workspaceResultSummary={{
            title: cloning.voiceCloneTask?.title || stem.voiceCloneTask?.title || 'Ready',
            status: cloning.voiceCloneTask?.stage || stem.voiceCloneTask?.stage || 'Idle',
            detail: cloning.voiceCloneTask?.detail || stem.voiceCloneTask?.detail || 'Select files to begin.',
          }}
          activeToolTab={activeTab}
          referenceAudio={referenceAudio}
          referencePreviewUrl={referencePreviewUrl}
          targetAudio={targetAudio}
          targetPreviewUrl={targetPreviewUrl}
          result={cloning.result}
        />
      )}

      <div className="flex-1 overflow-y-auto p-4 lg:p-6">
        <div className="mx-auto max-w-5xl space-y-6">
          {activeTab === 'clone' && (
            <CloningInterface
              {...cloning}
              referenceAudio={referenceAudio}
              targetAudio={targetAudio}
              handleReferenceChange={(files) => setReferenceAudio(files[0] || null)}
              handleTargetChange={(files) => setTargetAudio(files[0] || null)}
              referencePreviewUrl={referencePreviewUrl}
              targetPreviewUrl={targetPreviewUrl}
              isVoiceCloneActionBusy={cloning.isCloning}
              isVoiceCloneRuntimeReady={isVoiceCloneRuntimeReady}
              cloneConsentAccepted={cloneConsentAccepted}
              setCloneConsentAccepted={setCloneConsentAccepted}
              cloneSafetyAccepted={cloneSafetyAccepted}
              setCloneSafetyAccepted={setCloneSafetyAccepted}
              isCloneConsentPersisted={false}
              vcSpendableBalance={stats?.wallet?.vcSpendableBalance || 0}
              getVoiceCloneAccessBlockMessage={getVoiceCloneAccessBlockMessage}
              refreshEntitlements={refreshEntitlements}
              isCloneWorkspaceHydrated={true}
              isWorkspaceLayout={isWorkspaceLayout}
              voiceUtilityTabs={voiceUtilityTabs}
            />
          )}

          {activeTab === 'separate' && (
            <StemInterface
              {...stem}
              sourceMixAudio={sourceMixAudio}
              handleSourceMixChange={(files) => setSourceMixAudio(files[0] || null)}
              sourceMixPreviewUrl={sourceMixPreviewUrl}
              isVoiceCloneActionBusy={stem.isExtractingStems}
              getVoiceCloneAccessBlockMessage={getVoiceCloneAccessBlockMessage}
              refreshEntitlements={refreshEntitlements}
              voiceUtilityTabs={voiceUtilityTabs}
              cancelStemExtraction={stem.cancelStemExtraction}
            />
          )}

          {activeTab === 'library' && (
            <VoiceLibrarySection
              {...voiceLibrary}
              selectedEngine={selectedEngine}
              voicePreviewState={voicePreviewState}
              onPreviewVoice={onPreviewVoice}
              voiceUtilityTabs={voiceUtilityTabs}
            />
          )}

          <DiagnosticsPanel 
            showRuntimeDiagnosticsUi={showRuntimeDiagnosticsUi}
            showRuntimeDiagnostics={diagnosticsExpanded} 
            isLoadingOpenVoiceStatus={isLoadingOpenVoiceStatus}
            openVoiceProviderStatus={openVoiceProviderStatus}
            isVoiceCloneRuntimeReady={isVoiceCloneRuntimeReady}
            openVoiceStatusRetryDelayMs={openVoiceStatusRetryDelayMs}
            openVoiceStatusError={openVoiceStatusError}
            onRefreshStatus={onRefreshStatus}
            onToggleExpanded={() => onDiagnosticsExpandedChange?.(!diagnosticsExpanded)}
            layout={isWorkspaceLayout ? 'rail' : 'main'}
          />
        </div>
      </div>
    </div>
  );
}
