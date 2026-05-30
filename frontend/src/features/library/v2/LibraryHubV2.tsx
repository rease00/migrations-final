"use client";

import React, { useCallback, useEffect, useState, Suspense } from "react";
import { useNavigate } from "react-router";
import { motion } from "framer-motion";
import { ArrowRight, BookOpen, Clock, Mic, Plus, Trash2, Heart, Sparkles, Loader2 } from "lucide-react";
import { Button } from "@/ui/Button";
import { GlassPanel } from "@/ui/GlassPanel";
import { cn } from "@/ui/cn";
import { fadeIn } from "@/ui/motion";
import { toast } from "sonner";
import {
  clearStudioDraft,
  loadStudioDraft,
} from "@services/studioDraftService";
import { APP_ROUTE_PATHS } from "../../../app/navigation";
import {
  fetchBooks,
  getBookCover,
  rememberSelectedLibraryBook,
  buildLibraryReadHref,
} from "../services/bookDiscoveryService";
import type { Book } from "../model/types";
import { BookCard } from "../components/BookCard";
import { BookDetail } from "../components/BookDetail";
import type { GenerationSettings } from "@/types";

/* ── helpers ─────────────────────────────────── */

interface StudioDraftEntry {
  text: string;
  meta?: Record<string, unknown>;
  savedAt: number;
}

