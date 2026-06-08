import React, { useState, useEffect, useCallback } from 'react';
import { useNavigation } from 'react-router';
import { AlertCircle, BookOpen, Plus, Clock, AlignLeft, ChevronRight, Trash2 } from 'lucide-react';
import { useNovelEditor } from '../contexts/NovelEditorContext';
import { getMyPublishedBooks } from '../../publishing/services/publishingService';
import { ImportModal } from './ImportModal';
import { EmptyState } from '@/ui/EmptyState';

interface ProjectListPageProps {
  onOpenProject: (projectId: string) => void;
  onToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const formatRelativeTime = (iso: string | undefined): string => {
  if (!iso) return 'Unknown';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
};

const adaptedPercent = (chapters: { adaptationStatus?: string }[]): number => {
  if (chapters.length === 0) return 0;
  const done = chapters.filter((c) => c.adaptationStatus === 'done').length;
  return Math.round((done / chapters.length) * 100);
};

export const ProjectListPage: React.FC<ProjectListPageProps> = ({ onOpenProject, onToast }) => {
  const { projects, chaptersByProjectId, createProject, deleteProject } = useNovelEditor();
  const navigation = useNavigation();
  const isRouteLoading = navigation.state === 'loading';
  const [newName, setNewName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [publishedBookIds, setPublishedBookIds] = useState<Set<string>>(new Set());
  const [loadingPublished, setLoadingPublished] = useState(false);
  const [publishedError, setPublishedError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [filter, setFilter] = useState<'all' | 'drafts' | 'published'>('all');

  const retryPublished = useCallback(() => {
    setPublishedError(null);
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const fetchPublished = async () => {
      setLoadingPublished(true);
      setPublishedError(null);
      try {
        const books = await getMyPublishedBooks();
        if (active) {
          const ids = new Set<string>();
          (books ?? []).forEach((b: any) => {
            if (b.novelProjectId) {
              ids.add(b.novelProjectId);
            }
          });
          setPublishedBookIds(ids);
        }
      } catch (err) {
        console.error("Failed to load published books in ProjectListPage", err);
        if (active) {
          setPublishedError(err instanceof Error ? err.message : 'Failed to load publishing data.');
        }
      } finally {
        if (active) {
          setLoadingPublished(false);
        }
      }
    };
    fetchPublished();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const handleCreate = () => {
    const name = newName.trim() || 'Untitled Novel';
    const id = createProject(name);
    setNewName('');
    setIsCreating(false);
    onOpenProject(id);
  };

  const sortedProjects = [...projects].sort((a, b) => {
    const aTime = new Date(a.modifiedTime || a.createdTime || 0).getTime();
    const bTime = new Date(b.modifiedTime || b.createdTime || 0).getTime();
    return bTime - aTime;
  });

  const filteredProjects = sortedProjects.filter((project) => {
    if (filter === 'published') return publishedBookIds.has(project.id);
    if (filter === 'drafts') return !publishedBookIds.has(project.id);
    return true;
  });

  return (
    <div
      className="flex flex-col min-h-full p-4 sm:p-6 max-w-4xl mx-auto w-full"
      aria-busy={isRouteLoading}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-xl font-bold text-white">My Novels</h1>
          <p className="text-sm text-slate-400 mt-0.5">{projects.length} project{projects.length !== 1 ? 's' : ''}</p>
        </div>
        <div className="flex items-center gap-2">
          {onToast && <ImportModal onToast={onToast} />}
          <button
            onClick={() => setIsCreating(true)}
            className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded-xl transition-colors"
          >
            <Plus size={14} />
            New Novel
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-2 mb-6 border-b border-white/5 pb-3">
        {([
          { id: 'all', label: 'All Works' },
          { id: 'drafts', label: 'Drafts' },
          { id: 'published', label: 'Published' },
        ] as const).map(({ id, label }) => (
          <button
            key={id}
            onClick={() => setFilter(id)}
            className={`px-3 py-1.5 text-xs font-black uppercase tracking-wider rounded-lg transition-all ${
              filter === id
                ? 'bg-blue-600/10 text-blue-400 border border-blue-500/20'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Create form */}
      {isCreating && (
        <div className="mb-6 p-4 bg-slate-800/60 border border-white/10 rounded-2xl flex items-center gap-3">
          <BookOpen size={16} className="text-blue-400 shrink-0" />
          <input
            autoFocus
            placeholder="Novel title"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCreate();
              if (e.key === 'Escape') setIsCreating(false);
            }}
            className="flex-1 bg-transparent text-white placeholder-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 text-sm"
          />
          <button
            onClick={handleCreate}
            className="px-3 py-1.5 text-xs bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors"
          >
            Create
          </button>
          <button
            onClick={() => setIsCreating(false)}
            className="px-3 py-1.5 text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-lg transition-colors"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Empty state */}
      {sortedProjects.length === 0 && !isCreating && (
        <EmptyState
          icon={<BookOpen aria-hidden="true" />}
          title="Start your first novel"
          description="Create a project to begin writing and adapting chapters into audio."
          action={
            <button
              type="button"
              onClick={() => setIsCreating(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
            >
              <Plus aria-hidden="true" size={14} />
              Create Novel
            </button>
          }
          className="flex-1 py-12"
        />
      )}

      {/* Publishing data error */}
      {publishedError && sortedProjects.length > 0 && (
        <div
          role="alert"
          aria-live="polite"
          className="mb-4 flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-100"
        >
          <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <div className="flex-1">
            <p className="font-semibold">Couldn't sync publishing status</p>
            <p className="mt-0.5 text-xs text-amber-200/80">{publishedError} Project list is shown below; published badges may be outdated.</p>
          </div>
          <button
            type="button"
            onClick={retryPublished}
            className="shrink-0 rounded-md border border-amber-400/40 px-2 py-1 text-xs font-semibold text-amber-100 transition hover:bg-amber-400/10"
          >
            Retry
          </button>
        </div>
      )}

      {/* Projects grid */}
      {filteredProjects.length === 0 && sortedProjects.length > 0 ? (
        <EmptyState
          icon={<BookOpen aria-hidden="true" />}
          title="No matching novels"
          description="Try a different filter, or create a new novel to get started."
          action={
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-100 text-sm rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
            >
              Show all works
            </button>
          }
          className="py-12"
        />
      ) : filteredProjects.length === 0 ? null : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredProjects.map((project) => {
            const projectChapters = chaptersByProjectId[project.id] || [];
            const pct = adaptedPercent(projectChapters);
            const wordCount = projectChapters.reduce((sum, c) => {
              const words = c.text?.trim() ? c.text.trim().split(/\s+/).length : 0;
              return sum + words;
            }, 0);

            const isPublished = publishedBookIds.has(project.id);

            return (
              <div
                key={project.id}
                className="group relative flex flex-col gap-3 p-4 bg-slate-800/50 hover:bg-slate-800/80 border border-white/10 rounded-2xl transition-colors cursor-pointer"
                onClick={() => onOpenProject(project.id)}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center shrink-0">
                      <BookOpen size={14} className="text-blue-400" />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="text-sm font-semibold text-white truncate">{project.name}</span>
                      <span className="mt-1 self-start">
                        {isPublished ? (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-black uppercase tracking-widest bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                            Published
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-black uppercase tracking-widest bg-slate-500/10 text-slate-400 border border-slate-500/20">
                            Draft
                          </span>
                        )}
                      </span>
                    </div>
                  </div>
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="shrink-0"
                  >
                    {confirmDeleteId === project.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => { deleteProject(project.id); setConfirmDeleteId(null); }}
                          className="text-xs px-1.5 py-0.5 rounded bg-red-600 text-white"
                        >
                          Delete
                        </button>
                        <button
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-xs px-1.5 py-0.5 rounded bg-slate-700 text-slate-200"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmDeleteId(project.id)}
                        className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-red-500/20 text-slate-500 hover:text-red-400 transition-all"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="flex items-center gap-1"><AlignLeft size={10} /> {projectChapters.length} chapter{projectChapters.length !== 1 ? 's' : ''}</span>
                    <span className="flex items-center gap-1"><Clock size={10} /> {formatRelativeTime(project.modifiedTime)}</span>
                  </div>
                  {wordCount > 0 && (
                    <span className="text-xs text-slate-500">{wordCount.toLocaleString()} words</span>
                  )}
                </div>

                {/* Adaptation progress bar */}
                {projectChapters.length > 0 && (
                  <div>
                    <div className="h-1 bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-violet-600 to-blue-500 transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{pct}% adapted</p>
                  </div>
                )}

                <ChevronRight
                  size={14}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-600 group-hover:text-slate-400 opacity-0 group-hover:opacity-100 transition-all"
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
