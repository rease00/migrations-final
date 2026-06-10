import React, { useMemo } from "react";

import { Heart } from "lucide-react";
import type { Book } from "../features/library/model/types";
import { getBookCover } from "@services/bookDiscoveryService";
import { cfImage } from "@/lib/cfImage";

interface BookCardProps {
  book: Book;
  onClick: (book: Book) => void;
  isFavorite: boolean;
  onToggleFavorite: (e: React.MouseEvent, book: Book) => void;
  isOffline?: boolean;
}

export const BookCard = React.memo(function BookCard({
  book,
  onClick,
  isFavorite,
  onToggleFavorite,
  isOffline = false,
}: BookCardProps) {
  const coverUrl = getBookCover(book);
  const optimizedCoverUrl = useMemo(
    () => cfImage(coverUrl, { width: 400, quality: 80, fit: "cover" }),
    [coverUrl],
  );
  const authors =
    (book.authors ?? [])
      .map((a) => a.name?.split(",").reverse().join(" ").trim())
      .filter(Boolean)
      .join(", ") || "Unknown Author";

  return (
    <div
      className="group relative flex cursor-pointer flex-col overflow-hidden rounded-[var(--lp-radius)]
                 border border-white/5
                 bg-[var(--lp-bg-card)]
                 shadow-lg
                 transition-all duration-500 hover:shadow-2xl hover:-translate-y-1 hover:border-[var(--lp-accent)]/30"
      onClick={() => onClick(book)}
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden bg-[#0a0e14]">
        <img
          src={optimizedCoverUrl}
          alt={book.title}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-110"
          loading="lazy"
          decoding="async"
          width={400}
          height={600}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0e14]/80 via-transparent to-transparent opacity-60 group-hover:opacity-40 transition-opacity" />

        <div className="absolute inset-0 flex items-end justify-between p-2.5">
          <span className="text-xs font-black uppercase tracking-widest text-white/90 bg-black/40 backdrop-blur-md px-2 py-1 rounded-md border border-white/5 shadow-inner">
            {book.download_count
              ? book.download_count >= 1000
                ? `${(book.download_count / 1000).toFixed(0)}k`
                : String(book.download_count)
              : "—"}
          </span>
        </div>

        <button
          onClick={(e) => onToggleFavorite(e, book)}
          className={`absolute top-2 right-2 p-2 rounded-xl backdrop-blur-xl border border-white/10 transition-all duration-300 ${
            isFavorite
              ? "bg-[var(--lp-accent)] text-black border-[var(--lp-accent)] shadow-[0_0_15px_rgba(71,214,202,0.3)]"
              : "bg-black/20 text-white/40 hover:bg-black/40 hover:text-white"
          }`}
        >
          <Heart
            className={`w-3.5 h-3.5 ${isFavorite ? "fill-current" : ""}`}
          />
        </button>
      </div>

      <div className="p-2.5 sm:p-3 flex flex-col flex-grow bg-gradient-to-b from-transparent to-black/20">
        <h3 className="mb-1 line-clamp-2 text-xs sm:text-xs font-black uppercase tracking-tight text-white/90 leading-tight transition-colors group-hover:text-[var(--lp-accent)]">
          {book.title}
        </h3>
        <p className="line-clamp-1 text-xs sm:text-xs font-bold uppercase tracking-wider text-white/30 group-hover:text-white/50 transition-colors">
          {authors}
        </p>
      </div>
    </div>
  );
});
