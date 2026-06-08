import React, { useState, useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  FolderOpen,
  Plus,
  Trash2,
} from 'lucide-react';
import { NovelProject, NovelChapter, ChapterAdaptationState } from '../types';
import { useWorkspaceViewport } from '@/shared/ui/useWorkspaceViewport';
import { LocalNovelChapter } from './NovelWorkspaceV2';

export interface ChapterSidebarProps {
  isLibraryCollapsed: boolean;
  setIsLibraryCollapsed: (v: boolean) => void;
  projects: NovelProject[];
  selectedProjectId: string;
  setSelectedProjectId: (id: string) => void;
  selectedChapter: LocalNovelChapter | null;
  chapters: LocalNovelChapter[];
  selectedChapterId: string;
  setSelectedChapterId: (id: string) => void;
  selectedStateMap: Map<string, ChapterAdaptationState>;
  onCreateNovel: (name: string) => void;
  onRenameNovel: (project: NovelProject) => void;
  onDeleteNovel: (project: NovelProject) => void;
  onCreateChapter: (title: string) => void;
  onDeleteChapter: (chapter: NovelChapter) => void;
}

type NovelCreateMode = 'novel' | 'chapter';

export const ChapterSidebar: React.FC<ChapterSidebarProps> = ({
  isLibraryCollapsed,
  setIsLibraryCollapsed,
  projects,
  selectedProjectId,
  setSelectedProjectId,
  selectedChapter,
  chapters,
  selectedChapterId,
  setSelectedChapterId,
  selectedStateMap,
  onCreateNovel,
  onRenameNovel,
  onDeleteNovel,
  onCreateChapter,
  onDeleteChapter,
}) => {
  const { width, isPhone, isTablet } = useWorkspaceViewport();
  const isTightPhone = isPhone && width < 460;

  const selectedProject = projects.find((p) => p.id === selectedProjectId);

  const [mobileLibraryTab, setMobileLibraryTab] = useState<NovelCreateMode>('novel');
  const [mobilePanelOpen, setMobilePanelOpen] = useState({
    library: true,
  });

  const [newProjectName, setNewProjectName] = useState('');
  const [newChapterTitle, setNewChapterTitle] = useState('');

  useEffect(() => {
    if (!isPhone) return;
    setMobilePanelOpen((previous) => (previous.library ? previous : { ...previous, library: true }));
  }, [isPhone]);

  const toggleMobilePanel = (panel: 'library') => {
    setMobilePanelOpen((prev) => ({ ...prev, [panel]: !prev[panel] }));
  };

  const handleCreateNovel = () => {
    if (!newProjectName.trim()) return;
    onCreateNovel(newProjectName);
    setNewProjectName('');
  };

  const handleCreateChapter = () => {
    if (!newChapterTitle.trim()) return;
    onCreateChapter(newChapterTitle);
    setNewChapterTitle('');
  };

  const showNovelLibraryControls = mobileLibraryTab === 'novel';
  const showChapterLibraryControls = mobileLibraryTab === 'chapter';

  const novelCountLabel = `${projects.length} novel${projects.length === 1 ? '' : 's'}`;
  const phoneChipControlClassName = 'min-h-9 rounded-full px-2.5 text-xs font-semibold';
  const phoneInputClassName = 'min-h-9 rounded-xl px-2.5 text-xs';
  const phoneSectionTitleClassName = 'text-xs font-bold uppercase tracking-wide text-gray-500';

  const libraryTabButtonClassName = (tab: NovelCreateMode): string => [
    isPhone ? 'min-h-8 rounded-full px-2 text-xs' : 'min-h-10 rounded-full px-4 text-xs',
    'font-semibold transition-colors',
    mobileLibraryTab === tab ? 'bg-vf-surface text-[color:var(--vf-accent-primary)] shadow-sm' : 'text-gray-600',
  ].join(' ');

  const compactActionButtonClassName = isPhone
    ? 'inline-flex min-h-9 items-center justify-center rounded-full px-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50'
    : isTablet
      ? 'inline-flex min-h-10 items-center justify-center rounded-lg px-2.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50'
      : 'inline-flex min-h-11 items-center justify-center rounded-lg px-3 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50';

  const workspaceLibraryColumnClassName = isPhone
    ? 'order-2'
    : isLibraryCollapsed
      ? 'xl:w-8 overflow-hidden'
      : 'md:col-start-1 md:row-start-1 md:row-span-2 xl:col-start-1 xl:row-start-1 xl:row-span-1';

  const workspacePanelClassName = isPhone
      ? 'rounded-xl border border-[color:var(--vf-border)] bg-vf-surface p-2 shadow-[0_1px_0_rgba(15,23,42,0.02)]'
    : isTablet
      ? 'rounded-[1.35rem] border border-[color:var(--vf-border)] bg-vf-surface p-3.5 shadow-[0_1px_0_rgba(15,23,42,0.02)]'
      : 'rounded-[1.35rem] border border-[color:var(--vf-border)] bg-vf-surface p-4 shadow-[0_1px_0_rgba(15,23,42,0.02)]';

  const workspacePanelSpacingClassName = isPhone ? 'space-y-2' : isTablet ? 'space-y-3' : 'space-y-3';

  if (!isPhone && isLibraryCollapsed) {
    return (
      <div 
        className="group flex w-8 flex-col items-center border-r border-gray-200 bg-gradient-to-b from-gray-50/50 to-white py-4 hover:bg-indigo-50/30 transition-all duration-300 cursor-pointer relative overflow-hidden" 
        onClick={() => setIsLibraryCollapsed(false)}
      >
        <div className="absolute inset-0 bg-indigo-500/0 group-hover:bg-indigo-500/5 transition-colors" />
        <button title="Expand library" aria-label="Expand library" className="text-gray-400 group-hover:text-indigo-600 transition-colors transform group-hover:scale-110">
          <ChevronRight size={18} />
        </button>
        <div className="mt-8 flex flex-col gap-3 items-center">
          <FolderOpen size={16} className="text-gray-400 group-hover:text-indigo-500 transition-colors" />
          <span className="[writing-mode:vertical-lr] text-xs font-black uppercase tracking-[0.2em] text-gray-400 group-hover:text-indigo-600 select-none transition-colors">Library</span>
        </div>
        <div className="absolute bottom-4 h-1 w-1 rounded-full bg-indigo-500 opacity-0 group-hover:opacity-100 transition-all group-hover:scale-[2]" />
      </div>
    );
  }

  return (
    <div className={`${workspaceLibraryColumnClassName} ${workspacePanelClassName} ${workspacePanelSpacingClassName} ${isPhone ? '' : 'flex min-h-0 flex-col overflow-hidden relative'}`}>
      {!isPhone && (
        <button
          onClick={() => setIsLibraryCollapsed(true)}
          className="absolute right-2 top-4 text-gray-400 hover:text-indigo-600 transition-colors p-1"
          aria-label="Collapse Library"
        >
          <ChevronLeft size={16} />
        </button>
      )}
      {isPhone ? (
        <div className="mb-1.5 rounded-xl px-0.5">
          <div className="flex min-h-9 items-center gap-1.5">
            <button type="button" onClick={() => toggleMobilePanel('library')} className="min-w-0 flex flex-1 items-center gap-2 text-left">
              <FolderOpen size={16} className="shrink-0 text-indigo-600" />
              <div className="min-w-0">
                <h3 className="truncate text-xs font-bold text-gray-800">Library</h3>
                <p className="truncate text-xs text-gray-500">
                  {selectedProject?.name || 'No novel selected'}
                  {selectedChapter ? ` / ${selectedChapter.title}` : ''}
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => toggleMobilePanel('library')}
              className="inline-flex min-h-9 w-7 items-center justify-center rounded-full text-gray-500"
              aria-label={mobilePanelOpen.library ? 'Collapse library' : 'Expand library'}
            >
              {mobilePanelOpen.library ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
          </div>
          <div className={`mt-1.5 flex items-center gap-1 ${isTightPhone ? 'flex-col items-stretch' : ''}`}>
            <div className="grid flex-1 grid-cols-2 gap-1 rounded-full border border-gray-200 bg-gray-100 p-1">
              <button
                type="button"
                onClick={() => setMobileLibraryTab('novel')}
                className={`min-h-8 rounded-full px-2 text-xs font-semibold transition-colors ${
                  mobileLibraryTab === 'novel' ? 'bg-vf-surface text-[color:var(--vf-accent-primary)] shadow-sm' : 'text-gray-600'
                }`}
              >
                Novel
              </button>
              <button
                type="button"
                onClick={() => setMobileLibraryTab('chapter')}
                className={`min-h-8 rounded-full px-2 text-xs font-semibold transition-colors ${
                  mobileLibraryTab === 'chapter' ? 'bg-vf-surface text-emerald-700 shadow-sm' : 'text-gray-600'
                }`}
              >
                Chapter
              </button>
            </div>
            <span className="rounded-full border border-[color:var(--vf-border)] bg-vf-surface px-2 py-0.5 text-xs font-semibold text-gray-500">
              {novelCountLabel}
            </span>
          </div>
        </div>
      ) : null}
      {!isPhone && (
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="min-w-0 items-center gap-2 flex">
            <FolderOpen size={16} className="shrink-0 text-indigo-600" />
            <div className="min-w-0">
              <h3 className="truncate text-sm font-bold text-gray-800">Library</h3>
              <p className="truncate text-xs text-gray-500">
                {selectedProject?.name || 'No novel selected'}
                {selectedChapter ? ` / ${selectedChapter.title}` : ''}
              </p>
            </div>
          </div>
          <span className="rounded-full border border-gray-200 bg-white px-2 py-0.5 text-xs font-semibold text-gray-500">
            {novelCountLabel}
          </span>
        </div>
      )}
      {!isPhone && (
        <div className="grid grid-cols-2 gap-1.5 rounded-full border border-gray-200 bg-gray-100 p-1.5" data-testid="novel-library-tabs">
          <button
            type="button"
            onClick={() => setMobileLibraryTab('novel')}
            className={libraryTabButtonClassName('novel')}
          >
            Novel
          </button>
          <button
            type="button"
            onClick={() => setMobileLibraryTab('chapter')}
            className={libraryTabButtonClassName('chapter')}
          >
            Chapter
          </button>
        </div>
      )}
      <div className={isPhone ? '' : 'flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-1'}>
        {(!isPhone || mobilePanelOpen.library) && (
          <>
            {showNovelLibraryControls && (
              <>
                <div className="mb-4">
                  <label className={`block mb-1 ${isPhone ? phoneSectionTitleClassName : 'text-xs font-bold text-gray-500 uppercase'}`}>
                    Create Novel
                  </label>
                  <div className={`flex flex-col sm:flex-row ${isPhone ? 'gap-1.5' : 'gap-2'}`}>
                    <input
                      value={newProjectName}
                      onChange={(e) => setNewProjectName(e.target.value)}
                      placeholder="Novel name"
                      className={`flex-1 border border-gray-200 bg-gray-50 outline-none ${
                        isPhone 
                          ? phoneInputClassName 
                          : isTablet 
                            ? 'min-h-10 rounded-xl px-3 text-xs' 
                            : 'min-h-11 rounded-xl px-3 text-sm'
                      }`}
                    />
                    <button
                      onClick={handleCreateNovel}
                      className={`inline-flex items-center justify-center gap-1.5 bg-indigo-600 font-semibold text-white hover:bg-indigo-700 sm:min-w-11 ${
                        isPhone 
                          ? `${phoneChipControlClassName} px-3` 
                          : isTablet 
                            ? 'min-h-10 rounded-xl px-3 text-xs' 
                            : 'min-h-11 rounded-xl px-4 text-sm'
                      }`}
                      aria-label="Create novel"
                    >
                      <Plus size={16} className="shrink-0" />
                      <span className="sm:hidden">Create novel</span>
                    </button>
                  </div>
                </div>
                <div className={`max-h-56 overflow-y-auto custom-scrollbar ${isPhone ? 'space-y-1' : 'space-y-1.5'}`}>
                  {projects.length === 0 && <p className="text-xs text-gray-500">No local novels yet.</p>}
                  {projects.map((project) => (
                    <div
                      key={project.id}
                      className={`${
                        isPhone ? 'p-2 rounded-xl' : 'p-2.5 rounded-xl'
                      } border ${
                        selectedProjectId === project.id ? 'border-indigo-300 bg-indigo-50' : 'border-gray-200 bg-white hover:bg-gray-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedProjectId(project.id)}
                          className={`min-w-0 flex-1 rounded-lg px-2 text-left font-semibold text-gray-800 truncate ${
                            isPhone ? 'min-h-9 text-xs' : 'min-h-11 text-sm'
                          }`}
                        >
                          {project.name}
                        </button>
                        <div className="flex gap-1">
                          <button
                            onClick={() => onRenameNovel(project)}
                            className={`${compactActionButtonClassName} bg-gray-100 text-gray-600 hover:bg-gray-200`}
                          >
                            Rename
                          </button>
                          <button
                            onClick={() => onDeleteNovel(project)}
                            className={`${compactActionButtonClassName} bg-red-50 text-red-700 hover:bg-red-100`}
                            aria-label={`Delete novel ${project.name}`}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
            {showChapterLibraryControls && (
              selectedProjectId ? (
                <div>
                  <label className={`block mb-1 ${isPhone ? phoneSectionTitleClassName : 'text-xs font-bold text-gray-500 uppercase'}`}>
                    Create Chapter
                  </label>
                  <div className={`flex flex-col sm:flex-row ${isPhone ? 'gap-1.5' : 'gap-2'}`}>
                    <input
                      value={newChapterTitle}
                      onChange={(e) => setNewChapterTitle(e.target.value)}
                      placeholder="Chapter title"
                      className={`flex-1 border border-gray-200 bg-gray-50 outline-none ${
                        isPhone 
                          ? phoneInputClassName 
                          : isTablet 
                            ? 'min-h-10 rounded-xl px-3 text-xs' 
                            : 'min-h-11 rounded-xl px-3 text-sm'
                      }`}
                    />
                    <button
                      onClick={handleCreateChapter}
                      className={`inline-flex items-center justify-center gap-1.5 bg-emerald-600 font-semibold text-white hover:bg-emerald-700 sm:min-w-11 ${
                        isPhone 
                          ? `${phoneChipControlClassName} px-3` 
                          : isTablet 
                            ? 'min-h-10 rounded-xl px-3 text-xs' 
                            : 'min-h-11 rounded-xl px-4 text-sm'
                      }`}
                      aria-label="Create chapter"
                    >
                      <Plus size={16} className="shrink-0" />
                      <span className="sm:hidden">Create chapter</span>
                    </button>
                  </div>
                  <div className={`mt-2.5 max-h-44 overflow-y-auto custom-scrollbar ${isPhone ? 'space-y-1' : 'space-y-1.5'}`}>
                    {chapters.length === 0 && <p className="text-xs text-gray-500">No local chapters yet.</p>}
                    {chapters.map((chapter) => {
                      const state = selectedStateMap.get(chapter.id)?.status || chapter.adaptationStatus || 'idle';
                      return (
                        <div key={chapter.id} className="flex items-center gap-1.5">
                          <button
                            onClick={() => setSelectedChapterId(chapter.id)}
                            className={`flex-1 rounded-lg border text-left text-xs font-semibold ${
                              isPhone ? 'min-h-9 p-2' : 'min-h-11 p-3'
                            } ${
                              chapter.id === selectedChapterId ? 'border-indigo-300 bg-indigo-50 text-indigo-700' : 'border-gray-200 bg-white text-gray-700'
                            }`}
                          >
                            <div className="truncate">{chapter.name}</div>
                            <div className="text-xs text-gray-500 mt-1">{state}</div>
                          </button>
                          <button
                            onClick={() => onDeleteChapter(chapter)}
                            className={`inline-flex items-center justify-center border border-red-100 bg-red-50 text-red-700 hover:bg-red-100 ${
                              isPhone ? 'min-h-9 min-w-9 rounded-full px-2.5' : 'min-h-11 min-w-11 rounded-lg px-3'
                            }`}
                            aria-label={`Delete chapter ${chapter.name}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-500">
                  Create a novel first to unlock chapter controls.
                </p>
              )
            )}
          </>
        )}
      </div>
    </div>
  );
};
