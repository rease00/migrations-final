"use client";

import { useState } from "react";
import { Plus, UserCheck, Trash2, Bot, HelpCircle } from "lucide-react";
import { Button } from "@/ui/Button";
import { VOICES } from "@/constants";

export interface VoicePreset {
  id: string;
  name: string;
  voiceId: string;
  speed: number;
  pitch: "Low" | "Medium" | "High";
}

interface PresetsPanelProps {
  presets: VoicePreset[];
  onCreatePreset: (p: Omit<VoicePreset, "id">) => void;
  onDeletePreset: (id: string) => void;
  onApplyPreset: (preset: VoicePreset) => void;
}

export function PresetsPanel({
  presets,
  onCreatePreset,
  onDeletePreset,
  onApplyPreset,
}: PresetsPanelProps) {
  const [name, setName] = useState("");
  const [voiceId, setVoiceId] = useState(VOICES[0]?.id ?? "");
  const [speed, setSpeed] = useState(1.0);
  const [pitch, setPitch] = useState<"Low" | "Medium" | "High">("Medium");
  const [showAdd, setShowAdd] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreatePreset({ name, voiceId, speed, pitch });
    setName("");
    setSpeed(1.0);
    setPitch("Medium");
    setShowAdd(false);
  };

  const getVoiceName = (id: string) => {
    return VOICES.find((v) => v.id === id)?.name ?? "Unknown Voice";
  };

  return (
    <div className="flex h-full flex-col p-4 gap-4 overflow-y-auto">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--vf-color-text-muted)] flex items-center gap-1.5">
          <Bot className="h-4 w-4 text-[var(--aurora-2)]" />
          Character Presets
        </h3>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setShowAdd(!showAdd)}
          className="h-8 px-2 text-[var(--aurora-2)]"
        >
          {showAdd ? "Cancel" : <Plus className="h-4 w-4 mr-1" />}
          {!showAdd && "New"}
        </Button>
      </div>

      {showAdd && (
        <form onSubmit={handleSubmit} className="bg-white/5 border border-white/10 rounded-xl p-3.5 space-y-3">
          <h4 className="text-xs font-medium text-[var(--vf-color-text)]">Create Custom Character</h4>

          <div>
            <label className="text-[10px] text-[var(--vf-color-text-muted)] block mb-1">Character Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Excited Narrator"
              className="h-9 w-full rounded-lg bg-white/5 px-3 text-xs text-[var(--vf-color-text)] outline-none border border-white/5 focus:ring-1 focus:ring-[var(--aurora-2)]/30"
            />
          </div>

          <div>
            <label className="text-[10px] text-[var(--vf-color-text-muted)] block mb-1">Base Voice</label>
            <select
              value={voiceId}
              onChange={(e) => setVoiceId(e.target.value)}
              className="h-9 w-full rounded-lg bg-slate-900/60 hover:bg-slate-900/80 text-xs text-[var(--vf-color-text)] px-2 outline-none border border-white/10 hover:border-[var(--aurora-2)]/30 focus:border-[var(--aurora-2)] focus:ring-1 focus:ring-[var(--aurora-2)]/20 transition-all duration-200"
            >
              {VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.accent})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-[var(--vf-color-text-muted)] block mb-1">Speed</label>
              <select
                value={speed}
                onChange={(e) => setSpeed(parseFloat(e.target.value))}
                className="h-9 w-full rounded-lg bg-slate-900/60 hover:bg-slate-900/80 text-xs text-[var(--vf-color-text)] px-2 outline-none border border-white/10 hover:border-[var(--aurora-2)]/30 focus:border-[var(--aurora-2)] focus:ring-1 focus:ring-[var(--aurora-2)]/20 transition-all duration-200"
              >
                <option value="0.8">0.8x (Slow)</option>
                <option value="1.0">1.0x (Normal)</option>
                <option value="1.2">1.2x (Fast)</option>
                <option value="1.5">1.5x (Extra Fast)</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] text-[var(--vf-color-text-muted)] block mb-1">Pitch</label>
              <select
                value={pitch}
                onChange={(e) => setPitch(e.target.value as "Low" | "Medium" | "High")}
                className="h-9 w-full rounded-lg bg-slate-900/60 hover:bg-slate-900/80 text-xs text-[var(--vf-color-text)] px-2 outline-none border border-white/10 hover:border-[var(--aurora-2)]/30 focus:border-[var(--aurora-2)] focus:ring-1 focus:ring-[var(--aurora-2)]/20 transition-all duration-200"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </select>
            </div>
          </div>

          <Button type="submit" variant="aurora" size="sm" className="w-full h-8.5 mt-1 text-xs">
            Save Preset
          </Button>
        </form>
      )}

      <div className="flex-1 space-y-2">
        {presets.length === 0 ? (
          <div className="text-center py-8 bg-white/3 rounded-xl border border-dashed border-white/5">
            <Bot className="h-8 w-8 text-white/20 mx-auto mb-2" />
            <p className="text-xs text-[var(--vf-color-text-muted)]">No presets created yet</p>
            <p className="text-[10px] text-[var(--vf-color-text-muted)]/60 mt-1 max-w-[200px] mx-auto">
              Click the "New" button above to map custom characters.
            </p>
          </div>
        ) : (
          presets.map((p) => (
            <div
              key={p.id}
              onClick={() => onApplyPreset(p)}
              className="group relative flex flex-col gap-1 rounded-xl bg-white/5 border border-white/5 p-3 text-left transition-all hover:bg-white/10 hover:border-white/10 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--vf-color-text)] flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5 text-[var(--aurora-2)]" />
                  {p.name}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeletePreset(p.id);
                  }}
                  className="rounded p-1 text-[var(--vf-color-text-muted)] opacity-0 group-hover:opacity-100 hover:text-rose-400 transition-all hover:bg-white/5"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex flex-wrap gap-x-2 gap-y-1 mt-1 text-[10px] text-[var(--vf-color-text-muted)]">
                <span className="bg-white/5 px-1.5 py-0.5 rounded">Voice: {getVoiceName(p.voiceId)}</span>
                <span className="bg-white/5 px-1.5 py-0.5 rounded">Speed: {p.speed}x</span>
                <span className="bg-white/5 px-1.5 py-0.5 rounded">Pitch: {p.pitch}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
