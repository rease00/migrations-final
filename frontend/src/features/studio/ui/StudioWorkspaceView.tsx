import React, { Suspense, lazy, useState } from "react";
import { RouteLoadingFallback } from "@/ui/RouteLoadingFallback";
import {
  Clock,
  Users,
  Mic2,
  Bot,
  Sliders,
  Music,
  Globe,
  History,
} from "lucide-react";
import {
  GenerationSettings,
  StudioEditorMode,
  ActiveTtsEngineKey,
} from "@/types";
import { StudioRailTab } from "@/features/studio/model/layout";
import { GenerationDock } from "@/features/studio/v2/GenerationDock";
import { EMOTIONS } from "@/constants";
import { formatGenerationDuration } from "@/app/workspace/studioUtils";
import { cn } from "@/ui/cn";

const BlockScriptEditor = lazy(async () => {
  const module = await import("@/components/studio/BlockScriptEditor");
  return { default: module.BlockScriptEditor };
});
const DirectorPreview = lazy(() =>
  import("@/components/studio/DirectorPreview").then((m) => ({
    default: m.DirectorPreview,
  })),
);
const AudioPlayer = lazy(() =>
  import("@/components/AudioPlayer").then((m) => ({ default: m.AudioPlayer })),
);

interface StudioWorkspaceViewProps {
  studioImportInputRef: React.RefObject<HTMLInputElement | null>;
  handleStudioImportInputChange: (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => void;
  studioDirectorPreview: any;
  handleApplyStudioDirectorPreview: () => void;
  handleDiscardStudioDirectorPreview: () => void;
  text: string;
  setText: React.Dispatch<React.SetStateAction<string>>;
  studioEditorMode: StudioEditorMode;
  castSpeakers: any;
  normalizeStudioSpeakerHeaders: (source: string) => string;
  STUDIO_EDITOR_HARD_CAP: number;
  handleDirectorAI: (text: string) => void;
  isAiWriting: boolean;
  showToast: (msg: string, type?: "success" | "error" | "info") => void;
  setStudioEditorMode: React.Dispatch<React.SetStateAction<StudioEditorMode>>;
  isStudioEditorFullscreen: boolean;
  setIsStudioEditorFullscreen: React.Dispatch<React.SetStateAction<boolean>>;
  handleProofread: (mode: "grammar" | "flow" | "creative" | "novel") => void;
  detectedLang: string;
  isStudioImporting: boolean;
  setGeneratedAudioUrlManaged: (url: string | null) => void;
  maxCharsPerGeneration: number;
  isStudioQueueModeEnabled: boolean;
  setStudioQueueModeEnabled: (enabled: boolean) => void;
  isGenerating: boolean;
  studioQueueState: any;
  isStudioMultiSpeakerEnabled: boolean;
  setStudioRailTab: (tab: StudioRailTab) => void;
  toggleStudioMultiSpeaker: () => void;
  isPhone: boolean;
  v2RightActiveTab: string;
  setV2RightActiveTab: React.Dispatch<React.SetStateAction<any>>;
  v2RightPanelOpen: boolean;
  setV2RightPanelOpen: (open: boolean) => void;
  playerState: any;
  generatedAudioUrl: string | null;
  progress: number;
  audioPlayerRef: React.RefObject<any>;
  handleGenerate: () => void;
  handleCancelGeneration: () => void;
  generationTiming: any;
  audioPlayerSessionKey: string;
  liveAudioChunks: any;
  settings: GenerationSettings;
  audioPlayerAutoplayNonce: number;
  setPlayerState: React.Dispatch<React.SetStateAction<any>>;
  setLiveAudioChunks: React.Dispatch<React.SetStateAction<any>>;
  seenLiveChunkKeysRef: React.MutableRefObject<Set<string>>;
  syncActiveGatewayIds: (requestId: string, jobId: string) => void;
  activeGenerationEngine: ActiveTtsEngineKey;
}

export const StudioWorkspaceView: React.FC<StudioWorkspaceViewProps> = ({
  studioImportInputRef,
  handleStudioImportInputChange,
  studioDirectorPreview,
  handleApplyStudioDirectorPreview,
  handleDiscardStudioDirectorPreview,
  text,
  setText,
  studioEditorMode,
  castSpeakers,
  normalizeStudioSpeakerHeaders,
  STUDIO_EDITOR_HARD_CAP,
  handleDirectorAI,
  isAiWriting,
  showToast,
  setStudioEditorMode,
  isStudioEditorFullscreen,
  setIsStudioEditorFullscreen,
  handleProofread,
  detectedLang,
  isStudioImporting,
  setGeneratedAudioUrlManaged,
  maxCharsPerGeneration,
  isStudioQueueModeEnabled,
  setStudioQueueModeEnabled,
  isGenerating,
  studioQueueState,
  isStudioMultiSpeakerEnabled,
  setStudioRailTab,
  toggleStudioMultiSpeaker,
  isPhone,
  v2RightActiveTab,
  setV2RightActiveTab,
  v2RightPanelOpen,
  setV2RightPanelOpen,
  playerState,
  generatedAudioUrl,
  progress,
  audioPlayerRef,
  handleGenerate,
  handleCancelGeneration,
  generationTiming,
  audioPlayerSessionKey,
  liveAudioChunks,
  settings,
  audioPlayerAutoplayNonce,
  setPlayerState,
  setLiveAudioChunks,
  seenLiveChunkKeysRef,
  syncActiveGatewayIds,
  activeGenerationEngine,
}) => {
  const [isPlayerExpanded, setIsPlayerExpanded] = useState(false);

  return (
    <div className="flex-1 min-h-0 flex flex-col p-3 md:p-6 gap-3 md:gap-6">
      {/* Hidden file input for studio import */}
      <input
        ref={studioImportInputRef}
        type="file"
        className="hidden"
        multiple
        aria-label="Import studio files"
        onChange={handleStudioImportInputChange}
      />
      <div className="flex-1 min-h-0 flex flex-col max-w-5xl mx-auto w-full">
        <div className="flex-1 min-h-0 flex flex-col relative">
          {/* Subtle ambient core glow backing */}
          <div className="absolute inset-10 vf-holographic-core rounded-3xl" />

          <div
            id="studio-editor-area"
            className="flex-1 min-h-0 rounded-2xl flex flex-col overflow-hidden vf-glass-premium vf-glow-card vf-editor-active-glow shadow-[0_15px_45px_rgba(1,5,12,0.7)] z-10"
          >
            {/* Editor Center Area */}
            <div className="flex-1 min-h-0 relative">
              {studioDirectorPreview ? (
                <Suspense
                  fallback={
                    <RouteLoadingFallback
                      variant="panel"
                      label="Loading director preview…"
                    />
                  }
                >
                  <DirectorPreview
                    sourceText={studioDirectorPreview.sourceText}
                    previewText={studioDirectorPreview.previewText}
                    modeLabel={studioDirectorPreview.modeLabel}
                    speakerCount={studioDirectorPreview.castNames.length}
                    patchedLineCount={studioDirectorPreview.patchedLineCount}
                    onApply={handleApplyStudioDirectorPreview}
                    onDiscard={handleDiscardStudioDirectorPreview}
                    {...(studioDirectorPreview.mood
                      ? { mood: studioDirectorPreview.mood }
                      : {})}
                  />
                </Suspense>
              ) : (
                <Suspense
                  fallback={
                    <div className="flex h-full items-center justify-center text-sm text-[color:var(--vf-text-muted)]">
                      Loading editor...
                    </div>
                  }
                >
                  <BlockScriptEditor
                    value={text}
                    mode={studioEditorMode}
                    emotions={EMOTIONS}
                    speakerSuggestions={castSpeakers}
                    onChange={setText}
                    onRawBlurNormalize={normalizeStudioSpeakerHeaders}
                    maxChars={STUDIO_EDITOR_HARD_CAP}
                    directorActionLabel="AI Director"
                    directorActionTitle="Analyze the current text and apply an AI Director pass."
                    onDirectorAction={() => handleDirectorAI(text)}
                    directorActionBusy={isAiWriting}
                    onOverflow={({ maxChars }: { maxChars: number }) => {
                      showToast(
                        `Input is capped at ${maxChars.toLocaleString()} characters.`,
                        "info",
                      );
                    }}
                    onModeChange={setStudioEditorMode}
                    placeholder="Write your script here... Use [Speaker Name]: tags or let AI Director add them."
                    className="h-full bg-transparent text-[color:var(--vf-text)] animate-in fade-in duration-300"
                    isFullscreen={isStudioEditorFullscreen}
                    onToggleFullscreen={() =>
                      setIsStudioEditorFullscreen((current) => !current)
                    }
                    onProofread={(mode) => {
                      void handleProofread(mode);
                    }}
                    isProofreadBusy={isAiWriting}
                    novelLabel="Audio Novel"
                    detectedLang={detectedLang}
                    onImport={() => studioImportInputRef.current?.click()}
                    isImporting={isStudioImporting}
                    onClearText={() => {
                      setText("");
                      setGeneratedAudioUrlManaged(null);
                    }}
                  />
                </Suspense>
              )}
            </div>

            {/* Snap Controls: single compact row inside card at the very bottom */}
            <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2 shrink-0 border-t border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)]/40 backdrop-blur-md z-20">
              <span className="font-mono text-xs text-[color:var(--vf-text-muted)] tabular-nums shrink-0">
                {text.length.toLocaleString()} /{" "}
                {maxCharsPerGeneration.toLocaleString()} chars
              </span>

