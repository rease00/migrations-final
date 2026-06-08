import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GripVertical, Loader2, Plus, Sparkles, Trash2, Wand2, Undo, Redo } from 'lucide-react';
import { ScriptBlock, ScriptBlockType, StudioEditorMode } from '@/types';
import {
  createEmptyDialogueBlock,
  createEmptyDirectionBlock,
  createEmptySfxBlock,
  normalizeScriptBlocks,
  parseScriptToBlocks,
  serializeBlocksToScript,
} from '@services/scriptBlocks';
import { ProofreadCluster } from '@/components/ProofreadCluster';

/**
 * Expressive TTS cue-tag description suggestions.
 * These are natural-language descriptions that Gemini and other TTS engines
 * understand to produce more nuanced, expressive speech.
 */
const TTS_CUE_SUGGESTIONS: string[] = [
  // Delivery style
  'speaks slowly and deliberately',
  'speaks quickly and excitedly',
  'pauses before answering',
  'trails off mid-sentence',
  'voice breaks with emotion',
  'speaks in hushed tones',
  'raises voice dramatically',
  'speaks through gritted teeth',
  'voice trembles slightly',
  'breathless and urgent',
  'measured and careful',
  'explosive outburst',
  // Emotional texture
  'barely holding back tears',
  'forced cheerfulness',
  'cold and detached',
  'warm and reassuring',
  'seething with anger',
  'overwhelmed with joy',
  'hollow and defeated',
  'barely concealed contempt',
  'genuine surprise',
  'deep resignation',
  'brimming with hope',
  'haunted and distant',
  // Narrative / cinematic
  'intimate confession',
  'epic proclamation',
  'mysterious and cryptic',
  'darkly sardonic',
  'tender and vulnerable',
  'commanding authority',
  'playful and teasing',
  'reverent and solemn',
  'conspiratorial whisper',
  'thunderous declaration',
];

interface BlockScriptEditorProps {
  value: string;
  mode: StudioEditorMode;
  emotions: string[];
  speakerSuggestions?: string[];
  onChange: (nextValue: string) => void;
  onRawBlurNormalize?: (source: string) => string;
  maxChars?: number;
  onOverflow?: (info: { maxChars: number }) => void;
  onModeChange: (mode: StudioEditorMode) => void;
  assistantActionLabel?: string;
  assistantActionTitle?: string;
  onAssistantAction?: () => void;
  directorActionLabel?: string;
  directorActionTitle?: string;
  onDirectorAction?: () => void;
  directorActionBusy?: boolean;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onProofread?: (mode: 'grammar' | 'flow' | 'novel') => void;
  isProofreadBusy?: boolean;
  novelLabel?: string;
  detectedLang?: string | null;
  onImport?: () => void;
  isImporting?: boolean;
  onClearText?: () => void;
}

const clampIndex = (index: number, length: number): number => (
  Math.max(0, Math.min(Math.max(0, length - 1), index))
);

const createBlockByType = (type: ScriptBlockType): ScriptBlock => {
  if (type === 'sfx') return createEmptySfxBlock();
  if (type === 'direction') return createEmptyDirectionBlock();
  return createEmptyDialogueBlock();
};

const DEVANAGARI_REGEX = /[\u0900-\u097F]/u;

