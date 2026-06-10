import type {
  GutendexResponse,
  Book,
  LanguageCode,
  OpenLibraryResponse,
} from "../model/types";
import { API_ROUTES } from "../../../shared/api/routes";
import { authFetch } from "@services/authHttpClient";

const BOOK_API_ROUTE = API_ROUTES.library.books;
const SELECTED_BOOK_STORAGE_PREFIX = "vf-novel-selected-book:";

interface FetchOptions {
  sort?: string;
  search?: string;
  topic?: string;
  languages?: LanguageCode;
  offset?: number;
}

const buildDiscoveryParams = (options: FetchOptions): URLSearchParams => {
  const params = new URLSearchParams();
  params.set("discover", "1");
  if (options.sort) params.set("sort", options.sort);
  if (options.search) params.set("search", options.search);
  if (options.topic && options.topic !== "all")
    params.set("topic", options.topic);
  if (options.languages && options.languages !== "all") {
    params.set("languages", options.languages);
  }
  return params;
};

const getSelectedBookStorageKey = (bookId: string | number): string =>
  `${SELECTED_BOOK_STORAGE_PREFIX}${String(bookId)}`;

export const rememberSelectedNovelBook = (book: Book): void => {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(
      getSelectedBookStorageKey(book.id),
      JSON.stringify(book),
    );
  } catch {
    // LocalStorage access is best-effort only.
  }
};

export const readRememberedNovelBook = (
  bookId: string | number,
): Book | null => {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(getSelectedBookStorageKey(bookId));
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Book | null;
    if (!parsed || String(parsed.id) !== String(bookId)) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
};

export const buildNovelReadHref = (
  book: Pick<Book, "id" | "source">,
  basePath = "/app/novel",
): string => {
  const params = new URLSearchParams();
  if (book.source) {
    params.set("source", book.source);
  }

  const query = params.toString();
  const safeBookId = encodeURIComponent(String(book.id));
  return `${basePath}/${safeBookId}/read${query ? `?${query}` : ""}`;
};

export const fetchBooks = async (
  options: FetchOptions = {},
): Promise<GutendexResponse> => {
  // In novel app context (no /app prefix), use OpenLibrary directly
  const isNovelApp =
    typeof window !== "undefined" &&
    !window.location.pathname.startsWith("/app/");
  if (isNovelApp) {
    try {
      const subject = options.search ? "all" : options.topic || "fiction";
      const searchParam = options.search
        ? `&search=${encodeURIComponent(options.search)}`
        : "";
      const offset = options.offset ? `&offset=${options.offset}` : "";
      const response = await fetch(
        `https://openlibrary.org/subjects/${subject}.json?limit=50${searchParam}${offset}`,
        { cache: "no-store", signal: AbortSignal.timeout(15000) },
      );
      if (!response.ok)
        throw new Error("Failed to fetch books from OpenLibrary");
      const data = (await response.json()) as OpenLibraryResponse;

      // Map OpenLibrary works to Book format
      const results: Book[] = (data.works || []).map((work) => ({
        id: work.key.replace("/works/", ""),
        title: work.title,
        authors: (work.authors || []).map((a) => ({
          name: a.name || "Unknown",
        })),
        translators: [],
        subjects: work.subject || [],
        bookshelves: [],
        languages: ["en"],
        copyright: null,
        media_type: "Text",
        formats: {
          "image/jpeg": work.cover_id
            ? `https://covers.openlibrary.org/b/id/${work.cover_id}-L.jpg`
            : "",
          // Link to OpenLibrary work page for reading
          "text/html": `https://openlibrary.org${work.key}`,
        },
        download_count: work.edition_count || 0,
        source: "openlibrary" as const,
      }));

      return {
        count: data.work_count || results.length,
        next: data.works?.length === 50 ? "1" : null,
        previous: null,
        results,
      };
    } catch (error) {
      console.warn("Error fetching books from OpenLibrary:", error);
      return { count: 0, next: null, previous: null, results: [] };
    }
  }

  // In frontend app context, use backend API
  try {
    const query = buildDiscoveryParams(options).toString();
    const response = await authFetch(`${BOOK_API_ROUTE}?${query}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error("Failed to fetch books");

    return (await response.json()) as GutendexResponse;
  } catch (error) {
    console.warn("Error fetching books:", error);
    return { count: 0, next: null, previous: null, results: [] };
  }
};

export const getBookCover = (book: Book): string => {
  // TODO: return a static placeholder asset (e.g. /images/placeholder-cover.png) once the asset is added to /public.
  return book.formats["image/jpeg"] || "";
};

export const getBookDownloadLink = (
  book: Book,
  format: "epub" | "html" | "txt",
): string | null => {
  const formats = book.formats;
  if (format === "epub") return formats["application/epub+zip"] || null;
  if (format === "html") return formats["text/html"] || null;
  if (format === "txt")
    return (
      formats["text/plain"] || formats["text/plain; charset=utf-8"] || null
    );
  return null;
};

const normalizeTitle = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const scoreTitleMatch = (queryTitle: string, candidateTitle: string) => {
  const q = normalizeTitle(queryTitle);
  const c = normalizeTitle(candidateTitle);
  if (q === c) return 3;
  if (c.startsWith(q) || q.startsWith(c)) return 2;
  if (c.includes(q) || q.includes(c)) return 1;
  return 0;
};

export const resolveBookTextLink = async (
  book: Book,
): Promise<string | null> => {
  const directTxt = getBookDownloadLink(book, "txt");
  if (directTxt) return directTxt;

  if (book.source === "openlibrary") {
    try {
      const searchOptions: FetchOptions = {
        search: book.title,
      };
      if (book.languages.includes("en")) {
        searchOptions.languages = "en";
      }

      const params = buildDiscoveryParams(searchOptions);
      const response = await authFetch(
        `${BOOK_API_ROUTE}?${params.toString()}`,
        {
          cache: "no-store",
          signal: AbortSignal.timeout(15000),
        },
      );
      if (!response.ok) return null;

      const data = (await response.json()) as GutendexResponse;
      if (!(data.results ?? []).length) return null;

      const ranked = [...data.results]
        .map((candidate) => ({
          book: candidate,
          score: scoreTitleMatch(book.title, candidate.title),
        }))
        .filter((candidate) => candidate.book.source === "gutenberg")
        .sort((a, b) => b.score - a.score);

      for (const item of ranked) {
        const txt = getBookDownloadLink(item.book, "txt");
        if (txt) return txt;
      }
    } catch (error) {
      // kept for prod error visibility
      console.warn("Failed to resolve fallback text link via Gutendex", error);
    }
  }

  return null;
};
