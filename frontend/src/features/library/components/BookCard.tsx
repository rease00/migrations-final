import React, { useMemo } from 'react';

import { Heart } from 'lucide-react';
import { cn } from '@/ui/cn';
import type { Book } from '../model/types';
import { getBookCover } from '../services/bookDiscoveryService';
import { cfImage } from '@/lib/cfImage';

interface BookCardProps {
  book: Book;
  onClick: (book: Book) => void;
  isFavorite: boolean;
  onToggleFavorite: (e: React.MouseEvent, book: Book) => void;
  isOffline?: boolean;
}

export const BookCard: React.FC<BookCardProps> = ({
  book,
  onClick,
  isFavorite,
  onToggleFavorite,
  isOffline = false,
}) => {
  const coverUrl = getBookCover(book);
  const optimizedCoverUrl = useMemo(
    () => cfImage(coverUrl, { width: 400, quality: 80, fit: 'cover' }),
    [coverUrl],
  );
  const authors =
    (book.authors ?? [])
      .map((a) => a.name?.split(',').reverse().join(' ').trim())
      .filter(Boolean)
      .join(', ') || 'Unknown Author';

  // Determine genre/subject from first tag
  const genre = (book.subjects ?? [])[0]?.split(' -- ')[0];

  return (
    <div
      className="group relative flex cursor-pointer flex-col overflow-hidden rounded-xl
                 border border-white/5 bg-slate-900/40
                 transition-all duration-300 hover:shadow-2xl hover:-translate-y-0.5 hover:border-violet-500/30"
      onClick={() => onClick(book)}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick(book);
        }
      }}
      role="button"
      aria-label={`Read ${book.title}`}
    >
      {/* Cover image */}
      <div className="relative aspect-[2/3] w-full overflow-hidden bg-[color:var(--vf-bg)]">
        <img
          src={optimizedCoverUrl}
          alt={book.title}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-110"
          loading="lazy"
          decoding="async"
          width={400}
          height={600}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-60 group-hover:opacity-40 transition-opacity" />
        
        {/* Bottom-left badge: reads + genre */}
        <div className="absolute bottom-2 left-2 right-2 flex items-end justify-between">
          <div className="flex flex-col gap-1 min-w-0">
            {genre && (
              <span className="inline-block self-start text-[9px] font-black uppercase tracking-widest text-violet-300 bg-violet-500/20 backdrop-blur-md px-1.5 py-0.5 rounded border border-violet-500/20 truncate max-w-full">
                {genre}
              </span>
            )}
          </div>
          <span className="text-[10px] font-black uppercase tracking-widest text-white/70 bg-black/40 backdrop-blur-md px-1.5 py-0.5 rounded border border-white/5 shrink-0">
            {book.download_count
              ? book.download_count >= 1000
                ? `${(book.download_count / 1000).toFixed(0)}k`
                : String(book.download_count)
              : '—'}
          </span>
        </div>

        {/* Favorite button */}
        <button
          onClick={(e) => onToggleFavorite(e, book)}
          aria-label={isFavorite ? "Remove from favorites" : "Add to favorites"}
          className={cn(
            "absolute top-2 right-2 p-1.5 rounded-lg backdrop-blur-xl border transition-all duration-300",
            isFavorite
              ? "bg-violet-500 text-white border-violet-400 shadow-[0_0_10px_rgba(139,92,246,0.3)]"
              : "bg-black/20 text-white/40 border-white/10 hover:bg-black/40 hover:text-white"
          )}
        >
          <Heart className={cn("w-3 h-3", isFavorite && "fill-current")} />
        </button>
      </div>

      {/* Info */}
      <div className="p-2 flex flex-col flex-grow">
        <h3 className="line-clamp-2 text-[11px] font-black uppercase tracking-tight text-white/90 leading-tight transition-colors group-hover:text-violet-400">
          {book.title}
        </h3>
        <p className="line-clamp-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 mt-0.5 group-hover:text-slate-400 transition-colors">
          {authors}
        </p>
      </div>
    </div>
  );
};
