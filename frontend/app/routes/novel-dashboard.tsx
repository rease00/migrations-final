import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router';
import { Play, Star, Clock, BookOpen, Layers, BarChart, Eye, Sparkles, TrendingUp, Compass } from 'lucide-react';
import { useNovelAudioStore } from '../../src/features/novel/stores/useNovelAudioStore';
import { Button } from '../../src/ui/Button';
import { GlassPanel } from '../../src/ui/GlassPanel';
import { cn } from '../../src/ui/cn';
import type { Book, ReaderChapter } from '../../src/features/library/model/types';
import { RouteErrorBoundary } from '../../src/ui/RouteErrorBoundary';
import { RouteLoadingShell } from '../../src/ui/RouteLoadingShell';
import { cfImage } from '../../src/lib/cfImage';
import { EmptyState } from '../../src/ui/EmptyState';
import type { Route } from './+types/novel-dashboard';

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Novel Dashboard | V FLOW AI" },
    { name: "description", content: "Your V FLOW AI novel dashboard — continue listening and discover new titles." },
  ];
}

export function ErrorBoundary() {
  return <RouteErrorBoundary />;
}

export function HydrateFallback() {
  return <RouteLoadingShell label="Loading your novel dashboard…" />;
}

// TODO: wire to /api/v2/library endpoint once shipped (TRU-001)
type RecentBook = Book & {
  progress: number;
  lastRead?: string;
  currentChapter: { index: number; title: string };
  audioUrl?: string;
};
type DiscoverNovel = Book & {
  rating?: string;
  views?: string;
  author?: string;
  audioUrl?: string;
};
const MOCK_RECENT_BOOKS: RecentBook[] = [];
const DISCOVER_NOVELS: DiscoverNovel[] = [];

