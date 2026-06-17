import React, { Suspense, lazy, useRef } from "react";
import { useUser } from "@/contexts/UserContext";
import { useUiStore } from "@/features/workspace/stores/useUiStore";
import { useStudioStore } from "@/features/studio/stores/useStudioStore";
import { useShallow } from "zustand/react/shallow";
import { useCharacterUIStore } from "@/features/characters/stores/useCharacterStore";
import { WorkspaceTour } from "./WorkspaceTour";
import { SettingsPanel } from "./SettingsPanel";
import { BillingModal } from "@/features/billing/components/BillingModal";

const VoiceCloneModal = lazy(() =>
  import("@/features/voice-cloning/VoiceCloneModal").then((m) => ({
    default: m.VoiceCloneModal,
  })),
);
import {
  getEngineLabel,
  getEngineDescription,
  getEngineRateLabel,
  getEngineCharsPerVfLabel,
  getRuntimeStateLabel,
  getRuntimeStateClasses,
} from "../studioRuntimeLogic";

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
  helpers,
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
    setUiFontScale,
  } = useUiStore(
    useShallow((s) => ({
      showSettings: s.showSettings,
      setShowSettings: s.setShowSettings,
      uiBrandTheme: s.uiBrandTheme,
      setUiBrandTheme: s.setUiBrandTheme,
      uiTheme: s.uiTheme,
      setUiTheme: s.setUiTheme,
      uiMotionLevel: s.uiMotionLevel,
      setUiMotionLevel: s.setUiMotionLevel,
      uiStaticMode: s.uiStaticMode,
      setUiStaticMode: s.setUiStaticMode,
      resolvedTheme: s.resolvedTheme,
      uiFontScale: s.uiFontScale,
      setUiFontScale: s.setUiFontScale,
    }))
  );

  // Studio Store
  const {
    settings,
    ttsRuntimeStatus,
    engineSwitchInProgress,
    managedActiveEngine,
    ttsAccessState,
  } = useStudioStore(
    useShallow((s) => ({
      settings: s.settings,
      ttsRuntimeStatus: s.ttsRuntimeStatus,
      engineSwitchInProgress: s.engineSwitchInProgress,
      managedActiveEngine: s.managedActiveEngine,
      ttsAccessState: s.ttsAccessState,
    }))
  );

  // Character Store
  const { isVoiceCloneModalOpen, setIsVoiceCloneModalOpen, voiceCloneTarget } =
    useCharacterUIStore();

  return (
    <>
      <WorkspaceTour isOpen={showTour} onClose={() => setShowTour(false)} />
      <BillingModal
        isOpen={isBillingModalOpen}
        onClose={() => setIsBillingModalOpen(false)}
      />
      {showSettings && (
        <SettingsPanel
          isDarkUi={resolvedTheme === "dark"}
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
          getEngineCharsPerVfLabel={(eng) =>
            getEngineCharsPerVfLabel(eng, stats?.vfUsage)
          }
          getRuntimeStateLabel={getRuntimeStateLabel}
          getRuntimeStateClasses={(state) =>
            getRuntimeStateClasses(state, resolvedTheme)
          }
        />
      )}
      {isVoiceCloneModalOpen && (
        <Suspense
          fallback={
            <div className="flex items-center justify-center p-8">
              <span className="text-xs text-[color:var(--vf-text-muted)]">
                Loading voice clone…
              </span>
            </div>
          }
        >
          <VoiceCloneModal
            isOpen={isVoiceCloneModalOpen}
            onClose={() => setIsVoiceCloneModalOpen(false)}
            onCloneCreated={handleVoiceCloneCreated}
            sourceVoiceId={voiceCloneTarget?.voiceId || ""}
            sourceVoiceLabel={voiceCloneTarget?.sourceVoiceLabel || ""}
            sourceVoiceEngine={voiceCloneTarget?.sourceVoiceEngine || ""}
            sourceVoiceUrl={voiceCloneTarget?.sourceVoiceUrl || ""}
          />
        </Suspense>
      )}
    </>
  );
}
