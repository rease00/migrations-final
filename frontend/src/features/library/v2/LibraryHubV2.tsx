
import React, { useCallback, useEffect, useState, Suspense } from "react";
import { useNavigate, useNavigation } from "react-router";
import { motion } from "motion/react";
import { AlertCircle, BookOpen, RefreshCw, Heart, Loader2, User, Home, Search } from "lucide-react";
import { Button } from "@/ui/Button";
import { EmptyState } from "@/ui/EmptyState";
import { cn } from "@/ui/cn";
import { fadeIn } from "@/ui/motion";
import { toast } from "sonner";

import {
  fetchBooks,
  rememberSelectedLibraryBook,
  buildLibraryReadHref,
} from "../services/bookDiscoveryService";
import type { Book } from "../model/types";
import { BookCard } from "../components/BookCard";
import { BookDetail } from "../components/BookDetail";
import { BrandLogo } from "@/components/BrandLogo";
import type { GenerationSettings } from "@/types";

/* ── helpers ─────────────────────────────────── */

/* ── lazy-loaded components ─────────────────── */

const CreatorWorkspace = React.lazy(() =>
  import("../../novel/components/CreatorWorkspace").then((m) => ({
    default: m.CreatorWorkspace,
  }))
);

import { RedesignedAccountView } from "../../account/AccountCommandCenter";