function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function relativeTime(ms: number): string {
  const diff = Date.now() - ms;
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

/* ── lazy-loaded components ─────────────────── */

const NovelTabContent = React.lazy(() =>
  import("../../novel/components/NovelTabContent").then((m) => ({
    default: m.NovelTabContent,
  }))
);

import { RedesignedAccountView } from "../../account/AccountCommandCenter";

type TabState = "browse" | "favorites" | "writer" | "account";

const DEFAULT_NOVEL_SETTINGS: GenerationSettings = {
  voiceId: "en-US-Neural2-D",
  speed: 1,
  pitch: "Medium",
  language: "en-US",
  engine: "PRIME",
  helperProvider: "GEMINI",
};

/* ── main component ──────────────────────────── */

export function LibraryHubV2() {
  const navigate = useNavigate();
  const [draft, setDraft] = useState<StudioDraftEntry | null | undefined>(
    undefined,
  );
  // undefined = still loading, null = no draft
  const [tab, setTab] = useState<TabState>("browse");

  const [books, setBooks] = useState<Book[]>([]);
  const [favorites, setFavorites] = useState<Set<string | number>>(new Set());
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [loadingBooks, setLoadingBooks] = useState(false);

  // Load favorites from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem("vf-library-favorites");
      if (raw) {
        const ids: (string | number)[] = JSON.parse(raw);
        setFavorites(new Set(ids));
      }
    } catch { /* ignore */ }
  }, []);

  // Fetch books
  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoadingBooks(true);
      try {
        const response = await fetchBooks({ sort: "popular", languages: "en" });
        if (active) {
          setBooks(response.results ?? []);
        }
      } catch (err) {
        console.error("Failed to load books", err);
      } finally {
        if (active) {
          setLoadingBooks(false);
        }
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    loadStudioDraft().then(setDraft);
  }, []);

  const handleClearDraft = useCallback(async () => {
    await clearStudioDraft();
    setDraft(null);
  }, []);

  const saveFavorites = useCallback((next: Set<string | number>) => {
    setFavorites(next);
    try {
      localStorage.setItem("vf-library-favorites", JSON.stringify([...next]));
    } catch { /* ignore */ }
  }, []);

  const toggleFavorite = useCallback(
    (e: React.MouseEvent, book: Book) => {
      e.stopPropagation();
      const next = new Set(favorites);
      if (next.has(book.id)) next.delete(book.id);
      else next.add(book.id);
      saveFavorites(next);
    },
    [favorites, saveFavorites],
  );

  const handleRead = useCallback((book: Book) => {
    try {
      localStorage.setItem("vf-library-last-played", JSON.stringify(book));
    } catch { /* ignore */ }
    rememberSelectedLibraryBook(book);
    window.location.assign(buildLibraryReadHref(book));
  }, []);

  const favBooks = books.filter((b) => favorites.has(b.id));

  return (
    <motion.main
      {...fadeIn}
      data-testid="novel-workspace"
      className="mx-auto w-full max-w-[1600px] px-4 py-4 space-y-6"
    >
      {/* Header - Compact */}
      <header className="flex items-center justify-between border-b border-white/5 pb-4">
        <div>
          <h1 className="text-xl font-black uppercase tracking-[0.2em] text-slate-100">
            Library
          </h1>
          <p className="text-[10px] text-slate-500 uppercase font-bold tracking-widest mt-0.5">
            Manage your personal collection and favorites
          </p>
        </div>

        {/* Sub-navigation - Compact */}
        <div className="flex items-center gap-6">
          {([
            { key: "browse", label: "All Books" },
            { key: "favorites", label: "Favorites" },
          ] as const).map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setTab(key as TabState)}
              className={cn(
                "pb-1 text-[11px] font-black uppercase tracking-widest transition-all",
                tab === key
                  ? "border-b-2 border-violet-500 text-violet-400"
                  : "text-slate-500 hover:text-slate-200"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content Grid */}
      <div className="min-h-0 overflow-y-auto">
        {/* Browse section */}
        {tab === 'browse' && (
          <section className="space-y-4">
            <BrowseTabs
              books={books}
              loading={loadingBooks}
              favorites={favorites}
              toggleFavorite={toggleFavorite}
              setSelectedBook={setSelectedBook}
            />
          </section>
        )}

        {/* Favorites section */}
        {tab === 'favorites' && (
          <section>
            {favBooks.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center py-24">
                <div className="h-16 w-16 rounded-full bg-rose-500/10 flex items-center justify-center text-rose-400 mb-6 border border-rose-500/20">
                  <Heart className="h-8 w-8 fill-current" />
                </div>
                <h3 className="text-sm font-black uppercase tracking-widest text-white mb-2">No Favorites</h3>
                <p className="text-[10px] text-slate-500 max-w-xs leading-relaxed mb-6 uppercase font-bold tracking-wider">
                  Heart books to keep them here for quick access.
                </p>
                <Button variant="aurora" size="sm" onClick={() => setTab("browse")}>
                  Explore
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 gap-4">
                {favBooks.map((book) => (
                  <BookCard
                    key={book.id}
                    book={book}
                    onClick={setSelectedBook}
                    isFavorite={true}
                    onToggleFavorite={toggleFavorite}
                  />
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Book detail modal */}
      {selectedBook && (
        <BookDetail
          book={selectedBook}
          onClose={() => setSelectedBook(null)}
          isFavorite={favorites.has(selectedBook.id)}
          onToggleFavorite={(b) => {
            const next = new Set(favorites);
            if (next.has(b.id)) next.delete(b.id);
            else next.add(b.id);
            saveFavorites(next);
          }}
          onRead={handleRead}
        />
      )}
    </motion.main>
  );
}

/* ── Browse tabs ─────────────────────────────── */

type BrowseTab = "novels" | "comics" | "favorites" | "imported";

const BROWSE_TABS: { id: BrowseTab; label: string }[] = [
  { id: "novels", label: "Novels" },
  { id: "comics", label: "Comics" },
  { id: "favorites", label: "Favorites" },
  { id: "imported", label: "Imported" },
];

function BrowseTabs({
  books,
  loading,
  favorites,
  toggleFavorite,
  setSelectedBook,
}: {
  books: Book[];
  loading: boolean;
  favorites: Set<string | number>;
  toggleFavorite: (e: React.MouseEvent, book: Book) => void;
  setSelectedBook: (book: Book | null) => void;
}) {
  const [active, setActive] = useState<BrowseTab>("novels");

  return (
    <div>
      <div
        role="tablist"
        aria-label="Browse categories"
        className="mb-4 flex gap-0 border-b border-white/10"
      >
        {BROWSE_TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={active === t.id}
            onClick={() => setActive(t.id)}
            className={cn(
              "px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aurora-1)]",
              active === t.id
                ? "-mb-px border-b-2 border-[var(--aurora-1)] text-[var(--vf-color-text-primary)]"
                : "text-[var(--vf-color-text-muted)] hover:text-[var(--vf-color-text-primary)]",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {active === "novels" ? (
          loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4 md:gap-5 py-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="animate-pulse rounded-lg overflow-hidden">
                  <div className="aspect-[2/3] bg-white/10 rounded-lg" />
                  <div className="mt-2 space-y-1.5 px-0.5">
                    <div className="h-3 bg-white/10 rounded w-3/4" />
                    <div className="h-2.5 bg-white/10 rounded w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : books.length === 0 ? (
            <div className="text-center py-16">
              <p className="text-white/20 font-bold uppercase tracking-widest">No books found</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4 md:gap-5 py-4">
              {books.slice(0, 12).map((book) => (
                <BookCard
                  key={book.id}
                  book={book}
                  onClick={setSelectedBook}
                  isFavorite={favorites.has(book.id)}
                  onToggleFavorite={toggleFavorite}
                />
              ))}
            </div>
          )
        ) : (
          <BrowsePlaceholder tab={active} />
        )}
      </div>
    </div>
  );
}

function BrowsePlaceholder({ tab }: { tab: BrowseTab }) {
  return (
    <div className="flex min-h-[180px] flex-col items-center justify-center gap-2 text-sm text-[var(--vf-color-text-muted)]">
      <BookOpen className="h-8 w-8 opacity-30" />
      <p className="font-medium capitalize">{tab}</p>
      <p className="text-xs opacity-70">Full content browser coming in Phase 1.</p>
    </div>
  );
}
