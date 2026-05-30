import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { Play, Star, Clock, BookOpen, Layers, BarChart, Eye, Sparkles, TrendingUp, Compass } from 'lucide-react';
import { useNovelAudioStore } from '../../src/features/novel/stores/useNovelAudioStore';
import { Button } from '../../src/ui/Button';
import { GlassPanel } from '../../src/ui/GlassPanel';
import { cn } from '../../src/ui/cn';
import type { Book, ReaderChapter } from '../../src/features/library/model/types';

// Optimized Mock Data
const MOCK_RECENT_BOOKS = [
  {
    id: 'shelf-1',
    title: 'Shadow Chronicles: The Void Mage',
    author: 'A. K. Frost',
    coverUrl: 'https://images.unsplash.com/photo-1543002588-bfa74002ed7e?w=200&auto=format&fit=crop&q=60',
    progress: 68,
    lastRead: '2h ago',
    currentChapter: { index: 14, title: 'Ch 15: Unleashing the Void' },
    audioUrl: '/assets/audio/music/novel_ambient_pages.mp3'
  },
  {
    id: 'shelf-2',
    title: 'Alchemy Empress',
    author: 'Lady Lin',
    coverUrl: 'https://images.unsplash.com/photo-1512820790803-83ca734da794?w=200&auto=format&fit=crop&q=60',
    progress: 35,
    lastRead: '1d ago',
    currentChapter: { index: 4, title: 'Ch 5: Gathering Herbs' },
    audioUrl: '/assets/audio/music/novel_romance_glow.mp3'
  },
  {
    id: 'shelf-3',
    title: 'Cyberpunk Syndicate',
    author: 'Victor Byte',
    coverUrl: 'https://images.unsplash.com/photo-1589829085413-56de8ae18c73?w=200&auto=format&fit=crop&q=60',
    progress: 12,
    lastRead: '3d ago',
    currentChapter: { index: 1, title: 'Ch 2: The Neon Heist' },
    audioUrl: '/assets/audio/music/novel_tension_dark.mp3'
  }
];

const DISCOVER_NOVELS = [
  {
    id: 'trend-1',
    title: 'Leveling Up in the Abyss',
    author: 'Damien Mercer',
    genre: 'LitRPG',
    rating: '4.9',
    views: '124K',
    coverUrl: 'https://images.unsplash.com/photo-1532012197267-da84d127e765?w=400&auto=format&fit=crop&q=80',
    audioUrl: '/assets/audio/music/novel_cinematic_arc.mp3'
  },
  {
    id: 'trend-2',
    title: 'Dracula\'s Reincarnation',
    author: 'Stoker Reborn',
    genre: 'Dark Fantasy',
    rating: '4.8',
    views: '86K',
    coverUrl: 'https://images.unsplash.com/photo-1618666012174-83b441c0bc76?w=400&auto=format&fit=crop&q=80',
    audioUrl: '/assets/audio/music/novel_mystery_night.mp3'
  },
  {
    id: 'trend-3',
    title: 'Alchemist Bakery',
    author: 'Serene Meadow',
    genre: 'Cozy Fantasy',
    rating: '4.9',
    views: '54K',
    coverUrl: 'https://images.unsplash.com/photo-1516979187457-637abb4f9353?w=400&auto=format&fit=crop&q=80',
    audioUrl: '/assets/audio/music/novel_comedy_bounce.mp3'
  },
  {
    id: 'new-1',
    title: 'The Eternal Gate',
    author: 'Jane Doe',
    genre: 'Epic Fantasy',
    rating: '4.7',
    views: '12K',
    coverUrl: 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?w=400&auto=format&fit=crop&q=80',
    audioUrl: '/assets/audio/music/novel_mystery_night.mp3'
  },
  {
    id: 'new-2',
    title: 'Starlight Sovereign',
    author: 'Star Lord',
    genre: 'Sci-Fi',
    rating: '4.9',
    views: '99K',
    coverUrl: 'https://images.unsplash.com/photo-1474932430478-3a7fb9082db4?w=400&auto=format&fit=crop&q=80',
    audioUrl: '/assets/audio/music/novel_ambient_pages.mp3'
  },
  {
    id: 'new-3',
    title: 'Forbidden Rune',
    author: 'Mystic Mike',
    genre: 'Magic',
    rating: '4.8',
    views: '45K',
    coverUrl: 'https://images.unsplash.com/photo-1509248961158-e54f6934749c?w=400&auto=format&fit=crop&q=80',
    audioUrl: '/assets/audio/music/novel_tension_dark.mp3'
  }
];

