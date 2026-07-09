
import { useState } from "react";
import { useFetcher, useNavigation } from "react-router";
import { Plus, UserCheck, Trash2, Bot } from "lucide-react";
import { Button } from "@/ui/Button";
import { EmptyState } from "@/ui/EmptyState";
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
  const fetcher = useFetcher();
  const isSubmitting = fetcher.state !== "idle";
  const navigation = useNavigation();
  const isRouteLoading = navigation.state === "loading";
  const [name, setName] = useState("");
  const [voiceId, setVoiceId] = useState(VOICES[0]?.id ?? "");
  const [speed, setSpeed] = useState(1.0);
  const [pitch, setPitch] = useState<"Low" | "Medium" | "High">("Medium");
  const [showAdd, setShowAdd] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameTouched, setNameTouched] = useState(false);

  const validateName = (value: string): string | null => {
    if (!value.trim()) return 'Preset name is required.';
    if (value.trim().length < 2) return 'Preset name must be at least 2 characters.';
    return null;
  };

  const handleNameChange = (value: string) => {
    setName(value);
    if (nameTouched) setNameError(validateName(value));
  };

  const handleNameBlur = () => {
    setNameTouched(true);
    setNameError(validateName(name));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nameValidation = validateName(name);
    if (nameValidation) {
      setNameTouched(true);
      setNameError(nameValidation);
      return;
    }
    onCreatePreset({ name, voiceId, speed, pitch });
    setName("");
    setSpeed(1.0);
    setPitch("Medium");
    setShowAdd(false);
    setNameTouched(false);
    setNameError(null);
  };

  const getVoiceName = (id: string) => {
    return VOICES.find((v) => v.id === id)?.name ?? "Unknown Voice";
  };

  return (
    <div className="flex h-full flex-col p-4 gap-4 overflow-y-auto">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--vf-color-text-muted)] flex items-center gap-1.5">
          <Bot className="h-4 w-4 text-[var(--aurora-2)]" aria-hidden="true" />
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
        <fetcher.Form method="post" onSubmit={handleSubmit} className="bg-slate-800 border border-slate-700 rounded-xl p-3.5 space-y-3">
          <h4 className="text-xs font-medium text-[var(--vf-color-text)]">Create Custom Character</h4>

          <div>
            <label className="text-xs text-[var(--vf-color-text-muted)] block mb-1">Character Name</label>
            <input
              type="text"
              name="name"
              required
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              onBlur={handleNameBlur}
              placeholder="e.g. Excited Narrator"
              aria-required="true"
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? 'preset-name-error' : undefined}
              className="h-9 w-full rounded-lg bg-slate-900 px-3 text-xs text-[var(--vf-color-text)] outline-none border border-slate-700 focus:border-cyan-500"
            />
            {nameError && (
              <p id="preset-name-error" role="alert" className="mt-1 text-xs text-rose-400">
                {nameError}
              </p>
            )}
          </div>

          <div>
            <label className="text-xs text-[var(--vf-color-text-muted)] block mb-1">Base Voice</label>
            <select
              name="voiceId"
              value={voiceId}
              onChange={(e) => setVoiceId(e.target.value)}
              className="h-9 w-full rounded-lg bg-slate-900 text-xs text-[var(--vf-color-text)] px-2 outline-none border border-slate-700 hover:border-slate-600 focus:border-cyan-500 transition-colors"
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
              <label className="text-xs text-[var(--vf-color-text-muted)] block mb-1">Speed</label>
              <select
                name="speed"
                value={speed}
                onChange={(e) => setSpeed(parseFloat(e.target.value))}
                className="h-9 w-full rounded-lg bg-slate-900 text-xs text-[var(--vf-color-text)] px-2 outline-none border border-slate-700 hover:border-slate-600 focus:border-cyan-500 transition-colors"
              >
                <option value="0.8">0.8x (Slow)</option>
                <option value="1.0">1.0x (Normal)</option>
                <option value="1.2">1.2x (Fast)</option>
                <option value="1.5">1.5x (Extra Fast)</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-[var(--vf-color-text-muted)] block mb-1">Pitch</label>
              <select
                name="pitch"
                value={pitch}
                onChange={(e) => setPitch(e.target.value as "Low" | "Medium" | "High")}
                className="h-9 w-full rounded-lg bg-slate-900 text-xs text-[var(--vf-color-text)] px-2 outline-none border border-slate-700 hover:border-slate-600 focus:border-cyan-500 transition-colors"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </select>
            </div>
          </div>

          <Button type="submit" variant="aurora" size="sm" className="w-full h-8.5 mt-1 text-xs" disabled={isSubmitting}>
            {isSubmitting ? 'Saving…' : 'Save Preset'}
          </Button>
        </fetcher.Form>
      )}

      <div className="flex-1 space-y-2" aria-busy={isRouteLoading}>
        {presets.length === 0 ? (
          <EmptyState
            icon={<Bot className="h-8 w-8" aria-hidden="true" />}
            title="No presets created yet"
            description="Click the &quot;New&quot; button above to map custom character voices."
            className="py-8"
          />
        ) : (
          presets.map((p) => (
            <div
              key={p.id}
              onClick={() => onApplyPreset(p)}
              className="group relative flex flex-col gap-1 rounded-xl bg-slate-800 border border-slate-700 p-3 text-left hover:border-slate-600 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--vf-color-text)] flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5 text-[var(--aurora-2)]" aria-hidden="true" />
                  {p.name}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeletePreset(p.id);
                  }}
                  className="rounded p-1 text-[var(--vf-color-text-muted)] opacity-0 group-hover:opacity-100 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex flex-wrap gap-x-2 gap-y-1 mt-1 text-xs text-[var(--vf-color-text-muted)]">
                <span className="bg-slate-900 px-1.5 py-0.5 rounded border border-slate-700">Voice: {getVoiceName(p.voiceId)}</span>
                <span className="bg-slate-900 px-1.5 py-0.5 rounded border border-slate-700">Speed: {p.speed}x</span>
                <span className="bg-slate-900 px-1.5 py-0.5 rounded border border-slate-700">Pitch: {p.pitch}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