export default function NovelDashboard() {
  const navigate = useNavigate();
  const playBook = useNovelAudioStore((state) => state.playBook);
  const [activeGenre, setActiveGenre] = useState<string | null>(null);

  const recentCovers = useMemo(
    () => MOCK_RECENT_BOOKS.map((b) => cfImage(b.coverUrl, { width: 200, quality: 80, fit: 'cover' })),
    [],
  );
  const discoverCovers = useMemo(
    () => DISCOVER_NOVELS.map((n) => cfImage(n.coverUrl, { width: 400, quality: 80, fit: 'cover' })),
    [],
  );

  const handlePlay = (item: any) => {
    const book: Book = {
      id: item.id,
      title: item.title,
      authors: [{ name: item.author }],
      translators: [],
      subjects: [],
      bookshelves: [],
      languages: ['en'],
      copyright: false,
      media_type: 'Text',
      formats: {},
      download_count: 1000,
      source: 'published',
      coverUrl: item.coverUrl,
    };

    const chapter: ReaderChapter = {
      index: item.currentChapter?.index || 0,
      title: item.currentChapter?.title || 'Chapter 1: Prologue',
      start: 0,
      end: 1000,
      text: `Playing: ${item.title}.`,
    };

    playBook(book, chapter, item.audioUrl);
  };

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-4 space-y-6 animate-fade-in overflow-x-hidden">
      
      {/* Top Section: Continue Listening (Dense Row) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-black uppercase tracking-[0.2em] text-slate-500 flex items-center gap-2">
            <Clock size={14} className="text-violet-500" />
            <span>Continue Listening</span>
          </h2>
        </div>
        
        {MOCK_RECENT_BOOKS.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {MOCK_RECENT_BOOKS.map((item, index) => (
              <div
                key={item.id}
                className="flex items-center gap-3 p-2.5 rounded-xl border border-white/[0.04] bg-white/[0.02] hover:bg-white/[0.05] transition-all group cursor-pointer"
                onClick={() => handlePlay(item)}
              >
                <div className="relative w-12 h-16 shrink-0 rounded-lg overflow-hidden shadow-lg">
                  <img src={recentCovers[index] ?? cfImage(item.coverUrl, { width: 200, quality: 80, fit: 'cover' })} className="w-full h-full object-cover" alt="" loading="lazy" decoding="async" width={48} height={64} />
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <Play size={14} fill="currentColor" className="text-white ml-0.5" />
                  </div>
                </div>
                <div className="min-w-0 flex-1 py-0.5">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-100 truncate">{item.title}</h3>
                  <p className="text-xs font-mono text-slate-500 truncate mt-0.5">{item.currentChapter.title}</p>
                  <div className="mt-2 w-full h-1 rounded-full bg-white/5 overflow-hidden">
                    <div className="h-full bg-violet-500" style={{ width: `${item.progress}%` }} />
                  </div>
                </div>
                <div className="text-xs font-mono text-slate-500 tabular-nums pr-1">
                  {item.progress}%
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Clock size={24} />}
            title="No recent books"
            description="Start listening to find your rhythm"
            action={<Button onClick={() => navigate('/library')}>Browse Library</Button>}
          />
        )}
      </section>

      {/* Main Discover Grid: High Density */}
      <section className="space-y-4">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-6">
            <h2 className="text-xs font-black uppercase tracking-[0.2em] text-slate-100 flex items-center gap-2">
              <Compass size={14} className="text-cyan-400" />
              <span>Explore Library</span>
            </h2>
            <nav className="hidden sm:flex items-center gap-4 text-xs font-black uppercase tracking-widest text-slate-500">
              <button className="text-violet-400 border-b border-violet-400/50 pb-0.5">Trending</button>
              <button className="hover:text-slate-300 transition-colors">New Releases</button>
              <button className="hover:text-slate-300 transition-colors">Top Rated</button>
            </nav>
          </div>
          <button 
            onClick={() => navigate('/novel/library')}
            className="text-xs font-black uppercase tracking-widest text-slate-500 hover:text-white transition-colors"
          >
            See All
          </button>
        </div>

        {DISCOVER_NOVELS.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-4">
            {DISCOVER_NOVELS.map((novel, novelIndex) => (
              <div key={novel.id} className="group cursor-pointer space-y-2" onClick={() => handlePlay(novel)}>
                <div className="relative aspect-[2/3] rounded-xl overflow-hidden border border-white/[0.05] shadow-xl transition-transform duration-300 group-hover:-translate-y-1">
                  <img src={discoverCovers[novelIndex] ?? cfImage(novel.coverUrl, { width: 400, quality: 80, fit: 'cover' })} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" alt={novel.title} loading="lazy" decoding="async" width={400} height={600} />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end p-3">
                    <div className="w-8 h-8 rounded-full bg-violet-500 text-white flex items-center justify-center shadow-2xl">
                      <Play size={14} fill="currentColor" className="ml-0.5" />
                    </div>
                  </div>
                  {/* Status Badges */}
                  <div className="absolute top-2 left-2 flex flex-col gap-1">
                     <div className="bg-black/60 backdrop-blur-md px-1.5 py-0.5 rounded text-[8px] font-black text-amber-400 border border-amber-400/20 flex items-center gap-1 uppercase tracking-tighter" aria-label={`Rating: ${novel.rating}`}>
                       <Star size={8} fill="currentColor" aria-hidden="true" />
                       {novel.rating}
                     </div>
                  </div>
                </div>
                <div className="px-1 space-y-0.5">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-200 truncate group-hover:text-violet-400 transition-colors">
                    {novel.title}
                  </h3>
                  <div className="flex items-center justify-between text-xs font-bold uppercase tracking-widest text-slate-500">
                    <span className="truncate">{novel.author}</span>
                    <span className="shrink-0">{novel.views}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Compass size={24} />}
            title="Discover new stories"
            description="Explore trending novels picked for you"
            action={<Button onClick={() => navigate('/novel/library')}>Go to Library</Button>}
          />
        )}
      </section>

      {/* Categories / Genres (Ultra Dense) */}
      <section className="space-y-3 pb-8">
        <h2 className="text-xs font-black uppercase tracking-[0.2em] text-slate-500 flex items-center gap-2">
          <Layers size={14} />
          <span>Genres</span>
        </h2>
        <div className="flex flex-wrap gap-2">
          {['Action', 'LitRPG', 'Fantasy', 'Sci-Fi', 'Romance', 'Cultivation', 'Magic', 'Mystery', 'Cozy', 'Thriller', 'Urban'].map(genre => (
            <button 
              key={genre}
              onClick={() => setActiveGenre(activeGenre === genre ? null : genre)}
              aria-pressed={activeGenre === genre}
              className={`px-3 py-1.5 rounded-lg border text-xs font-black uppercase tracking-widest transition-all ${
                activeGenre === genre
                  ? 'border-vf-accent bg-vf-accent/10 text-vf-accent'
                  : 'border-white/5 bg-white/[0.02] text-slate-400 hover:bg-violet-500/10 hover:text-violet-300 hover:border-violet-500/20'
              }`}
            >
              {genre}
            </button>
          ))}
        </div>
      </section>

    </div>
  );
}