export default function NovelDashboard() {
  const navigate = useNavigate();
  const playBook = useNovelAudioStore((state) => state.playBook);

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
    <div className="mx-auto w-full max-w-[1600px] px-4 py-4 space-y-8 animate-fade-in overflow-x-hidden">
      
      {/* Top Section: Continue Listening (Dense Row) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-500 flex items-center gap-2">
            <Clock size={14} className="text-violet-500" />
            <span>Continue Listening</span>
          </h2>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {MOCK_RECENT_BOOKS.map((item) => (
            <div 
              key={item.id}
              className="flex items-center gap-3 p-2.5 rounded-xl border border-white/[0.04] bg-white/[0.02] hover:bg-white/[0.05] transition-all group cursor-pointer"
              onClick={() => handlePlay(item)}
            >
              <div className="relative w-12 h-16 shrink-0 rounded-lg overflow-hidden shadow-lg">
                <img src={item.coverUrl} className="w-full h-full object-cover" alt="" />
                <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <Play size={14} fill="currentColor" className="text-white ml-0.5" />
                </div>
              </div>
              <div className="min-w-0 flex-1 py-0.5">
                <h3 className="text-[10px] font-black uppercase tracking-wider text-slate-100 truncate">{item.title}</h3>
                <p className="text-[9px] font-mono text-slate-500 truncate mt-0.5">{item.currentChapter.title}</p>
                <div className="mt-2 w-full h-1 rounded-full bg-white/5 overflow-hidden">
                  <div className="h-full bg-violet-500" style={{ width: `${item.progress}%` }} />
                </div>
              </div>
              <div className="text-[9px] font-mono text-slate-500 tabular-nums pr-1">
                {item.progress}%
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Main Discover Grid: High Density */}
      <section className="space-y-4">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-6">
            <h2 className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-100 flex items-center gap-2">
              <Compass size={14} className="text-cyan-400" />
              <span>Explore Library</span>
            </h2>
            <nav className="hidden sm:flex items-center gap-4 text-[9px] font-black uppercase tracking-widest text-slate-500">
              <button className="text-violet-400 border-b border-violet-400/50 pb-0.5">Trending</button>
              <button className="hover:text-slate-300 transition-colors">New Releases</button>
              <button className="hover:text-slate-300 transition-colors">Top Rated</button>
            </nav>
          </div>
          <button 
            onClick={() => navigate('/novel/library')}
            className="text-[9px] font-black uppercase tracking-widest text-slate-500 hover:text-white transition-colors"
          >
            See All
          </button>
        </div>

        {/* The high-density grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-4">
          {DISCOVER_NOVELS.map((novel) => (
            <div key={novel.id} className="group cursor-pointer space-y-2" onClick={() => handlePlay(novel)}>
              <div className="relative aspect-[2/3] rounded-xl overflow-hidden border border-white/[0.05] shadow-xl transition-transform duration-300 group-hover:-translate-y-1">
                <img src={novel.coverUrl} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" alt={novel.title} />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end p-3">
                  <div className="w-8 h-8 rounded-full bg-violet-500 text-white flex items-center justify-center shadow-2xl">
                    <Play size={14} fill="currentColor" className="ml-0.5" />
                  </div>
                </div>
                {/* Status Badges */}
                <div className="absolute top-2 left-2 flex flex-col gap-1">
                   <div className="bg-black/60 backdrop-blur-md px-1.5 py-0.5 rounded text-[8px] font-black text-amber-400 border border-amber-400/20 flex items-center gap-1 uppercase tracking-tighter">
                    <Star size={8} fill="currentColor" />
                    {novel.rating}
                   </div>
                </div>
              </div>
              <div className="px-1 space-y-0.5">
                <h3 className="text-[10px] font-black uppercase tracking-wider text-slate-200 truncate group-hover:text-violet-400 transition-colors">
                  {novel.title}
                </h3>
                <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-slate-500">
                  <span className="truncate">{novel.author}</span>
                  <span className="shrink-0">{novel.views}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Categories / Genres (Ultra Dense) */}
      <section className="space-y-3 pb-8">
        <h2 className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-500 flex items-center gap-2">
          <Layers size={14} />
          <span>Genres</span>
        </h2>
        <div className="flex flex-wrap gap-2">
          {['Action', 'LitRPG', 'Fantasy', 'Sci-Fi', 'Romance', 'Cultivation', 'Magic', 'Mystery', 'Cozy', 'Thriller', 'Urban'].map(genre => (
            <button 
              key={genre}
              className="px-3 py-1.5 rounded-lg border border-white/5 bg-white/[0.02] text-[9px] font-black uppercase tracking-widest text-slate-400 hover:bg-violet-500/10 hover:text-violet-300 hover:border-violet-500/20 transition-all"
            >
              {genre}
            </button>
          ))}
        </div>
      </section>

    </div>
  );
}