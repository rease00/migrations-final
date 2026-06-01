import { type LoaderFunctionArgs, type ActionFunctionArgs } from "react-router";
import { createHash } from "node:crypto";
import { apiHandler } from "../../src/server/middleware/apiWrapper";
import { db } from "../../src/server/db/drizzleClient";
import { audioNovelJobs as baseAudioNovelJobs, rateCounters } from "../../src/server/db/schema";
const audioNovelJobs = baseAudioNovelJobs as any;
import { eq, and, desc, sql } from "drizzle-orm";
import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { auth } from "../../src/server/auth/better-auth";
import { getCachedEntitlements, buildEntitlements } from "../../src/server/middleware/entitlements";
import { readR2Object, writeR2Object } from "../../src/lib/r2";
import {
  getVertexSaJson,
  getRandomTtsRegion,
  callVertexGenerateContent,
  extractVertexAudio,
  getVertexAccessToken,
  getVertexProjectId,
  buildVertexAiUrl,
} from "../../src/server/services/vertex.server";

const callGeminiTtsSynthesize = async (
  text: string,
  options: {
    voice: string;
    language: string;
    engine: 'VECTOR' | 'PRIME';
    speed: number;
    pitch: number;
    outputFormat?: string;
    requestId?: string;
    multiSpeaker?: { speaker: string; voice: string }[];
  }
): Promise<{ audioContent: Buffer; contentType: string }> => {
  const env = process.env;
  const sa1 = String(env.VERTEX_SA_PROJECT_1 || env.VERTEX_SA_SERVICE_ACCOUNT_JSON || env.GOOGLE_APPLICATION_CREDENTIALS_JSON || '').trim();
  const sa2 = String(env.VERTEX_SA_PROJECT_2 || '').trim();
  const sa3 = String(env.VERTEX_SA_PROJECT_3 || '').trim();
  const projects = [sa1, sa2, sa3].filter(Boolean);
  if (projects.length === 0) throw new Error('Vertex AI service account not configured.');

  let lastError: Error | null = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const saJson = projects[(attempt - 1) % projects.length]!;
    const model = options.engine === 'PRIME' ? 'gemini-2.5-pro-tts' : 'gemini-2.5-flash-tts';
    const voiceName = options.voice || 'Kore';
    
    try {
      const token = await getVertexAccessToken(saJson);
      const projectId = getVertexProjectId(saJson);
      const region = attempt === 1 ? 'us-central1' : getRandomTtsRegion();
      const url = buildVertexAiUrl(projectId, model, 'generateContent', region);

      const body = {
        contents: [{ role: 'user', parts: [{ text }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName } },
          },
        },
      };

      const response = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => `${response.status}`);
        throw new Error(`Vertex TTS failed (${response.status}) at ${region} for ${projectId}: ${errBody}`);
      }

      const data = await response.json() as any;
      const audio = extractVertexAudio(data);
      if (!audio) throw new Error('Vertex AI TTS returned empty audio content.');
      return { audioContent: Buffer.from(audio.data, 'base64'), contentType: audio.mimeType };
    } catch (err: any) {
      console.warn(`[TTS Attempt ${attempt} Failed]`, err.message || err);
      lastError = err;
    }
  }
  throw lastError || new Error('Vertex TTS failed after maximum attempts.');
};

// Locally defined libraryBooksCache to correctly capture non-generic-json columns (source, fetched_at, ttl_seconds)
const libraryBooksCache = sqliteTable("library_books_cache", {
  id: text("id").primaryKey().notNull(),
  source: text("source").notNull(),
  payloadJson: text("payload_json").notNull(),
  fetchedAt: text("fetched_at").notNull(),
  ttlSeconds: integer("ttl_seconds").notNull().default(120),
});

const ALLOWED_HOST_SUFFIXES = ['gutenberg.org', 'gutendex.com', 'archive.org', 'openlibrary.org'];
const GUTENDEX_BASE = 'https://gutendex.com';
const PRIVATE_HOST_RE = /^(localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|::1)$/i;

interface LibraryBook {
  id: string | number;
  title: string;
  authors: { name: string; birth_year?: number; death_year?: number }[];
  subjects?: string[];
  bookshelves?: string[];
  languages?: string[];
  copyright?: boolean | null;
  media_type?: string;
  formats?: Record<string, string>;
  download_count?: number;
  source?: 'openlibrary' | 'gutenberg' | 'published';
}

interface GutendexResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: LibraryBook[];
}

const executedSql = new Set<string>();
const pendingSql = new Map<string, Promise<void>>();

async function runMultiStatementSql(dbInstance: any, sqlString: string): Promise<void> {
  const normalized = sqlString.trim();
  if (executedSql.has(normalized)) return;

  if (pendingSql.has(normalized)) {
    return pendingSql.get(normalized)!;
  }

  const promise = (async () => {
    const statements = normalized
      .split(';')
      .map(stmt => stmt.trim())
      .filter(stmt => stmt.length > 0);
    console.log(`[runMultiStatementSql] Executing ${statements.length} statements...`);
    for (const stmt of statements) {
      await dbInstance.run(sql.raw(stmt));
    }
    executedSql.add(normalized);
    pendingSql.delete(normalized);
  })();

  pendingSql.set(normalized, promise);
  return promise;
}

