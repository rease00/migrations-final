'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { LayoutDashboard, PenSquare, Briefcase, Sparkles, Loader2, ArrowRight } from 'lucide-react';
import type { GenerationSettings } from '@/types';
import { NovelEditorProvider, useNovelEditor } from '../contexts/NovelEditorContext';
import { ProjectListPage } from '../write/ProjectListPage';
import { NovelEditorShell } from '../write/NovelEditorShell';
import { useUser } from '@/features/auth/context/UserContext';
import AuthorDashboard from '../../publishing/components/AuthorDashboard';
import { getMyPublishedBooks } from '../../publishing/services/publishingService';
import { fetchWithdrawals } from '../../../services/vnTokenService';
import type { WithdrawalRequest } from '@/types';
import type { PublishedBook } from '../../publishing/model/types';

type CreatorSubTab = 'dashboard' | 'writing' | 'my-work';

interface CreatorWorkspaceInnerProps {
  settings: GenerationSettings;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  onSendToStudio?: ((content: string, title?: string) => void) | undefined;
}

const CreatorWorkspaceInner: React.FC<CreatorWorkspaceInnerProps> = ({
  settings,
  onToast,
  onSendToStudio,
}) => {
  const [subTab, setSubTab] = useState<CreatorSubTab>('dashboard');
  const { user } = useUser();
  const { selectProject, selectedProject, isHydrating } = useNovelEditor();

  // Dashboard Data State
  const [publishedBooks, setPublishedBooks] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [loadingDashboard, setLoadingDashboard] = useState(false);

  const loadDashboardData = useCallback(async () => {
    if (!user) return;
    setLoadingDashboard(true);
    try {
      const [books, withdrawalsList] = await Promise.all([
        getMyPublishedBooks().catch(() => [] as PublishedBook[]),
        fetchWithdrawals().catch(() => [] as WithdrawalRequest[]),
      ]);

      // Map PublishedBook to BookStat expected by AuthorDashboard
      const mappedStats = books.map((b) => ({
        bookId: b.id,
        title: b.title,
        totalReads: b.downloadCount || 0,
        totalEarnings: (b.downloadCount || 0) * (b.chapterPrice || 0),
        avgRating: b.rating || 0.0,
        ratingCount: b.ratingCount || 0,
      }));

      setPublishedBooks(mappedStats);
      setWithdrawals(withdrawalsList);
    } catch (err) {
      console.error('Failed to load dashboard statistics', err);
    } finally {
      setLoadingDashboard(false);
    }
  }, [user]);

  useEffect(() => {
    if (subTab === 'dashboard') {
      loadDashboardData();
    }
  }, [subTab, loadDashboardData]);

  if (isHydrating) {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-2 border-white/5 border-t-violet-500 rounded-full animate-spin shadow-[0_0_15px_rgba(139,92,246,0.2)]" />
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40">Synchronizing Creator Workspace</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col h-full overflow-hidden bg-transparent">
      {/* Sub-tab navigation inside Creator Workspace */}
      <div className="shrink-0 border-b border-white/5 bg-slate-900/40 backdrop-blur-md mb-6 py-2 px-4 flex items-center justify-between rounded-xl">
        <div className="flex gap-2">
          {([
            { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
            { id: 'writing', label: 'Writing', icon: PenSquare },
            { id: 'my-work', label: 'My Work', icon: Briefcase },
          ] as const).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setSubTab(id)}
              className={`flex items-center gap-2 px-4 py-2 text-[10px] font-black uppercase tracking-widest rounded-lg transition-all duration-300 ${
                subTab === id
                  ? 'bg-violet-600 text-white shadow-lg shadow-violet-600/20'
                  : 'text-white/40 hover:text-white/80 hover:bg-white/5'
              }`}
            >
              <Icon size={12} />
              {label}
            </button>
          ))}
        </div>

        {selectedProject && subTab === 'writing' && (
          <div className="flex items-center gap-2.5 text-[9px] font-bold uppercase tracking-widest text-white/30 bg-white/5 px-3 py-1.5 rounded-lg border border-white/5">
            <span className="text-violet-400">{selectedProject.name}</span>
          </div>
        )}
      </div>

      {/* Main Workspace Area */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {subTab === 'dashboard' && (
          <div className="max-w-4xl mx-auto w-full px-4 py-2">
            {loadingDashboard ? (
              <div className="flex items-center justify-center py-20 gap-3">
                <Loader2 className="h-5 w-5 animate-spin text-violet-400" />
                <span className="text-[10px] font-bold uppercase tracking-widest text-white/30">Loading Stats...</span>
              </div>
            ) : (
              <AuthorDashboard
                userId={user?.uid || user?.userId || 'unknown'}
                books={publishedBooks}
                withdrawals={withdrawals}
                onRefresh={loadDashboardData}
              />
            )}
          </div>
        )}

        {subTab === 'writing' && (
          <div className="h-full">
            {selectedProject ? (
              <NovelEditorShell
                settings={settings}
                onToast={onToast}
                onSendToStudio={onSendToStudio}
                onBack={() => setSubTab('my-work')}
              />
            ) : (
              <div className="flex flex-col items-center justify-center py-20 text-center max-w-md mx-auto gap-6 px-4">
                <div className="w-16 h-16 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center shadow-inner">
                  <PenSquare size={28} className="text-violet-400" />
                </div>
                <div>
                  <h3 className="text-sm font-black uppercase tracking-widest text-white">No Novel Selected</h3>
                  <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                    Select an existing novel project or create a new one from your project list to start writing.
                  </p>
                </div>
                <button
                  onClick={() => setSubTab('my-work')}
                  className="flex items-center gap-2 px-5 py-2.5 bg-violet-600 hover:bg-violet-500 text-white text-[10px] font-black uppercase tracking-widest rounded-xl transition-all shadow-lg shadow-violet-600/20 active:scale-[0.98]"
                >
                  Go to My Work
                  <ArrowRight size={12} />
                </button>
              </div>
            )}
          </div>
        )}

        {subTab === 'my-work' && (
          <ProjectListPage
            onOpenProject={(projectId) => {
              selectProject(projectId);
              setSubTab('writing');
            }}
            onToast={onToast}
          />
        )}
      </div>
    </div>
  );
};

export const CreatorWorkspace: React.FC<CreatorWorkspaceInnerProps> = (props) => (
  <NovelEditorProvider>
    <CreatorWorkspaceInner {...props} />
  </NovelEditorProvider>
);
