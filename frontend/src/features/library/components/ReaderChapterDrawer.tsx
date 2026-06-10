import React, { useCallback, useEffect, useRef } from 'react';
import { X, Search, Bookmark, BookmarkCheck } from 'lucide-react';

interface ChapterItem {
  index: number;
  title: string;
  id?: string;
}

interface ReaderChapterDrawerProps {
  open: boolean;
  onClose: () => void;
  chapters: ChapterItem[];
  selectedIndex: number;
  onSelect: (index: number) => void;
  bookmarks: number[];
  onToggleBookmark: (index: number) => void;
}

export function ReaderChapterDrawer({
  open,
  onClose,
  chapters,
  selectedIndex,
  onSelect,
  bookmarks,
  onToggleBookmark,
}: ReaderChapterDrawerProps) {
  const drawerRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const [searchQuery, setSearchQuery] = React.useState('');

  const filteredChapters = chapters.filter((ch) => {
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    return (
      ch.title.toLowerCase().includes(query) ||
      `chapter ${ch.index + 1}`.includes(query)
    );
  });

  const handleBackdropClick = useCallback(
    (e: React.MouseEvent) => {
      if (e.target === backdropRef.current) onClose();
    },
    [onClose],
  );

  const handleSelect = useCallback(
    (index: number) => {
      onSelect(index);
      onClose();
    },
    [onSelect, onClose],
  );

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose]);

  // Prevent body scroll when open
  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  return (
    <>
      {/* Backdrop */}
      <div
        ref={backdropRef}
        className="vf-bottom-sheet__backdrop"
        data-open={String(open)}
        onClick={handleBackdropClick}
        aria-hidden="true"
      />

      {/* Drawer */}
      <div
        ref={drawerRef}
        className="vf-drawer vf-drawer--left"
        data-open={String(open)}
        role="dialog"
        aria-label="Chapter navigation"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-[#0a0f1a] border-b border-white/5 px-4 py-3">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">
              Chapters
            </h2>
            <button
              onClick={onClose}
              className="p-2 rounded-lg bg-white/5 text-white/60 hover:bg-white/10 hover:text-white transition-colors"
              aria-label="Close chapter list"
            >
              <X size={16} />
            </button>
          </div>

          {/* Search */}
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30" />
            <input
              type="text"
              placeholder="Search chapters..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-white placeholder-white/30 focus:outline-none focus:ring-1 focus:ring-violet-500"
            />
          </div>
        </div>

        {/* Chapter list */}
        <div className="px-2 py-2">
          {filteredChapters.map((ch) => {
            const isActive = ch.index === selectedIndex;
            const isBookmarked = bookmarks.includes(ch.index);
            return (
              <button
                key={ch.index}
                onClick={() => handleSelect(ch.index)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                  isActive
                    ? 'bg-violet-600/20 text-violet-300 border border-violet-500/20'
                    : 'text-white/70 hover:bg-white/5 border border-transparent'
                }`}
              >
                <span className={`text-xs font-bold uppercase tracking-wider min-w-[2rem] ${
                  isActive ? 'text-violet-400' : 'text-white/30'
                }`}>
                  {ch.index + 1}
                </span>
                <span className="flex-1 text-sm font-medium truncate">
                  {ch.title || `Chapter ${ch.index + 1}`}
                </span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleBookmark(ch.index);
                  }}
                  className="p-1 rounded-md hover:bg-white/10 transition-colors"
                  aria-label={isBookmarked ? 'Remove bookmark' : 'Add bookmark'}
                >
                  {isBookmarked ? (
                    <BookmarkCheck size={14} className="text-yellow-400 fill-current" />
                  ) : (
                    <Bookmark size={14} className="text-white/30" />
                  )}
                </button>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