let librarySchemaEnsured = false;
const ensureLibrarySchema = async (dbInstance: any): Promise<void> => {
  if (librarySchemaEnsured) return;
  await runMultiStatementSql(dbInstance, `
    CREATE TABLE IF NOT EXISTS library_books_cache (
      id TEXT PRIMARY KEY NOT NULL,
      source TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      fetched_at TEXT NOT NULL,
      ttl_seconds INTEGER NOT NULL DEFAULT 120
    );
    CREATE INDEX IF NOT EXISTS library_books_cache_source_idx ON library_books_cache(source);
    CREATE TABLE IF NOT EXISTS library_reader_progress (
      uid TEXT NOT NULL,
      book_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (uid, book_id)
    );
    CREATE INDEX IF NOT EXISTS library_reader_progress_uid_idx ON library_reader_progress(uid);
    CREATE TABLE IF NOT EXISTS library_reader_sessions (
      session_id TEXT PRIMARY KEY NOT NULL,
      uid TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS library_reader_sessions_uid_updated_at_idx
      ON library_reader_sessions (uid, updated_at DESC, session_id DESC);
    CREATE TABLE IF NOT EXISTS library_reader_preferences (
      uid TEXT PRIMARY KEY NOT NULL,
      payload_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audio_novel_jobs (
      id TEXT PRIMARY KEY NOT NULL,
      uid TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS audio_novel_jobs_uid_idx ON audio_novel_jobs(uid);
  `);
  librarySchemaEnsured = true;
};

const readAudioNovelJob = async (dbInstance: any, jobId: string, uid: string): Promise<Record<string, unknown> | null> => {
  const row = await dbInstance.select({ payloadJson: audioNovelJobs.payloadJson })
    .from(audioNovelJobs)
    .where(and(eq(audioNovelJobs.id, jobId), eq(audioNovelJobs.uid, uid)))
    .get();
  if (!row?.payloadJson) return null;
  try { return JSON.parse(row.payloadJson); } catch { return null; }
};

const writeAudioNovelJob = async (dbInstance: any, jobId: string, uid: string, record: Record<string, unknown>): Promise<void> => {
  await dbInstance.insert(audioNovelJobs).values({
    id: jobId,
    uid,
    payloadJson: JSON.stringify(record),
    createdAt: (record.createdAt as string) || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }).onConflictDoUpdate({
    target: audioNovelJobs.id,
    set: {
      uid,
      payloadJson: JSON.stringify(record),
      updatedAt: new Date().toISOString(),
    },
  }).run();
};

const readCachedBooks = async (dbInstance: any, source: string): Promise<LibraryBook[] | null> => {
  const rows = await dbInstance.select({
    id: libraryBooksCache.id,
    payloadJson: libraryBooksCache.payloadJson,
    fetchedAt: libraryBooksCache.fetchedAt,
  }).from(libraryBooksCache)
    .where(eq(libraryBooksCache.source, source))
    .orderBy(desc(libraryBooksCache.fetchedAt))
    .all();
  if (!rows || rows.length === 0) return null;
  const books: LibraryBook[] = [];
  for (const row of rows) {
    const ageMs = Date.now() - new Date(row.fetchedAt).getTime();
    const maxAgeMs = 120_000;
    if (ageMs > maxAgeMs) continue;
    try {
      const parsed = JSON.parse(row.payloadJson);
      if (parsed && typeof parsed === "object") books.push(parsed as LibraryBook);
    } catch {}
  }
  return books.length > 0 ? books : null;
};

const writeCachedBooks = async (dbInstance: any, source: string, books: LibraryBook[]): Promise<void> => {
  const now = new Date().toISOString();
  for (const book of books) {
    const id = String(book.id || `${source}_${Date.now()}_${Math.random()}`).trim();
    await dbInstance.insert(libraryBooksCache).values({
      id,
      source,
      payloadJson: JSON.stringify(book),
      fetchedAt: now,
      ttlSeconds: 120,
    }).onConflictDoUpdate({
      target: libraryBooksCache.id,
      set: {
        source,
        payloadJson: JSON.stringify(book),
        fetchedAt: now,
        ttlSeconds: 120,
      },
    }).run();
  }
};

const isAllowedHost = (hostname: string): boolean => {
  const safeHostname = String(hostname || '').trim().toLowerCase();
  if (!safeHostname || PRIVATE_HOST_RE.test(safeHostname)) return false;
  return ALLOWED_HOST_SUFFIXES.some(suffix => safeHostname === suffix || safeHostname.endsWith(`.${suffix}`));
};

const normalizeBookSource = (value: string | null): LibraryBook['source'] | undefined => {
  const normalized = String(value || '').trim().toLowerCase();
  if (normalized === 'openlibrary') return 'openlibrary';
  if (normalized === 'gutenberg') return 'gutenberg';
  if (normalized === 'published') return 'published';
  return undefined;
};

