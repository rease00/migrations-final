import React, { useState, useCallback, useRef, useEffect } from 'react';
import { useNavigation } from 'react-router';
import { Mic, PenSquare, Sparkles, ChevronRight } from 'lucide-react';
import type { GenerationSettings } from '@/types';
import { NovelEditorProvider, useNovelEditor } from '../contexts/NovelEditorContext';
import { ProjectListPage } from '../write/ProjectListPage';
import { NovelEditorShell } from '../write/NovelEditorShell';

export type PlatformView = 'writing' | 'studio';

type ToastFn = (msg: string, type?: 'success' | 'error' | 'info') => void;

interface NovelBookPlatformInnerProps {
  settings: GenerationSettings;
  onToast: ToastFn;
  onSwitchToStudio?: ((content: string, title?: string) => void) | undefined;
  embeddedMode?: boolean;
}

import { AuroraBackground } from '@/shared/components/AuroraBackground';

const NovelBookPlatformInner: React.FC<NovelBookPlatformInnerProps> = ({
  settings,
  onToast,
  onSwitchToStudio,
  embeddedMode = false,
}) => {
  const [platformView, setPlatformView] = useState<PlatformView>('writing');
  const [internalView, setInternalView] = useState<'projects' | 'editor'>('projects');
  const { selectProject, isHydrating, selectedProject, chapters } = useNovelEditor();
  const navigation = useNavigation();
  const isRouteLoading = navigation.state === 'loading';

  const handleOpenProject = (projectId: string) => {
    selectProject(projectId);
    setInternalView('editor');
  };

  const handleSwitchToStudio = useCallback((content: string, title?: string) => {
    if (onSwitchToStudio) {
      onSwitchToStudio(content, title);
    } else {
      setPlatformView('studio');
    }
  }, [onSwitchToStudio]);

  useEffect(() => {
    if (!embeddedMode) return;
    setPlatformView('writing');
  }, [embeddedMode]);

  if (isHydrating) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Synchronizing novels"
        className="flex items-center justify-center h-full min-h-[400px]"
      >
        <div className="flex flex-col items-center gap-4">
          <div
            className="w-10 h-10 border-2 border-white/5 border-t-[var(--lp-accent)] rounded-full animate-spin shadow-[0_0_15px_rgba(71,214,202,0.2)]"
            aria-hidden="true"
          />
          <p className="text-xs font-black uppercase tracking-[0.2em] text-white/40">Synchronizing Novels</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col h-full overflow-hidden ${embeddedMode ? 'bg-transparent' : 'bg-vf-bg'}`}
      data-platform-view={platformView}
      data-testid={embeddedMode ? 'embedded-writer-platform' : 'novel-workspace'}
      aria-busy={isRouteLoading}
    >
      {!embeddedMode && <AuroraBackground className="opacity-20" />}

      {!embeddedMode ? (
      <div className="relative z-10 shrink-0 border-b border-white/5 bg-[var(--lp-bg-card)]/80 backdrop-blur-3xl shadow-xl">
        <div className="flex items-center gap-4 px-5 py-3">
          {/* Brand */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--lp-accent)]/30 bg-[var(--lp-accent)]/10 text-[var(--lp-accent)] shadow-inner">
              <PenSquare size={16} />
            </div>
            <span className="text-xs font-black uppercase tracking-[0.2em] text-white hidden sm:inline">Editor Engine</span>
          </div>

          {/* In-page Tab Switcher */}
          <div className="flex items-center rounded-xl bg-black/20 p-1 border border-white/5 ml-2 shadow-inner">
            <button
              onClick={() => setPlatformView('writing')}
              className={`flex items-center gap-2 px-4 py-2 text-xs font-black uppercase tracking-widest rounded-lg transition-all duration-300 ${
                platformView === 'writing'
                  ? 'bg-[var(--lp-accent)] text-black shadow-lg shadow-[var(--lp-accent)]/20'
                  : 'text-white/40 hover:text-white/80 hover:bg-white/5'
              }`}
            >
              <PenSquare size={14} />
              Writing
            </button>
            <button
              onClick={() => setPlatformView('studio')}
              className={`flex items-center gap-2 px-4 py-2 text-xs font-black uppercase tracking-widest rounded-lg transition-all duration-300 ${
                platformView === 'studio'
                  ? 'bg-[color:var(--vf-accent-secondary)] text-white shadow-lg shadow-[color:var(--vf-accent-secondary)]/20'
                  : 'text-white/40 hover:text-white/80 hover:bg-white/5'
              }`}
            >
              <Mic size={14} />
              Studio
            </button>
          </div>

          <div className="flex-1" />

          {/* Quick context info */}
          {platformView === 'writing' && selectedProject && internalView === 'editor' && (
            <div className="flex items-center gap-2.5 text-xs font-bold uppercase tracking-widest text-white/30 bg-white/5 px-3 py-1.5 rounded-lg border border-white/5">
              <span className="hidden md:inline text-[var(--lp-accent)]">{selectedProject.name}</span>
              <span className="hidden md:inline text-white/10">|</span>
              <span className="hidden md:inline">{chapters.length} Registry Files</span>
            </div>
          )}

          {platformView === 'studio' && (
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.2em] text-[color:var(--vf-accent-secondary)] bg-[color:var(--vf-accent-secondary)]/10 px-3 py-1.5 rounded-lg border border-[color:var(--vf-accent-secondary)]/20">
              <Sparkles size={11} />
              <span className="hidden sm:inline">Audio Synthesis Ready</span>
            </div>
          )}
        </div>
      </div>
      ) : null}

      {/* Content Area */}
      <div className="relative z-10 flex-1 min-h-0 overflow-hidden">
        {platformView === 'writing' ? (
          internalView === 'editor' ? (
            <NovelEditorShell
              settings={settings}
              onToast={onToast}
              onSendToStudio={handleSwitchToStudio}
              onBack={() => setInternalView('projects')}
            />
          ) : (
            <div className="flex flex-col h-full overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto">
                <ProjectListPage onOpenProject={handleOpenProject} />
              </div>
            </div>
          )
        ) : (
          <StudioPlaceholder
            onSwitchToWriting={() => setPlatformView('writing')}
            onSendToStudio={onSwitchToStudio}
          />
        )}
      </div>
    </div>
  );
};

const StudioPlaceholder: React.FC<{
  onSwitchToWriting: () => void;
  onSendToStudio?: ((content: string, title?: string) => void) | undefined;
}> = ({ onSwitchToWriting, onSendToStudio }) => {
  const { selectedProject, chapters, selectedChapter } = useNovelEditor();
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);

  const chapterToSend = chapters.find(c => c.id === selectedChapterId) || selectedChapter;

  return (
    <div className="flex flex-col items-center justify-center h-full px-6 py-12 gap-8 bg-black/10">
      <div className="relative">
         <div className="absolute inset-0 bg-[color:var(--vf-accent-secondary)]/20 blur-[30px] rounded-full" />
         <div className="relative w-20 h-20 rounded-2xl bg-gradient-to-br from-[color:var(--vf-accent-secondary)]/30 to-blue-600/30 border border-[color:var(--vf-accent-secondary)]/30 flex items-center justify-center shadow-2xl">
           <Mic size={32} className="text-[color:var(--vf-accent-secondary)]" />
         </div>
      </div>

      <div className="text-center max-w-md">
        <h2 className="text-xl font-black uppercase tracking-tight text-white mb-2">Production Studio</h2>
        <p className="text-xs font-bold uppercase tracking-wider text-white/30 leading-relaxed">
          Select a project file from the registry to initialize high-fidelity audio synthesis.
        </p>
      </div>

      {selectedProject && chapters.length > 0 && (
        <div className="w-full max-w-lg space-y-4">
          <p className="text-xs font-black uppercase tracking-[0.25em] text-white/20 px-1">Registry Index</p>
          <div className="max-h-64 overflow-y-auto rounded-xl border border-white/5 bg-[var(--lp-bg-surface)] shadow-inner divide-y divide-white/5">
            {chapters.map((ch) => (
              <button
                key={ch.id}
                onClick={() => setSelectedChapterId(ch.id)}
                className={`w-full flex items-center gap-4 px-5 py-4 text-left transition-all ${
                  selectedChapterId === ch.id
                    ? 'bg-[color:var(--vf-accent-secondary)]/10 border-l-2 border-l-[color:var(--vf-accent-secondary)]'
                    : 'hover:bg-white/5'
                }`}
              >
                <span className="text-xs text-white/20 font-black tracking-widest w-6 text-right shrink-0">{ch.index.toString().padStart(2, '0')}</span>
                <div className="flex-1 min-w-0">
                  <p className={`text-xs font-black uppercase tracking-widest transition-colors ${selectedChapterId === ch.id ? 'text-white' : 'text-white/60'}`}>{ch.title}</p>
                  <p className="text-xs font-bold uppercase tracking-tighter text-white/20 mt-0.5">
                    {ch.text.trim() ? `${ch.text.trim().split(/\s+/).length.toLocaleString()} Segment Units` : 'EMPTY'}
                  </p>
                </div>
                {selectedChapterId === ch.id && (
                  <ChevronRight size={14} className="text-[color:var(--vf-accent-secondary)] shrink-0" />
                )}
              </button>
            ))}
          </div>

          <button
            onClick={() => {
              if (chapterToSend && onSendToStudio) {
                onSendToStudio(chapterToSend.adaptedText?.trim() || chapterToSend.text, chapterToSend.title);
              }
            }}
            disabled={!chapterToSend?.text?.trim() || !onSendToStudio}
            className="w-full flex items-center justify-center gap-3 py-4 rounded-xl bg-gradient-to-r from-[color:var(--vf-accent-secondary)] to-blue-600 hover:from-[#5e8aff] hover:to-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-black uppercase tracking-[0.2em] transition-all duration-300 shadow-xl shadow-[color:var(--vf-accent-secondary)]/20 active:scale-[0.98]"
          >
            <Mic size={16} />
            Initialize Synthesis
          </button>
        </div>
      )}

      {(!selectedProject || chapters.length === 0) && (
        <div className="text-center space-y-4">
          <p className="text-xs font-bold uppercase tracking-widest text-white/20">Empty Registry</p>
          <button
            onClick={onSwitchToWriting}
            className="flex items-center gap-2 mx-auto px-6 py-3 text-xs font-black uppercase tracking-[0.2em] rounded-lg bg-[var(--lp-accent)] text-black hover:scale-105 transition-all shadow-lg shadow-[var(--lp-accent)]/20"
          >
            <PenSquare size={14} />
            Return to Editor
          </button>
        </div>
      )}

      <button
        onClick={onSwitchToWriting}
        className="text-xs font-black uppercase tracking-widest text-white/20 hover:text-white/60 transition-colors"
      >
        ← Back to Registry
      </button>
    </div>
  );
};

interface NovelBookPlatformProps {
  settings: GenerationSettings;
  onToast: ToastFn;
  onSwitchToStudio?: ((content: string, title?: string) => void) | undefined;
  embeddedMode?: boolean;
}

export const NovelBookPlatform: React.FC<NovelBookPlatformProps> = (props) => (
  <NovelEditorProvider>
    <NovelBookPlatformInner {...props} />
  </NovelEditorProvider>
);
