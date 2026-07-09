import React, { Suspense, lazy, type ReactNode } from "react";
import {
  Sliders,
  UploadCloud,
  X,
  ChevronUp,
  ChevronDown,
  Mic2,
  Bot,
  Loader2,
  Sparkles,
  Lock,
  Users,
  Clock,
} from "lucide-react";
import type { VoiceOption } from "@/types";
import { SectionCard } from "@/components/SectionCard";
import { LANGUAGES } from "@/constants";
import {
  STUDIO_CUSTOM_MUSIC_FILE_ACCEPT,
  VOICE_GENERATION_DELAY_NOTICE,
} from "../studioTypes";
import {
  STUDIO_SPEECH_GAIN_MIN,
  STUDIO_SPEECH_GAIN_MAX,
  resolveStudioSpeechGain,
  resolveStudioMusicGain,
  normalizeSpeakerMapKey,
} from "../mainAppHelpers";
import { getEngineDisplayName } from "@services/engineDisplay";
import { useUiStore } from "@/features/workspace/stores/useUiStore";
import { useShallow } from "zustand/react/shallow";
import { useStudioStore } from "@/features/studio/stores/useStudioStore";
import { useUser } from "@/contexts/UserContext";
import { useCharacterUIStore } from "@/features/characters/stores/useCharacterStore";
import { useAudioStore } from "@/features/studio/stores/useAudioStore";

const StudioQueuePanel = lazy(async () => {
  const module = await import("@/components/studio/StudioQueuePanel");
  return { default: module.StudioQueuePanel };
});

interface StudioRailTabsShape {
  listProps: Record<string, unknown>;
  getTabProps: (tabId: string, disabled?: boolean) => Record<string, unknown>;
}