              <div className="flex items-center gap-1.5">
                {/* Queue Mode */}
                <button
                  type="button"
                  onClick={() =>
                    setStudioQueueModeEnabled(!isStudioQueueModeEnabled)
                  }
                  disabled={
                    isGenerating ||
                    studioQueueState?.items.some(
                      (item: any) =>
                        item.status === "running" || item.status === "cooldown",
                    )
                  }
                  title={`Queue mode: ${isStudioQueueModeEnabled ? "ON" : "OFF"}`}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-bold uppercase tracking-wider transition-all duration-150 disabled:opacity-40 cursor-pointer ${
                    isStudioQueueModeEnabled
                      ? "border-[color:var(--vf-accent-primary)]/35 bg-[color:var(--vf-accent-primary-soft)]/10 text-[color:var(--vf-accent-primary)] shadow-[0_0_8px_var(--vf-accent-primary-glow)]"
                      : "border-[color:var(--vf-border)]/50 bg-[color:var(--vf-surface-soft)]/50 text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] hover:border-[color:var(--vf-border)]"
                  }`}
                >
                  <Clock size={10} className="shrink-0" />
                  <span>Queue {isStudioQueueModeEnabled ? "ON" : "OFF"}</span>
                </button>

                {/* Multi-Speaker */}
                <button
                  type="button"
                  onClick={() => {
                    if (!isStudioMultiSpeakerEnabled) setStudioRailTab("cast");
                    toggleStudioMultiSpeaker();
                  }}
                  title={`Multi-speaker: ${isStudioMultiSpeakerEnabled ? "ON" : "OFF"}`}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-bold uppercase tracking-wider transition-all duration-150 cursor-pointer ${
                    isStudioMultiSpeakerEnabled
                      ? "border-[color:var(--vf-accent-secondary)]/35 bg-[color:var(--vf-accent-secondary-soft)]/10 text-[color:var(--vf-accent-secondary)] shadow-[0_0_8px_var(--vf-accent-secondary-glow)]"
                      : "border-[color:var(--vf-border)]/50 bg-[color:var(--vf-surface-soft)]/50 text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] hover:border-[color:var(--vf-border)]"
                  }`}
                >
                  <Users size={10} className="shrink-0" />
                  <span>
                    Multi-Speaker {isStudioMultiSpeakerEnabled ? "ON" : "OFF"}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* V2 Mobile scrolling controls bar */}
          {isPhone && (
            <div className="relative w-full my-2.5 shrink-0 bg-slate-950/45 border border-white/[0.06] backdrop-blur-xl rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.4),inset_0_1px_1px_rgba(255,255,255,0.05)] overflow-hidden animate-in fade-in duration-350">
              <div className="absolute left-0 top-0 bottom-0 w-6 bg-gradient-to-r from-[#020b16] to-transparent pointer-events-none z-10" />
              <div className="absolute right-0 top-0 bottom-0 w-6 bg-gradient-to-l from-[#020b16] to-transparent pointer-events-none z-10" />

              <div
                className="flex items-center gap-2 overflow-x-auto py-2.5 px-6 shrink-0 scrollbar-none"
                style={{
                  scrollbarWidth: "none",
                  maskImage:
                    "linear-gradient(to right, transparent 0%, #000 16px, #000 calc(100% - 16px), transparent 100%)",
                  WebkitMaskImage:
                    "linear-gradient(to right, transparent 0%, #000 16px, #000 calc(100% - 16px), transparent 100%)",
                }}
              >
                {[
                  {
                    id: "voices" as const,
                    icon: Mic2,
                    label: isStudioMultiSpeakerEnabled ? "Cast" : "Voices",
                  },
                  { id: "presets" as const, icon: Bot, label: "Presets" },
                  { id: "settings" as const, icon: Sliders, label: "Settings" },
                  { id: "mix" as const, icon: Music, label: "Mixing" },
                  { id: "translate" as const, icon: Globe, label: "Translate" },
                  { id: "history" as const, icon: History, label: "History" },
                ].map((tab) => {
                  const isActive =
                    v2RightActiveTab === tab.id && v2RightPanelOpen;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        if (v2RightActiveTab === tab.id && v2RightPanelOpen) {
                          setV2RightPanelOpen(false);
                        } else {
                          setV2RightActiveTab(tab.id);
                          setV2RightPanelOpen(true);
                        }
                      }}
                      className={`vf-rail-tab flex items-center justify-center shrink-0 min-w-[5.5rem] gap-1.5 rounded-xl text-xs whitespace-nowrap transition-all duration-300 transform active:scale-95 border cursor-pointer ${
                        isActive
                          ? "bg-[color:var(--vf-accent-primary)]/15 text-[color:var(--vf-accent-primary)] border-[color:var(--vf-accent-primary)]/45 shadow-[0_0_16px_var(--vf-accent-primary-glow)]"
                          : "bg-[color:var(--vf-surface-soft)]/20 text-[color:var(--vf-text-muted)] border-[color:var(--vf-border)]/30 hover:bg-[color:var(--vf-surface-soft)]/40 hover:text-[color:var(--vf-text)]"
                      }`}
                    >
                      <tab.icon
                        size={13}
                        className={
                          isActive
                            ? "text-[color:var(--vf-accent-primary)] animate-pulse"
                            : "text-[color:var(--vf-text-muted)]"
                        }
                      />
                      <span className="vf-rail-label">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Inline Premium Generation and Playback Capsule Dock */}
          <div
            id="studio-generation-dock"
            className="shrink-0 flex flex-col items-center w-full gap-2.5"
          >
            {/* Collapsible detailed Visual Audio Player (remains mounted to preserve playback stream state) */}
            <div className="w-full relative z-10">
              <Suspense
                fallback={
                  <RouteLoadingFallback
                    variant="inline"
                    label="Loading player…"
                  />
                }
              >
                <div
                  className={cn(
                    "w-full transition-all duration-300 ease-in-out origin-bottom overflow-hidden",
                    isPlayerExpanded
                      ? "max-h-[350px] opacity-100 mb-2.5"
                      : "max-h-0 opacity-0 pointer-events-none",
                  )}
                >
                  <AudioPlayer
                    ref={audioPlayerRef}
                    isVisualHidden={!isPlayerExpanded}
                    audioUrl={generatedAudioUrl}
                    playbackSessionKey={audioPlayerSessionKey}
                    isGenerating={isGenerating}
                    liveChunks={liveAudioChunks}
                    isLiveStreaming={isGenerating || liveAudioChunks.length > 0}
                    autoPlayOnFirstChunk={
                      settings.autoPlayGeneratedAudio !== false
                    }
                    autoPlayGeneratedAudio={
                      settings.autoPlayGeneratedAudio !== false
                    }
                    autoplayNonce={audioPlayerAutoplayNonce}
                    onStateChange={setPlayerState}
                    onReset={() => {
                      setGeneratedAudioUrlManaged(null);
                      setLiveAudioChunks([]);
                      seenLiveChunkKeysRef.current.clear();
                      syncActiveGatewayIds("", "");
                    }}
                    backendBaseUrl="/api/v2"
                    generationEngine={activeGenerationEngine}
                    generationVoiceId={settings.voiceId}
                  />
                </div>
              </Suspense>
            </div>

            <GenerationDock
              status={
                isGenerating
                  ? "generating"
                  : playerState.isBuffering
                    ? "generating"
                    : playerState.isPlaying
                      ? "playing"
                      : playerState.duration > 0
                        ? "paused"
                        : "idle"
              }
              progress={progress}
              audioUrl={generatedAudioUrl}
              queueLength={studioQueueState?.items.length || 0}
              currentTime={playerState.currentTime}
              duration={playerState.duration}
              onSeek={(time) => audioPlayerRef.current?.seek(time)}
              onSaveToDrive={() => audioPlayerRef.current?.saveToDrive()}
              onGenerate={handleGenerate}
              onPlay={() => audioPlayerRef.current?.play()}
              onPause={() => audioPlayerRef.current?.pause()}
              onStop={() => {
                if (isGenerating) {
                  handleCancelGeneration();
                } else {
                  audioPlayerRef.current?.reset();
                }
              }}
              onDownload={() => audioPlayerRef.current?.download()}
              onOpenQueue={() => {
                setV2RightActiveTab("history");
                setV2RightPanelOpen(true);
              }}
              disabled={!text.trim()}
              errorMessage={undefined}
              isInline={true}
              driveNotice={playerState.driveNotice}
              driveNoticeTone={playerState.driveNoticeTone}
              isSavingToDrive={playerState.isSavingToDrive}
              isDownloading={playerState.isDownloading}
              charCount={text.length}
              maxChars={maxCharsPerGeneration}
              isQueueEnabled={isStudioQueueModeEnabled}
              onToggleQueue={() =>
                setStudioQueueModeEnabled(!isStudioQueueModeEnabled)
              }
              queueToggleDisabled={
                isGenerating ||
                !!studioQueueState?.items.some(
                  (item: any) =>
                    item.status === "running" || item.status === "cooldown",
                )
              }
              isMultiSpeakerEnabled={isStudioMultiSpeakerEnabled}
              onToggleMultiSpeaker={() => {
                if (!isStudioMultiSpeakerEnabled) setStudioRailTab("cast");
                toggleStudioMultiSpeaker();
              }}
              isExpanded={isPlayerExpanded}
              onToggleExpand={() => setIsPlayerExpanded(!isPlayerExpanded)}
            />

            {generationTiming && (
              <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-[color:var(--vf-accent-primary)]/90 font-mono mt-1">
                <span className="font-bold uppercase tracking-wider bg-[color:var(--vf-accent-primary)]/10 px-2 py-0.5 rounded text-xs">
                  {generationTiming.mode === "queue" ? "Queue" : "Run"}
                </span>
                <span>
                  First block:{" "}
                  {formatGenerationDuration(
                    generationTiming.timeToFirstAudioMs,
                  )}
                </span>
                <span>
                  Total:{" "}
                  {formatGenerationDuration(generationTiming.totalGenerationMs)}
                </span>
                {generationTiming.mode === "queue" &&
                  generationTiming.partCount && (
                    <span>({generationTiming.partCount} parts)</span>
                  )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
