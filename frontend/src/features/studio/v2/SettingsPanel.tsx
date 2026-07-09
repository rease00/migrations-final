
import { Sliders, Cpu } from "lucide-react";
import { Slider } from "@/ui/Slider";
import { Select } from "@/ui/Select";
import type { TtsEngineKey } from "@/types";

interface SettingsPanelProps {
  engine: TtsEngineKey;
  onEngineChange: (val: TtsEngineKey) => void;
  speed: number;
  onSpeedChange: (val: number) => void;
  pitch: "Low" | "Medium" | "High";
  onPitchChange: (val: "Low" | "Medium" | "High") => void;
  stability: number;
  onStabilityChange: (val: number) => void;
  styleExaggeration: number;
  onStyleExaggerationChange: (val: number) => void;
}

export function SettingsPanel({
  engine,
  onEngineChange,
  speed,
  onSpeedChange,
  pitch,
  onPitchChange,
  stability,
  onStabilityChange,
  styleExaggeration,
  onStyleExaggerationChange,
}: SettingsPanelProps) {
  return (
    <div className="flex h-full flex-col gap-6 p-4">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--vf-color-text-muted)] flex items-center gap-1.5 mb-4">
          <Cpu className="h-4 w-4 text-[var(--aurora-2)]" aria-hidden="true" />
          Voice Synthesis Engine
        </h3>
        <Select
          value={engine}
          onValueChange={(val) => onEngineChange(val as TtsEngineKey)}
          options={[
            { value: "NOVA", label: "V-Flow AI Prime v3 (Next-Gen)" },
            { value: "PRIME", label: "V-Flow AI Prime v2 (HQ)" },
            { value: "VECTOR", label: "V-Flow AI Vector (Fast)" },
          ]}
        />
      </div>

      <hr className="border-white/5" />

      <div className="flex-1 space-y-6">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--vf-color-text-muted)] flex items-center gap-1.5">
          <Sliders className="h-4 w-4 text-[var(--aurora-2)]" aria-hidden="true" />
          Acoustic Parameters
        </h3>

        {/* Speed / Tempo Slider */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--vf-color-text-muted)] font-medium">Speed / Tempo</span>
            <span className="text-[var(--vf-color-text)] font-semibold tabular-nums bg-white/5 px-2 py-0.5 rounded">
              {speed.toFixed(2)}x
            </span>
          </div>
          <Slider
            value={[speed]}
            min={0.5}
            max={2.0}
            step={0.05}
            onValueChange={(val) => val[0] != null && onSpeedChange(val[0])}
          />
          <p className="text-xs text-[var(--vf-color-text-muted)]/60">
            Adjust the speech delivery speed from slow to extra fast.
          </p>
        </div>

        {/* Pitch selector */}
        <div className="space-y-2">
          <label className="text-xs text-[var(--vf-color-text-muted)] font-medium block">Pitch Profile</label>
          <div className="grid grid-cols-3 gap-1 bg-white/5 p-1 rounded-xl">
            {(["Low", "Medium", "High"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => onPitchChange(p)}
                className={`py-1.5 text-xs font-medium rounded-lg transition-all ${
                  pitch === p
                    ? "bg-[var(--aurora-2)]/15 text-[var(--vf-color-text)] border border-[var(--aurora-2)]/20"
                    : "text-[var(--vf-color-text-muted)] hover:bg-white/5 hover:text-white"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {/* Voice Stability */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--vf-color-text-muted)] font-medium">Stability</span>
            <span className="text-[var(--vf-color-text)] font-semibold tabular-nums bg-white/5 px-2 py-0.5 rounded">
              {Math.round(stability * 100)}%
            </span>
          </div>
          <Slider
            value={[stability]}
            min={0.0}
            max={1.0}
            step={0.05}
            onValueChange={(val) => val[0] != null && onStabilityChange(val[0])}
          />
          <p className="text-xs text-[var(--vf-color-text-muted)]/60">
            Higher values yield consistent monotone, lower values increase expression.
          </p>
        </div>

        {/* Style Exaggeration */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--vf-color-text-muted)] font-medium">Clarity / Style</span>
            <span className="text-[var(--vf-color-text)] font-semibold tabular-nums bg-white/5 px-2 py-0.5 rounded">
              {Math.round(styleExaggeration * 100)}%
            </span>
          </div>
          <Slider
            value={[styleExaggeration]}
            min={0.0}
            max={1.0}
            step={0.05}
            onValueChange={(val) => val[0] != null && onStyleExaggerationChange(val[0])}
          />
          <p className="text-xs text-[var(--vf-color-text-muted)]/60">
            Boosts voice resonance and clarity against backplane noise artifacts.
          </p>
        </div>
      </div>
    </div>
  );
}
