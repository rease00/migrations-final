"use client";

import React, { useCallback, useEffect, useState, Suspense } from "react";
import { useNavigate } from "react-router";
import { motion } from "framer-motion";
import { ArrowRight, BookOpen, Clock, Mic, Plus, Trash2, Heart, Sparkles, Loader2, User, Home, Search, ExternalLink } from "lucide-react";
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
  const [tab, setTab] = useState<TabState>("browse");

  const [books, setBooks] = useState<Book[]>([]);
  const [favorites, setFavorites] = useState<Set<string | number>>(new Set());
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [loadingBooks, setLoadingBooks] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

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
  }, [searchQuery]);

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
        tab === "creator" || tab === "account" ? "max-w-none h-full" : "max-w-[1600px]"
      )}
    >
      {/* Header - Compact */}
      <header className="flex items-center justify-between border-b border-white/5 pb-4">
        <div className="flex items-center gap-4">
          <button
            onClick={() => setTab('browse')}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/5 bg-white/5 text-slate-400 hover:text-white transition-all"
            title="Home"
          >
            <Home size={18} />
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
                "pb-1 text-[11px] font-black uppercase tracking-widest transition-all flex items-center gap-2",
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
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#4f7cff]/20 bg-[#4f7cff]/5 text-[#4f7cff] hover:bg-[#4f7cff]/10 hover:border-[#4f7cff]/40 transition-all"
            title="Switch to Studio App"
          >
            <BrandLogo className="h-5 w-5" />
          </button>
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
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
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
                <h3 className="text-sm font-black uppercase tracking-widest text-[color:var(--vf-text)] mb-2">No Favorites</h3>
                <p className="text-[10px] text-[color:var(--vf-text-muted)] max-w-xs leading-relaxed mb-6 uppercase font-bold tracking-wider">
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

        {/* Creator section */}
        {tab === "creator" && (
          <section className="h-full">
            <Suspense
              fallback={
                <div className="flex items-center justify-center h-64 gap-3">
                  <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
                  <span className="text-[10px] font-bold uppercase tracking-widest text-white/30">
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
  favorites,
  toggleFavorite,
  setSelectedBook,
  searchQuery,
  setSearchQuery,
}: {
  books: Book[];
  loading: boolean;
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
            <span className="absolute inset-y-0 left-0 flex items-center pl-2.5 pointer-events-none">
              <Search className="h-3 w-3 text-slate-400" />
            </span>
            <input
              type="text"
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-36 pl-8 pr-2 py-1 text-[10px] bg-white/5 border border-white/10 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-violet-500 focus:border-transparent transition-all shadow-inner"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute inset-y-0 right-0 pr-2 flex items-center text-[10px] font-black text-slate-500 hover:text-white transition-colors"
                title="Clear search"
              >
                ×
              </button>
            )}
          </div>
        )}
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
              <p className="text-[color:var(--vf-text-muted)]/40 font-bold uppercase tracking-widest">No books found</p>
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
      <p className="font-medium capitalize">{tab}</p>
      <p className="text-xs opacity-70">Full content browser coming in Phase 1.</p>
    </div>
  );
}

function BrandLogo({ className }: { className?: string }) {
  return (
    <svg className={className} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="none">
      <defs>
        <radialGradient id="vfOrb" cx="0" cy="0" r="1" gradientTransform="translate(94 72) rotate(43) scale(188)" gradientUnits="userSpaceOnUse">
          <stop stopColor="#5A4AC0" />
          <stop offset="0.58" stopColor="#43358D" />
          <stop offset="1" stopColor="#2A235C" />
        </radialGradient>
        <linearGradient id="vfCore" x1="96" y1="88" x2="162" y2="162" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6E5CFB" />
          <stop offset="1" stopColor="#A020F0" />
        </linearGradient>
        <linearGradient id="vfPulse" x1="34" y1="170" x2="90" y2="224" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FF4AA6" />
          <stop offset="1" stopColor="#DB1581" />
        </linearGradient>
        <filter id="vfGlow" x="0" y="0" width="256" height="256" colorInterpolationFilters="sRGB">
          <feDropShadow dx="0" dy="16" stdDeviation="14" floodColor="#26184f" floodOpacity="0.5" />
        </filter>
      </defs>

      <g filter="url(#vfGlow)">
        <circle cx="128" cy="128" r="94" fill="url(#vfOrb)" />
      </g>

      <rect x="78" y="78" width="100" height="100" rx="30" fill="#FFFFFF" fillOpacity="0.08" stroke="#FFFFFF" strokeOpacity="0.28" />
      <rect x="98" y="98" width="60" height="60" rx="14" fill="url(#vfCore)" />

      <path d="M128 148.5C136.008 148.5 142.5 142.008 142.5 134V122.5H136.5V134C136.5 138.694 132.694 142.5 128 142.5C123.306 142.5 119.5 138.694 119.5 134V122.5H113.5V134C113.5 142.008 119.992 148.5 128 148.5Z" fill="#F8FAFF"/>
      <rect x="120.5" y="108" width="15" height="29" rx="7.5" stroke="#F8FAFF" strokeWidth="5"/>
      <path d="M128 148.5V157" stroke="#F8FAFF" strokeWidth="5" strokeLinecap="round"/>

      <rect x="164" y="62" width="40" height="40" rx="12" fill="#FFBE0B" />
      <path d="M182 70.5L183.9 75.8L189.5 77.7L183.9 79.6L182 84.9L180.1 79.6L174.5 77.7L180.1 75.8L182 70.5Z" fill="white"/>
      <path d="M192.3 69.5L193.2 72L195.8 72.9L193.2 73.8L192.3 76.3L191.4 73.8L188.8 72.9L191.4 72L192.3 69.5Z" fill="white"/>

      <rect x="34" y="170" width="52" height="42" rx="13" fill="url(#vfPulse)" />
      <path d="M43 192.5H50L53 183L58 200L62 189L68 189" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}