export const BlockScriptEditor: React.FC<BlockScriptEditorProps> = ({
  value,
  mode,
  emotions,
  speakerSuggestions = [],
  onChange,
  onRawBlurNormalize,
  maxChars,
  onOverflow,
  onModeChange,
  assistantActionLabel = 'Assistant',
  assistantActionTitle = 'Open creative assistant',
  onAssistantAction,
  directorActionLabel = 'AI Director',
  directorActionTitle = 'Analyze the current text and apply AI Director tags.',
  onDirectorAction,
  directorActionBusy = false,
  placeholder = 'Write your script here...',
  className = '',
  disabled = false,
  isFullscreen: _isFullscreen = false,
  onToggleFullscreen,
  onProofread,
  isProofreadBusy = false,
  novelLabel = 'Audio Novel',
  detectedLang,
  onImport,
  isImporting,
  onClearText,
}) => {
  const [blocks, setBlocks] = useState<ScriptBlock[]>(() => {
    const parsed = parseScriptToBlocks(value);
    return parsed.length > 0 ? parsed : [createEmptyDialogueBlock()];
  });
  const [activeBlockId, setActiveBlockId] = useState<string>('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const lastSerializedRef = useRef<string>('');
  const hasDevanagari = DEVANAGARI_REGEX.test(String(value || ''));

  // Undo/Redo history states
  const [historyState, setHistoryState] = useState<{ stack: string[]; index: number }>(() => ({
    stack: [value],
    index: 0,
  }));
  const isUpdatingFromHistory = useRef(false);
  const historyTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastIncomingValueRef = useRef(value);

  // Push a new state into the undo/redo history
  const pushHistory = (nextValue: string, immediate = false) => {
    if (historyTimeoutRef.current) {
      clearTimeout(historyTimeoutRef.current);
      historyTimeoutRef.current = null;
    }

    const performPush = () => {
      setHistoryState((prev) => {
        if (nextValue === prev.stack[prev.index]) return prev;
        const newStack = prev.stack.slice(0, prev.index + 1);
        newStack.push(nextValue);
        if (newStack.length > 50) newStack.shift();
        return {
          stack: newStack,
          index: newStack.length - 1,
        };
      });
    };

    if (immediate) {
      performPush();
    } else {
      historyTimeoutRef.current = setTimeout(performPush, 800);
    }
  };

  const handleUndo = () => {
    if (historyState.index > 0) {
      const prevIndex = historyState.index - 1;
      const nextVal = historyState.stack[prevIndex];
      if (typeof nextVal === 'string') {
        setHistoryState(prev => ({ ...prev, index: prevIndex }));
        isUpdatingFromHistory.current = true;
        onChange(nextVal);
      }
    }
  };

  const handleRedo = () => {
    if (historyState.index < historyState.stack.length - 1) {
      const nextIndex = historyState.index + 1;
      const nextVal = historyState.stack[nextIndex];
      if (typeof nextVal === 'string') {
        setHistoryState(prev => ({ ...prev, index: nextIndex }));
        isUpdatingFromHistory.current = true;
        onChange(nextVal);
      }
    }
  };

  useEffect(() => {
    return () => {
      if (historyTimeoutRef.current) {
        clearTimeout(historyTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (value !== lastIncomingValueRef.current) {
      if (value !== lastSerializedRef.current) {
        // External update
        const isAIBusy = isProofreadBusy || directorActionBusy || isImporting;
        if (isAIBusy) {
          pushHistory(value, true);
        } else {
          // Script swapped by parent (e.g. loaded a new chapter)
          setHistoryState({
            stack: [value],
            index: 0,
          });
        }
      }
      lastIncomingValueRef.current = value;
    }
  }, [value, isProofreadBusy, directorActionBusy, isImporting]);

  const emotionOptions = useMemo(() => {
    const dedup = new Set<string>();
    const out: string[] = [];
    emotions.forEach((item) => {
      const token = String(item || '').trim();
      if (!token) return;
      const key = token.toLowerCase();
      if (dedup.has(key)) return;
      dedup.add(key);
      out.push(token);
    });
    if (!dedup.has('neutral')) out.unshift('Neutral');
    return out;
  }, [emotions]);

  useEffect(() => {
    const nextBlocks = parseScriptToBlocks(value);
    const normalizedIncoming = serializeBlocksToScript(nextBlocks);
    
    if (normalizedIncoming === lastSerializedRef.current) return;

    // If we're in Raw mode, we debounce the block-sync to avoid re-parsing invalid tags while typing
    if (mode === 'raw') {
      const timer = setTimeout(() => {
        setBlocks(nextBlocks.length > 0 ? nextBlocks : [createEmptyDialogueBlock()]);
        lastSerializedRef.current = normalizedIncoming;
      }, 300);
      return () => clearTimeout(timer);
    } else {
      setBlocks(nextBlocks.length > 0 ? nextBlocks : [createEmptyDialogueBlock()]);
      lastSerializedRef.current = normalizedIncoming;
    }
  }, [value, mode]);

  const commitBlocks = (nextBlocks: ScriptBlock[]) => {
    const normalized = normalizeScriptBlocks(nextBlocks);
    setBlocks(normalized);
    const nextScript = serializeBlocksToScript(normalized);
    lastSerializedRef.current = nextScript;
    onChange(nextScript);
    pushHistory(nextScript, false);
  };

  const handleRawChange = (nextValue: string) => {
    const maxCharsLimit = Math.max(0, Number(maxChars || 0));
    if (maxCharsLimit > 0 && nextValue.length > maxCharsLimit) {
      onOverflow?.({ maxChars: maxCharsLimit });
      const sliced = nextValue.slice(0, maxCharsLimit);
      onChange(sliced);
      pushHistory(sliced, false);
      return;
    }
    onChange(nextValue);
    pushHistory(nextValue, false);
  };

  const handleRawBlur = () => {
    if (!onRawBlurNormalize) return;
    const normalized = onRawBlurNormalize(value);
    if (normalized !== value) {
      onChange(normalized);
    }
  };

  const updateBlock = (blockId: string, patch: Partial<ScriptBlock>) => {
    const next = blocks.map((row) => {
      if (row.id !== blockId) return row;
      return { ...row, ...patch };
    });
    commitBlocks(next);
  };

  const updateCueTags = (blockId: string, cueText: string) => {
    const cueTags = cueText
      .split(',')
      .map((item) => String(item || '').trim())
      .filter(Boolean);
    const next = blocks.map((row) => {
      if (row.id !== blockId) return row;
      return {
        ...row,
        emotion: {
          ...row.emotion,
          cueTags,
        },
      };
    });
    commitBlocks(next);
  };

  const addBlock = (type: ScriptBlockType, index?: number) => {
    const nextBlock = createBlockByType(type);
    const insertionIndex = typeof index === 'number'
      ? clampIndex(index, blocks.length + 1)
      : blocks.length;
    const next = [...blocks];
    next.splice(insertionIndex, 0, nextBlock);
    setActiveBlockId(nextBlock.id);
    setMenuOpen(false);
    commitBlocks(next);
  };

  const removeBlock = (blockId: string) => {
    const filtered = blocks.filter((row) => row.id !== blockId);
    if (filtered.length === 0) {
      const fallback = createEmptyDialogueBlock();
      setActiveBlockId(fallback.id);
      commitBlocks([fallback]);
      return;
    }
    setActiveBlockId(filtered[0]?.id || '');
    commitBlocks(filtered);
  };

  const moveBlock = (sourceIndex: number, targetIndex: number) => {
    if (sourceIndex === targetIndex) return;
    const safeSource = clampIndex(sourceIndex, blocks.length);
    const safeTarget = clampIndex(targetIndex, blocks.length);
    const next = [...blocks];
    const [moved] = next.splice(safeSource, 1);
    if (!moved) return;
    next.splice(safeTarget, 0, moved);
    commitBlocks(next);
  };

  const commandInsertIndex = useMemo(() => {
    if (!activeBlockId) return blocks.length;
    const index = blocks.findIndex((row) => row.id === activeBlockId);
    return index >= 0 ? index + 1 : blocks.length;
  }, [activeBlockId, blocks]);

  return (
    <div className={`vf-block-editor relative flex h-full min-h-0 flex-col ${className}`}>
      {/* ── Unified Toolbar: True Single Row ── */}
      <div className="vf-block-editor__header vf-block-editor__header--compact flex items-center border-b border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-muted)]/80 backdrop-blur-md px-2 py-1.5 gap-1 sm:px-3 sm:py-2 sm:gap-1.5 md:px-4 md:py-2.5 md:gap-2 lg:px-5 lg:gap-2.5 xl:px-6 xl:py-3 xl:gap-3 overflow-hidden">
        {/* ── LEFT GROUP: Mode toggle + Undo/Redo + Audio Novel + Add Block ── */}
        <div className="flex items-center gap-1 sm:gap-1.5 md:gap-2 shrink-0">

          {/* Mode Toggle (Blocks / Raw) */}
          <div className="vf-block-editor__mode-toggle inline-flex items-center gap-0.5 rounded-lg md:rounded-xl border border-[color:var(--vf-border)]/50 p-0.5 md:p-0.5 bg-[color:var(--vf-surface-soft)]/40 shadow-inner shrink-0">
            <button
              type="button"
              onClick={() => onModeChange('blocks')}
              className={`vf-block-editor__mode-btn rounded-md md:rounded-lg px-1.5 py-0.5 md:px-2 md:py-1 text-xs sm:text-xs md:text-xs font-bold transition-all duration-200 ${
                mode === 'blocks'
                  ? 'bg-gradient-to-r from-[color:var(--vf-accent-primary)] to-[color:var(--vf-accent-secondary)] text-white shadow-md'
                  : 'text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)]'
              }`}
            >
              Blocks
            </button>
            <button
              type="button"
              onClick={() => onModeChange('raw')}
              className={`vf-block-editor__mode-btn rounded-md md:rounded-lg px-1.5 py-0.5 md:px-2 md:py-1 text-xs sm:text-xs md:text-xs font-bold transition-all duration-200 ${
                mode === 'raw'
                  ? 'bg-gradient-to-r from-[color:var(--vf-accent-primary)] to-[color:var(--vf-accent-secondary)] text-white shadow-md'
                  : 'text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)]'
              }`}
            >
              Raw
            </button>
          </div>

          {/* Undo / Redo — icon-only pill */}
          <div className="flex items-center gap-0.5 rounded-lg md:rounded-xl border border-[color:var(--vf-border)]/50 p-0.5 md:p-0.5 bg-[color:var(--vf-surface-soft)]/40 shrink-0">
            <button
              type="button"
              onClick={handleUndo}
              disabled={historyState.index <= 0 || disabled}
              className="p-1 md:p-1.5 rounded-md md:rounded-lg hover:bg-[color:var(--vf-surface-soft)]/80 text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] disabled:opacity-20 disabled:hover:bg-transparent transition-all duration-200 active:scale-90"
              title="Undo (Ctrl+Z)"
              aria-label="Undo change"
            >
              <Undo className="h-3 w-3 md:h-3.5 md:w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={historyState.index >= historyState.stack.length - 1 || disabled}
              className="p-1 md:p-1.5 rounded-md md:rounded-lg hover:bg-[color:var(--vf-surface-soft)]/80 text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] disabled:opacity-20 disabled:hover:bg-transparent transition-all duration-200 active:scale-90"
              title="Redo (Ctrl+Y)"
              aria-label="Redo change"
            >
              <Redo className="h-3 w-3 md:h-3.5 md:w-3.5" />
            </button>
          </div>

          {/* Thin divider */}
          <div className="w-px h-3 md:h-4 bg-[color:var(--vf-border)]/40 shrink-0" />

          {/* Audio Novel — icon + label on sm+, icon-only on xs */}
          {onProofread && (
            <ProofreadCluster
              isBusy={isProofreadBusy}
              onProofread={onProofread}
              novelLabel={novelLabel}
              showOnlyNovel={true}
            />
          )}

          {/* Quick Insert / Add block buttons (only in Blocks mode) */}
          {mode === 'blocks' && (
            <div className="relative flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="vf-block-editor__quick rounded-lg md:rounded-xl border border-[color:var(--vf-border)]/50 bg-[color:var(--vf-surface-soft)]/20 px-1.5 py-0.5 sm:px-2 sm:py-1 md:px-2.5 md:py-1 text-xs sm:text-xs md:text-xs font-bold text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] hover:bg-[color:var(--vf-surface-soft)]/55 transition-all duration-200"
                title="Add block (+)"
              >
                <Plus className="inline h-2.5 w-2.5 md:h-3 md:w-3 md:mr-0.5" />
                <span className="hidden sm:inline">Add</span>
              </button>
              {menuOpen && (
                <div className="vf-block-editor__menu absolute left-0 top-9 z-20 w-40 rounded-xl border border-[color:var(--vf-border)]/50 p-1 shadow-2xl bg-[color:var(--vf-surface-muted)]/95 backdrop-blur-xl">
                  {([
                    { type: 'dialogue', label: 'Dialogue' },
                    { type: 'sfx', label: 'SFX' },
                    { type: 'direction', label: 'Direction' },
                  ] as Array<{ type: ScriptBlockType; label: string }>).map((option) => (
                    <button
                      key={option.type}
                      type="button"
                      onClick={() => addBlock(option.type, commandInsertIndex)}
                      className="vf-block-editor__menu-item flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] hover:bg-[color:var(--vf-surface-soft)]/50 transition-all duration-150"
                    >
                      <span>{option.label}</span>
                      {option.type === 'dialogue' && <Sparkles size={11} className="vf-block-editor__spark text-[color:var(--vf-accent-primary)]" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── SPACER ── */}
        <div className="flex-1 min-w-0" />

        {/* ── RIGHT GROUP: Assistant + AI Director (main weapon) + lang + Import + Clear ── */}
        <div className="flex items-center gap-1 sm:gap-1.5 md:gap-2 shrink-0">

          {/* AI Assistant — hidden on xs to save space */}
          {onAssistantAction && (
            <button
              type="button"
              onClick={onAssistantAction}
              disabled={disabled}
              className="hidden sm:flex vf-toolbar-action items-center gap-1 rounded-lg md:rounded-xl px-2 py-1 md:px-2.5 md:py-1.5 text-xs md:text-xs lg:text-xs font-semibold text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] hover:bg-[color:var(--vf-surface-soft)]/50 transition-all duration-200 border border-transparent hover:border-[color:var(--vf-border)]/50"
              title={assistantActionTitle}
              aria-label={assistantActionLabel}
            >
              <Sparkles aria-hidden="true" className="h-3 w-3 md:h-3.5 md:w-3.5 shrink-0 text-[color:var(--vf-accent-primary)]" />
              <span>{assistantActionLabel}</span>
            </button>
          )}

          {/* AI Director — The Main Weapon. Always visible, full glory */}
          {onDirectorAction && (
            <div className="vf-studio-director-cluster shrink-0" title={directorActionTitle}>
              <button
                type="button"
                onClick={onDirectorAction}
                disabled={disabled || directorActionBusy}
                className="relative overflow-hidden group flex items-center gap-1 sm:gap-1.5 px-2.5 py-1 sm:px-3 sm:py-1.5 md:px-4 md:py-2 rounded-full text-xs sm:text-xs md:text-xs font-extrabold text-white bg-gradient-to-r from-[color:var(--vf-accent-primary)] via-[color:var(--vf-accent-secondary)] to-[color:var(--vf-accent-tertiary)] shadow-[0_0_14px_var(--vf-accent-primary-glow)] hover:shadow-[0_0_22px_var(--vf-accent-primary-glow)] border border-[color:var(--vf-accent-primary)]/30 transition-all duration-300 hover:scale-[1.03] active:scale-[0.97] disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap"
                title={directorActionTitle}
                aria-label={directorActionLabel}
              >
                {/* Animated glowing overlay */}
                <span className="absolute inset-0 w-full h-full bg-gradient-to-r from-[color:var(--vf-accent-tertiary)] via-[color:var(--vf-accent-secondary)] to-[color:var(--vf-accent-primary)] opacity-0 group-hover:opacity-100 transition-opacity duration-500 ease-in-out" />
                <span className="relative flex items-center gap-1 sm:gap-1.5">
                  {directorActionBusy ? (
                    <Loader2 className="h-2.5 w-2.5 sm:h-3 sm:w-3 animate-spin shrink-0" />
                  ) : (
                    <Wand2 className="h-2.5 w-2.5 sm:h-3 sm:w-3 shrink-0 text-[color:var(--vf-accent-primary-soft)] group-hover:rotate-12 transition-transform duration-300" />
                  )}
                  <span>{directorActionLabel}</span>
                  {!directorActionBusy && (
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[color:var(--vf-accent-primary)]" />
                    </span>
                  )}
                </span>
              </button>
            </div>
          )}

          {/* Language tag — hidden on xs */}
          {detectedLang && (
            <span className="hidden sm:inline vf-toolbar-tag text-xs md:text-xs font-bold border border-[color:var(--vf-border)]/50 px-1.5 py-0.5 md:px-2 md:py-1 rounded md:rounded-md uppercase text-[color:var(--vf-text-muted)] bg-[color:var(--vf-surface-soft)]/30">
              {detectedLang}
            </span>
          )}

          {/* Thin divider before utility actions */}
          {(onImport || onClearText) && (
            <div className="w-px h-3 md:h-4 bg-[color:var(--vf-border)]/40 hidden sm:block shrink-0" />
          )}

          {/* Import — icon+text on sm+, icon-only on xs */}
          {onImport && (
            <button
              type="button"
              onClick={onImport}
              disabled={isImporting || isProofreadBusy}
              className="vf-toolbar-action flex items-center gap-1 rounded-lg md:rounded-xl border border-[color:var(--vf-border)]/50 bg-[color:var(--vf-surface-soft)]/40 px-1.5 py-0.5 sm:px-2 sm:py-1 md:px-2.5 md:py-1.5 text-xs sm:text-xs md:text-xs lg:text-xs font-semibold text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] hover:bg-[color:var(--vf-surface-soft)]/70 transition-all duration-200"
              title="Import local files"
            >
              {isImporting ? (
                <Loader2 className="h-2.5 w-2.5 md:h-3 md:w-3 animate-spin" />
              ) : (
                <span className="text-xs md:text-xs leading-none">&#8679;</span>
              )}
              <span className="hidden sm:inline">{isImporting ? 'Importing…' : 'Import'}</span>
            </button>
          )}

          {/* Clear — icon-only compact button */}
          {onClearText && (
            <button
              type="button"
              onClick={() => {
                pushHistory(value, true);
                onClearText();
              }}
              className="p-1 md:p-1.5 lg:p-2 rounded-lg md:rounded-xl border border-[color:var(--vf-border)]/50 hover:border-rose-500/20 bg-[color:var(--vf-surface-soft)]/20 text-[color:var(--vf-text-muted)] hover:text-rose-400 hover:bg-rose-500/10 transition-all duration-200 active:scale-95 shrink-0"
              title="Clear script"
              aria-label="Clear studio script"
            >
              <Trash2 className="h-3 w-3 md:h-3.5 md:w-3.5" />
            </button>
          )}
        </div>
      </div>

      {mode === 'raw' ? (
        <textarea
          value={value}
          onChange={(event) => handleRawChange(event.target.value)}
          onBlur={handleRawBlur}
          disabled={disabled}
          aria-label="Studio script editor (raw mode)"
          placeholder={placeholder}
          className={`vf-studio-raw-editor custom-scrollbar min-h-0 flex-1 resize-none border-0 bg-transparent px-5 py-4 text-base outline-none ${
            hasDevanagari ? 'vf-devanagari' : ''
          }`}
        />
      ) : (
        <div className="custom-scrollbar flex-1 space-y-2 overflow-y-auto px-4 py-3">
          {blocks.map((block, index) => {
            const cueValue = (block.emotion?.cueTags || []).join(', ');
            return (
              <div
                key={block.id}
                draggable={!disabled}
                onDragStart={() => setDragIndex(index)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  if (dragIndex === null) return;
                  moveBlock(dragIndex, index);
                  setDragIndex(null);
                }}
                onClick={() => setActiveBlockId(block.id)}
                className={`vf-script-block rounded-2xl border p-3 transition-[background-color,border-color,color,box-shadow,transform,opacity,filter] ${
                  activeBlockId === block.id ? 'vf-script-block--active' : ''
                }`}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <GripVertical size={14} className="vf-script-block__drag" />
                    <span className="vf-script-block__type rounded-full border px-2 py-0.5 text-[12px] font-bold uppercase tracking-[0.04em]">
                      {block.type}
                    </span>
                    <span className="vf-script-block__index text-[12px] font-semibold">#{index + 1}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => addBlock('dialogue', index + 1)}
                      className="vf-block-action rounded-md border px-2 py-1.5 text-[12px] font-semibold"
                    >
                      + below
                    </button>
                    <button
                      type="button"
                      onClick={() => removeBlock(block.id)}
                      className="vf-block-action vf-block-action--danger rounded-md border p-1"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>

                {block.type === 'dialogue' && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-1 gap-2 lg:grid-cols-3">
                      <input
                        value={block.speaker}
                        onChange={(event) => updateBlock(block.id, { speaker: event.target.value })}
                        list="vf-studio-speakers"
                        placeholder="Speaker"
                        className="vf-block-field rounded-lg border px-2 py-2 text-sm outline-none"
                      />
                      <select
                        value={block.emotion?.primaryEmotion || 'Neutral'}
                        onChange={(event) => updateBlock(block.id, {
                          emotion: {
                            ...(block.emotion || { primaryEmotion: 'Neutral', cueTags: [] }),
                            primaryEmotion: event.target.value,
                          },
                        })}
                        className="vf-block-field rounded-lg border px-2 py-2 text-sm outline-none"
                      >
                        {emotionOptions.map((emotion) => (
                          <option key={`${block.id}_${emotion}`} value={emotion}>
                            {emotion}
                          </option>
                        ))}
                      </select>
                      {/* Cue-tags field wired to TTS description datalist */}
                      <input
                        value={cueValue}
                        onChange={(event) => updateCueTags(block.id, event.target.value)}
                        list="vf-tts-cue-descriptions"
                        placeholder="Cue description (e.g. speaks slowly, voice trembles)"
                        title="Enter expressive TTS descriptions. Each engine uses these to guide the vocal delivery."
                        className="vf-block-field rounded-lg border px-2 py-2 text-sm outline-none"
                      />
                    </div>
                    <textarea
                      value={block.text}
                      onChange={(event) => updateBlock(block.id, { text: event.target.value })}
                      placeholder={placeholder}
                      className={`vf-block-field custom-scrollbar min-h-[72px] w-full resize-y rounded-lg border px-3 py-2 text-sm outline-none ${
                        DEVANAGARI_REGEX.test(block.text || '') ? 'vf-devanagari' : ''
                      }`}
                    />
                  </div>
                )}

                {block.type === 'sfx' && (
                  <input
                    value={block.text}
                    onChange={(event) => updateBlock(block.id, { text: event.target.value })}
                    placeholder="SFX description"
                    className="vf-block-field w-full rounded-lg border px-3 py-2 text-sm outline-none"
                  />
                )}

                {block.type === 'direction' && (
                  <textarea
                    value={block.text}
                    onChange={(event) => updateBlock(block.id, { text: event.target.value })}
                    placeholder="Direction note"
                    className="vf-block-field w-full min-h-[60px] rounded-lg border px-3 py-2 text-sm outline-none"
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      {speakerSuggestions.length > 0 && (
        <datalist id="vf-studio-speakers">
          {speakerSuggestions.map((speaker) => (
            <option key={speaker} value={speaker} />
          ))}
        </datalist>
      )}

      {/* Expressive TTS description datalist for cue-tag inputs */}
      <datalist id="vf-tts-cue-descriptions">
        {TTS_CUE_SUGGESTIONS.map((desc) => (
          <option key={desc} value={desc} />
        ))}
      </datalist>
    </div>
  );
};
