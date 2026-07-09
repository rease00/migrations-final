
import { useMemo, useState } from "react";
import { useNavigation } from "react-router";
import { motion } from "motion/react";
import { cn } from "@/ui/cn";
import { spring } from "@/ui/motion";
import { EmptyState } from "@/ui/EmptyState";
import { Mic2, Play, Search, X, Loader2, Sparkles, User, ShieldCheck } from "lucide-react";
import { VOICES } from "@/constants";

interface VoiceOption {
  id: string;
  name: string;
  gender: string;
  accent: string;
  country?: string;
  engine?: string;
  geminiVoiceName?: string;
}

interface VoicePickerDrawerProps {
  // Common props
  selectedVoiceId: string;
  onSelectVoice: (voiceId: string) => void;
  previewingVoiceId: string | null;
  onPreviewVoice: (voiceId: string) => void;
  isMultiSpeaker?: boolean;
  onOpenVoiceClone?: (voiceId: string, speakerName?: string) => void;

  // Custom dynamic voice pool
  voices?: VoiceOption[];

  // Multi-speaker specific props
  castSpeakers?: string[];
  characterLibrary?: any[];
  castVoiceOptions?: VoiceOption[];
  speakerVcReferenceMap?: Record<string, any>;
  onUpdateSpeakerVoice?: (speaker: string, voiceId: string) => void;
  isAutoAssigningCast?: boolean;
  onAutoAssignCast?: () => void;
}

type GenderFilter = "All" | "Male" | "Female";

