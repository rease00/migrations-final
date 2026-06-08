import React, { useRef, useCallback, useEffect, useState } from 'react';
import { useNavigation } from 'react-router';
import { Save, Wand2, Send, Maximize2, Minimize2, Mic } from 'lucide-react';
import { useChapterEditor } from '../hooks/useChapterEditor';
import { ProofreadCluster } from '@/components/ProofreadCluster';
import type { GenerationSettings } from '@/types';

type ViewMode = 'source' | 'adapted';
type WritingTheme = 'dark' | 'light' | 'sepia';
type ToastFn = (msg: string, type?: 'success' | 'error' | 'info') => void;

interface EditorPaneProps {
  settings: GenerationSettings;
  onToast: ToastFn;
  onRequestAdapt: (text: string, updateAdapted: (t: string) => void) => void;
  isAdapting: boolean;
  onSendToStudio?: (() => void) | undefined;
  onProofread?: ((mode: 'grammar' | 'flow' | 'novel') => void) | undefined;
  isProofreading?: boolean | undefined;
  onTextChange?: ((text: string) => void) | undefined;
  onSelectionChange?: ((selectedText: string) => void) | undefined;
}

const wordCount = (text: string) => text.trim() ? text.trim().split(/\s+/).length : 0;
const charCount = (text: string) => text.length;
const lineCount = (text: string) => text.split('\n').length;

const THEME_CLASSES: Record<WritingTheme, { bg: string; text: string; placeholder: string; caret: string }> = {
  dark: {
    bg: 'bg-slate-950/40',
    text: 'text-slate-100',
    placeholder: 'placeholder-slate-600',
    caret: 'caret-blue-400',
  },
  sepia: {
    bg: 'bg-[#f5e6d0]/95',
    text: 'text-[#3b2f1e]',
    placeholder: 'placeholder-[#a08c6e]',
    caret: 'caret-[#6b5a3e]',
  },
  light: {
    bg: 'bg-white/95',
    text: 'text-slate-800',
    placeholder: 'placeholder-slate-400',
    caret: 'caret-blue-600',
  },
};

const ZEN_THEME_CLASSES: Record<WritingTheme, { bg: string; text: string; placeholder: string; caret: string }> = {
  dark: { bg: 'bg-slate-950', text: 'text-slate-200', placeholder: 'placeholder-slate-700', caret: 'caret-blue-400' },
  sepia: { bg: 'bg-[#f5e6d0]', text: 'text-[#3b2f1e]', placeholder: 'placeholder-[#a08c6e]', caret: 'caret-[#6b5a3e]' },
  light: { bg: 'bg-white', text: 'text-slate-800', placeholder: 'placeholder-slate-400', caret: 'caret-blue-600' },
};

