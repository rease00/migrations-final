"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/ui/cn";
import { spring } from "@/ui/motion";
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
    <div className="flex h-full flex-col p-4 gap-4 studio-scrollbar">
      {/* Header title */}
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--vf-color-text-muted)] flex items-center gap-1.5">
          <Mic2 className="h-4 w-4 text-[var(--aurora-2)]" />
          {isMultiSpeaker ? "Cast & Crew" : "Voices & Casting"}
        </h3>

        {!isMultiSpeaker && onOpenVoiceClone && (
          <button
            type="button"
            onClick={() => onOpenVoiceClone(selectedVoiceId, "Narrator")}
            className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded bg-fuchsia-500/10 border border-fuchsia-500/20 text-fuchsia-400 hover:bg-fuchsia-500/20 transition-all cursor-pointer"
            title="Clone custom reference voice"
          >
            <Sparkles size={11} className="text-fuchsia-400 animate-pulse" />
            <span>Clone Voice</span>
          </button>
        )}
      </div>

      {/* MULTI-SPEAKER CAST PANEL */}
      {isMultiSpeaker ? (
        <div className="flex flex-col gap-4 flex-1 min-h-0">
          {/* AI Auto Assign block */}
          {onAutoAssignCast && (
            <div className="flex items-center justify-between rounded-xl bg-white/5 border border-white/5 p-3">
              <div className="min-w-0">
                <h4 className="text-[11px] font-bold text-[var(--vf-color-text)]">AI Voice Caster</h4>
                <p className="text-[9px] text-[var(--vf-color-text-muted)] mt-0.5">Let AI assign perfectly fitting voices</p>
              </div>
              <button
                type="button"
                onClick={onAutoAssignCast}
                disabled={isAutoAssigningCast || castSpeakers.length === 0}
                className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2.5 py-1.5 rounded-lg bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/30 transition disabled:opacity-50 cursor-pointer"
              >
                {isAutoAssigningCast ? (
                  <Loader2 size={12} className="animate-spin text-indigo-300" />
                ) : (
                  <Sparkles size={12} className="text-indigo-300" />
                )}
                <span>AI Auto</span>
              </button>
            </div>
          )}

          {/* Speakers List */}
          <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 studio-scrollbar">
            {(castSpeakers || []).length === 0 ? (
              <div className="flex flex-col items-center justify-center p-6 text-center border border-dashed border-white/10 rounded-2xl bg-white/5">
                <User size={20} className="text-[var(--vf-color-text-muted)] opacity-60 mb-2" />
                <p className="text-xs font-semibold text-[var(--vf-color-text)]">No Speakers Detected</p>
                <p className="text-[10px] text-[var(--vf-color-text-muted)] mt-1">Add speaker brackets like [Alice] or [Narrator] to your script.</p>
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
                    className="flex flex-col gap-2 rounded-xl bg-white/5 border border-white/5 p-3 hover:border-white/10 transition"
                  >
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1">
                        <span className="truncate block text-xs font-bold text-[var(--vf-color-text)]">
                          {speaker}
                        </span>
                        {speakerVcReference && (
                          <span className="text-[8px] font-semibold text-[var(--vf-color-text-muted)]/70 uppercase">
                            Cloned Voice Active
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {speakerVcReference && (
                          <span className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[8px] font-bold bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 shadow-inner">
                            <ShieldCheck size={9} />
                            VC
                          </span>
                        )}
                        {onOpenVoiceClone && (
                          <button
                            type="button"
                            onClick={() => onOpenVoiceClone(currentMappedId, speaker)}
                            className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-2 py-1 rounded bg-fuchsia-500/10 border border-fuchsia-500/20 text-fuchsia-400 hover:bg-fuchsia-500/20 transition-all cursor-pointer"
                            title={`Clone voice for ${speaker}`}
                          >
                            <Mic2 size={9} />
                            Clone
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={currentMappedId}
                        onChange={(e) => {
                          if (onUpdateSpeakerVoice) {
                            onUpdateSpeakerVoice(speaker, e.target.value);
                          } else {
                            onSelectVoice(e.target.value);
                          }
                        }}
                        className="flex-1 h-8 rounded-lg border border-white/10 bg-[#051322]/80 text-xs font-semibold text-[var(--vf-color-text)] px-2 outline-none focus:ring-1 focus:ring-[var(--aurora-2)]/30"
                      >
                        {(mappedVoiceOptionsList || []).map((v) => (
                          <option key={v.id} value={v.id} className="bg-[#051322] text-[var(--vf-color-text)] font-semibold">
                            {v.name} ({v.gender} · {v.accent})
                          </option>
                        ))}
                      </select>
                      
                      <button
                        type="button"
                        onClick={() => onPreviewVoice(currentMappedId)}
                        className="rounded-lg p-2 bg-white/5 text-[var(--vf-color-text-muted)] hover:bg-white/10 hover:text-[var(--vf-color-text)] transition"
                      >
                        {previewingVoiceId === currentMappedId ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        /* SINGLE SPEAKER VOICE SELECTOR */
        <>
          {/* Selected voice preview */}
          {selectedVoice && (
            <div className="rounded-xl bg-[var(--aurora-2)]/10 border border-[var(--aurora-2)]/15 p-3.5 shadow-sm">
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold shadow",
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
                  <p className="text-[10px] text-[var(--vf-color-text-muted)] mt-0.5">
                    {selectedVoice.accent} {selectedVoice.country ? `· ${selectedVoice.country}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onPreviewVoice(selectedVoice.id)}
                  className="rounded-full p-2 bg-white/5 text-[var(--vf-color-text-muted)] transition-colors hover:bg-white/10 hover:text-[var(--vf-color-text)]"
                >
                  {previewingVoiceId === selectedVoice.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Search + filter panel */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--vf-color-text-muted)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search voices by name, accent…"
                className="h-9 w-full rounded-lg bg-white/5 pl-8.5 pr-8 text-xs text-[var(--vf-color-text)] placeholder:text-[var(--vf-color-text-muted)]/50 outline-none border border-white/5 focus:ring-1 focus:ring-[var(--aurora-2)]/30"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--vf-color-text-muted)] hover:text-[var(--vf-color-text)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Gender filter tabs */}
            <div className="flex items-center justify-between">
              <div className="flex gap-1">
                {(["All", "Male", "Female"] as GenderFilter[]).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGenderFilter(g)}
                    className={cn(
                      "rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all border border-transparent",
                      genderFilter === g
                        ? "bg-white/10 text-[var(--vf-color-text)] border-white/5"
                        : "text-[var(--vf-color-text-muted)] hover:text-white hover:bg-white/5",
                    )}
                  >
                    {g}
                  </button>
                ))}
              </div>
              <span className="text-[10px] tabular-nums text-[var(--vf-color-text-muted)]/70">
                {filtered.length} voices
              </span>
            </div>
          </div>

          {/* Voice list */}
          <div className="flex-1 space-y-1 overflow-y-auto pr-1 studio-scrollbar">
            {filtered.length === 0 ? (
              <div className="text-center py-6 text-xs text-[var(--vf-color-text-muted)]">
                No matching voices found
              </div>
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
                      "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-all border cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-[var(--aurora-2)]/30",
                      isSelected
                        ? "bg-[var(--aurora-2)]/15 border-[var(--aurora-2)]/25 text-[var(--vf-color-text)]"
                        : "bg-transparent border-transparent text-[var(--vf-color-text-muted)] hover:bg-white/5 hover:text-white",
                    )}
                  >
                    <div
                      className={cn(
                        "flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                        voice.gender === "Female"
                          ? "bg-pink-500/15 text-pink-300"
                          : "bg-blue-500/15 text-blue-300",
                      )}
                    >
                      {voice.name.charAt(0)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold">{voice.name}</p>
                      <p className="truncate text-[10px] opacity-60 mt-0.5">
                        {voice.accent} {voice.country ? `· ${voice.country}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPreviewVoice(voice.id);
                      }}
                      className="shrink-0 rounded-full p-1.5 opacity-60 hover:opacity-100 transition-opacity hover:bg-white/5 text-[var(--vf-color-text-muted)] hover:text-white"
                    >
                      {isPreviewing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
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