const fetchDiscoveredBooks = async (options: { sort?: string; search?: string; topic?: string; languages?: string }): Promise<GutendexResponse> => {
  const params = new URLSearchParams();
  if (options.sort) params.set('sort', options.sort);
  if (options.search) params.set('search', options.search);
  if (options.topic) params.set('topic', options.topic);
  if (options.languages) params.set('languages', options.languages);
  const url = `${GUTENDEX_BASE}/books${params.toString() ? `?${params.toString()}` : ''}`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'V-FLOW-AI-Reader/1.0' },
    signal: AbortSignal.timeout(1500),
  });
  if (!res.ok) throw new Error(`Gutendex fetch failed (${res.status})`);
  return res.json() as Promise<GutendexResponse>;
};

const fetchBookById = async (bookId: string, source?: LibraryBook['source']): Promise<LibraryBook | null> => {
  if (source === 'gutenberg' || !source) {
    const res = await fetch(`${GUTENDEX_BASE}/books/${bookId}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'V-FLOW-AI-Reader/1.0' },
      signal: AbortSignal.timeout(1500),
    });
    if (res.ok) return res.json() as Promise<LibraryBook>;
  }
  if (source === 'openlibrary') {
    const res = await fetch(`https://openlibrary.org/works/${bookId}.json`, {
      headers: { 'User-Agent': 'V-FLOW-AI-Reader/1.0' },
      signal: AbortSignal.timeout(1500),
    });
    if (res.ok) {
      const data = await res.json() as { title?: string; description?: string | { value: string }; subjects?: string[]; covers?: number[]; key?: string };
      const coverId = data.covers?.[0];
      return {
        id: data.key || bookId,
        title: data.title || 'Untitled',
        authors: [],
        subjects: data.subjects,
        formats: coverId ? { 'image/jpeg': `https://covers.openlibrary.org/b/id/${coverId}-L.jpg` } : undefined,
        media_type: 'text',
        source: 'openlibrary',
      } as LibraryBook;
    }
  }
  return null;
};

