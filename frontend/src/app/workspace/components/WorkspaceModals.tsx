'use client';

import React, { useRef } from 'react';
import { useUser } from '@/contexts/UserContext';
import { useUiStore } from '@/features/workspace/stores/useUiStore';
import { useStudioStore } from '@/features/studio/stores/useStudioStore';
import { useCharacterStore } from '@/features/workspace/stores/useCharacterStore';
import { WorkspaceTour } from './WorkspaceTour';
import { SettingsPanel } from './SettingsPanel';
import { BillingModal } from '@/features/billing/components/BillingModal';
import { VoiceCloneModal } from '@/features/voice-cloning/VoiceCloneModal';
import {
  getEngineLabel,
  getEngineDescription,
  getEngineRateLabel,
  getEngineCharsPerVfLabel,
  getRuntimeStateLabel,
  getRuntimeStateClasses
} from '../studioRuntimeLogic';

interface WorkspaceModalsProps {
  showTour: boolean;
  setShowTour: (open: boolean) => void;
  isBillingModalOpen: boolean;
  setIsBillingModalOpen: (open: boolean) => void;
  handleVoiceCloneCreated: (result: any) => void;
  helpers: any;
}

export function WorkspaceModals({
  showTour,
  setShowTour,
  isBillingModalOpen,
  setIsBillingModalOpen,
  handleVoiceCloneCreated,
  helpers
}: WorkspaceModalsProps) {
  const settingsPanelRef = useRef<HTMLDivElement>(null);

  // User Context
  const { stats, setShowSubscriptionModal } = useUser();

  // Ui Store
  const {
    showSettings,
    setShowSettings,
    uiBrandTheme,
    setUiBrandTheme,
    uiTheme,
    setUiTheme,
    uiMotionLevel,
    setUiMotionLevel,
    uiStaticMode,
    setUiStaticMode,
    resolvedTheme,
    uiFontScale,
    setUiFontScale
  } = useUiStore();

  // Studio Store
  const {
    settings,
    ttsRuntimeStatus,
    engineSwitchInProgress,
    managedActiveEngine,
    ttsAccessState
  } = useStudioStore();

  // Character Store
  const {
    isVoiceCloneModalOpen,
    setIsVoiceCloneModalOpen,
    voiceCloneTarget
  } = useCharacterStore();

  return (
    <>
      <WorkspaceTour
        isOpen={showTour}
        onClose={() => setShowTour(false)}
      />
      <BillingModal
        isOpen={isBillingModalOpen}
        onClose={() => setIsBillingModalOpen(false)}
      />
      {showSettings && (
        <SettingsPanel
          isDarkUi={resolvedTheme === 'dark'}
          setShowSettings={setShowSettings}
          settingsPanelRef={settingsPanelRef}
          uiBrandTheme={uiBrandTheme}
          setUiBrandTheme={setUiBrandTheme}
          uiTheme={uiTheme}
          setUiTheme={setUiTheme}
          uiMotionLevel={uiMotionLevel}
          setUiMotionLevel={setUiMotionLevel}
          resolvedTheme={resolvedTheme}
          uiFontScale={uiFontScale}
          setUiFontScale={setUiFontScale}
          managedActiveEngine={managedActiveEngine}
          engine={settings.engine}
          ttsRuntimeStatus={ttsRuntimeStatus}
          engineSwitchInProgress={engineSwitchInProgress}
          isPrimeEngineAllowed={helpers.isPrimeEngineAllowed}
          ttsAccessState={ttsAccessState || { blocked: false }}
          setShowSubscriptionModal={setShowSubscriptionModal}
          showToast={helpers.showToast}
          activateTtsEngine={helpers.activateTtsEngine}
          getEngineLabel={getEngineLabel}
          getEngineDescription={getEngineDescription}
          getEngineRateLabel={(eng) => getEngineRateLabel(eng, stats?.vfUsage)}
          getEngineCharsPerVfLabel={(eng) => getEngineCharsPerVfLabel(eng, stats?.vfUsage)}
          getRuntimeStateLabel={getRuntimeStateLabel}
          getRuntimeStateClasses={(state) => getRuntimeStateClasses(state, resolvedTheme)}
        />
      )}
      {isVoiceCloneModalOpen && (
        <VoiceCloneModal
          isOpen={isVoiceCloneModalOpen}
          onClose={() => setIsVoiceCloneModalOpen(false)}
          onCloneCreated={handleVoiceCloneCreated}
          sourceVoiceId={voiceCloneTarget?.voiceId || ''}
          sourceVoiceLabel={voiceCloneTarget?.sourceVoiceLabel || ''}
          sourceVoiceEngine={voiceCloneTarget?.sourceVoiceEngine || ''}
          sourceVoiceUrl={voiceCloneTarget?.sourceVoiceUrl || ''}
        />
      )}
    </>
  );
}