type TabState = "browse" | "favorites" | "creator" | "account";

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
  const navigation = useNavigation();
  const isRouteNavigating = navigation.state === "loading";
  const [tab, setTab] = useState<TabState>("browse");

  const [books, setBooks] = useState<Book[]>([]);
  const [favorites, setFavorites] = useState<Set<string | number>>(new Set());
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [loadingBooks, setLoadingBooks] = useState(false);
  const [booksError, setBooksError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");

  const refetchBooks = useCallback(() => {
    setBooksError(null);
    setReloadKey((k) => k + 1);
  }, []);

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

  // Fetch books (debounced by 400ms)
  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoadingBooks(true);
      setBooksError(null);
      try {
        const response = await fetchBooks({
          sort: "popular",
          search: searchQuery.trim() || undefined,
        });
        if (active) {
          setBooks(response.results ?? []);
        }
      } catch (err) {
        console.error("Failed to load books", err);
        if (active) {
          setBooksError(err instanceof Error ? err.message : "Failed to load books.");
        }
      } finally {
        if (active) {
          setLoadingBooks(false);
        }
      }
    };

    const delayDebounceFn = setTimeout(() => {
      load();
    }, 400);

    return () => {
      active = false;
      clearTimeout(delayDebounceFn);
    };
  }, [searchQuery, reloadKey]);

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

  const handleToast = useCallback(
    (msg: string, type?: "success" | "error" | "info") => {
      if (type === "error") toast.error(msg);
      else if (type === "success") toast.success(msg);
      else toast(msg);
    },
    [],
  );

  const handleSwitchToStudio = useCallback(
    (content: string, _title?: string) => {
      const draft = String(content || '').trim();
      if (draft) {
        try {
          localStorage.setItem('vf_studio_draft_text', draft);
        } catch { /* ignore */ }
      }
      navigate("/app/studio");
    },
    [navigate],
  );

  const favBooks = books.filter((b) => favorites.has(b.id));

  return (
    <motion.main
      {...fadeIn}
      data-testid="novel-workspace"
      className={cn(
        "mx-auto w-full px-4 py-4 space-y-6",
        tab === "creator" || tab === "account" ? "max-w-none h-full" : "max-w-[1400px]"
      )}
    >
      {/* Header - Compact */}
      <header className="flex items-center justify-between border-b border-white/5 pb-4">
        <div className="flex items-center gap-4">
          <button
            onClick={() => setTab('browse')}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/5 bg-white/5 text-slate-400 hover:text-white transition-all"
            title="Home"
            aria-label="Home"
          >
            <Home aria-hidden="true" size={18} />
          </button>
          <h1 className="text-lg font-bold text-white tracking-wide">Library</h1>
        </div>

        {/* Sub-navigation - Compact */}
        <div className="flex items-center gap-6">
          {([
            { key: "favorites", label: "Favorites", icon: undefined },
            { key: "creator", label: "Creator", icon: undefined },
            { key: "account", label: "Account", icon: User },
          ] as const).map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key as TabState)}
              title={label}
              aria-label={label}
              className={cn(
                "pb-1 text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2",
                tab === key
                  ? "border-b-2 border-violet-500 text-violet-400"
                  : "text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)]"
              )}
            >
              {Icon ? <Icon className="h-4 w-4" /> : label}
              {Icon && tab === key && <span className="ml-1">{label}</span>}
            </button>
          ))}

          {/* Switch to Studio App Button (Far Right) */}
          <button
            onClick={() => navigate("/app/studio")}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[color:var(--vf-accent-secondary)]/20 bg-[color:var(--vf-accent-secondary)]/5 text-[color:var(--vf-accent-secondary)] hover:bg-[color:var(--vf-accent-secondary)]/10 hover:border-[color:var(--vf-accent-secondary)]/40 transition-all"
            // DE-003: hex → token (was #4f7cff × 5)
            title="Switch to Studio App"
            aria-label="Switch to Studio App"
          >
            <BrandLogo aria-hidden="true" className="h-5 w-5" showWordmark={false} />
          </button>
        </div>
      </header>

      {/* Main Content Grid */}
      <div className="min-h-0 overflow-y-auto" aria-busy={isRouteNavigating || loadingBooks}>
        {/* Browse section */}
        {tab === 'browse' && (
          <section className="space-y-4">
            <BrowseTabs
              books={books}
              loading={loadingBooks}
              error={booksError}
              onRetry={refetchBooks}
              favorites={favorites}
              toggleFavorite={toggleFavorite}
              setSelectedBook={setSelectedBook}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
            />
          </section>
        )}

        {/* Favorites section */}
        {tab === 'favorites' && (
          <section>
            {favBooks.length === 0 ? (
              <EmptyState
                icon={<Heart aria-hidden="true" className="fill-current" />}
                title="No favorites yet"
                description="Tap the heart on any book to keep it here for quick access."
                action={
                  <Button variant="aurora" size="sm" onClick={() => setTab("browse")}>
                    Browse books
                  </Button>
                }
                className="py-12"
              />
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

        {/* Creator section */}
        {tab === "creator" && (
          <section className="h-full">
            <Suspense
              fallback={
                <div className="flex items-center justify-center h-64 gap-3">
                  <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
                  <span className="text-xs font-bold uppercase tracking-widest text-white/30">
                    Loading Creator Workspace
                  </span>
                </div>
              }
            >
              <CreatorWorkspace
                settings={DEFAULT_NOVEL_SETTINGS}
                onToast={handleToast}
                onSendToStudio={handleSwitchToStudio}
              />
            </Suspense>
          </section>
        )}

        {/* Account section */}
        {tab === "account" && (
          <section className="py-2">
            <RedesignedAccountView setScreen={() => {}} embeddedMode={true} />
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

type BrowseTab = "novels" | "comics" | "imported";

const BROWSE_TABS: { id: BrowseTab; label: string }[] = [
  { id: "novels", label: "Novels" },
  { id: "comics", label: "Comics" },
  { id: "imported", label: "Imported" },
];

function BrowseTabs({
  books,
  loading,
  error,
  onRetry,
  favorites,
  toggleFavorite,
  setSelectedBook,
  searchQuery,
  setSearchQuery,
}: {
  books: Book[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  favorites: Set<string | number>;
  toggleFavorite: (e: React.MouseEvent, book: Book) => void;
  setSelectedBook: (book: Book | null) => void;
  searchQuery: string;
  setSearchQuery: (val: string) => void;
}) {
  const navigate = useNavigate();
  const [active, setActive] = useState<BrowseTab>("novels");

  return (
    <div>
      <div
        role="tablist"
        aria-label="Browse categories"
        className="mb-4 flex items-center justify-between border-b border-white/10"
      >
        <div className="flex gap-0">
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

        {/* Small search icon/input on the right side of the category row */}
        {active === "novels" && (
          <div className="relative mb-1 mr-1 shrink-0">
            <span aria-hidden="true" className="absolute inset-y-0 left-0 flex items-center pl-2.5 pointer-events-none">
              <Search className="h-3 w-3 text-slate-400" />
            </span>
            <input
              type="text"
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search novels"
              className="w-36 pl-8 pr-2 py-1 text-xs bg-white/5 border border-white/10 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-violet-500 focus:border-transparent transition-all shadow-inner"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute inset-y-0 right-0 pr-2 flex items-center text-xs font-black text-slate-500 hover:text-white transition-colors"
                title="Clear search"
                aria-label="Clear search"
              >
                <span aria-hidden="true">×</span>
              </button>
            )}
          </div>
        )}
      </div>
      <div role="tabpanel">
        {active === "novels" ? (
          error ? (
            <div
              role="alert"
              aria-live="assertive"
              className="flex flex-col items-center justify-center text-center py-10 gap-4"
            >
              <div className="h-14 w-14 rounded-full bg-rose-500/10 flex items-center justify-center text-rose-400 border border-rose-500/20">
                <AlertCircle aria-hidden="true" className="h-7 w-7" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-[color:var(--vf-text)]">Couldn't load books</h3>
                <p className="text-xs text-[color:var(--vf-text-muted)] max-w-xs mt-1 leading-relaxed">{error}</p>
              </div>
              <Button variant="aurora" size="sm" onClick={onRetry}>
                <RefreshCw aria-hidden="true" className="h-3.5 w-3.5 mr-1.5" />
                Try again
              </Button>
            </div>
          ) : loading ? (
            <div
              role="status"
              aria-live="polite"
              aria-label="Loading books"
              className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4 md:gap-5 py-4"
            >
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
            <EmptyState
              icon={<BookOpen aria-hidden="true" />}
              title={searchQuery.trim() ? "No matches found" : "No books available"}
              description={
                searchQuery.trim()
                  ? "Try a different search term, or clear the filter to browse all books."
                  : "We couldn't find any books to show. Check back soon — new titles are added regularly."
              }
              action={
                searchQuery.trim() ? (
                  <Button variant="aurora" size="sm" onClick={() => setSearchQuery("")}>
                    Clear search
                  </Button>
                ) : (
                  <Button variant="aurora" size="sm" onClick={onRetry}>
                    Refresh
                  </Button>
                )
              }
            />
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
      <p className="font-medium capitalize">{tab}</p>
      <p className="text-xs opacity-70">Full content browser coming in Phase 1.</p>
    </div>
  );
}