const listPublishedBooksForLibrary = async (options: { search?: string; topic?: string; sort?: string }): Promise<LibraryBook[]> => {
  try {
    const params = new URLSearchParams({
      q: `collection:(v-flow-ai-published) ${options.search || ''} ${options.topic || ''}`.trim(),
      'fl[]': 'identifier,title,creator,description,subject,date',
      rows: '50',
      output: 'json',
      page: '1',
    } as Record<string, string>);
    const res = await fetch(`https://archive.org/advancedsearch.php?${params.toString()}`, {
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return [];
    const data = await res.json() as { response?: { docs?: Record<string, unknown>[] } };
    const docs = data.response?.docs || [];
    return docs.map((doc: Record<string, unknown>) => ({
      id: String(doc.identifier || ''),
      title: String(doc.title || 'Untitled'),
      authors: [{ name: String(doc.creator || 'Unknown') }],
      subjects: Array.isArray(doc.subject) ? doc.subject as string[] : [String(doc.subject || '')],
      formats: { 'text/html': `https://archive.org/details/${doc.identifier}` },
      media_type: 'text',
      source: 'published' as const,
    })) as LibraryBook[];
  } catch {
    return [];
  }
};

async function getOptionalUser(request: Request) {
  try {
    const session = await auth.api.getSession({
      headers: request.headers,
    });
    if (!session || !session.user) return null;
    
    const userObj = session.user as any;
    const uid = userObj.id;
    const entitlements = await getCachedEntitlements(uid, () => buildEntitlements(uid));
    return {
      uid,
      email: userObj.email || '',
      displayName: userObj.name,
      isAdmin: entitlements.isAdmin,
      role: entitlements.role,
      entitlements,
    };
  } catch {
    return null;
  }
}

async function getRequiredUser(request: Request) {
  const user = await getOptionalUser(request);
  if (!user) {
    throw new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
  return user;
}

async function checkRateLimitHelper(
  key: string,
  limit: number,
  windowSeconds: number = 60
): Promise<{ success: boolean }> {
  const now = Date.now();
  const expiresAt = now + windowSeconds * 1000;

  try {
    return await db.transaction(async (tx) => {
      const counter = await tx.select()
        .from(rateCounters)
        .where(eq(rateCounters.key, key))
        .get();

      if (!counter || !counter.expiresAt || counter.expiresAt.getTime() < now) {
        const expiresAtDate = new Date(expiresAt);
        await tx.insert(rateCounters).values({
          key,
          value: 1,
          expiresAt: expiresAtDate,
        }).onConflictDoUpdate({
          target: rateCounters.key,
          set: {
            value: 1,
            expiresAt: expiresAtDate,
          }
        }).run();

        return { success: true };
      }

      if (counter.value >= limit) {
        return { success: false };
      }

      await tx.update(rateCounters)
        .set({ value: counter.value + 1 })
        .where(eq(rateCounters.key, key))
        .run();

      return { success: true };
    });
  } catch (err) {
    console.error('[rateLimit] error:', err);
    return { success: true };
  }
}

export const loader = apiHandler(async (request, userContext, params) => {
  const url = new URL(request.url);
  const cleanPath = url.pathname.replace(/\/$/, "");
  const segments = cleanPath.split("/").filter(Boolean);

  if (segments[0] !== "api" || segments[1] !== "v2" || segments[2] !== "library") {
    return Response.json({ error: "Not Found" }, { status: 404 });
  }

  // 1. GET /api/v2/library/books
  if (segments.length === 4 && segments[3] === "books") {
    try {
      const urlParam = String(url.searchParams.get('url') || '').trim();
      if (urlParam) {
        const parsed = new URL(urlParam);
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          return Response.json({ error: 'Only http(s) URLs are allowed.' }, { status: 400 });
        }
        if (!isAllowedHost(parsed.hostname)) {
          return Response.json({ error: 'Book host is not allowed.' }, { status: 403 });
        }
        const upstream = await fetch(parsed.toString(), {
          headers: {
            Accept: 'text/plain, text/html;q=0.8, */*;q=0.1',
            'User-Agent': 'V-FLOW-AI-Reader/1.0',
          },
          cache: 'no-store',
          signal: AbortSignal.timeout(15000),
        });
        if (!upstream.ok) {
          return Response.json({ error: `Book request failed (${upstream.status}).` }, { status: upstream.status });
        }
        let text = await upstream.text();
        const isHtml = upstream.headers.get('content-type')?.includes('text/html') || urlParam.endsWith('.html') || urlParam.endsWith('.htm');
        const compile = url.searchParams.get('compile') === '1';

        if (compile && isHtml) {
          const cheerio = await import('cheerio');
          const $ = cheerio.load(text);
          $('script, style, head, nav, footer, iframe, noscript').remove();
          let compiledText = '';
          const processNode = (node: any | undefined): string => {
            if (!node) return '';
            const $node = $(node);
            const tag = node as any;
            if (tag.type === 'text') return $node.text();
            if (tag.type === 'tag') {
              const name = tag.name.toLowerCase();
              if (name === 'img') {
                const src = $node.attr('src');
                if (src) {
                  try { return `\n\n[IMAGE:${new URL(src, urlParam).toString()}]\n\n`; } catch {}
                  return `\n\n[IMAGE:${src}]\n\n`;
                }
                return '';
              }
              let inner = '';
              $node.contents().each((_: number, child: any) => { inner += processNode(child); });
              if (name === 'p' || name.match(/^h[1-6]$/) || name === 'div') return `\n\n${inner}\n\n`;
              if (name === 'i' || name === 'em') return `_${inner}_`;
              if (name === 'b' || name === 'strong') return `**${inner}**`;
              if (name === 'br') return '\n';
              return inner;
            }
            return '';
          };
          const body = $('body')[0] || $.root()[0];
          $(body).contents().each((_: number, child: any) => { compiledText += processNode(child); });
          text = compiledText.replace(/_(\\s+)_/g, ' ').replace(/\*\*(\\s+)\*\*/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
        }

        return new Response(text, {
          headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
        });
      }

      const sort = url.searchParams.get('sort') || undefined;
      const search = url.searchParams.get('search') || undefined;
      const topic = url.searchParams.get('topic') || undefined;
      const languages = url.searchParams.get('languages') || undefined;
      const options: { sort?: string; search?: string; topic?: string; languages?: string } = {};
      if (sort) options.sort = sort;
      if (search) options.search = search;
      if (topic) options.topic = topic;
      if (languages === 'en' || languages === 'all') options.languages = languages;

      const [external, publishedBooks] = await Promise.all([
        fetchDiscoveredBooks(options).catch((err: unknown) => {
          console.warn('[library] Gutendex fetch failed:', err instanceof Error ? err.message : String(err));
          return { count: 0, next: null, previous: null, results: [] } as GutendexResponse;
        }),
        listPublishedBooksForLibrary(options).catch((err: unknown) => {
          console.warn('[library] Published book discovery degraded:', err instanceof Error ? err.message : String(err));
          return [] as LibraryBook[];
        }),
      ]);

      const published = Array.isArray(publishedBooks) ? publishedBooks : [];
      await ensureLibrarySchema(db);
      if (published.length > 0) {
        await writeCachedBooks(db, 'published', published).catch(() => {});
      }

      const result: GutendexResponse & { meta?: { publishedBooksAvailable: boolean; degradedSources: string[] } } = {
        ...external,
        count: external.count + published.length,
        results: [...published, ...(external.results || [])],
      };

      return Response.json(result, {
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=600',
        },
      });
    } catch (error) {
      console.error('[library] /books error:', error);
      const message = error instanceof Error ? error.message : 'Book fetch failed.';
      return Response.json({ error: message }, { status: 500 });
    }
  }

  // 2. GET /api/v2/library/books/:bookId
  if (segments.length === 5 && segments[3] === "books") {
    try {
      const bookId = segments[4]!;
      const source = normalizeBookSource(url.searchParams.get('source') || null);
      const book = await fetchBookById(bookId, source);
      if (!book) return Response.json({ error: 'Book not found.' }, { status: 404 });
      return Response.json({ book }, {
        headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=600' }
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Book fetch failed.';
      return Response.json({ error: message }, { status: 500 });
    }
  }

  // 3. GET /api/v2/library/books/:bookId/chapters
  if (segments.length === 6 && segments[3] === "books" && segments[5] === "chapters") {
    try {
      const bookId = segments[4]!;
      await ensureLibrarySchema(db);
      const ds = await db.select({
        id: libraryBooksCache.id,
        source: libraryBooksCache.source,
        payloadJson: libraryBooksCache.payloadJson,
        fetchedAt: libraryBooksCache.fetchedAt,
      }).from(libraryBooksCache).where(eq(libraryBooksCache.id, bookId)).get();
      if (!ds) return Response.json({ chapters: [] });
      const payload = JSON.parse(ds.payloadJson) as LibraryBook;
      const chapters = payload.subjects?.filter(s => s.startsWith('Chapter'))?.map((s, i) => ({
        id: `ch-${i + 1}`,
        title: s.replace(/^Chapter\s+\d+[:\s]*/i, '').trim() || `Chapter ${i + 1}`,
        index: i,
        bookId,
      })) || [];
      return Response.json({ chapters, bookId, total: chapters.length }, {
        headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=600' }
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Chapters fetch failed.';
      return Response.json({ error: message }, { status: 500 });
    }
  }

  // 4. GET /api/v2/library/books/:bookId/chapters/:chapterId/audio
  if (segments.length === 8 && segments[3] === "books" && segments[5] === "chapters" && segments[7] === "audio") {
    const bookId = segments[4]!;
    const chapterId = segments[6]!;
    try {
      const audioKey = `audio/${bookId}/${chapterId}`;
      const audioObject = await readR2Object(audioKey).catch(() => null);
      if (!audioObject) {
        const hash = createHash('md5').update(`${bookId}:${chapterId}`).digest('hex');
        const altKey = `audio/${bookId}/${chapterId}/${hash}.mp3`;
        const altObject = await readR2Object(altKey).catch(() => null);
        if (!altObject) {
          return Response.json({
            generated: false, source: 'missing', cacheStatus: 'missing', storage: 'r2',
            engine: 'VECTOR', runtimeLabel: 'Vector Runtime', persisted: false, hash, reason: 'not-generated',
          });
        }
        const syncKey = `audio/${bookId}/${chapterId}/${hash}.sync.json`;
        const syncObject = await readR2Object(syncKey).catch(() => null);
        let syncEntries: Record<string, unknown>[] = [];
        if (syncObject) {
          try { syncEntries = JSON.parse(syncObject.body.toString('utf8')) as Record<string, unknown>[]; } catch {}
        }
        return Response.json({
          generated: true,
          audioUrl: `/api/v2/library/reader/object?key=${altKey}`,
          syncUrl: `/api/v2/library/reader/object?key=${syncKey}`,
          source: 'r2', cacheStatus: 'hit', storage: 'r2', engine: 'VECTOR', runtimeLabel: 'Vector Runtime',
          persisted: true, hash,
          totalRuns: syncEntries.length,
          speakers: [...new Set(syncEntries.map(e => String((e as Record<string, unknown>).speaker || '')))],
        });
      }
      return new Response(audioObject.body, {
        headers: {
          'Content-Type': audioObject.contentType || 'audio/mpeg',
          'Cache-Control': 'no-store',
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load chapter audio.';
      const status = message === 'Chapter not found' ? 404 : 500;
      return Response.json({ error: message }, { status });
    }
  }

  // 5. GET /api/v2/library/reader/object
  if (segments.length === 5 && segments[3] === "reader" && segments[4] === "object") {
    try {
      const objectKey = String(url.searchParams.get('key') || '').trim();
      if (!objectKey) return Response.json({ error: 'key is required.' }, { status: 400 });

      const user = await getOptionalUser(request);
      const isPublic = objectKey.startsWith('audio/') || objectKey.startsWith('books/');
      
      const isPrivate = ['invoices/', 'kyc/', 'agreements/', 'history/'].some(prefix => 
        objectKey.startsWith(prefix)
      );

      if (isPrivate) {
        const pathSegments = objectKey.split('/');
        const ownerUid = pathSegments[1];
        
        // Allow only the owner or an admin
        if (ownerUid !== user?.uid && !user?.isAdmin) {
          return Response.json({ error: 'Forbidden: You do not own this document.' }, { status: 403 });
        }
      } else if (!isPublic) {
        return Response.json({ error: 'Forbidden: Access to this asset directory is prohibited.' }, { status: 403 });
      }

      const audioObject = await readR2Object(objectKey);
      if (!audioObject) return Response.json({ error: 'Reader object not found.' }, { status: 404 });
      return new Response(audioObject.body, {
        headers: {
          'Content-Type': audioObject.contentType || 'application/octet-stream',
          'Cache-Control': 'no-store',
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Reader object fetch failed.';
      return Response.json({ error: message }, { status: 500 });
    }
  }

  // 6. GET /api/v2/library/audio-novel/jobs/:jobId
  if (segments.length === 6 && segments[3] === "audio-novel" && segments[4] === "jobs") {
    try {
      const user = await getRequiredUser(request);
      const jobId = segments[5]!;
      await ensureLibrarySchema(db);
      const record = await readAudioNovelJob(db, jobId, user.uid);
      if (!record || record.ownerUid !== user.uid) return Response.json({ error: 'Audio novel job not found.' }, { status: 404 });
      return Response.json({
        jobId,
        status: record.status || 'queued',
        cacheHit: record.status === 'completed' && (record as Record<string, unknown>).result != null,
        ...((record as Record<string, unknown>).result ? { result: (record as Record<string, unknown>).result } : {}),
        ...((record as Record<string, unknown>).error ? { error: (record as Record<string, unknown>).error } : {}),
      });
    } catch (error) {
      return Response.json({ error: 'Audio novel job not found.' }, { status: 404 });
    }
  }

  // 7. GET /api/v2/library/audio-novel/ws (WebSocket)
  if (segments.length === 5 && segments[3] === "audio-novel" && segments[4] === "ws") {
    const upgradeHeader = request.headers.get('Upgrade');
    if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
      return new Response('Expected Upgrade: websocket', { status: 426 });
    }

    const webSocketPair = new (globalThis as any).WebSocketPair();
    const [client, server] = Object.values(webSocketPair) as [any, any];

    server.accept();

    let isClosed = false;
    server.addEventListener('close', () => {
      isClosed = true;
    });
    server.addEventListener('error', () => {
      isClosed = true;
    });

    server.addEventListener('message', async (event: any) => {
      try {
        if (typeof event.data !== 'string') return;

        const payload = JSON.parse(event.data);
        if (payload.type !== 'stdio') {
          server.send(JSON.stringify({ error: 'Unsupported message type' }));
          server.close();
          return;
        }

        const rawText = String(payload.text || '').trim();
        const guestSessionId = String(payload.guestSessionId || '').trim();

        if (!rawText) {
          server.send(JSON.stringify({ error: 'Input text is empty.' }));
          server.close();
          return;
        }

        // Simple rate limit check
        const user = await getOptionalUser(request);
        const limiterKey = `rate:tts:${user?.uid || guestSessionId || 'anonymous'}`;
        
        const { success } = await checkRateLimitHelper(limiterKey, 10, 60);
        if (!success) {
          server.send(JSON.stringify({
            error: 'TTS is limited to 10 requests per minute per user.',
            code: 'TTS_RPM_LIMIT',
          }));
          server.close();
          return;
        }

        // ── Text Sanitization ──
        const clean = rawText
          .replace(/<[^>]*>/g, '')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/[*_~`#>]/g, '')
          .replace(/\u201C|\u201D/g, '"')
          .replace(/\u2018|\u2019/g, "'")
          .replace(/\r\n/g, '\n')
          .replace(/\r/g, '\n')
          .replace(/\n{3,}/g, '\n\n')
          .trim();

        if (clean.length < 1) {
          server.send(JSON.stringify({ error: 'Input text is empty.' }));
          server.close();
          return;
        }

        // ── Dialogue Parsing ──
        const LEVEL_1 = /^\[([A-Za-z][A-Za-z0-9_\s]{0,30})\|([A-Za-z]+)\]:\s*(.+)$/;
        const LEVEL_2 = /^\[([A-Za-z][A-Za-z0-9_\s]{0,30})\]:\s*(.+)$/;
        const LEVEL_3 = /^([A-Z][A-Za-z0-9_]{1,30}):\s*(.+)$/;

        const splitLongLine = (txt: string, maxChars: number = 2800): string[] => {
          const input = String(txt || '').trim();
          if (input.length <= maxChars) return [input];
          const sentences = input.split(/(?<=[.!?])\s+/).filter(Boolean);
          const chunks: string[] = [];
          let buffer = '';
          for (const sentence of sentences) {
            const next = `${buffer} ${sentence}`.trim();
            if (next.length > maxChars) {
              if (buffer) {
                chunks.push(buffer.trim());
                buffer = sentence;
                continue;
              }
              let remainder = sentence.trim();
              while (remainder.length > maxChars) {
                chunks.push(remainder.slice(0, maxChars).trim());
                remainder = remainder.slice(maxChars).trim();
              }
              buffer = remainder;
              continue;
            }
            buffer = next;
          }
          if (buffer) chunks.push(buffer.trim());
          return chunks.length > 0 ? chunks : [input.slice(0, maxChars)];
        };

        const rawLines = clean.split('\n').map(l => l.trim()).filter(Boolean);
        const lines: { speaker: string; emotion: string; text: string; index: number }[] = [];
        let index = 0;

        for (const line of rawLines) {
          const match1 = line.match(LEVEL_1);
          if (match1) {
            lines.push({
              speaker: match1[1]!.trim(),
              emotion: match1[2]!.trim().toLowerCase(),
              text: match1[3]!.trim(),
              index: index++,
            });
            continue;
          }
          const match2 = line.match(LEVEL_2);
          if (match2) {
            lines.push({
              speaker: match2[1]!.trim(),
              emotion: 'narration',
              text: match2[2]!.trim(),
              index: index++,
            });
            continue;
          }
          const match3 = line.match(LEVEL_3);
          if (match3) {
            lines.push({
              speaker: match3[1]!.trim(),
              emotion: 'narration',
              text: match3[2]!.trim(),
              index: index++,
            });
            continue;
          }
          for (const chunk of splitLongLine(line)) {
            lines.push({
              speaker: 'Narrator',
              emotion: 'narration',
              text: chunk,
              index: index++,
            });
          }
        }

        // ── Speaker Runs Compression ──
        const runs: {
          runIndex: number;
          speaker: string;
          voice: string;
          emotion: string;
          mergedText: string;
          rawLines: string[];
          lineIndices: number[];
          firstLine: number;
          lastLine: number;
          charCount: number;
        }[] = [];

        let currentRun: {
          speaker: string;
          voice: string;
          emotion: string;
          rawLines: string[];
          lineIndices: number[];
        } | null = null;

        const resolveVoiceSync = (spk: string): string => {
          const s = spk.toLowerCase().trim();
          if (s === 'narrator') return 'Kore';
          if (s === 'aurora' || s === 'female' || s === 'woman') return 'Puck';
          if (s === 'male' || s === 'man' || s === 'boy') return 'Charon';
          return 'Kore';
        };

        const flushRun = () => {
          if (!currentRun) return;
          const cue = currentRun.emotion && currentRun.emotion !== 'narration' ? currentRun.emotion : '';
          const prefix = cue ? `[${cue}]\n` : '';
          const mergedText = prefix + currentRun.rawLines.join('\n');

          runs.push({
            runIndex: runs.length,
            speaker: currentRun.speaker,
            voice: currentRun.voice,
            emotion: currentRun.emotion,
            mergedText,
            rawLines: [...currentRun.rawLines],
            lineIndices: [...currentRun.lineIndices],
            firstLine: currentRun.lineIndices[0] ?? 0,
            lastLine: currentRun.lineIndices[currentRun.lineIndices.length - 1] ?? 0,
            charCount: currentRun.rawLines.join('').length,
          });
          currentRun = null;
        };

        for (const line of lines) {
          const voice = resolveVoiceSync(line.speaker);
          const currentChars = currentRun?.rawLines.join('').length ?? 0;
          const sameRun = Boolean(
            currentRun &&
            currentRun.speaker === line.speaker &&
            currentRun.emotion === line.emotion &&
            (currentChars + line.text.length) < 2800
          );

          if (sameRun && currentRun) {
            currentRun.rawLines.push(line.text);
            currentRun.lineIndices.push(line.index);
            continue;
          }

          flushRun();
          currentRun = {
            speaker: line.speaker,
            voice,
            emotion: line.emotion,
            rawLines: [line.text],
            lineIndices: [line.index],
          };
        }
        flushRun();

        // Send start message
        server.send(JSON.stringify({
          status: 'start',
          totalRuns: runs.length,
          totalLines: lines.length,
          mode: lines.some((l) => l.speaker !== 'Narrator') ? 'multi' : 'single',
          transport: 'run',
        }));

        const startedAt = Date.now();

        // Synthesize each run and stream PCM
        for (const run of runs) {
          if (isClosed) {
            console.log('[WS V2] Client disconnected. Aborting synthesis loop.');
            break;
          }

          // Send meta chunk
          server.send(JSON.stringify({
            type: 'run-meta',
            runIndex: run.runIndex,
            total: runs.length,
            speaker: run.speaker,
            voice: run.voice,
            emotion: run.emotion,
            lines: run.rawLines,
            firstLine: run.firstLine,
            lastLine: run.lastLine,
          }));

          // Call Gemini TTS REST API
          const vertexResult = await callGeminiTtsSynthesize(run.mergedText, {
            voice: run.voice,
            language: 'en-US',
            engine: 'VECTOR',
            speed: 1.0,
            pitch: 0,
          });

          if (isClosed) {
            console.log('[WS V2] Client disconnected during synthesis. Aborting stream.');
            break;
          }

          // Strip WAV header to get raw 16-bit PCM bytes
          let pcm = vertexResult.audioContent;
          for (let i = 0; i < Math.min(pcm.length - 8, 200); i += 1) {
            if (pcm[i] === 0x64 && pcm[i + 1] === 0x61 && pcm[i + 2] === 0x74 && pcm[i + 3] === 0x62 ||
                pcm[i] === 0x64 && pcm[i + 1] === 0x61 && pcm[i + 2] === 0x74 && pcm[i + 3] === 0x61) {
              pcm = pcm.subarray(i + 8);
              break;
            }
          }

          // Send binary PCM chunk
          server.send(pcm);
        }

        // Send done message
        server.send(JSON.stringify({
          done: true,
          totalRuns: runs.length,
          durationMs: Date.now() - startedAt,
        }));
        server.close();

      } catch (wsErr) {
        console.error('[WS Error]', wsErr);
        server.send(JSON.stringify({ error: wsErr instanceof Error ? wsErr.message : String(wsErr) }));
        server.close();
      }
    });

    return new Response(null, {
      status: 101,
      webSocket: client,
    } as any);
  }

  return Response.json({ error: "Not Found" }, { status: 404 });
}, { bypassAuth: true });

export const action = apiHandler(async (request, user, params) => {
  if (!user) {
    return Response.json({ error: "Missing authorization" }, { status: 401 });
  }

  const url = new URL(request.url);
  const cleanPath = url.pathname.replace(/\/$/, "");
  const segments = cleanPath.split("/").filter(Boolean);

  if (segments[0] !== "api" || segments[1] !== "v2" || segments[2] !== "library") {
    return Response.json({ error: "Not Found" }, { status: 404 });
  }

  // 1. POST /api/v2/library/audio-novel/jobs
  if (request.method === "POST" && segments.length === 5 && segments[3] === "audio-novel" && segments[4] === "jobs") {
    const uid = user.uid;
    try {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') return Response.json({ error: 'Invalid audio novel request.' }, { status: 400 });
      const payload = body as Record<string, unknown>;
      const bookId = String(payload.bookId || '').trim();
      const text = String(payload.text || '').trim();
      if (!bookId || !text) return Response.json({ error: 'Invalid audio novel request.' }, { status: 400 });

      const fingerprint = createHash('sha256').update([
        uid,
        bookId,
        String((payload as Record<string, unknown>).chapterId || ''),
        String((payload as Record<string, unknown>).targetLanguage || ''),
        String((payload as Record<string, unknown>).voice || ''),
        text,
      ].join('|')).digest('hex');
      const jobId = `audio-novel_${fingerprint.slice(0, 24)}`;

      await ensureLibrarySchema(db);
      const existing = await readAudioNovelJob(db, jobId, uid);
      if (existing) {
        return Response.json({
          jobId,
          status: existing.status || 'queued',
          cacheHit: existing.status === 'completed' && (existing as Record<string, unknown>).result != null,
          ...((existing as Record<string, unknown>).result ? { result: (existing as Record<string, unknown>).result } : {}),
          ...((existing as Record<string, unknown>).error ? { error: (existing as Record<string, unknown>).error } : {}),
        });
      }

      const now = new Date().toISOString();
      const newRecord = {
        id: jobId, domain: 'audioNovel', status: 'queued' as const,
        ownerUid: uid, payload, createdAt: now, updatedAt: now,
      };
      await writeAudioNovelJob(db, jobId, uid, newRecord as unknown as Record<string, unknown>);

      queueMicrotask(async () => {
        try {
          const running = { ...newRecord, status: 'running' as const, startedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
          await writeAudioNovelJob(db, jobId, uid, running as unknown as Record<string, unknown>);
          const hash = createHash('md5').update(text).digest('hex');
          const audioKey = `audio/${bookId}/${(payload as Record<string, unknown>).chapterId || hash}/${hash}.mp3`;
          
          const saJson = getVertexSaJson(process.env as unknown as Record<string, string | undefined>);
          if (saJson) {
            const model = 'gemini-2.5-flash-tts';
            const result = await callVertexGenerateContent(saJson, model, [{ parts: [{ text }] }], { responseModalities: ['AUDIO'] }, undefined, getRandomTtsRegion());
            const audio = extractVertexAudio(result);
            if (audio) {
              const audioBuffer = Buffer.from(audio.data, 'base64');
              await writeR2Object(audioKey, audioBuffer, 'audio/mpeg', 'no-store');
            }
          } else {
            await writeR2Object(audioKey, Buffer.from(`placeholder-audio-${hash}`), 'audio/mpeg', 'no-store');
          }
          const completed = {
            ...running, status: 'completed' as const,
            result: { generated: true, cacheStatus: 'generated', source: 'generated', storage: 'r2', engine: 'VECTOR', runtimeLabel: 'Vector Runtime', persisted: true, hash, audioKey },
            completedAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
          };
          await writeAudioNovelJob(db, jobId, uid, completed as unknown as Record<string, unknown>);
        } catch (err) {
          const failed = { ...newRecord, status: 'failed' as const, error: err instanceof Error ? err.message : String(err), updatedAt: new Date().toISOString() };
          await writeAudioNovelJob(db, jobId, uid, failed as unknown as Record<string, unknown>);
        }
      });

      return Response.json({ jobId, status: 'queued', cacheHit: false });
    } catch (error) {
      return Response.json({ error: 'Invalid audio novel request.' }, { status: 400 });
    }
  }

  return Response.json({ error: "Not Found" }, { status: 404 });
}, { rateLimitType: 'tts' });
