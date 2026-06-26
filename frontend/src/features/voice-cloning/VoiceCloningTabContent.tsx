import React, { useState, useMemo, useEffect } from "react";
import { Lock } from "lucide-react";
import { useManagedTabs } from "@/shared/ui/tabs";
import { useUser } from "@/contexts/UserContext";
import { fetchVoiceCloneStatus } from "./api";
import { WorkspaceRail } from "./sections/WorkspaceRail";
import { CloningInterface } from "./sections/CloningInterface";
import { StemInterface } from "./sections/StemInterface";
import { VoiceLibrarySection } from "./sections/VoiceLibrarySection";
import { DiagnosticsPanel } from "./sections/DiagnosticsPanel";
import { useVoiceCloning } from "./hooks/useVoiceCloning";
import { useStemExtraction } from "./hooks/useStemExtraction";
import { useVoiceLibrary } from "./hooks/useVoiceLibrary";
import type { TtsEngineKey, VoiceOption } from "@/types";
import { globalStreamPool } from "@/shared/audio/streamUrlPool";

interface VoiceCloningTabContentProps {
  backendBaseUrl?: string | undefined;
  selectedEngine?: TtsEngineKey;
  voiceLibraryVoices?: VoiceOption[];
  voicePreviewState?: { id: string; status: "loading" | "playing" } | null;
  onPreviewVoice?: (voiceId: string, name: string) => Promise<void> | void;
  layout?: "stacked" | "workspace";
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
  layout = "stacked",
  denseTabs = false,
  showRail = true,
  diagnosticsExpanded = false,
  onDiagnosticsExpandedChange,
  showRuntimeDiagnosticsUi = true,
  isLoadingOpenVoiceStatus = false,
  openVoiceProviderStatus = {
    activeProviderLabel: "OpenVoice V2",
    readyLabel: "Ready",
    device: "GPU",
  },
  isVoiceCloneRuntimeReady = true,
  openVoiceStatusRetryDelayMs = 0,
  openVoiceStatusError = "",
  onRefreshStatus = () => {},
}: VoiceCloningTabContentProps) {
  const { user, stats, refreshEntitlements } = useUser();
  const isWorkspaceLayout = layout === "workspace";

  // Check if voice cloning is admin-disabled
  const [isFeatureEnabled, setIsFeatureEnabled] = useState(true);
  const [featureLoading, setFeatureLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setFeatureLoading(true);
    fetchVoiceCloneStatus({
      baseUrl: backendBaseUrl ? `${backendBaseUrl}/api/v2` : undefined,
    })
      .then((status) => {
        if (cancelled) return;
        setIsFeatureEnabled(status.voiceCloneEnabled !== false);
      })
      .catch(() => {
        if (cancelled) return;
        // If status check fails, assume enabled (don't block UI)
        setIsFeatureEnabled(true);
      })
      .finally(() => {
        if (cancelled) return;
        setFeatureLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [backendBaseUrl]);

  // Feature disabled — show a clear "Not Available" screen and skip the rest of the UI
  if (!featureLoading && !isFeatureEnabled) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8">
        <div className="flex flex-col items-center text-center max-w-sm space-y-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-100 to-slate-200 text-slate-400 shadow-inner">
            <Lock size={28} strokeWidth={1.5} />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-lg font-semibold text-slate-800">
              Voice Cloning Not Available
            </h3>
            <p className="text-sm leading-relaxed text-slate-500">
              Voice cloning is currently not available. This feature may be
              temporarily disabled for maintenance. Please contact support if
              you need assistance.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // 1. Tab Management
  const [activeTab, setActiveTab] = useState<string>("clone");
  const voiceUtilityTabs = useManagedTabs({
    items: [{ id: "clone" }, { id: "separate" }, { id: "library" }],
    activeId: activeTab,
    onChange: setActiveTab,
    label: "Voice utilities",
  });

  // 2. Shared State (to be passed to hooks/sections)
  const [referenceAudio, setReferenceAudio] = useState<File | null>(null);
  const [targetAudio, setTargetAudio] = useState<File | null>(null);
  const [sourceMixAudio, setSourceMixAudio] = useState<File | null>(null);

  const referencePreviewUrl = useMemo(
    () => (referenceAudio ? globalStreamPool.acquire(referenceAudio, `clone-ref:${referenceAudio.name}`) : ""),
    [referenceAudio],
  );
  const targetPreviewUrl = useMemo(
    () => (targetAudio ? globalStreamPool.acquire(targetAudio, `clone-target:${targetAudio.name}`) : ""),
    [targetAudio],
  );
  const sourceMixPreviewUrl = useMemo(
    () => (sourceMixAudio ? globalStreamPool.acquire(sourceMixAudio, `clone-mix:${sourceMixAudio.name}`) : ""),
    [sourceMixAudio],
  );

  useEffect(() => {
    return () => {
      if (referencePreviewUrl) globalStreamPool.release(referencePreviewUrl);
      if (targetPreviewUrl) globalStreamPool.release(targetPreviewUrl);
      if (sourceMixPreviewUrl) globalStreamPool.release(sourceMixPreviewUrl);
    };
  }, [referencePreviewUrl, targetPreviewUrl, sourceMixPreviewUrl]);

  const [cloneConsentAccepted, setCloneConsentAccepted] = useState(false);
  const [cloneSafetyAccepted, setCloneSafetyAccepted] = useState(false);

  const getVoiceCloneAccessBlockMessage = (): string => {
    if (!isFeatureEnabled) {
      return "Voice cloning is currently not available. Please contact support if you need assistance.";
    }
    return "";
  };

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
    <div
      data-voice-clone-layout={layout}
      className={`flex h-full w-full ${isWorkspaceLayout ? "flex-row" : "flex-col"}`}
    >
      {showRail && isWorkspaceLayout && (
        <WorkspaceRail
          shouldShowWorkspaceRail={showRail && isWorkspaceLayout}
          workspaceResultSummary={{
            title:
              cloning.voiceCloneTask?.title ||
              stem.voiceCloneTask?.title ||
              "Ready",
            status:
              cloning.voiceCloneTask?.stage ||
              stem.voiceCloneTask?.stage ||
              "Idle",
            detail:
              cloning.voiceCloneTask?.detail ||
              stem.voiceCloneTask?.detail ||
              "Select files to begin.",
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
          {activeTab === "clone" && (
            <CloningInterface
              {...cloning}
              referenceAudio={referenceAudio}
              targetAudio={targetAudio}
              handleReferenceChange={(files) =>
                setReferenceAudio(files[0] || null)
              }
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

          {activeTab === "separate" && (
            <StemInterface
              {...stem}
              sourceMixAudio={sourceMixAudio}
              handleSourceMixChange={(files) =>
                setSourceMixAudio(files[0] || null)
              }
              sourceMixPreviewUrl={sourceMixPreviewUrl}
              isVoiceCloneActionBusy={stem.isExtractingStems}
              getVoiceCloneAccessBlockMessage={getVoiceCloneAccessBlockMessage}
              refreshEntitlements={refreshEntitlements}
              voiceUtilityTabs={voiceUtilityTabs}
              cancelStemExtraction={stem.cancelStemExtraction}
            />
          )}

          {activeTab === "library" && (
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
            onToggleExpanded={() =>
              onDiagnosticsExpandedChange?.(!diagnosticsExpanded)
            }
            layout={isWorkspaceLayout ? "rail" : "main"}
          />
        </div>
      </div>
    </div>
  );
}