export const EditorPane: React.FC<EditorPaneProps> = ({
  settings,
  onToast,
  onRequestAdapt,
  isAdapting,
  onSendToStudio,
  onProofread,
  isProofreading = false,
  onTextChange,
  onSelectionChange,
}) => {
  const {
    chapterText,
    adaptedOutput,
    isDirty,
    updateChapterText,
    updateAdaptedOutput,
    saveNow,
    recordVersionSnapshot,
    lastSavedAt,
  } = useChapterEditor();

  const [viewMode, setViewMode] = React.useState<ViewMode>('source');
  const [isZenMode, setIsZenMode] = useState(false);
  const [writingTheme, setWritingTheme] = useState<WritingTheme>(() => {
    try {
      const stored = localStorage.getItem('vf_writing_theme');
      if (stored === 'light' || stored === 'sepia' || stored === 'dark') return stored;
    } catch {}
    return 'dark';
  });
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [sessionStartWordCount] = useState(() => wordCount(chapterText));
  const navigation = useNavigation();
  const isRouteLoading = navigation.state === 'loading';
  const [selectedText, setSelectedText] = useState('');

  useEffect(() => {
    if (onTextChange) onTextChange(chapterText);
  }, [chapterText, onTextChange]);

  const handleThemeChange = useCallback((theme: WritingTheme) => {
    setWritingTheme(theme);
    try { localStorage.setItem('vf_writing_theme', theme); } catch {}
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'f') {
        e.preventDefault();
        setIsZenMode(v => !v);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        saveNow();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [saveNow]);

  const handleAdapt = () => {
    recordVersionSnapshot('Pre-adaptation snapshot');
    onRequestAdapt(chapterText, updateAdaptedOutput);
  };

  const displayText = viewMode === 'source' ? chapterText : adaptedOutput;
  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (viewMode === 'source') updateChapterText(e.target.value);
    else updateAdaptedOutput(e.target.value);
  };

  const handleSelect = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const selected = textarea.value.substring(textarea.selectionStart, textarea.selectionEnd);
    setSelectedText(selected);
    if (onSelectionChange) onSelectionChange(selected);
  }, [onSelectionChange]);

  const wc = wordCount(displayText);
  const cc = charCount(displayText);
  const lc = lineCount(displayText);
  const themeClasses = isZenMode ? ZEN_THEME_CLASSES[writingTheme] : THEME_CLASSES[writingTheme];

  if (isZenMode) {
    return (
      <div className={`fixed inset-0 z-50 flex flex-col ${themeClasses.bg} transition-colors duration-300`}>
        {/* Zen toolbar - minimal, auto-hides */}
        <div className="shrink-0 flex items-center justify-center gap-2 px-4 py-2 opacity-30 hover:opacity-100 transition-opacity duration-300">
          <button
            onClick={() => setIsZenMode(false)}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
            title="Exit Zen mode (Ctrl+Shift+F)"
          >
            <Minimize2 size={14} />
          </button>
          <div className="w-px h-3 bg-white/20" />
          <span className="text-xs text-slate-500">{wc.toLocaleString()} words</span>
          <span className="text-xs text-slate-600">·</span>
          <span className="text-xs text-slate-500">{readingTime(wc)}</span>
          {isDirty && (
            <span className="text-xs text-amber-400">Unsaved</span>
          )}
          <button
            onClick={() => { saveNow(); onToast('Saved', 'success'); }}
            className="p-1 rounded text-xs text-slate-500 hover:text-white transition-colors"
          >
            Save
          </button>
        </div>

        {/* Zen editor - centered, max-width for readability */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          <div className="max-w-2xl mx-auto px-6 py-8 h-full">
            <textarea
              ref={textareaRef}
              value={displayText}
              onChange={handleChange}
              onSelect={handleSelect}
              placeholder={viewMode === 'source' ? 'Let the words flow...' : 'Adapted text...'}
              className={`w-full h-full bg-transparent ${themeClasses.text} ${themeClasses.placeholder} resize-none text-lg leading-[2] focus:outline-none font-serif`}
              spellCheck
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex flex-col h-full bg-slate-950/40 relative rounded-3xl border border-white/5 shadow-2xl backdrop-blur-3xl ring-1 ring-white/10 overflow-hidden"
      aria-busy={isRouteLoading}
    >
      {/* Toolbar */}
      <div className="shrink-0 flex items-center gap-1.5 px-4 py-2 border-b border-white/5 flex-wrap bg-slate-950/60 backdrop-blur-md">
        {/* Source / Adapted toggle */}
        <div className="flex items-center rounded-full bg-slate-800/80 p-0.5 border border-white/10 shadow-inner">
          {(['source', 'adapted'] as ViewMode[]).map((mode) => (
            <button
              key={mode}
              onClick={() => setViewMode(mode)}
              className={`px-4 py-1 text-xs rounded-full transition-all duration-500 font-black uppercase tracking-widest ${
                viewMode === mode
                  ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-[0_0_15px_rgba(79,70,229,0.4)] scale-105'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {mode === 'source' ? 'Source' : 'Adapted'}
            </button>
          ))}
        </div>

        <div className="w-px h-3 bg-white/10 mx-2" />

        {/* Actions - Chips */}
        <button
          onClick={() => { saveNow(); onToast('Saved', 'success'); }}
          className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-widest transition-all duration-300 ${
            isDirty
              ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/30 shadow-[0_0_20px_rgba(99,102,241,0.15)] hover:bg-indigo-600/30'
              : 'bg-slate-900/60 text-slate-500 border border-white/5 hover:text-slate-300 hover:bg-slate-800'
          }`}
          title="Save (Ctrl+S)"
        >
          <Save size={12} className={isDirty ? 'text-indigo-400' : ''} />
          <span>Save</span>
          {isDirty && <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse shadow-[0_0_8px_rgba(251,191,36,0.8)]" />}
        </button>

        <button
          onClick={handleAdapt}
          disabled={isAdapting || !chapterText.trim()}
          className="group flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-widest bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white transition-all duration-300 shadow-[0_0_20px_rgba(168,85,247,0.3)] hover:shadow-[0_0_30px_rgba(168,85,247,0.5)] hover:scale-105 active:scale-95 disabled:opacity-40 disabled:grayscale disabled:cursor-not-allowed"
          title="Adapt this chapter"
        >
          {isAdapting ? (
            <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <Wand2 size={12} className="group-hover:rotate-12 transition-transform" />
          )}
          <span>{isAdapting ? 'Adapting...' : 'Adapt'}</span>
        </button>

        {onProofread && (
          <ProofreadCluster
            isBusy={isProofreading}
            onProofread={onProofread}
          />
        )}

        <div className="flex-1" />

        {onSendToStudio && (
          <button
            onClick={onSendToStudio}
            className="flex items-center gap-1.5 p-2 rounded-full text-slate-500 hover:text-white hover:bg-white/10 transition-all duration-300"
            title="Switch to Studio"
          >
            <Mic size={14} className="text-[#4f7cff]" />
            <span className="text-xs font-bold uppercase tracking-wider hidden md:inline">Studio</span>
          </button>
        )}

        <button
          onClick={() => setIsZenMode(true)}
          className="flex items-center gap-1 p-2 rounded-full text-slate-500 hover:text-white hover:bg-white/10 transition-all duration-300 hover:rotate-90"
          title="Zen mode (Ctrl+Shift+F)"
        >
          <Maximize2 size={14} />
        </button>
      </div>

      {/* Editor area */}
      <div className="flex-1 min-h-0 relative group bg-gradient-to-b from-slate-950/20 to-slate-950/60">
        <textarea
          ref={textareaRef}
          value={displayText}
          onChange={handleChange}
          onSelect={handleSelect}
          placeholder={
            viewMode === 'source'
              ? 'Start writing your chapter...'
              : 'Adapted output will appear here...'
          }
          className={`absolute inset-0 w-full h-full bg-transparent ${themeClasses.text} ${themeClasses.placeholder} ${themeClasses.caret} resize-none p-6 sm:p-10 pb-32 sm:pb-40 text-[15px] leading-[1.8] focus:outline-none font-serif transition-colors duration-300`}
          spellCheck
        />
      </div>

      {/* Futuristic Editor Footer */}
      <div className="shrink-0 flex items-center justify-between px-5 py-2.5 border-t border-white/5 bg-slate-950/80 backdrop-blur-xl">
        <div className="flex items-center gap-6">
          <div className="flex flex-col">
            <span className="text-xs font-black uppercase tracking-[0.2em] text-slate-600 mb-0.5">Stats</span>
            <div className="flex items-center gap-3 font-mono text-xs font-black text-slate-400 uppercase tracking-widest">
              <span>{wc.toLocaleString()} Words</span>
              <span className="text-slate-700">|</span>
              <span>{cc.toLocaleString()} / 8,000 Chars</span>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2 border-l border-white/5 pl-6">
            <button 
              onClick={() => { if (adaptedOutput.trim()) updateChapterText(adaptedOutput); }} 
              disabled={!adaptedOutput.trim()}
              className="text-xs font-black uppercase tracking-widest text-slate-500 hover:text-indigo-400 transition-all disabled:opacity-20"
            >
              Apply Adapted
            </button>
          </div>
        </div>

        {onSendToStudio && (chapterText.trim() || adaptedOutput.trim()) && (
          <button
            onClick={onSendToStudio}
            className="flex items-center gap-2.5 px-6 py-2 rounded-full bg-gradient-to-r from-rose-500 via-rose-600 to-rose-700 text-white text-xs font-black uppercase tracking-[0.15em] shadow-[0_0_30px_rgba(225,29,72,0.3)] hover:shadow-[0_0_40px_rgba(225,29,72,0.5)] ring-1 ring-white/20 transition-all"
          >
            <Send size={14} className="animate-in slide-in-from-left-2 duration-500" />
            Generate Audio
          </button>
        )}
      </div>

      {/* Minimal Version/Theme Status Bar */}
      <div className="shrink-0 h-1 bg-gradient-to-r from-indigo-500/20 via-fuchsia-500/20 to-cyan-500/20" />
    </div>
  );
};

const readingTime = (words: number): string => {
  const mins = Math.max(1, Math.round(words / 238));
  return mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)}h ${mins % 60}m`;
};
