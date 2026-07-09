
import { useCallback, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { Card } from "@/ui/Card";
import { cn } from "@/ui/cn";
import { fadeIn } from "@/ui/motion";
import { AlignLeft, Columns, Sparkles, Trash2, Clock } from "lucide-react";
import type { StudioEditorMode } from "@/types";

interface EditorPaneProps {
  text: string;
  onChange: (text: string) => void;
  editorMode: StudioEditorMode;
  onEditorModeChange: (mode: StudioEditorMode) => void;
  disabled?: boolean;
}

const PLACEHOLDER = `Type or paste your script here…

For multi-speaker, use the format:
[Speaker Name]: Their dialogue text here.
[Narrator]: Description or narration.`;

const MAX_CHARS = 100_000;

export function EditorPane({
  text,
  onChange,
  editorMode,
  onEditorModeChange,
  disabled = false,
}: EditorPaneProps) {
  const shouldReduceMotion = useReducedMotion() ?? false;
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [isFocused, setIsFocused] = useState(false);
  const [proofreading, setProofreading] = useState(false);

  const charCount = text.length;
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;

  const handleChange = useCallback(
    (e: ChangeEvent<HTMLTextAreaElement>) => {
      const val = e.target.value;
      if (val.length <= MAX_CHARS) {
        onChange(val);
      }
    },
    [onChange],
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Tab") {
        e.preventDefault();
        const ta = textareaRef.current;
        if (!ta) return;
        const start = ta.selectionStart;
        const end = ta.selectionEnd;
        const newVal = text.substring(0, start) + "  " + text.substring(end);
        onChange(newVal);
        requestAnimationFrame(() => {
          ta.selectionStart = ta.selectionEnd = start + 2;
        });
      }
    },
    [text, onChange],
  );

  const handleInsertPause = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const pauseTag = '<pause time="1.0s"/>';
    const newVal = text.substring(0, start) + pauseTag + text.substring(end);
    onChange(newVal);
    requestAnimationFrame(() => {
      ta.focus();
      ta.selectionStart = ta.selectionEnd = start + pauseTag.length;
    });
  };

  const handleClear = () => {
    onChange("");
  };

  const handleProofread = () => {
    if (!text.trim()) return;
    setProofreading(true);
    setTimeout(() => {
      // Simple mock correction: capitalize sentences or remove multiple double spaces
      let cleaned = text.replace(/\s\s+/g, ' ');
      onChange(cleaned);
      setProofreading(false);
    }, 1200);
  };

  return (
    <Card elevation={2} className="flex flex-1 flex-col overflow-hidden bg-white/[0.02] border border-white/5 rounded-2xl min-h-[460px] shadow-2xl">
      {/* Dynamic Workspace Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 px-4 py-2.5 bg-white/[0.01]">
        <div className="flex items-center gap-1.5 bg-white/5 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => onEditorModeChange("raw")}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-semibold transition-all flex items-center gap-1.5",
              editorMode === "raw"
                ? "bg-white/10 text-white shadow-sm"
                : "text-[var(--vf-color-text-muted)] hover:text-white",
            )}
          >
            <AlignLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Script Editor
          </button>
          <button
            type="button"
            onClick={() => onEditorModeChange("blocks")}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-semibold transition-all flex items-center gap-1.5",
              editorMode === "blocks"
                ? "bg-white/10 text-white shadow-sm"
                : "text-[var(--vf-color-text-muted)] hover:text-white",
            )}
          >
            <Columns className="h-3.5 w-3.5" aria-hidden="true" />
            Visual Blocks
          </button>
        </div>

        {/* Actions panel */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={disabled || !text.trim()}
            onClick={handleInsertPause}
            className="h-8.5 rounded-lg px-2.5 bg-white/5 hover:bg-white/10 text-xs font-semibold text-[var(--vf-color-text-muted)] hover:text-white transition-all flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Clock className="h-3.5 w-3.5 text-[var(--aurora-2)]" aria-hidden="true" />
            Insert Pause
          </button>

          <button
            type="button"
            disabled={disabled || !text.trim() || proofreading}
            onClick={handleProofread}
            className="h-8.5 rounded-lg px-2.5 bg-white/5 hover:bg-white/10 text-xs font-semibold text-[var(--vf-color-text-muted)] hover:text-white transition-all flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Sparkles className={`h-3.5 w-3.5 text-[var(--aurora-2)] ${proofreading ? "animate-spin" : ""}`} aria-hidden="true" />
            {proofreading ? "Proofreading…" : "AI Proofread"}
          </button>

          <button
            type="button"
            disabled={disabled || !text.trim()}
            onClick={handleClear}
            className="h-8.5 rounded-lg px-2.5 bg-white/5 hover:bg-rose-500/10 text-[var(--vf-color-text-muted)] hover:text-rose-400 text-xs font-semibold transition-all flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
      </div>

      {/* Editor Canvas */}
      <div className="relative flex-1 flex flex-col min-h-[380px]">
        {editorMode === "raw" ? (
          <textarea
            ref={textareaRef}
            aria-label="Studio script editor"
            value={text}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            disabled={disabled}
            placeholder={PLACEHOLDER}
            spellCheck={false}
            className={cn(
              "flex-1 w-full resize-none bg-transparent p-5 font-mono text-sm leading-relaxed",
              "text-white placeholder:text-[var(--vf-color-text-muted)]/30",
              "outline-none",
              disabled && "cursor-not-allowed opacity-50",
            )}
          />
        ) : (
          <div className="flex-1 p-5 overflow-y-auto space-y-3 bg-white/[0.01]">
            {text.split("\n\n").map((block, idx) => {
              const matches = block.match(/^\[([^\]]+)\]:\s*([\s\S]*)$/);
              const speakerName = matches ? matches[1] : "Narrator";
              const dialogText = matches ? matches[2] : block;

              if (!block.trim()) return null;

              return (
                <div key={idx} className="flex gap-4 bg-white/3 border border-white/5 rounded-xl p-4 transition-all hover:bg-white/5 hover:border-white/10">
                  <div className="w-24 shrink-0 font-sans text-xs font-bold text-[var(--aurora-2)] truncate">
                    {speakerName}
                  </div>
                  <div className="flex-1 font-mono text-xs text-[var(--vf-color-text)] whitespace-pre-wrap">
                    {dialogText}
                  </div>
                </div>
              );
            })}

            {!text.trim() && (
              <div className="text-center py-10">
                <Columns className="h-8 w-8 text-white/20 mx-auto mb-2" />
                <p className="text-xs text-[var(--vf-color-text-muted)]">No blocks structured yet</p>
                <p className="text-xs text-[var(--vf-color-text-muted)]/50 mt-1 max-w-[240px] mx-auto">
                  Type your script in Editor using the format: <code>[Speaker]: dialogue</code> to generate visual drag blocks.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Glow focused indicator */}
        <AnimatePresence>
          {isFocused && (
            <motion.div
              {...fadeIn}
              transition={shouldReduceMotion ? { duration: 0 } : fadeIn.transition}
              className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-[var(--aurora-2)]/20 shadow-[inset_0_0_12px_rgba(56,232,208,0.03)]"
            />
          )}
        </AnimatePresence>
      </div>

      {/* Footer stats bar */}
      <div className="flex items-center justify-end px-4 py-2 border-t border-white/5 bg-white/[0.01]">
        <span className="text-xs font-mono tabular-nums text-[var(--vf-color-text-muted)]/70">
          {wordCount.toLocaleString()} words · {charCount.toLocaleString()}/{MAX_CHARS.toLocaleString()} chars
        </span>
      </div>
    </Card>
  );
}

