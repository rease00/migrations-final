import React, { useCallback, useEffect, useState, Suspense } from "react";
import { useNavigate, useNavigation } from "react-router";
import { motion } from "motion/react";
import {
  AlertCircle,
  BookOpen,
  RefreshCw,
  Heart,
  Loader2,
  User,
  Home,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/ui/Button";
import { EmptyState } from "@/ui/EmptyState";
import { cn } from "@/ui/cn";
import { fadeIn } from "@/ui/motion";
import { toast } from "sonner";

import {
  fetchBooks,
  rememberSelectedNovelBook,
  buildNovelReadHref,
} from "../services/bookDiscoveryService";
import type { Book } from "../model/types";
import { BookCard } from "../components/BookCard";
import { BookDetail } from "../components/BookDetail";
import { BrandLogo } from "@/components/BrandLogo";
import { MobileBottomNav } from "../components/MobileBottomNav";
import type { GenerationSettings } from "@/types";

/* ── lazy-loaded components ─────────────────── */

const CreatorWorkspace = React.lazy(() =>
  import("../../novel/components/CreatorWorkspace").then((m) => ({
    default: m.CreatorWorkspace,
  })),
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

/* ── responsive hook ────────────────────────── */

function useResponsive() {
  const [bp, setBp] = useState<"mobile" | "tablet" | "desktop">(() => {
    if (typeof window === "undefined") return "desktop";
    if (window.innerWidth < 640) return "mobile";
    if (window.innerWidth < 1024) return "tablet";
    return "desktop";
  });
  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth < 640) setBp("mobile");
      else if (window.innerWidth < 1024) setBp("tablet");
      else setBp("desktop");
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return bp;
}

/* ── main component ──────────────────────────── */

export function NovelHub() {
  const navigate = useNavigate();
  const navigation = useNavigation();
  const isRouteNavigating = navigation.state === "loading";
  const [tab, setTab] = useState<TabState>("browse");
  const bp = useResponsive();
  const isMobile = bp === "mobile";

  const [books, setBooks] = useState<Book[]>([]);
  const [favorites, setFavorites] = useState<Set<string | number>>(new Set());
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [loadingBooks, setLoadingBooks] = useState(false);
  const [booksError, setBooksError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);

  const refetchBooks = useCallback(() => {
    setBooksError(null);
    setReloadKey((k) => k + 1);
  }, []);

  // Load favorites from localStorage (with migration)
  useEffect(() => {
    try {
      let raw = localStorage.getItem("vf-novel-favorites");
      if (!raw) {
        const oldRaw = localStorage.getItem("vf-library-favorites");
        if (oldRaw) {
          localStorage.setItem("vf-novel-favorites", oldRaw);
          localStorage.removeItem("vf-library-favorites");
          raw = oldRaw;
        }
      }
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
      setBooksError(null);
      try {
        const response = await fetchBooks({
          sort: "popular",
          search: searchQuery.trim() || undefined,
        });
        if (active) setBooks(response.results ?? []);
      } catch (err) {
        console.error("Failed to load books", err);
        if (active) {
          setBooksError(err instanceof Error ? err.message : "Failed to load books.");
        }
      } finally {
        if (active) setLoadingBooks(false);
      }
    };
    const delay = setTimeout(load, 400);
    return () => { active = false; clearTimeout(delay); };
  }, [searchQuery, reloadKey]);

  const saveFavorites = useCallback((next: Set<string | number>) => {
    setFavorites(next);
    try { localStorage.setItem("vf-novel-favorites", JSON.stringify([...next])); } catch {}
  }, []);

  const toggleFavorite = useCallback((e: React.MouseEvent, book: Book) => {
    e.stopPropagation();
    const next = new Set(favorites);
    if (next.has(book.id)) next.delete(book.id);
    else next.add(book.id);
    saveFavorites(next);
  }, [favorites, saveFavorites]);

  const handleRead = useCallback((book: Book) => {
    try { localStorage.setItem("vf-novel-last-played", JSON.stringify(book)); } catch {}
    rememberSelectedNovelBook(book);
    const isNovelApp = typeof window !== "undefined" && !window.location.pathname.startsWith("/app/");
    const basePath = isNovelApp ? "/library" : "/app/novel";
    window.location.assign(buildNovelReadHref(book, basePath));
  }, []);

  const handleToast = useCallback((msg: string, type?: "success" | "error" | "info") => {
    if (type === "error") toast.error(msg);
    else if (type === "success") toast.success(msg);
    else toast(msg);
  }, []);

  const handleSwitchToStudio = useCallback((content: string, _title?: string) => {
    const draft = String(content || "").trim();
    if (draft) { try { localStorage.setItem("vf_studio_draft_text", draft); } catch {} }
    const isNovelApp = typeof window !== "undefined" && !window.location.pathname.startsWith("/app/");
    navigate(isNovelApp ? "/novel" : "/app/studio");
  }, [navigate]);

  const favBooks = books.filter((b) => favorites.has(b.id));

  const goHome = useCallback(() => setTab("browse"), []);
  const isFullWidth = tab === "creator" || tab === "account";

  /* ── grid columns by breakpoint ───────────── */
  const gridCols = isMobile
    ? "grid-cols-3 gap-2"
    : bp === "tablet"
      ? "grid-cols-4 sm:grid-cols-5 gap-2.5"
      : "grid-cols-5 sm:grid-cols-6 lg:grid-cols-7 xl:grid-cols-8 2xl:grid-cols-9 gap-3";

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:px-4 focus:py-2 focus:bg-violet-600 focus:text-white focus:rounded-lg focus:text-sm"
      >
        Skip to main content
      </a>
      <motion.main
        {...fadeIn}
        id="main-content"
        data-testid="novel-workspace"
        className={cn(
          "mx-auto w-full px-4 space-y-6",
          isFullWidth ? "max-w-none h-full py-4" : "max-w-[1600px] py-4",
        )}
      >
        {/* ════════════════════════════════════════════
            HEADER — Mobile
           ════════════════════════════════════════════ */}
        {isMobile ? (
          <header className="sticky top-0 z-50 bg-[#020810]/95 backdrop-blur-xl -mx-4 px-4 pt-3 pb-3 border-b border-white/5">
            <div className="flex items-center gap-3 mb-3">
              <button
                onClick={goHome}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/5 bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 transition-all"
                title="Home"
                aria-label="Home"
              >
                <Home aria-hidden="true" size={18} />
              </button>
              <h1 className="flex-1 text-lg font-black tracking-tight text-white">
                Novel
              </h1>
              <button
                onClick={() => {
                  const isNovelApp = !window.location.pathname.startsWith("/app/");
                  navigate(isNovelApp ? "/novel" : "/app/studio");
                }}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[color:var(--vf-accent-secondary)]/20 bg-[color:var(--vf-accent-secondary)]/5 text-[color:var(--vf-accent-secondary)] hover:bg-[color:var(--vf-accent-secondary)]/10 transition-all"
                title="Switch to Studio App"
                aria-label="Switch to Studio App"
              >
                <BrandLogo aria-hidden="true" className="h-5 w-5" showWordmark={false} />
              </button>
            </div>
            {/* Mobile search — full width */}
            {tab === "browse" && (
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search novels..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setSearchFocused(false)}
                  aria-label="Search novels"
                  className={cn(
                    "w-full pl-10 pr-10 py-2.5 text-sm bg-white/5 border rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500/50 transition-all",
                    searchFocused ? "border-violet-500/50" : "border-white/10",
                  )}
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 rounded-md hover:bg-white/10 text-slate-500 hover:text-white transition-colors"
                    aria-label="Clear search"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            )}
          </header>
        ) : (
          /* ════════════════════════════════════════════
              HEADER — Desktop / Tablet
             ════════════════════════════════════════════ */
          <header className="sticky top-0 z-50 -mx-4 px-4 pt-4 pb-0 bg-[#020810]/95 backdrop-blur-xl border-b border-white/5">
            {/* Top row */}
            <div className="flex items-center justify-between pb-3">
              <div className="flex items-center gap-3">
                <button
                  onClick={goHome}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/5 bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 transition-all"
                  title="Home"
                  aria-label="Home"
                >
                  <Home aria-hidden="true" size={18} />
                </button>
                <h1 className="text-xl font-black tracking-tight text-white">
                  Novel
                </h1>
              </div>
              <div className="flex items-center gap-2">
                {/* Search — desktop */}
                {tab === "browse" && (
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Search novels..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      aria-label="Search novels"
                      className="w-56 lg:w-72 pl-10 pr-8 py-2 text-sm bg-white/5 border border-white/10 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500/50 transition-all"
                    />
                    {searchQuery && (
                      <button
                        onClick={() => setSearchQuery("")}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 rounded-md hover:bg-white/10 text-slate-500 hover:text-white transition-colors"
                        aria-label="Clear search"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                )}
                <button
                  onClick={() => {
                    const isNovelApp = !window.location.pathname.startsWith("/app/");
                    navigate(isNovelApp ? "/novel" : "/app/studio");
                  }}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-[color:var(--vf-accent-secondary)]/20 bg-[color:var(--vf-accent-secondary)]/5 text-[color:var(--vf-accent-secondary)] hover:bg-[color:var(--vf-accent-secondary)]/10 hover:border-[color:var(--vf-accent-secondary)]/40 transition-all"
                  title="Switch to Studio App"
                  aria-label="Switch to Studio App"
                >
                  <BrandLogo aria-hidden="true" className="h-5 w-5" showWordmark={false} />
                </button>
              </div>
            </div>
            {/* Tab bar */}
            <div className="flex items-center gap-1 -mb-px">
              {(
                [
                  { key: "browse" as const, label: "Browse", icon: BookOpen },
                  { key: "favorites" as const, label: "Favorites", icon: Heart },
                  { key: "creator" as const, label: "Creator", icon: Sparkles },
                  { key: "account" as const, label: "Account", icon: User },
                ]
              ).map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  onClick={() => setTab(key)}
                  title={label}
                  aria-label={label}
                  className={cn(
                    "flex items-center gap-2 px-4 py-2.5 text-xs font-bold uppercase tracking-wider transition-all rounded-t-lg",
                    tab === key
                      ? "bg-white/5 text-violet-400 border-b-2 border-violet-500"
                      : "text-slate-500 hover:text-slate-300 hover:bg-white/[0.02]",
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              ))}
            </div>
          </header>
        )}

        {/* ════════════════════════════════════════════
            CONTENT
           ════════════════════════════════════════════ */}
        <div
          className={cn("min-h-0 overflow-y-auto", isMobile && "pb-24")}
          aria-busy={isRouteNavigating || loadingBooks}
        >
          {/* Browse section */}
          {tab === "browse" && (
            <section className="space-y-4">
              {booksError ? (
                <div role="alert" className="flex flex-col items-center justify-center text-center py-16 gap-4">
                  <div className="h-14 w-14 rounded-full bg-rose-500/10 flex items-center justify-center text-rose-400 border border-rose-500/20">
                    <AlertCircle className="h-7 w-7" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[color:var(--vf-text)]">Couldn't load novels</h3>
                    <p className="text-xs text-[color:var(--vf-text-muted)] max-w-xs mt-1 leading-relaxed">{booksError}</p>
                  </div>
                  <Button variant="aurora" size="sm" onClick={refetchBooks}>
                    <RefreshCw aria-hidden="true" className="h-3.5 w-3.5 mr-1.5" />
                    Try again
                  </Button>
                </div>
              ) : loadingBooks ? (
                <div role="status" className={cn("grid animate-pulse", gridCols)}>
                  {Array.from({ length: isMobile ? 6 : 12 }).map((_, i) => (
                    <div key={i} className="rounded-xl overflow-hidden">
                      <div className="aspect-[2/3] bg-white/5 rounded-xl" />
                      <div className="mt-2 space-y-1 px-0.5">
                        <div className="h-2.5 bg-white/5 rounded w-3/4" />
                        <div className="h-2 bg-white/5 rounded w-1/2" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : books.length === 0 ? (
                <EmptyState
                  icon={<BookOpen aria-hidden="true" className="h-8 w-8" />}
                  title="No novels found"
                  description="Check back soon — new titles are added regularly."
                  action={<Button variant="aurora" size="sm" onClick={refetchBooks}>Refresh</Button>}
                  className="py-16"
                />
              ) : (
                <div className={cn("grid", gridCols)}>
                  {books.map((book) => (
                    <BookCard
                      key={book.id}
                      book={book}
                      onClick={setSelectedBook}
                      isFavorite={favorites.has(book.id)}
                      onToggleFavorite={toggleFavorite}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Favorites section */}
          {tab === "favorites" && (
            <section>
              {favBooks.length === 0 ? (
                <EmptyState
                  icon={<Heart aria-hidden="true" className="fill-current h-8 w-8" />}
                  title="No favorites yet"
                  description="Tap the heart on any novel to keep it here for quick access."
                  action={<Button variant="aurora" size="sm" onClick={goHome}>Browse novels</Button>}
                  className="py-16"
                />
              ) : (
                <div className={cn("grid", gridCols)}>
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
              <Suspense fallback={
                <div className="flex items-center justify-center h-64 gap-3">
                  <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
                  <span className="text-xs font-bold uppercase tracking-widest text-white/30">Loading Creator Workspace</span>
                </div>
              }>
                <CreatorWorkspace settings={DEFAULT_NOVEL_SETTINGS} onToast={handleToast} onSendToStudio={handleSwitchToStudio} />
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

        {/* Mobile bottom nav */}
        {isMobile && <MobileBottomNav activeTab={tab} onTabChange={setTab} />}
      </motion.main>
    </>
  );
}