interface StudioControlsPanelProps {
  isDarkUi: boolean;
  isPhone: boolean;
  isDesktop: boolean;
  isNarrowDesktop: boolean;
  isShortPhone: boolean;
  shouldDockStudioPanelBelowEditor: boolean;
  studioRailTabs: StudioRailTabsShape;
  studioRailTabItems: Array<{ id: string; label: string; disabled?: boolean }>;
  getStudioRailTabDotClassName: (
    isActive: boolean,
    isDisabled: boolean,
  ) => string;
  toggleStudioMobilePanel: (panel: string) => void;
  studioMusicTrackOptions: Array<{ id: string; label: string }>;
  customMusicTrackInputRef: React.RefObject<HTMLInputElement | null>;
  clearCustomMusicTrackUpload: () => void;
  handleCustomMusicTrackInputChange: (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => void;
  studioVoiceOptions: VoiceOption[];
  studioFreeVoiceOptions: VoiceOption[];
  studioProVoiceOptions: VoiceOption[];
  resolveVoiceDisplayMeta: (voice: VoiceOption) => { name: string; countryTag: string };
  resolveVoicePersonaLabel: (voice: VoiceOption) => string;
  isVoiceLockedForFreeTier: (engine: string, voice: VoiceOption) => boolean;
  openVoiceConversionForVoiceId: (
    voiceId: string,
    name?: string,
    id?: string,
  ) => void;
  isStudioMultiSpeakerEnabled: boolean;
  hasStudioExplicitMultiSpeakerScript: boolean;
  castSpeakers: string[];
  castVoiceOptions: VoiceOption[];
  castFreeVoiceOptions: VoiceOption[];
  isAutoAssigningCast: boolean;
  autoAssignCastVoices: () => Promise<void>;
  activeScriptLanguageCode: string;
  studioCrewTags: string[];
  resolveMappedVoiceForSpeaker: (speaker: string) => string | undefined;
  enableStudioMultiSpeaker: () => void;
  shouldShowStudioQueuePanel: boolean;
  studioQueueDraftPartCount: number;
  maxCharsPerGeneration: number;
  studioQueueEligible: boolean;
  isStudioQueueModeEnabled: boolean;
  resumeStudioQueue: () => Promise<void>;
  clearStudioQueueState: () => Promise<void>;
  deleteStudioQueueItem: (itemId: string) => Promise<void>;
  retryStudioQueueItem: (itemId: string) => void;
  reorderStudioQueueItems: (items: string[]) => void;
}

export const StudioControlsPanel: React.FC<StudioControlsPanelProps> = ({
  isDarkUi,
  isPhone,
  isDesktop,
  isNarrowDesktop,
  isShortPhone,
  shouldDockStudioPanelBelowEditor,
  studioRailTabs,
  studioRailTabItems,
  getStudioRailTabDotClassName,
  toggleStudioMobilePanel,
  studioMusicTrackOptions,
  customMusicTrackInputRef,
  clearCustomMusicTrackUpload,
  handleCustomMusicTrackInputChange,
  studioVoiceOptions,
  studioFreeVoiceOptions,
  studioProVoiceOptions,
  resolveVoiceDisplayMeta,
  resolveVoicePersonaLabel,
  isVoiceLockedForFreeTier,
  openVoiceConversionForVoiceId,
  isStudioMultiSpeakerEnabled,
  hasStudioExplicitMultiSpeakerScript,
  castSpeakers,
  castVoiceOptions,
  castFreeVoiceOptions,
  isAutoAssigningCast,
  autoAssignCastVoices,
  activeScriptLanguageCode,
  studioCrewTags,
  resolveMappedVoiceForSpeaker,
  enableStudioMultiSpeaker,
  shouldShowStudioQueuePanel,
  studioQueueDraftPartCount,
  maxCharsPerGeneration,
  studioQueueEligible,
  isStudioQueueModeEnabled,
  resumeStudioQueue,
  clearStudioQueueState,
  deleteStudioQueueItem,
  retryStudioQueueItem,
  reorderStudioQueueItems,
}) => {
  const {
    settings,
    setSettings,
    customMusicTrackUpload,
    isGenerating,
    studioMobilePanels,
  } = useStudioStore();
  const { studioRailTab } = useUiStore(
    useShallow((s) => ({ studioRailTab: s.studioRailTab })),
  );
  const { characterLibrary, setShowSubscriptionModal } = useUser();
  const { speakerVcReferenceMap } = useCharacterUIStore();
  const { studioQueueState, studioQueueAudioUrls } = useAudioStore();

  return (
    <>
      {shouldDockStudioPanelBelowEditor && (
        <div className="vf-studio-rail h-fit xl:sticky xl:top-24 xl:self-start">
          <SectionCard className="p-5 rounded-3xl">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4 flex items-center gap-2">
              <Sliders size={13} /> Audio Mix
            </h3>
            <div>
              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs mb-1 font-bold text-gray-700">
                    <span>Speech Speed</span>
                    <span>{settings.speed.toFixed(1)}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.5"
                    max="2.0"
                    step="0.1"
                    value={settings.speed}
                    aria-label="Speech speed"
                    title="Speech speed"
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        speed: parseFloat(e.target.value),
                      }))
                    }
                    className="w-full accent-indigo-600 h-1.5 bg-gray-100 rounded-lg appearance-none"
                  />
                </div>
                <div>
                  <div className="text-xs mb-1 font-bold text-gray-700">
                    TTS Output Language
                  </div>
                  <select
                    value={settings.language}
                    aria-label="TTS output language"
                    title="TTS output language"
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, language: e.target.value }))
                    }
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="Auto">Auto-Detect</option>
                    {LANGUAGES.map((l) => (
                      <option key={l.code} value={l.name}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="text-xs mb-1 font-bold text-gray-700">
                    Background Music Track
                  </div>
                  <select
                    value={settings.musicTrackId}
                    aria-label="Background music track"
                    title="Background music track"
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        musicTrackId: e.target.value,
                      }))
                    }
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {studioMusicTrackOptions.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => customMusicTrackInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                    >
                      <UploadCloud size={12} />
                      <span>
                        {customMusicTrackUpload
                          ? "Replace Upload"
                          : "Upload Music"}
                      </span>
                    </button>
                    {customMusicTrackUpload && (
                      <button
                        type="button"
                        onClick={clearCustomMusicTrackUpload}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                      >
                        <X size={12} />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                  <input
                    ref={customMusicTrackInputRef}
                    type="file"
                    accept={STUDIO_CUSTOM_MUSIC_FILE_ACCEPT}
                    className="hidden"
                    aria-label="Upload background music track"
                    title="Upload background music track"
                    onChange={handleCustomMusicTrackInputChange}
                  />
                  <div className="mt-1 text-xs font-medium text-gray-500">
                    {customMusicTrackUpload
                      ? `Uploaded: ${customMusicTrackUpload.name}`
                      : "Upload an MP3/WAV/M4A/OGG track to use as background music."}
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1 font-bold text-gray-700">
                    <span>Speech Volume</span>
                    <span>
                      {resolveStudioSpeechGain(settings.speechVolume).toFixed(
                        2,
                      )}
                      x
                      <span className="ml-1 text-xs font-semibold text-gray-500">
                        (
                        {Math.round(
                          (resolveStudioSpeechGain(settings.speechVolume) /
                            STUDIO_SPEECH_GAIN_MAX) *
                            100,
                        )}
                        % of max)
                      </span>
                    </span>
                  </div>
                  <input
                    type="range"
                    min={String(STUDIO_SPEECH_GAIN_MIN)}
                    max={String(STUDIO_SPEECH_GAIN_MAX)}
                    step="0.05"
                    value={resolveStudioSpeechGain(settings.speechVolume)}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        speechVolume: parseFloat(e.target.value),
                      }))
                    }
                    aria-label="Speech volume gain"
                    className="w-full accent-indigo-600 h-1.5 bg-gray-100 rounded-lg appearance-none"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1 font-bold text-gray-700">
                    <span>Music Volume</span>
                    <span>
                      {resolveStudioMusicGain(settings.musicVolume).toFixed(2)}x
                      (
                      {Math.round(
                        resolveStudioMusicGain(settings.musicVolume) * 100,
                      )}
                      %)
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={resolveStudioMusicGain(settings.musicVolume)}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        musicVolume: parseFloat(e.target.value),
                      }))
                    }
                    aria-label="Music volume gain"
                    className="w-full accent-indigo-600 h-1.5 bg-gray-100 rounded-lg appearance-none"
                  />
                </div>
              </div>
            </div>
          </SectionCard>
        </div>
      )}
      <div
        className={`vf-studio-rail h-fit ${isPhone ? "space-y-4" : "space-y-5"} ${
          shouldDockStudioPanelBelowEditor
            ? "xl:col-start-1 xl:min-w-0"
            : "xl:sticky xl:top-24 xl:self-start"
        }`}
      >
        {!isDesktop && (
          <SectionCard
            className={isPhone ? "p-3 rounded-2xl" : "p-3 rounded-3xl"}
          >
            <div
              className={
                isPhone
                  ? "vf-scrollbar-invisible flex snap-x snap-proximity flex-nowrap gap-1.5 overflow-x-auto pb-0.5"
                  : "vf-scrollbar-invisible flex flex-nowrap justify-end gap-1.5 overflow-x-auto pb-0.5"
              }
              {...studioRailTabs.listProps}
            >
              {studioRailTabItems.map((tabItem) => {
                const isActive = studioRailTab === tabItem.id;
                const isDisabled = Boolean(tabItem.disabled);
                return (
                  <button
                    key={tabItem.id}
                    type="button"
                    {...studioRailTabs.getTabProps(tabItem.id, isDisabled)}
                    title={
                      isDisabled
                        ? "Voice controls are disabled while Multi-Speaker mode is on. Use Cast."
                        : undefined
                    }
                    className={`inline-flex items-center gap-1.5 rounded-full border font-bold uppercase tracking-wide transition ${isPhone ? "shrink-0 snap-start px-2 py-1 text-xs" : "px-3 py-1.5 text-xs"} ${
                      isActive
                        ? isDarkUi
                          ? "border-cyan-500/45 bg-cyan-500/14 text-[color:var(--vf-accent-primary)]/80"
                          : "border-cyan-300 bg-cyan-50 text-cyan-700"
                        : isDisabled
                          ? isDarkUi
                            ? "cursor-not-allowed border-slate-800 bg-[color:var(--vf-surface)] text-slate-500"
                            : "cursor-not-allowed border-gray-200 bg-gray-100 text-gray-400"
                          : isDarkUi
                            ? "border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] text-[color:var(--vf-text-muted)] hover:border-cyan-500/30 hover:text-[color:var(--vf-accent-primary)]"
                            : "border-gray-200 bg-white text-gray-600 hover:border-cyan-200 hover:text-cyan-700"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 shrink-0 rounded-full ${getStudioRailTabDotClassName(isActive, isDisabled)}`}
                    />
                    <span
                      className={`leading-none ${isDisabled ? "opacity-70" : ""}`}
                    >
                      {tabItem.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </SectionCard>
        )}
        {studioRailTab === "voice" && (
          <div
            className={
              shouldDockStudioPanelBelowEditor
                ? "xl:col-start-1 xl:row-start-1 xl:min-w-0"
                : ""
            }
          >
            <SectionCard
              className={isPhone ? "p-3 rounded-2xl" : "p-5 rounded-3xl"}
            >
              {isPhone ? (
                <div className="flex w-full items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => toggleStudioMobilePanel("speaker")}
                    className="flex min-w-0 flex-1 items-start justify-between gap-3 text-left"
                  >
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">
                        Speaker
                      </h3>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-gray-500">
                          {studioVoiceOptions.length} voices
                        </span>
                      </div>
                    </div>
                    {studioMobilePanels.speaker ? (
                      <ChevronUp size={16} className="text-gray-500" />
                    ) : (
                      <ChevronDown size={16} className="text-gray-500" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openVoiceConversionForVoiceId(
                        settings.voiceId,
                        characterLibrary.find(
                          (char) => char.voiceId === settings.voiceId,
                        )?.name,
                        characterLibrary.find(
                          (char) => char.voiceId === settings.voiceId,
                        )?.id,
                      )
                    }
                    className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-2.5 font-semibold transition ${
                      isPhone
                        ? "h-[44px] min-h-[44px] min-w-[7rem] px-3.5 text-sm"
                        : "h-8 min-w-[4.8rem] text-xs"
                    } ${
                      isDarkUi
                        ? "border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] text-fuchsia-600 hover:border-fuchsia-500/30 hover:bg-fuchsia-500/10"
                        : "border-gray-200 bg-white text-fuchsia-600 hover:border-fuchsia-200 hover:bg-fuchsia-50"
                    }`}
                    title="Clone this speaker with reference audio"
                    aria-label="Clone this speaker with reference audio"
                  >
                    <Mic2 size={13} />
                    <span>Clone</span>
                  </button>
                </div>
              ) : (
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                    Speaker
                  </h3>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-bold ${
                        settings.engine === "VECTOR"
                          ? "text-amber-600"
                          : "text-indigo-600"
                      }`}
                    >
                      {getEngineDisplayName(settings.engine)}
                    </span>
                    <span className="text-xs font-semibold text-gray-500">
                      {studioVoiceOptions.length} voices
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        openVoiceConversionForVoiceId(
                          settings.voiceId,
                          characterLibrary.find(
                            (char) => char.voiceId === settings.voiceId,
                          )?.name,
                          characterLibrary.find(
                            (char) => char.voiceId === settings.voiceId,
                          )?.id,
                        )
                      }
                      className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-2.5 font-semibold transition ${
                        isPhone
                          ? "h-[44px] min-h-[44px] min-w-[7rem] px-3.5 text-sm"
                          : "h-8 min-w-[4.8rem] text-xs"
                      } ${
                        isDarkUi
                          ? "border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] text-fuchsia-600 hover:border-fuchsia-500/30 hover:bg-fuchsia-500/10"
                          : "border-gray-200 bg-white text-fuchsia-600 hover:border-fuchsia-200 hover:bg-fuchsia-50"
                      }`}
                      title="Clone this speaker with reference audio"
                      aria-label="Clone this speaker with reference audio"
                    >
                      <Mic2 size={13} />
                      <span>Clone</span>
                    </button>
                  </div>
                </div>
              )}

              {(!isPhone || studioMobilePanels.speaker) && (
                <>
                  <div
                    className={`mb-3 rounded-2xl border px-3 py-2 text-xs font-medium ${
                      isDarkUi
                        ? "border-amber-500/30 bg-amber-500/10 text-amber-100"
                        : "border-amber-200 bg-amber-50 text-amber-800"
                    }`}
                  >
                    {VOICE_GENERATION_DELAY_NOTICE}
                  </div>
                  <div
                    className={`max-h-60 overflow-y-auto studio-scrollbar space-y-3 pr-1 ${isPhone ? "mt-4 mb-3" : "mb-4"}`}
                  >
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wide text-emerald-600">
                          Free Speakers
                        </span>
                        <span className="text-xs font-semibold text-gray-500">
                          {studioFreeVoiceOptions.length}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {studioFreeVoiceOptions.map((v) => {
                          const isSelected = settings.voiceId === v.id;
                          const voiceMeta = resolveVoiceDisplayMeta(v);
                          return (
                            <button
                              key={v.id}
                              onClick={() =>
                                setSettings((s) => ({ ...s, voiceId: v.id }))
                              }
                              className={`vf-voice-chip ${isSelected ? "vf-voice-chip--active" : ""} flex min-h-[2.85rem] min-w-[7.35rem] max-w-[10rem] items-center gap-2 overflow-hidden rounded-xl border px-2.5 py-2 text-xs font-bold transition-[background-color,border-color,color,box-shadow,transform,opacity,filter] ${isSelected ? "bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-200" : "bg-gray-50 text-gray-600 border-gray-100 hover:bg-gray-100"}`}
                            >
                              <div
                                className={`h-5 w-5 shrink-0 rounded-full flex items-center justify-center ${isSelected ? "bg-white/20" : "bg-gray-200"}`}
                              >
                                {voiceMeta.name[0] || "V"}
                              </div>
                              <div className="min-w-0 flex flex-col items-start leading-tight">
                                <div className="flex w-full items-center gap-1.5">
                                  <span className="truncate">
                                    {voiceMeta.name}
                                  </span>
                                  {voiceMeta.countryTag && (
                                    <span
                                      className={`shrink-0 rounded-full border px-1.5 py-0.5 text-xs font-extrabold leading-none ${isSelected ? "border-white/40 bg-white/15 text-white/90" : "border-gray-300 bg-gray-100 text-gray-600"}`}
                                    >
                                      {voiceMeta.countryTag}
                                    </span>
                                  )}
                                </div>
                                <span
                                  className={`w-full truncate text-xs font-semibold ${isSelected ? "text-white/80" : "text-gray-500"}`}
                                >
                                  {resolveVoicePersonaLabel(v)}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wide text-amber-600">
                          Pro Speakers
                        </span>
                        <span className="text-xs font-semibold text-gray-500">
                          {studioProVoiceOptions.length}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {studioProVoiceOptions.map((v) => {
                          const isSelected = settings.voiceId === v.id;
                          const locked = isVoiceLockedForFreeTier(
                            settings.engine,
                            v,
                          );
                          const voiceMeta = resolveVoiceDisplayMeta(v);
                          return (
                            <button
                              key={v.id}
                              onClick={() => {
                                if (locked) {
                                  setShowSubscriptionModal(true);
                                  return;
                                }
                                setSettings((s) => ({ ...s, voiceId: v.id }));
                              }}
                              className={`vf-voice-chip ${isSelected && !locked ? "vf-voice-chip--active" : ""} flex min-h-[2.85rem] min-w-[7.35rem] max-w-[10rem] items-center gap-2 overflow-hidden rounded-xl border px-2.5 py-2 text-xs font-bold transition-[background-color,border-color,color,box-shadow,transform,opacity,filter] ${locked ? "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100" : isSelected ? "bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-200" : "bg-gray-50 text-gray-600 border-gray-100 hover:bg-gray-100"}`}
                              title={
                                locked ? "Upgrade to use Pro voices" : undefined
                              }
                            >
                              <div
                                className={`h-5 w-5 shrink-0 rounded-full flex items-center justify-center ${isSelected && !locked ? "bg-white/20" : locked ? "bg-amber-200" : "bg-gray-200"}`}
                              >
                                {voiceMeta.name[0] || "V"}
                              </div>
                              <div className="min-w-0 flex flex-col items-start leading-tight">
                                <div className="flex w-full items-center gap-1.5">
                                  <span className="truncate">
                                    {voiceMeta.name}
                                  </span>
                                  {voiceMeta.countryTag && (
                                    <span
                                      className={`shrink-0 rounded-full border px-1.5 py-0.5 text-xs font-extrabold leading-none ${isSelected && !locked ? "border-white/40 bg-white/15 text-white/90" : locked ? "border-amber-300 bg-amber-100 text-amber-700" : "border-gray-300 bg-gray-100 text-gray-600"}`}
                                    >
                                      {voiceMeta.countryTag}
                                    </span>
                                  )}
                                </div>
                                <span
                                  className={`w-full truncate text-xs font-semibold ${locked ? "text-amber-700" : isSelected ? "text-white/80" : "text-gray-500"}`}
                                >
                                  {locked
                                    ? "Pro - Upgrade"
                                    : resolveVoicePersonaLabel(v)}
                                </span>
                              </div>
                              {locked && <Lock size={12} />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </SectionCard>
          </div>
        )}

        {/* Studio Audio Mix */}
        {((isDesktop && !shouldDockStudioPanelBelowEditor) ||
          studioRailTab === "mix") && (
          <div
            className={
              shouldDockStudioPanelBelowEditor
                ? "xl:col-start-2 xl:row-start-2"
                : ""
            }
          >
            <SectionCard
              className={isPhone ? "p-3 rounded-2xl" : "p-5 rounded-3xl"}
            >
              {isPhone ? (
                <button
                  type="button"
                  onClick={() => toggleStudioMobilePanel("mix")}
                  className="flex w-full items-center justify-between gap-3 text-left"
                >
                  <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-400">
                    <Sliders size={13} /> Audio Mix
                  </h3>
                  {studioMobilePanels.mix ? (
                    <ChevronUp size={16} className="text-gray-500" />
                  ) : (
                    <ChevronDown size={16} className="text-gray-500" />
                  )}
                </button>
              ) : (
                <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                  <Sliders size={13} /> Audio Mix
                </h3>
              )}
              {(!isPhone || studioMobilePanels.mix) && (
                <div className={isPhone ? "mt-4" : ""}>
                  <div className="space-y-4">
                    <div>
                      <div className="flex justify-between text-xs mb-1 font-bold text-gray-700">
                        <span>Speech Speed</span>
                        <span>{settings.speed.toFixed(1)}x</span>
                      </div>
                      <input
                        type="range"
                        min="0.5"
                        max="2.0"
                        step="0.1"
                        value={settings.speed}
                        aria-label="Speech speed"
                        title="Speech speed"
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            speed: parseFloat(e.target.value),
                          }))
                        }
                        className="w-full accent-indigo-600 h-1.5 bg-gray-100 rounded-lg appearance-none"
                      />
                    </div>
                    <div>
                      <div className="text-xs mb-1 font-bold text-gray-700">
                        TTS Output Language
                      </div>
                      <select
                        value={settings.language}
                        aria-label="TTS output language"
                        title="TTS output language"
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            language: e.target.value,
                          }))
                        }
                        className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="Auto">Auto-Detect</option>
                        {LANGUAGES.map((l) => (
                          <option key={l.code} value={l.name}>
                            {l.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <div className="text-xs mb-1 font-bold text-gray-700">
                        Background Music Track
                      </div>
                      <select
                        value={settings.musicTrackId}
                        aria-label="Background music track"
                        title="Background music track"
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            musicTrackId: e.target.value,
                          }))
                        }
                        className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        {studioMusicTrackOptions.map((option) => (
                          <option key={option.id} value={option.id}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            customMusicTrackInputRef.current?.click()
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                        >
                          <UploadCloud size={12} />
                          <span>
                            {customMusicTrackUpload
                              ? "Replace Upload"
                              : "Upload Music"}
                          </span>
                        </button>
                        {customMusicTrackUpload && (
                          <button
                            type="button"
                            onClick={clearCustomMusicTrackUpload}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                          >
                            <X size={12} />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>
                      <input
                        ref={customMusicTrackInputRef}
                        type="file"
                        accept={STUDIO_CUSTOM_MUSIC_FILE_ACCEPT}
                        className="hidden"
                        aria-label="Upload background music track"
                        title="Upload background music track"
                        onChange={handleCustomMusicTrackInputChange}
                      />
                      <div className="mt-1 text-xs font-medium text-gray-500">
                        {customMusicTrackUpload
                          ? `Uploaded: ${customMusicTrackUpload.name}`
                          : "Upload an MP3/WAV/M4A/OGG track to use as background music."}
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-xs mb-1 font-bold text-gray-700">
                        <span>Speech Volume</span>
                        <span>
                          {resolveStudioSpeechGain(
                            settings.speechVolume,
                          ).toFixed(2)}
                          x
                          <span className="ml-1 text-xs font-semibold text-gray-500">
                            (
                            {Math.round(
                              (resolveStudioSpeechGain(settings.speechVolume) /
                                STUDIO_SPEECH_GAIN_MAX) *
                                100,
                            )}
                            % of max)
                          </span>
                        </span>
                      </div>
                      <input
                        type="range"
                        min={String(STUDIO_SPEECH_GAIN_MIN)}
                        max={String(STUDIO_SPEECH_GAIN_MAX)}
                        step="0.05"
                        value={resolveStudioSpeechGain(settings.speechVolume)}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            speechVolume: parseFloat(e.target.value),
                          }))
                        }
                        aria-label="Speech volume gain"
                        className="w-full accent-indigo-600 h-1.5 bg-gray-100 rounded-lg appearance-none"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-xs mb-1 font-bold text-gray-700">
                        <span>Music Volume</span>
                        <span>
                          {resolveStudioMusicGain(settings.musicVolume).toFixed(
                            2,
                          )}
                          x (
                          {Math.round(
                            resolveStudioMusicGain(settings.musicVolume) * 100,
                          )}
                          %)
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        value={resolveStudioMusicGain(settings.musicVolume)}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            musicVolume: parseFloat(e.target.value),
                          }))
                        }
                        aria-label="Music volume gain"
                        className="w-full accent-indigo-600 h-1.5 bg-gray-100 rounded-lg appearance-none"
                      />
                    </div>
                  </div>
                </div>
              )}
            </SectionCard>
          </div>
        )}

        {studioRailTab === "cast" && (
          <div
            className={
              shouldDockStudioPanelBelowEditor
                ? "xl:col-start-1 xl:row-start-1 xl:min-w-0"
                : ""
            }
          >
            {isStudioMultiSpeakerEnabled ? (
              <>
                {/* Cast & Crew */}
                <SectionCard
                  className={`${isPhone ? "p-3 rounded-2xl" : "p-4 rounded-3xl"} border animate-in fade-in ${
                    isDarkUi
                      ? "bg-[color:var(--vf-surface-soft)]/80 border-indigo-500/20"
                      : "bg-indigo-50 border-indigo-100"
                  }`}
                >
                  {isPhone ? (
                    <div className="mb-3 flex flex-col gap-2">
                      <div className="flex items-start justify-between gap-3">
                        {studioMobilePanels.cast !== false ? (
                          <button
                            type="button"
                            onClick={() => toggleStudioMobilePanel("cast")}
                            className="flex min-w-0 flex-1 items-start justify-between gap-3 text-left"
                            aria-expanded="true"
                            aria-controls="studio-cast-panel"
                          >
                            <div className="min-w-0">
                              <h3
                                className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wider ${
                                  isDarkUi
                                    ? "text-[color:var(--vf-accent-primary)]"
                                    : "text-indigo-400"
                                }`}
                              >
                                <Bot size={14} /> Cast &amp; Crew
                              </h3>
                              <p
                                className={`mt-1 text-xs font-semibold uppercase tracking-wide ${isDarkUi ? "text-slate-400" : "text-gray-500"}`}
                              >
                                {isStudioMultiSpeakerEnabled
                                  ? `${activeScriptLanguageCode.toUpperCase()} - ${castSpeakers.length} speakers`
                                  : "Disabled"}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {studioCrewTags.length > 0 && (
                                <span
                                  className={`vf-studio-chip shrink-0 border px-2 py-1 text-xs font-bold uppercase tracking-[0.14em] ${
                                    isDarkUi
                                      ? "border-cyan-500/30 bg-[color:var(--vf-surface)] text-[color:var(--vf-accent-primary)]"
                                      : "border-cyan-100 bg-white text-cyan-600"
                                  }`}
                                >
                                  {studioCrewTags.length} crew
                                </span>
                              )}
                              <ChevronUp size={16} className="text-gray-500" />
                            </div>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => toggleStudioMobilePanel("cast")}
                            className="flex min-w-0 flex-1 items-start justify-between gap-3 text-left"
                            aria-expanded="false"
                            aria-controls="studio-cast-panel"
                          >
                            <div className="min-w-0">
                              <h3
                                className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wider ${
                                  isDarkUi
                                    ? "text-[color:var(--vf-accent-primary)]"
                                    : "text-indigo-400"
                                }`}
                              >
                                <Bot size={14} /> Cast &amp; Crew
                              </h3>
                              <p
                                className={`mt-1 text-xs font-semibold uppercase tracking-wide ${isDarkUi ? "text-slate-400" : "text-gray-500"}`}
                              >
                                {isStudioMultiSpeakerEnabled
                                  ? `${activeScriptLanguageCode.toUpperCase()} - ${castSpeakers.length} speakers`
                                  : "Disabled"}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {studioCrewTags.length > 0 && (
                                <span
                                  className={`vf-studio-chip shrink-0 border px-2 py-1 text-xs font-bold uppercase tracking-[0.14em] ${
                                    isDarkUi
                                      ? "border-cyan-500/30 bg-[color:var(--vf-surface)] text-[color:var(--vf-accent-primary)]"
                                      : "border-cyan-100 bg-white text-cyan-600"
                                  }`}
                                >
                                  {studioCrewTags.length} crew
                                </span>
                              )}
                              <ChevronDown
                                size={16}
                                className="text-gray-500"
                              />
                            </div>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={autoAssignCastVoices}
                          disabled={
                            !isStudioMultiSpeakerEnabled ||
                            !hasStudioExplicitMultiSpeakerScript ||
                            isAutoAssigningCast ||
                            castSpeakers.length === 0 ||
                            castVoiceOptions.length === 0
                          }
                          title="Refresh cast from the current text and assign voices"
                          className={`vf-studio-chip inline-flex items-center gap-1 border px-2.5 py-1 text-xs font-bold uppercase tracking-[0.16em] transition ${
                            isDarkUi
                              ? "border-indigo-500/30 bg-[color:var(--vf-surface)] text-[color:var(--vf-accent-primary)] hover:bg-[color:var(--vf-surface-soft)]"
                              : "border-indigo-200 bg-white text-indigo-600 hover:bg-indigo-50"
                          } disabled:opacity-60`}
                        >
                          {isAutoAssigningCast ? (
                            <Loader2 size={11} className="animate-spin" />
                          ) : (
                            <Sparkles size={11} />
                          )}
                          AI Auto
                        </button>
                      </div>
                      {studioMobilePanels.cast === false && (
                        <p
                          className={`text-xs font-medium ${isDarkUi ? "text-slate-400" : "text-gray-500"}`}
                        >
                          Tap to expand cast mappings and reference audio.
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <h3
                        className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wider ${
                          isDarkUi
                            ? "text-[color:var(--vf-accent-primary)]"
                            : "text-indigo-400"
                        }`}
                      >
                        <Bot size={14} /> Cast &amp; Crew
                      </h3>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={autoAssignCastVoices}
                          disabled={
                            !isStudioMultiSpeakerEnabled ||
                            !hasStudioExplicitMultiSpeakerScript ||
                            isAutoAssigningCast ||
                            castSpeakers.length === 0 ||
                            castVoiceOptions.length === 0
                          }
                          title="Refresh cast from the current text and assign voices"
                          className={`vf-studio-chip inline-flex items-center gap-1 border px-2.5 py-1 text-xs font-bold uppercase tracking-[0.16em] transition ${
                            isDarkUi
                              ? "border-indigo-500/30 bg-[color:var(--vf-surface)] text-[color:var(--vf-accent-primary)] hover:bg-[color:var(--vf-surface-soft)]"
                              : "border-indigo-200 bg-white text-indigo-600 hover:bg-indigo-50"
                          } disabled:opacity-60`}
                        >
                          {isAutoAssigningCast ? (
                            <Loader2 size={11} className="animate-spin" />
                          ) : (
                            <Sparkles size={11} />
                          )}
                          AI Auto
                        </button>
                        {studioCrewTags.length > 0 && (
                          <span
                            className={`vf-studio-chip px-2.5 py-1 text-xs font-bold uppercase tracking-[0.14em] ${
                              isDarkUi
                                ? "bg-[color:var(--vf-surface)] text-[color:var(--vf-accent-primary)] border border-cyan-500/30"
                                : "bg-white text-cyan-600 border border-cyan-100"
                            }`}
                          >
                            {studioCrewTags.length} crew
                          </span>
                        )}
                        <span
                          className={`vf-studio-chip px-2.5 py-1 text-xs font-bold uppercase tracking-[0.14em] ${
                            isDarkUi
                              ? "bg-[color:var(--vf-surface)] text-[color:var(--vf-accent-primary)] border border-indigo-500/30"
                              : "bg-white text-indigo-500 border border-indigo-100"
                          }`}
                        >
                          {isStudioMultiSpeakerEnabled
                            ? activeScriptLanguageCode.toUpperCase()
                            : "Disabled"}
                        </span>
                      </div>
                    </div>
                  )}
                  {studioMobilePanels.cast !== false && (
                    <>
                      {!isStudioMultiSpeakerEnabled && (
                        <p className="mb-3 text-xs font-medium text-gray-500">
                          Enable Multi-Speaker Mode to edit cast mappings.
                        </p>
                      )}
                      <div className="space-y-2" id="studio-cast-panel">
                        {castSpeakers.map((speaker) => {
                          const char =
                            characterLibrary.find(
                              (c) =>
                                c.name.toLowerCase() === speaker.toLowerCase(),
                            ) || null;
                          const selectedVoiceId =
                            char?.voiceId ||
                            resolveMappedVoiceForSpeaker(speaker) ||
                            castFreeVoiceOptions[0]?.id ||
                            castVoiceOptions[0]?.id ||
                            "";
                          const speakerMapKey = normalizeSpeakerMapKey(speaker);
                          const speakerVcReference = speakerMapKey
                            ? speakerVcReferenceMap[speakerMapKey]
                            : undefined;
                          const speakerVcReferenceTime =
                            speakerVcReference?.updatedAt
                              ? new Intl.DateTimeFormat(undefined, {
                                  month: "short",
                                  day: "numeric",
                                  hour: "numeric",
                                  minute: "2-digit",
                                }).format(
                                  new Date(speakerVcReference.updatedAt),
                                )
                              : "";
                          const isSpeakerVoicePresetLocked =
                            Boolean(speakerVcReference);
                          return (
                            <div
                              key={speaker}
                              className={`flex flex-nowrap items-center justify-between gap-2 rounded-2xl border p-2 shadow-sm ${
                                isDarkUi
                                  ? "border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)]/80"
                                  : "border-gray-200 bg-white"
                              }`}
                            >
                              <span
                                className={`min-w-0 flex-1 truncate text-xs font-semibold ${isDarkUi ? "text-[color:var(--vf-text)]" : "text-gray-800"}`}
                              >
                                {speaker}
                              </span>
                              <select
                                value={selectedVoiceId}
                                onChange={(e) => {
                                  setSettings((s) => ({
                                    ...s,
                                    voiceId: e.target.value,
                                  }));
                                }}
                                aria-label={`Voice for ${speaker}`}
                                title={`Voice for ${speaker}`}
                                className={`max-w-[9rem] rounded-lg border px-2 py-1 text-xs font-semibold outline-none ${
                                  isDarkUi
                                    ? "border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] text-[color:var(--vf-text)]"
                                    : "border-gray-200 bg-white text-gray-900"
                                }`}
                              >
                                {(castVoiceOptions.length > 0
                                  ? castVoiceOptions
                                  : castFreeVoiceOptions
                                ).map((v) => (
                                  <option key={v.id} value={v.id}>
                                    {resolveVoicePersonaLabel(v)}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() =>
                                  openVoiceConversionForVoiceId(
                                    selectedVoiceId,
                                    char?.name,
                                    char?.id,
                                  )
                                }
                                className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition ${
                                  isDarkUi
                                    ? "border-fuchsia-500/25 bg-fuchsia-500/10 text-fuchsia-600 hover:bg-fuchsia-500/20"
                                    : "border-fuchsia-200 bg-fuchsia-50 text-fuchsia-700 hover:bg-fuchsia-100"
                                }`}
                                title="Clone this voice"
                              >
                                <Mic2 size={10} />
                                Clone
                              </button>
                              {speakerVcReference && (
                                <span
                                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-xs font-bold ${
                                    isDarkUi
                                      ? "bg-cyan-500/15 text-[color:var(--vf-accent-primary)]"
                                      : "bg-cyan-50 text-cyan-700"
                                  }`}
                                  title={`Reference added ${speakerVcReferenceTime}`}
                                >
                                  VC
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                      <div
                        className={`mt-2 text-xs text-center ${isDarkUi ? "text-slate-400" : "text-gray-400"}`}
                      >
                        {!isStudioMultiSpeakerEnabled
                          ? "Single-speaker mode active. Voice is enabled and Cast & Crew is disabled."
                          : "Multi-speaker mode active. Cast & Crew is enabled and Voice is disabled."}
                      </div>
                    </>
                  )}
                </SectionCard>
              </>
            ) : (
              <SectionCard
                className={isPhone ? "p-3 rounded-2xl" : "p-5 rounded-3xl"}
              >
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">
                  Cast &amp; Crew
                </h3>
                <p
                  className={`mt-2 text-xs ${isDarkUi ? "text-[color:var(--vf-text-muted)]" : "text-gray-600"}`}
                >
                  Enable Multi-Speaker Mode from the editor toolbar to configure
                  cast mappings.
                </p>
                <button
                  type="button"
                  onClick={enableStudioMultiSpeaker}
                  className={`mt-3 inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-bold uppercase tracking-wide transition ${
                    isDarkUi
                      ? "border-indigo-500/40 bg-indigo-500/12 text-[color:var(--vf-accent-primary)] hover:bg-indigo-500/18"
                      : "border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                  }`}
                >
                  <Users size={12} />
                  Enable Multi-Speaker
                </button>
              </SectionCard>
            )}
          </div>
        )}

        {studioRailTab === "queue" && shouldShowStudioQueuePanel && (
          <Suspense
            fallback={
              <SectionCard
                className={isPhone ? "p-3 rounded-2xl" : "p-5 rounded-3xl"}
              >
                <div
                  aria-live="polite"
                  aria-atomic="true"
                  className={`text-sm ${isDarkUi ? "text-slate-400" : "text-gray-500"}`}
                >
                  Loading queue...
                </div>
              </SectionCard>
            }
          >
            <StudioQueuePanel
              queueState={studioQueueState}
              draftPartCount={studioQueueDraftPartCount}
              planCap={maxCharsPerGeneration}
              queueEligible={studioQueueEligible}
              isQueueModeEnabled={isStudioQueueModeEnabled}
              isGenerating={isGenerating}
              audioUrls={studioQueueAudioUrls}
              isDarkUi={isDarkUi}
              visualVariant="embedded"
              isPhone={isPhone}
              isOpen={studioMobilePanels.queue}
              onToggleOpen={() => toggleStudioMobilePanel("queue")}
              onResumeQueue={() => {
                void resumeStudioQueue();
              }}
              onClearQueue={() => {
                void clearStudioQueueState();
              }}
              onDeleteItem={(itemId) => {
                void deleteStudioQueueItem(itemId);
              }}
              onRetryItem={retryStudioQueueItem}
              onReorderItems={reorderStudioQueueItems as any}
              queueMode={studioQueueState?.queueMode || 'sequential'}
              batchParallelLimit={studioQueueState?.batchParallelLimit || 3}
              onToggleQueueMode={() => {
                const current = studioQueueState;
                if (!current) return;
                useAudioStore.getState().setStudioQueueState({
                  ...current,
                  queueMode: current.queueMode === 'batch' ? 'sequential' : 'batch',
                });
              }}
              onSetBatchParallelLimit={(limit: number) => {
                const current = studioQueueState;
                if (!current) return;
                useAudioStore.getState().setStudioQueueState({
                  ...current,
                  batchParallelLimit: limit,
                });
              }}
            />
          </Suspense>
        )}
        {studioRailTab === "queue" && !shouldShowStudioQueuePanel && (
          <SectionCard
            className={isPhone ? "p-3 rounded-2xl" : "p-5 rounded-3xl"}
          >
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-400">
              <Clock size={13} /> Queue
            </h3>
            <p
              className={`mt-2 text-xs ${isDarkUi ? "text-[color:var(--vf-text-muted)]" : "text-gray-600"}`}
            >
              Queue panel appears after you turn Queue mode on in the Studio
              editor footer.
            </p>
          </SectionCard>
        )}
      </div>
    </>
  );
};
