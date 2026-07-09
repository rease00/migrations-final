import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import {
  X,
  Mic2,
  Bot,
  Sliders,
  Music,
  Globe,
  History,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";
import { GenerationSettings, ActiveTtsEngineKey } from "@/types";
import { VoicePickerDrawer } from "@/features/studio/v2/VoicePickerDrawer";
import {
  PresetsPanel,
  type VoicePreset,
} from "@/features/studio/v2/PresetsPanel";
import { SettingsPanel as SettingsPanelV2 } from "@/features/studio/v2/SettingsPanel";
import { MixPanel } from "@/features/studio/v2/MixPanel";
import { TranslatePanel } from "@/features/studio/v2/TranslatePanel";
import { HistoryPanel as HistoryPanelV2 } from "@/features/studio/v2/HistoryPanel";

import { useWorkspaceViewport } from "@/shared/ui/useWorkspaceViewport";

interface V2RightPanelProps {
  v2RightPanelOpen: boolean;
  setV2RightPanelOpen: (open: boolean) => void;
  v2RightActiveTab:
    | "voices"
    | "presets"
    | "settings"
    | "mix"
    | "translate"
    | "history";
  setV2RightActiveTab: React.Dispatch<
    React.SetStateAction<
      "voices" | "presets" | "settings" | "mix" | "translate" | "history"
    >
  >;
  settings: GenerationSettings;
  setSettings: React.Dispatch<React.SetStateAction<GenerationSettings>>;
  previewState: any;
  galleryVoicePool: any[];
  handleVoicePreview: (voiceId: string, name: string) => Promise<void>;
  isStudioMultiSpeakerEnabled: boolean;
  characterLibrary: any[];
  openVoiceConversionForVoiceId: (
    voiceId: string,
    speakerName?: string,
    characterId?: string,
  ) => void;
  studioVoiceOptions: any[];
  castSpeakers: any[];
  castVoiceOptions: any[];
  speakerVcReferenceMap: any;
  upsertSpeakerVoiceMapping: (
    speaker: string,
    voiceId: string,
    mapping?: any,
  ) => any;
  isAutoAssigningCast: boolean;
  autoAssignCastVoices: () => void;
  v2Presets: VoicePreset[];
  setV2Presets: React.Dispatch<React.SetStateAction<VoicePreset[]>>;
  handleApplyPreset: (preset: VoicePreset) => void;
  v2Stability: number;
  setV2Stability: (s: number) => void;
  v2StyleExaggeration: number;
  setV2StyleExaggeration: (s: number) => void;
  v2BgMusicVolume: number;
  setV2BgMusicVolume: (v: number) => void;
  customMusicTrackUpload: any;
  setCustomMusicTrackUploadManaged: (upload: any) => void;
  text: string;
  setText: (t: string) => void;
  v2HistoryItems: any[];
  v2DeletedHistoryIds: string[];
  setV2DeletedHistoryIds: React.Dispatch<React.SetStateAction<string[]>>;
  setGeneratedAudioUrlManaged: (url: string | null) => void;
  setV2DockStatus: (status: any) => void;
  activateTtsEngine: (engine: ActiveTtsEngineKey) => Promise<void>;
}

export const V2RightPanel: React.FC<V2RightPanelProps> = ({
  v2RightPanelOpen,
  setV2RightPanelOpen,
  v2RightActiveTab,
  setV2RightActiveTab,
  settings,
  setSettings,
  previewState,
  galleryVoicePool,
  handleVoicePreview,
  isStudioMultiSpeakerEnabled,
  characterLibrary,
  openVoiceConversionForVoiceId,
  studioVoiceOptions,
  castSpeakers,
  castVoiceOptions,
  speakerVcReferenceMap,
  upsertSpeakerVoiceMapping,
  isAutoAssigningCast,
  autoAssignCastVoices,
  v2Presets,
  setV2Presets,
  handleApplyPreset,
  v2Stability,
  setV2Stability,
  v2StyleExaggeration,
  setV2StyleExaggeration,
  v2BgMusicVolume,
  setV2BgMusicVolume,
  customMusicTrackUpload,
  setCustomMusicTrackUploadManaged,
  text,
  setText,
  v2HistoryItems,
  v2DeletedHistoryIds,
  setV2DeletedHistoryIds,
  setGeneratedAudioUrlManaged,
  setV2DockStatus,
  activateTtsEngine,
}) => {
  const shouldReduceMotion = useReducedMotion() ?? false;
  const { isPhone } = useWorkspaceViewport();

  useEffect(() => {
    if (!isPhone || !v2RightPanelOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isPhone, v2RightPanelOpen]);

  const drawerContent = (
    <div className="w-[260px] max-h-[calc(100dvh-80px)] sm:w-[280px] md:w-[300px] lg:w-[320px] xl:w-[360px] 2xl:w-[400px] rounded-2xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] shadow-[0_8px_40px_rgba(0,0,0,0.6)] flex flex-col overflow-hidden">
      <div className="flex items-center justify-between px-3 pt-2.5 pb-2 shrink-0 border-b border-[color:var(--vf-border)]/40">
        <div className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full bg-[color:var(--vf-accent-primary)] animate-pulse" />
          <span className="text-xs font-bold uppercase tracking-wider text-[color:var(--vf-text-muted)]">
            {v2RightActiveTab === "voices"
              ? "VOICES PANEL"
              : `${v2RightActiveTab.toUpperCase()} PANEL`}
          </span>
        </div>
        <button
          id="v2-close-right-panel-desktop"
          onClick={() => setV2RightPanelOpen(false)}
          className="p-1 rounded-lg hover:bg-white/10 text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] transition-all cursor-pointer"
        >
          <X size={16} />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-1.5 pb-10 md:p-2.5 overflow-x-hidden studio-scrollbar">
        {v2RightActiveTab === "voices" && (
          <VoicePickerDrawer
            selectedVoiceId={settings.voiceId}
            onSelectVoice={(id) =>
              setSettings((prev) => ({ ...prev, voiceId: id }))
            }
            previewingVoiceId={previewState?.id || null}
            onPreviewVoice={(voiceId) => {
              const voice = (galleryVoicePool || []).find(
                (v) => v?.id === voiceId,
              );
              void handleVoicePreview(voiceId, voice ? voice.name : "");
            }}
            isMultiSpeaker={isStudioMultiSpeakerEnabled}
            onOpenVoiceClone={(voiceId, speakerName) => {
              const char = (characterLibrary || []).find(
                (c) => c?.name?.toLowerCase() === speakerName?.toLowerCase(),
              );
              openVoiceConversionForVoiceId(voiceId, speakerName, char?.id);
            }}
            voices={studioVoiceOptions}
            castSpeakers={castSpeakers}
            characterLibrary={characterLibrary}
            castVoiceOptions={
              castVoiceOptions && castVoiceOptions.length > 0
                ? castVoiceOptions
                : studioVoiceOptions
            }
            speakerVcReferenceMap={speakerVcReferenceMap}
            onUpdateSpeakerVoice={(speaker, voiceId) => {
              setSettings((prev) => ({
                ...prev,
                speakerMapping: upsertSpeakerVoiceMapping(
                  speaker,
                  voiceId,
                  prev.speakerMapping,
                ),
              }));
            }}
            isAutoAssigningCast={isAutoAssigningCast}
            onAutoAssignCast={autoAssignCastVoices}
          />
        )}
        {v2RightActiveTab === "presets" && (
          <PresetsPanel
            presets={v2Presets}
            onCreatePreset={(newPreset) => {
              const p: VoicePreset = {
                ...newPreset,
                id: String(Date.now()),
              };
              setV2Presets((prev) => [...prev, p]);
            }}
            onDeletePreset={(id) => {
              setV2Presets((prev) => prev.filter((p) => p.id !== id));
            }}
            onApplyPreset={(preset) => {
              handleApplyPreset(preset);
              setV2RightPanelOpen(false);
            }}
          />
        )}
        {v2RightActiveTab === "settings" && (
          <SettingsPanelV2
            engine={settings.engine}
            onEngineChange={activateTtsEngine}
            speed={settings.speed}
            onSpeedChange={(s) =>
              setSettings((prev) => ({ ...prev, speed: s }))
            }
            pitch={settings.pitch as "Medium" | "Low" | "High"}
            onPitchChange={(p) =>
              setSettings((prev) => ({ ...prev, pitch: p }))
            }
            stability={v2Stability}
            onStabilityChange={setV2Stability}
            styleExaggeration={v2StyleExaggeration}
            onStyleExaggerationChange={setV2StyleExaggeration}
          />
        )}
        {v2RightActiveTab === "mix" && (
          <MixPanel
            selectedTrackId={settings.musicTrackId || null}
            onSelectTrack={(id) =>
              setSettings((prev) => ({
                ...prev,
                musicTrackId: id || undefined,
              }))
            }
            volume={v2BgMusicVolume}
            onVolumeChange={setV2BgMusicVolume}
            customMusicTrackUpload={customMusicTrackUpload}
            onUploadCustomTrack={setCustomMusicTrackUploadManaged}
          />
        )}
        {v2RightActiveTab === "translate" && (
          <TranslatePanel
            currentText={text}
            onApplyTranslation={(newText) => {
              setText(newText);
              setV2RightPanelOpen(false);
            }}
          />
        )}
        {v2RightActiveTab === "history" && (
          <HistoryPanelV2
            items={v2HistoryItems.filter(
              (item) => !v2DeletedHistoryIds.includes(item.id),
            )}
            onPlayItem={(item) => {
              setGeneratedAudioUrlManaged(item.audioUrl || null);
              setV2DockStatus("playing");
            }}
            onDeleteItem={(id) => {
              setV2DeletedHistoryIds((prev) => [...prev, id]);
            }}
          />
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop: click-outside backdrop */}
      {!isPhone && v2RightPanelOpen && (
        <div
          className="fixed inset-0 z-30"
          onClick={() => setV2RightPanelOpen(false)}
        />
      )}

      {/* Desktop: Floating detached right sidebar */}
      {!isPhone && (
        <div className="fixed right-0 inset-y-0 z-40 flex items-start md:items-center pointer-events-none">
          <div className="flex items-center gap-3 ml-auto mr-2">
            {/* Drawer Panel */}
            <AnimatePresence>
              {v2RightPanelOpen && (
                <motion.div
                  key={`v2-drawer-${v2RightActiveTab}`}
                  initial={shouldReduceMotion ? { width: 340, opacity: 1 } : { width: 0, opacity: 0 }}
                  animate={{ width: 340, opacity: 1 }}
                  exit={shouldReduceMotion ? { width: 340, opacity: 1 } : { width: 0, opacity: 0 }}
                  transition={shouldReduceMotion ? { duration: 0 } : { type: "spring", bounce: 0, duration: 0.3 }}
                  className="overflow-hidden pointer-events-auto"
                  style={{ transformOrigin: "right center" }}
                >
                  {drawerContent}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Tab Rail */}
            <aside className="pointer-events-auto flex flex-col items-center py-5 gap-2.5 rounded-2xl bg-[color:var(--vf-bg)] border border-[color:var(--vf-border)]/40 shadow-[0_8px_32px_rgba(0,0,0,0.5)] w-14">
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
                const isActive = v2RightActiveTab === tab.id;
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
                    className={`relative flex flex-col items-center justify-center h-10 w-10 rounded-xl transition-all duration-300 transform hover:scale-105 active:scale-95 cursor-pointer ${
                      isActive && v2RightPanelOpen
                        ? "bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)] border border-[color:var(--vf-accent-primary)]/30 shadow-[0_0_12px_var(--vf-accent-primary-glow)]"
                        : "text-slate-400 hover:bg-white/[0.04] hover:text-white"
                    }`}
                    title={tab.label}
                  >
                    <tab.icon
                      className={`h-4 w-4 transition-transform duration-300 ${isActive && v2RightPanelOpen ? "scale-110 drop-shadow-[0_0_6px_var(--vf-accent-primary-glow)]" : ""}`}
                    />
                    <span className="text-xs mt-0.5 font-bold tracking-wide scale-90">
                      {tab.label}
                    </span>
                    {isActive && v2RightPanelOpen && (
                      <motion.div
                        layoutId="activeRailBorder"
                        className="absolute right-0 w-1 h-4 bg-[color:var(--vf-accent-primary)] rounded-l-lg shadow-[0_0_10px_var(--vf-accent-primary-glow)]"
                        transition={shouldReduceMotion ? { duration: 0 } : {
                          type: "spring",
                          stiffness: 320,
                          damping: 25,
                        }}
                      />
                    )}
                  </button>
                );
              })}

              {/* Collapse/Expand Toggle */}
              <div className="mt-auto pt-2 border-t border-[color:var(--vf-border)]/40 w-full flex justify-center">
                <button
                  type="button"
                  onClick={() => setV2RightPanelOpen(!v2RightPanelOpen)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-white/5 hover:text-white transition-all cursor-pointer"
                  title={v2RightPanelOpen ? "Collapse Panel" : "Expand Panel"}
                >
                  {v2RightPanelOpen ? (
                    <ChevronRight size={16} />
                  ) : (
                    <ChevronLeft size={16} />
                  )}
                </button>
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* Mobile Popup (Portaled) */}
      {isPhone &&
        typeof window !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {v2RightPanelOpen && (
              <div className="fixed inset-0 z-[60] flex items-center justify-center pointer-events-none p-3">
                <motion.div
                  initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
                  onClick={() => setV2RightPanelOpen(false)}
                  className="fixed inset-0 bg-black/40 z-30 pointer-events-auto cursor-pointer"
                />
                <motion.div
                  key={`mainapp-v2-popup-${v2RightActiveTab}`}
                  initial={shouldReduceMotion ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={shouldReduceMotion ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
                  transition={shouldReduceMotion ? { duration: 0 } : { type: "spring", damping: 26, stiffness: 240 }}
                  className="relative w-full max-h-[68dvh] h-auto sm:max-h-[72dvh] md:max-h-[76dvh] md:max-w-[420px] lg:max-w-[480px] xl:max-w-[520px] rounded-2xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)]/95 shadow-[0_24px_64px_rgba(0,0,0,0.55)] z-40 flex flex-col overflow-hidden text-[color:var(--vf-text)] pointer-events-auto"
                >
                  <div className="flex items-center justify-between px-3 pt-2.5 pb-2 shrink-0 border-b border-[color:var(--vf-border)]/40 relative">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-2 rounded-full bg-[color:var(--vf-accent-primary)] animate-pulse" />
                      <span className="text-xs font-bold uppercase tracking-wider text-[color:var(--vf-text-muted)]">
                        {v2RightActiveTab === "voices"
                          ? "VOICES PANEL"
                          : `${v2RightActiveTab.toUpperCase()} PANEL`}
                      </span>
                    </div>
                    <button
                      id="v2-close-right-panel"
                      onClick={() => setV2RightPanelOpen(false)}
                      className="p-1 rounded-lg text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] cursor-pointer"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto p-1.5 pb-10 md:p-2.5 overflow-x-hidden studio-scrollbar">
                    {v2RightActiveTab === "voices" && (
                      <VoicePickerDrawer
                        selectedVoiceId={settings.voiceId}
                        onSelectVoice={(id) =>
                          setSettings((prev) => ({ ...prev, voiceId: id }))
                        }
                        previewingVoiceId={previewState?.id || null}
                        onPreviewVoice={(voiceId) => {
                          const voice = (galleryVoicePool || []).find(
                            (v) => v?.id === voiceId,
                          );
                          void handleVoicePreview(
                            voiceId,
                            voice ? voice.name : "",
                          );
                        }}
                        isMultiSpeaker={isStudioMultiSpeakerEnabled}
                        onOpenVoiceClone={(voiceId, speakerName) => {
                          const char = (characterLibrary || []).find(
                            (c) =>
                              c?.name?.toLowerCase() ===
                              speakerName?.toLowerCase(),
                          );
                          openVoiceConversionForVoiceId(
                            voiceId,
                            speakerName,
                            char?.id,
                          );
                        }}
                        voices={studioVoiceOptions}
                        castSpeakers={castSpeakers}
                        characterLibrary={characterLibrary}
                        castVoiceOptions={
                          castVoiceOptions && castVoiceOptions.length > 0
                            ? castVoiceOptions
                            : studioVoiceOptions
                        }
                        speakerVcReferenceMap={speakerVcReferenceMap}
                        onUpdateSpeakerVoice={(speaker, voiceId) => {
                          setSettings((prev) => ({
                            ...prev,
                            speakerMapping: upsertSpeakerVoiceMapping(
                              speaker,
                              voiceId,
                              prev.speakerMapping,
                            ),
                          }));
                        }}
                        isAutoAssigningCast={isAutoAssigningCast}
                        onAutoAssignCast={autoAssignCastVoices}
                      />
                    )}
                    {v2RightActiveTab === "presets" && (
                      <PresetsPanel
                        presets={v2Presets}
                        onCreatePreset={(newPreset) => {
                          const p: VoicePreset = {
                            ...newPreset,
                            id: String(Date.now()),
                          };
                          setV2Presets((prev) => [...prev, p]);
                        }}
                        onDeletePreset={(id) => {
                          setV2Presets((prev) =>
                            prev.filter((p) => p.id !== id),
                          );
                        }}
                        onApplyPreset={(preset) => {
                          handleApplyPreset(preset);
                          setV2RightPanelOpen(false);
                        }}
                      />
                    )}
                    {v2RightActiveTab === "settings" && (
                      <SettingsPanelV2
                        engine={settings.engine}
                        onEngineChange={activateTtsEngine}
                        speed={settings.speed}
                        onSpeedChange={(s) =>
                          setSettings((prev) => ({ ...prev, speed: s }))
                        }
                        pitch={settings.pitch as "Medium" | "Low" | "High"}
                        onPitchChange={(p) =>
                          setSettings((prev) => ({ ...prev, pitch: p }))
                        }
                        stability={v2Stability}
                        onStabilityChange={setV2Stability}
                        styleExaggeration={v2StyleExaggeration}
                        onStyleExaggerationChange={setV2StyleExaggeration}
                      />
                    )}
                    {v2RightActiveTab === "mix" && (
                      <MixPanel
                        selectedTrackId={settings.musicTrackId || null}
                        onSelectTrack={(id) =>
                          setSettings((prev) => ({
                            ...prev,
                            musicTrackId: id || undefined,
                          }))
                        }
                        volume={v2BgMusicVolume}
                        onVolumeChange={setV2BgMusicVolume}
                        customMusicTrackUpload={customMusicTrackUpload}
                        onUploadCustomTrack={setCustomMusicTrackUploadManaged}
                      />
                    )}
                    {v2RightActiveTab === "translate" && (
                      <TranslatePanel
                        currentText={text}
                        onApplyTranslation={(newText) => {
                          setText(newText);
                          setV2RightPanelOpen(false);
                        }}
                      />
                    )}
                    {v2RightActiveTab === "history" && (
                      <HistoryPanelV2
                        items={v2HistoryItems.filter(
                          (item) => !v2DeletedHistoryIds.includes(item.id),
                        )}
                        onPlayItem={(item) => {
                          setGeneratedAudioUrlManaged(item.audioUrl || null);
                          setV2DockStatus("playing");
                        }}
                        onDeleteItem={(id) => {
                          setV2DeletedHistoryIds((prev) => [...prev, id]);
                        }}
                      />
                    )}
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
};
