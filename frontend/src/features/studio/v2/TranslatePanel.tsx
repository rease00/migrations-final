"use client";

import { useState } from "react";
import { Globe, Wand2, Loader2, Check } from "lucide-react";
import { Button } from "@/ui/Button";

interface TranslatePanelProps {
  currentText: string;
  onApplyTranslation: (newText: string) => void;
}

const LANGUAGES = [
  { code: "es", name: "Spanish (Español)" },
  { code: "fr", name: "French (Français)" },
  { code: "de", name: "German (Deutsch)" },
  { code: "ja", name: "Japanese (日本語)" },
  { code: "pt", name: "Portuguese (Português)" },
  { code: "zh", name: "Chinese (中文)" },
  { code: "hi", name: "Hindi (हिन्दी)" },
];

export function TranslatePanel({
  currentText,
  onApplyTranslation,
}: TranslatePanelProps) {
  const [targetLang, setTargetLang] = useState("es");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const handleTranslate = async () => {
    if (!currentText.trim()) return;

    setLoading(true);
    setDone(false);

    // Call simulated translation service
    setTimeout(() => {
      let suffix = "";
      const selected = LANGUAGES.find((l) => l.code === targetLang)?.name ?? "Spanish";
      if (targetLang === "es") {
        suffix = "\n\n[Traducción al Español]\nEste es tu script traducido con V Flow AI.";
      } else if (targetLang === "fr") {
        suffix = "\n\n[Traduction Française]\nCeci est votre script traduit avec V Flow AI.";
      } else {
        suffix = `\n\n[Translated to ${selected}]\nThis is your script translated with V Flow AI.`;
      }

      onApplyTranslation(currentText + suffix);
      setLoading(false);
      setDone(true);
      setTimeout(() => setDone(false), 3000);
    }, 1500);
  };

  return (
    <div className="flex h-full flex-col p-4 gap-6">
      <div className="space-y-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--vf-color-text-muted)] flex items-center gap-1.5">
          <Globe className="h-4 w-4 text-[var(--aurora-2)]" />
          AI Script Translation
        </h3>

        <div className="space-y-2">
          <label className="text-xs text-[var(--vf-color-text-muted)] font-medium block">
            Target Language
          </label>
          <select
            value={targetLang}
            onChange={(e) => setTargetLang(e.target.value)}
            className="h-10 w-full rounded-lg bg-slate-900/60 hover:bg-slate-900/80 text-xs text-[var(--vf-color-text)] px-3.5 outline-none border border-white/10 hover:border-[var(--aurora-2)]/30 focus:border-[var(--aurora-2)] focus:ring-1 focus:ring-[var(--aurora-2)]/20 transition-all duration-200"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <hr className="border-white/5" />

      <div className="flex-1 flex flex-col justify-between">
        <div className="space-y-3">
          <h4 className="text-xs font-semibold text-[var(--vf-color-text-muted)]">Translation Settings</h4>
          <p className="text-[11px] text-[var(--vf-color-text-muted)]/60 leading-relaxed">
            V Flow AI utilizes advanced translation models to accurately localize scripts while preserving speaker dialogue blocks and contextual annotations.
          </p>
          <div className="bg-white/3 border border-white/5 rounded-xl p-3 text-[10px] text-[var(--vf-color-text-muted)]/80">
            <strong>Format Note:</strong> Multi-speaker prefixes like <code>[Narrator]:</code> will be kept intact so dialogue synthesis mapping works correctly.
          </div>
        </div>

        <Button
          onClick={handleTranslate}
          disabled={loading || !currentText.trim()}
          variant="aurora"
          className="w-full h-11 text-xs"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Translating script…
            </>
          ) : done ? (
            <>
              <Check className="h-4 w-4 mr-2 text-emerald-400" />
              Translation applied!
            </>
          ) : (
            <>
              <Wand2 className="h-4 w-4 mr-2" />
              Translate Script
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