export function VoicePickerDrawer({
  selectedVoiceId,
  onSelectVoice,
  previewingVoiceId,
  onPreviewVoice,
  isMultiSpeaker = false,
  onOpenVoiceClone,
  voices,
  castSpeakers = [],
  characterLibrary = [],
  castVoiceOptions = [],
  speakerVcReferenceMap = {},
  onUpdateSpeakerVoice,
  isAutoAssigningCast = false,
  onAutoAssignCast,
}: VoicePickerDrawerProps) {
  const [search, setSearch] = useState("");
  const [genderFilter, setGenderFilter] = useState<GenderFilter>("All");
  const navigation = useNavigation();
  const isRouteLoading = navigation.state === "loading";

  // Determine active voice pool
  const voicePool = useMemo(() => {
    return voices && voices.length > 0 ? voices : (VOICES as VoiceOption[]);
  }, [voices]);

  const filtered = useMemo(() => {
    let result = voicePool;
    if (genderFilter !== "All") {
      result = result.filter((v) => v.gender === genderFilter);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (v) =>
          v.name.toLowerCase().includes(q) ||
          v.accent.toLowerCase().includes(q) ||
          (v.country || "").toLowerCase().includes(q),
      );
    }
    return result;
  }, [voicePool, search, genderFilter]);

  const selectedVoice = voicePool.find((v) => v.id === selectedVoiceId);

  // Helper to normalize speaker key for reference lookup
  const normalizeSpeakerKey = (name: string) => {
    return String(name || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  };

  return (
    <div className="flex h-full flex-col p-2.5 gap-2.5 studio-scrollbar">
      {/* Header title */}
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--vf-color-text-muted)] flex items-center gap-1.5">
          <Mic2 className="h-3.5 w-3.5 text-[var(--aurora-2)]" aria-hidden="true" />
          {isMultiSpeaker ? "Cast & Crew" : "Voices & Casting"}
        </h3>

        {!isMultiSpeaker && onOpenVoiceClone && (
          <button
            type="button"
            onClick={() => onOpenVoiceClone(selectedVoiceId, "Narrator")}
            className="flex items-center gap-1 text-xs font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-fuchsia-500/10 border border-fuchsia-500/20 text-fuchsia-400 hover:bg-fuchsia-500/20 transition-all cursor-pointer"
            title="Clone custom reference voice"
          >
            <Sparkles size={10} className="text-fuchsia-400 animate-pulse" aria-hidden="true" />
            <span>Clone Voice</span>
          </button>
        )}
      </div>

      {/* MULTI-SPEAKER CAST PANEL */}
      {isMultiSpeaker ? (
        <div className="flex flex-col gap-2 flex-1 min-h-0">
          {/* Header + count */}
          <div className="flex items-center justify-between px-0.5">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--vf-color-text-muted)]/80">
              {castSpeakers.length > 0
                ? `Showing up to 5 of ${castSpeakers.length} speaker${castSpeakers.length === 1 ? "" : "s"}`
                : "Speakers"}
            </span>
            {castSpeakers.length > 5 && (
              <span className="text-xs font-semibold text-[var(--vf-color-text-muted)]/60 uppercase tracking-wider">
                Scroll ↓
              </span>
            )}
          </div>
          {/* AI Auto Assign block */}
          {onAutoAssignCast && (
            <div className="flex items-center justify-between rounded-lg bg-white/5 border border-white/5 p-2">
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-[var(--vf-color-text)]">AI Voice Caster</h4>
                <p className="text-xs text-[var(--vf-color-text-muted)] mt-0.5">Let AI assign perfectly fitting voices</p>
              </div>
              <button
                type="button"
                onClick={onAutoAssignCast}
                disabled={isAutoAssigningCast || castSpeakers.length === 0}
                className="flex items-center gap-1 text-xs font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/30 transition disabled:opacity-50 cursor-pointer"
              >
                {isAutoAssigningCast ? (
                  <Loader2 size={10} className="animate-spin text-indigo-300" aria-hidden="true" />
                ) : (
                  <Sparkles size={10} className="text-indigo-300" aria-hidden="true" />
                )}
                <span>AI Auto</span>
              </button>
            </div>
          )}

          {/* Speakers List — shows ~5, rest scroll */}
          <div
            className="flex-1 min-h-0 overflow-y-auto pr-0.5 studio-scrollbar"
            style={{ scrollbarGutter: "stable" }}
          >
            <div className="flex flex-col gap-1.5 pb-1">
              {(castSpeakers || []).length === 0 ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex flex-col items-center justify-center p-3 text-center border border-dashed border-white/10 rounded-xl bg-white/5"
                >
                  <User size={14} className="text-[var(--vf-color-text-muted)] opacity-60 mb-1.5" aria-hidden="true" />
                  <p className="text-xs font-semibold text-[var(--vf-color-text)]">No Speakers Detected</p>
                  <p className="text-xs text-[var(--vf-color-text-muted)] mt-1">Add speaker brackets like [Alice] or [Narrator] to your script.</p>
                </div>
              ) : (
                (castSpeakers || []).map((speaker) => {
                  const char = (characterLibrary || []).find((c) => c?.name?.toLowerCase() === speaker?.toLowerCase()) || null;
                  const activeVoiceId = char?.voiceId || onUpdateSpeakerVoice ? undefined : selectedVoiceId;

                  // Retrieve mapped voice option
                  const mappedVoiceOptionsList = (castVoiceOptions && castVoiceOptions.length > 0) ? castVoiceOptions : (voicePool || []);
                  const currentMappedId = char?.voiceId || mappedVoiceOptionsList[0]?.id || "";

                  const speakerKey = normalizeSpeakerKey(speaker);
                  const speakerVcReference = speakerVcReferenceMap ? speakerVcReferenceMap[speakerKey] : undefined;

                  return (
                    <div
                      key={speaker}
                      className="flex flex-col gap-1 rounded-lg bg-white/[0.04] border border-white/[0.06] p-2 hover:bg-white/[0.07] hover:border-white/15 transition-colors"
                    >
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1">
                        <span className="truncate block text-xs font-bold text-[var(--vf-color-text)]">
                          {speaker}
                        </span>
                        {speakerVcReference && (
                          <span className="text-xs font-semibold text-[var(--vf-color-text-muted)]/70 uppercase">
                            Cloned Voice Active
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {speakerVcReference && (
                          <span className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-bold bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 shadow-inner">
                            <ShieldCheck size={9} aria-hidden="true" />
                            VC
                          </span>
                        )}
                        {onOpenVoiceClone && (
                          <button
                            type="button"
                            onClick={() => onOpenVoiceClone(currentMappedId, speaker)}
                            className="flex items-center gap-0.5 text-xs font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-fuchsia-500/10 border border-fuchsia-500/20 text-fuchsia-400 hover:bg-fuchsia-500/20 transition-all cursor-pointer"
                            title={`Clone voice for ${speaker}`}
                          >
                            <Mic2 size={8} aria-hidden="true" />
                            Clone
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <select
                        value={currentMappedId}
                        onChange={(e) => {
                          if (onUpdateSpeakerVoice) {
                            onUpdateSpeakerVoice(speaker, e.target.value);
                          } else {
                            onSelectVoice(e.target.value);
                          }
                        }}
                        className="flex-1 h-6 min-w-0 rounded-md border border-white/10 bg-black/40 text-xs font-semibold text-[var(--vf-color-text)] px-1.5 outline-none focus:ring-1 focus:ring-[var(--vf-accent-primary)]/40 cursor-pointer"
                      >
                        {(mappedVoiceOptionsList || []).map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name} ({v.gender} · {v.accent})
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => onPreviewVoice(currentMappedId)}
                        className="shrink-0 rounded-md p-1 bg-white/5 text-[var(--vf-color-text-muted)] hover:bg-white/10 hover:text-[var(--vf-color-text)] transition"
                        title="Preview voice"
                      >
                        {previewingVoiceId === currentMappedId ? (
                          <Loader2 className="h-2.5 w-2.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Play className="h-2.5 w-2.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
            </div>
          </div>
        </div>
      ) : (
        /* SINGLE SPEAKER VOICE SELECTOR */
        <>
          {/* Selected voice preview */}
          {selectedVoice && (
            <div className="rounded-lg bg-[var(--aurora-2)]/10 border border-[var(--aurora-2)]/15 p-2 shadow-sm">
              <div className="flex items-center gap-2">
                <div
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold shadow",
                    selectedVoice.gender === "Female"
                      ? "bg-pink-500/20 text-pink-300 border border-pink-500/10"
                      : "bg-blue-500/20 text-blue-300 border border-blue-500/10",
                  )}
                >
                  {selectedVoice.name.charAt(0)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-[var(--vf-color-text)]">
                    {selectedVoice.name}
                  </p>
                  <p className="text-xs text-[var(--vf-color-text-muted)] mt-0.5">
                    {selectedVoice.accent} {selectedVoice.country ? `· ${selectedVoice.country}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onPreviewVoice(selectedVoice.id)}
                  className="rounded-full p-1.5 bg-white/5 text-[var(--vf-color-text-muted)] transition-colors hover:bg-white/10 hover:text-[var(--vf-color-text)]"
                >
                  {previewingVoiceId === selectedVoice.id ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Play className="h-3 w-3" />
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Search + filter panel */}
          <div className="space-y-1.5">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[var(--vf-color-text-muted)]" aria-hidden="true" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search voices by name, accent…"
                className="h-7 w-full rounded-md bg-white/5 pl-7 pr-7 text-xs text-[var(--vf-color-text)] placeholder:text-[var(--vf-color-text-muted)]/50 outline-none border border-white/5 focus:ring-1 focus:ring-[var(--aurora-2)]/30"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--vf-color-text-muted)] hover:text-[var(--vf-color-text)]"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            {/* Gender filter tabs */}
            <div className="flex items-center justify-between">
              <div className="flex gap-0.5">
                {(["All", "Male", "Female"] as GenderFilter[]).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGenderFilter(g)}
                    className={cn(
                      "rounded-md px-2 py-0.5 text-xs font-semibold transition-all border border-transparent",
                      genderFilter === g
                        ? "bg-white/10 text-[var(--vf-color-text)] border-white/5"
                        : "text-[var(--vf-color-text-muted)] hover:text-white hover:bg-white/5",
                    )}
                  >
                    {g}
                  </button>
                ))}
              </div>
              <span className="text-xs tabular-nums text-[var(--vf-color-text-muted)]/70">
                {filtered.length} voices
              </span>
            </div>
          </div>

          {/* Voice list */}
          <div
            className="flex-1 space-y-1 overflow-y-auto pr-1 studio-scrollbar"
            aria-busy={isRouteLoading}
          >
            {filtered.length === 0 ? (
              <EmptyState
                icon={<Search className="h-8 w-8" aria-hidden="true" />}
                title={voicePool.length === 0 ? "No voices available" : "No matching voices"}
                description={
                  voicePool.length === 0
                    ? "Voice library is empty right now. Try refreshing or adding voices from your cloned voice set."
                    : "Try a different search term or reset the gender filter."
                }
                className="py-6"
              />
            ) : (
              filtered.map((voice) => {
                const isSelected = voice.id === selectedVoiceId;
                const isPreviewing = previewingVoiceId === voice.id;

                return (
                  <motion.div
                    key={voice.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectVoice(voice.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectVoice(voice.id);
                      }
                    }}
                    whileTap={{ scale: 0.98 }}
                    transition={spring.press}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-all border cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-[var(--aurora-2)]/30",
                      isSelected
                        ? "bg-[var(--aurora-2)]/15 border-[var(--aurora-2)]/25 text-[var(--vf-color-text)]"
                        : "bg-transparent border-transparent text-[var(--vf-color-text-muted)] hover:bg-white/5 hover:text-white",
                    )}
                  >
                    <div
                      className={cn(
                        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                        voice.gender === "Female"
                          ? "bg-pink-500/15 text-pink-300"
                          : "bg-blue-500/15 text-blue-300",
                      )}
                    >
                      {voice.name.charAt(0)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold">{voice.name}</p>
                      <p className="truncate text-xs opacity-60 mt-0.5">
                        {voice.accent} {voice.country ? `· ${voice.country}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPreviewVoice(voice.id);
                      }}
                      className="shrink-0 rounded-full p-1 opacity-60 hover:opacity-100 transition-opacity hover:bg-white/5 text-[var(--vf-color-text-muted)] hover:text-white"
                    >
                      {isPreviewing ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Play className="h-3 w-3" />
                      )}
                    </button>
                  </motion.div>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
}
