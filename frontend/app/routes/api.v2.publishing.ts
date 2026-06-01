import { apiHandler } from "../../src/server/middleware/apiWrapper";
import { db } from "../../src/server/db/drizzleClient";
import {
  publishedBooksStore as basePublishedBooksStore,
  publishedChapters as basePublishedChapters,
  publishedImports as basePublishedImports,
} from "../../src/server/db/schema";

const publishedBooksStore = basePublishedBooksStore as any;
const publishedChapters = basePublishedChapters as any;
const publishedImports = basePublishedImports as any;
import { eq, desc, asc, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getVertexSaJsonFromEnv, callVertexGenerateContent, extractVertexText } from "../../src/server/services/vertex.server";

const asString = (v: unknown): string => String(v ?? '').trim();
const asLower = (v: unknown): string => asString(v).toLowerCase();
const asNumber = (v: unknown, f = 0): number => { const n = Number(v); return Number.isFinite(n) ? n : f; };
const asPositiveInt = (v: unknown, f = 0): number => Math.max(0, Math.floor(asNumber(v, f)));
const sanitize = (input: string): string => asString(input).replace(/["`${}]/g, '').trim();
const sanitizeOpt = (input: unknown): string | undefined => { const s = sanitize(String(input || '')); return s || undefined; };
const nowIso = (): string => new Date().toISOString();

const MAX_IMPORT_BYTES = 24 * 1024 * 1024;
const PDF_MIN_TEXT_CHARS = 450;
const PDF_LOW_DENSITY_THRESHOLD = 0.6;

const NOVEL_IMPORT_MODEL_CANDIDATES = ['gemini-2.5-flash', 'gemini-2.5-flash-lite'];

type ImportPageStat = { page: number; chars: number };
type ImportChapterPreview = { title: string; text: string; startOffset: number; endOffset: number };

const resolveImportHint = (formatHint: string, contentType: string, filename: string): 'txt' | 'pdf' | 'image' | null => {
  const h = asLower(formatHint);
  if (h === 'txt' || h === 'pdf' || h === 'image') return h;
  const ct = asLower(contentType);
  const fn = asLower(filename);
  if (ct.startsWith('text/') || fn.endsWith('.txt') || fn.endsWith('.md')) return 'txt';
  if (ct === 'application/pdf' || fn.endsWith('.pdf')) return 'pdf';
  if (ct.startsWith('image/') || fn.endsWith('.png') || fn.endsWith('.jpg') || fn.endsWith('.jpeg') || fn.endsWith('.webp') || fn.endsWith('.gif')) return 'image';
  return null;
};

const normalizeImportText = (raw: string): string => asString(raw).replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

const decodePdfLiteral = (value: string): string => value.replace(/\\([\\()])/g, '$1').replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\t/g, '\t').replace(/\\([0-7]{1,3})/g, (_m: string, octal: string) => String.fromCharCode(Number.parseInt(octal, 8))).replace(/\\f/g, '').replace(/\\b/g, '');

const extractPdfPageText = (segment: string): string => {
  const operatorMatches = Array.from(segment.matchAll(/\((?:\\.|[^\\()]){1,1200}\)\s*(?:Tj|TJ|'|")/g));
  const source = operatorMatches.length > 0 ? operatorMatches.map((m) => m[0]) : Array.from(segment.matchAll(/\((?:\\.|[^\\()]){4,1200}\)/g)).map((m) => m[0]);
  const fragments = source.map((t) => { const inner = t.replace(/^\(/, '').replace(/\)\s*(?:Tj|TJ|'|")?$/, ''); return decodePdfLiteral(inner); }).map((t) => t.replace(/[^\S\n]+/g, ' ').trim()).filter((t) => t.length >= 2);
  return normalizeImportText(fragments.join('\n'));
};

const extractPdfTextLayer = (buffer: ArrayBuffer): { text: string; pageStats: ImportPageStat[]; likelyScanned: boolean } => {
  const raw = new TextDecoder('latin1').decode(buffer);
  const pageSegments = raw.split(/\/Type\s*\/Page\b/g).slice(1);
  const segments = pageSegments.length > 0 ? pageSegments : [raw];
  const pageStats: ImportPageStat[] = [];
  const pageTexts: string[] = [];
  let lowDensityPages = 0;
  segments.forEach((segment, index) => {
    const extracted = extractPdfPageText(segment);
    const chars = extracted.length;
    if (chars < 80) lowDensityPages += 1;
    pageStats.push({ page: index + 1, chars });
    if (extracted) pageTexts.push(extracted);
  });
  const merged = normalizeImportText(pageTexts.join('\n\n'));
  const totalChars = merged.length;
  const pageCount = Math.max(1, pageStats.length);
  return { text: merged, pageStats, likelyScanned: totalChars < PDF_MIN_TEXT_CHARS || (lowDensityPages / pageCount) >= PDF_LOW_DENSITY_THRESHOLD };
};

const extractGeminiText = async (payload: ArrayBuffer, mimeType: string, languageHint: string, label: string, env: Record<string, string | undefined>): Promise<string> => {
  const saJson = getVertexSaJsonFromEnv(env);
  if (!saJson) throw new Error('Vertex AI service account not configured.');

  const prompt = [
    `Extract all readable text from this ${label}.`,
    'Preserve paragraph breaks, chapter headings, and dialogue formatting when visible.',
    'Do not summarize, explain, or add commentary.',
    languageHint && languageHint !== 'auto' ? `Return the extracted text in the source language. The likely language is ${languageHint}.` : 'Return the extracted text exactly as written in the source language.',
    'Return only plain text.'
  ].join('\n');

  const base64 = Buffer.from(payload).toString('base64');
  let lastError: Error | null = null;
  for (const model of NOVEL_IMPORT_MODEL_CANDIDATES) {
    try {
      const data = await callVertexGenerateContent(saJson, model, [
        { role: 'user', parts: [{ text: prompt }, { inlineData: { mimeType, data: base64 } }] },
      ], { temperature: 0.1 });
      const extracted = extractVertexText(data);
      if (!extracted) throw new Error('Vertex returned empty extracted text.');
      return normalizeImportText(extracted);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
    }
  }
  throw new Error(lastError?.message || 'Vertex AI multimodal extraction failed.');
};

const splitTextByHeadings = (rawText: string): ImportChapterPreview[] => {
  const pattern = /^(?:chapter|part)\s+([0-9ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten)?(?:\s*[-:.\u2014]\s*[^\n]{0,100}|[^\n]{0,100})$/gim;
  const matches = Array.from(rawText.matchAll(pattern));
  if (matches.length < 2) return [];
  return matches.map((match, index) => {
    const start = match.index ?? 0;
    const end = index + 1 < matches.length ? (matches[index + 1]?.index ?? rawText.length) : rawText.length;
    const text = rawText.slice(start, end).trim();
    if (!text) return null;
    return { title: text.split('\n')[0]?.trim().slice(0, 120) || `Chapter ${index + 1}`, text, startOffset: start, endOffset: end };
  }).filter((c): c is ImportChapterPreview => Boolean(c));
};

const splitTextByLength = (rawText: string): ImportChapterPreview[] => {
  const paragraphPattern = /\S[\s\S]*?(?=\n{2,}|\Z)/g;
  const paragraphMatches = Array.from(rawText.matchAll(paragraphPattern));
  if (paragraphMatches.length === 0) return [];
  const chunks: ImportChapterPreview[] = [];
  let currentParts: string[] = [];
  let currentStart: number | null = null;
  let currentEnd: number | null = null;
  let currentWords = 0;
  const targetWords = 1300;
  const minWords = 700;
  for (const pm of paragraphMatches) {
    const paragraph = asString(pm[0]);
    if (!paragraph) continue;
    const paraWords = paragraph.split(/\s+/).filter(Boolean).length;
    const paraStart = pm.index ?? 0;
    if (currentStart === null) currentStart = paraStart;
    const shouldFlush = currentWords >= minWords && (currentWords + paraWords) > targetWords;
    if (shouldFlush && currentParts.length > 0 && currentStart !== null && currentEnd !== null) {
      chunks.push({ title: `Chapter ${String(chunks.length + 1).padStart(3, '0')}`, text: currentParts.join('\n\n').trim(), startOffset: currentStart, endOffset: currentEnd });
      currentParts = []; currentWords = 0; currentStart = paraStart;
    }
    currentParts.push(paragraph); currentWords += paraWords; currentEnd = paraStart + pm[0].length;
  }
  if (currentParts.length > 0 && currentStart !== null && currentEnd !== null) {
    chunks.push({ title: `Chapter ${String(chunks.length + 1).padStart(3, '0')}`, text: currentParts.join('\n\n').trim(), startOffset: currentStart, endOffset: currentEnd });
  }
  return chunks;
};

const executedSql = new Set<string>();
const pendingSql = new Map<string, Promise<void>>();

async function runMultiStatementSql(dbInstance: typeof db, sqlString: string): Promise<void> {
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

let publishingSchemaEnsured = false;
const ensurePublishingSchema = async (dbInstance: typeof db): Promise<void> => {
  if (publishingSchemaEnsured) return;
  await runMultiStatementSql(dbInstance, `
    CREATE TABLE IF NOT EXISTS published_books (
      id TEXT PRIMARY KEY NOT NULL,
      author_id TEXT NOT NULL,
      data_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS published_chapters (
      id TEXT PRIMARY KEY NOT NULL,
      book_id TEXT NOT NULL,
      author_id TEXT NOT NULL,
      data_json TEXT NOT NULL,
      index INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS published_chapters_book_id_idx ON published_chapters(book_id);
    CREATE INDEX IF NOT EXISTS published_chapters_index_idx ON published_chapters(book_id, index);
    CREATE TABLE IF NOT EXISTS published_imports (
      id TEXT PRIMARY KEY NOT NULL,
      uid TEXT NOT NULL,
      data_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
  publishingSchemaEnsured = true;
};

export const loader = apiHandler(async (request, user) => {
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensurePublishingSchema(db);

  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/$/, "");

  // 1. GET /api/v2/publishing/books/:bookId/chapters
  const matchChapters = pathname.match(/^\/api\/v2\/publishing\/books\/([^\/]+)\/chapters$/);
  if (matchChapters) {
    const bookId = matchChapters[1]!;
    const book = await db.select().from(publishedBooksStore).where(eq(publishedBooksStore.id, bookId)).get();
    if (!book) return Response.json({ error: 'Book not found' }, { status: 404 });
    if (asString(book.authorId) !== user.uid) return Response.json({ error: 'Not authorized to view this book' }, { status: 403 });

    const chapters = await db.select({
      id: publishedChapters.id,
      dataJson: publishedChapters.dataJson,
    }).from(publishedChapters).where(eq(publishedChapters.bookId, bookId)).orderBy(asc(publishedChapters.index)).all();

    return Response.json({ chapters: chapters.map((ch) => ({ id: ch.id, ...JSON.parse(ch.dataJson || '{}') })) });
  }

  // 2. GET /api/v2/publishing/books
  if (pathname === "/api/v2/publishing/books") {
    const bookId = asString(url.searchParams.get('bookId'));
    const includeChapters = url.searchParams.get('chapters') === 'true';

    if (bookId && includeChapters) {
      const book = await db.select().from(publishedBooksStore).where(eq(publishedBooksStore.id, bookId)).get();
      if (!book) return Response.json({ error: 'Book not found' }, { status: 404 });
      if (asString(book.authorId) !== user.uid) return Response.json({ error: 'Not authorized to view this book' }, { status: 403 });
      const chapters = await db.select({
        id: publishedChapters.id,
        dataJson: publishedChapters.dataJson,
      }).from(publishedChapters).where(eq(publishedChapters.bookId, bookId)).orderBy(asc(publishedChapters.index)).all();
      return Response.json({ chapters: chapters.map((ch) => ({ id: ch.id, ...JSON.parse(ch.dataJson || '{}') })) });
    }

    if (bookId) {
      const book = await db.select().from(publishedBooksStore).where(eq(publishedBooksStore.id, bookId)).get();
      if (!book) return Response.json({ error: 'Book not found' }, { status: 404 });
      if (asString(book.authorId) !== user.uid) return Response.json({ error: 'Not authorized to view this book' }, { status: 403 });
      return Response.json({ book: { id: book.id, ...JSON.parse(book.dataJson || '{}') } });
    }

    const books = await db.select().from(publishedBooksStore).where(eq(publishedBooksStore.authorId, user.uid)).orderBy(desc(publishedBooksStore.createdAt)).all();
    return Response.json({ books: books.map((b) => ({ id: b.id, ...JSON.parse(b.dataJson || '{}') })) });
  }

  return Response.json({ error: "Not Found" }, { status: 404 });
});

export const action = apiHandler(async (request, user) => {
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensurePublishingSchema(db);

  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/$/, "");
  const method = request.method;

  // Helper for upsert chapters (shared between POST /chapters and PATCH /publish)
  const handleUpsertChapters = async (req: Request, bookId: string) => {
    const bookRow = await db.select().from(publishedBooksStore).where(eq(publishedBooksStore.id, bookId)).get();
    if (!bookRow) return Response.json({ error: 'Book not found' }, { status: 404 });
    if (asString(bookRow.authorId) !== user.uid) return Response.json({ error: 'Not authorized to access this book' }, { status: 403 });

    const reqBody = await req.json().catch(() => ({})) as { chapters?: Array<Record<string, unknown>> };
    const chaptersList = Array.isArray(reqBody?.chapters) ? reqBody.chapters : [];
    if (chaptersList.length <= 0) return Response.json({ error: 'chapters array is required' }, { status: 400 });

    const upserted: Array<Record<string, unknown>> = [];
    let totalCharacters = 0;
    const rowsToInsert = [];
    const now = nowIso();

    for (const raw of chaptersList.slice(0, 200)) {
      if (!raw.title || typeof raw.index !== 'number' || raw.index < 0) return Response.json({ error: 'Invalid chapter: title and non-negative index required' }, { status: 400 });
      if (typeof raw.characterCount !== 'number' || raw.characterCount < 0) return Response.json({ error: 'Invalid chapter: characterCount must be >= 0' }, { status: 400 });
      if (typeof raw.price !== 'number' || raw.price < 0) return Response.json({ error: 'Invalid chapter: price must be >= 0' }, { status: 400 });

      const chapterId = asString(raw.id) || `${bookId}_ch_${asString(raw.index)}`;
      
      if (asString(raw.id)) {
        const existingChapter = await db.select({ bookId: publishedChapters.bookId })
          .from(publishedChapters)
          .where(eq(publishedChapters.id, chapterId))
          .get();
        if (existingChapter && existingChapter.bookId !== bookId) {
          return Response.json({ error: `Chapter ${chapterId} does not belong to book ${bookId}` }, { status: 403 });
        }
      }

      const data = {
        bookId,
        title: sanitize(asString(raw.title)),
        index: raw.index,
        characterCount: raw.characterCount,
        price: raw.price,
        isFree: Boolean(raw.isFree),
        ...(sanitizeOpt(raw.r2CacheKey) ? { r2CacheKey: sanitizeOpt(raw.r2CacheKey) } : {}),
        ...(typeof raw.text === 'string' ? { text: raw.text } : {}),
        ...(sanitizeOpt(raw.audioKey) ? { audioKey: sanitizeOpt(raw.audioKey) } : {}),
        ...(sanitizeOpt(raw.syncKey) ? { syncKey: sanitizeOpt(raw.syncKey) } : {}),
        ...(sanitizeOpt(raw.audioHash) ? { audioHash: sanitizeOpt(raw.audioHash) } : {}),
        ...(sanitizeOpt(raw.generatedAt) ? { generatedAt: sanitizeOpt(raw.generatedAt) } : {}),
        createdAt: now,
        updatedAt: now,
      };

      rowsToInsert.push({
        id: chapterId,
        bookId,
        authorId: user.uid,
        dataJson: JSON.stringify(data),
        index: raw.index as number,
        price: raw.price as number,
        charCount: raw.characterCount as number,
        createdAt: now,
        updatedAt: now,
      });

      upserted.push({ id: chapterId, ...data });
      totalCharacters += raw.characterCount as number;
    }

    if (rowsToInsert.length > 0) {
      await db.insert(publishedChapters).values(rowsToInsert).onConflictDoUpdate({
        target: publishedChapters.id,
        set: {
          dataJson: sql`excluded.data_json`,
          index: sql`excluded.index`,
          price: sql`excluded.price`,
          charCount: sql`excluded.char_count`,
          updatedAt: sql`excluded.updated_at`,
        },
      }).run();
    }

    const bookData = JSON.parse(bookRow.dataJson || '{}') as Record<string, unknown>;
    bookData.chapterCount = upserted.length;
    bookData.totalCharacters = totalCharacters;
    bookData.updatedAt = nowIso();
    await db.update(publishedBooksStore).set({
      dataJson: JSON.stringify(bookData),
      updatedAt: bookData.updatedAt as string,
    }).where(eq(publishedBooksStore.id, bookId)).run();

    return Response.json({ chapters: upserted, bookUpdate: { chapterCount: upserted.length, totalCharacters } });
  };

  // 1. POST /api/v2/publishing/books
  if (method === "POST" && pathname === "/api/v2/publishing/books") {
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    const { novelProjectId, title, description, genre, language, chapterPrice } = body;
    if (!novelProjectId || !title || !description || !genre || !language || chapterPrice === undefined) {
      return Response.json({ error: 'Missing required fields: novelProjectId, title, description, genre, language, chapterPrice' }, { status: 400 });
    }
    if (typeof chapterPrice !== 'number' || chapterPrice < 0 || chapterPrice > 1000) {
      return Response.json({ error: 'chapterPrice must be a number between 0 and 1000' }, { status: 400 });
    }
    if (body.fullNovelPrice !== undefined && body.fullNovelPrice !== null && (typeof body.fullNovelPrice !== 'number' || body.fullNovelPrice < 0)) {
      return Response.json({ error: 'fullNovelPrice must be a non-negative number' }, { status: 400 });
    }

    const bookId = randomUUID();
    const tags: string[] = Array.isArray(body.tags) ? body.tags.slice(0, 10).map((e: unknown) => sanitize(String(e))) : [];
    const now = nowIso();
    const data = {
      authorId: user.uid,
      authorName: 'Anonymous',
      title: sanitize(asString(title)),
      description: sanitize(asString(description)),
      genre: sanitize(asString(genre)),
      language: sanitize(asString(language)),
      coverUrl: sanitize(asString(body.coverUrl || '')),
      status: 'draft',
      chapterCount: 0,
      totalCharacters: 0,
      chapterPrice,
      fullNovelPrice: body.fullNovelPrice || null,
      driveRootFolderId: asString(novelProjectId),
      novelProjectId: asString(novelProjectId),
      tags,
      rating: 0,
      ratingCount: 0,
      downloadCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    await db.insert(publishedBooksStore).values({
      id: bookId,
      authorId: user.uid,
      dataJson: JSON.stringify(data),
      status: 'draft',
      createdAt: now,
      updatedAt: now,
    }).run();
    return Response.json({ book: { id: bookId, ...data } }, { status: 201 });
  }

  // 2. PATCH /api/v2/publishing/books
  if (method === "PATCH" && pathname === "/api/v2/publishing/books") {
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    const targetBookId = asString(body?.bookId || '');
    if (!targetBookId) return Response.json({ error: 'bookId is required' }, { status: 400 });

    const bookRow = await db.select().from(publishedBooksStore).where(eq(publishedBooksStore.id, targetBookId)).get();
    if (!bookRow) return Response.json({ error: 'Book not found' }, { status: 404 });
    if (asString(bookRow.authorId) !== user.uid) return Response.json({ error: 'Not authorized to update this book' }, { status: 403 });

    const data = JSON.parse(bookRow.dataJson || '{}') as Record<string, unknown>;
    const updates: Record<string, unknown> = {};
    if (body.title !== undefined) updates.title = sanitize(asString(body.title));
    if (body.description !== undefined) updates.description = sanitize(asString(body.description));
    if (body.genre !== undefined) updates.genre = sanitize(asString(body.genre));
    if (body.coverUrl !== undefined) updates.coverUrl = sanitize(asString(body.coverUrl));
    if (body.tags !== undefined) updates.tags = Array.isArray(body.tags) ? body.tags.slice(0, 10).map((e: unknown) => sanitize(String(e))) : [];
    if (body.chapterPrice !== undefined) {
      if (typeof body.chapterPrice !== 'number' || body.chapterPrice < 0 || body.chapterPrice > 1000) {
        return Response.json({ error: 'chapterPrice must be a number between 0 and 1000' }, { status: 400 });
      }
      updates.chapterPrice = body.chapterPrice;
    }
    if (body.status !== undefined) {
      const nextStatus = sanitize(asString(body.status));
      if (!['draft', 'review', 'published', 'suspended'].includes(nextStatus)) return Response.json({ error: 'Invalid status. Must be one of: draft, review, published, suspended' }, { status: 400 });
      updates.status = nextStatus;
    }
    if (data.fullNovelPrice != null && body.fullNovelPrice !== undefined) return Response.json({ error: 'fullNovelPrice is locked and cannot be changed' }, { status: 400 });

    updates.updatedAt = nowIso();
    const merged = { ...data, ...updates };
    await db.update(publishedBooksStore).set({
      dataJson: JSON.stringify(merged),
      status: asString(merged.status || bookRow.status || 'draft'),
      updatedAt: updates.updatedAt as string,
    }).where(eq(publishedBooksStore.id, targetBookId)).run();
    return Response.json({ book: { id: targetBookId, ...merged } });
  }

  // 3. POST /api/v2/publishing/books/:bookId/chapters
  const matchChapters = pathname.match(/^\/api\/v2\/publishing\/books\/([^\/]+)\/chapters$/);
  if (method === "POST" && matchChapters) {
    const bookId = matchChapters[1]!;
    return handleUpsertChapters(request, bookId);
  }

  // 4. POST /api/v2/publishing/books/:bookId/publish
  const matchPublish = pathname.match(/^\/api\/v2\/publishing\/books\/([^\/]+)\/publish$/);
  if (method === "POST" && matchPublish) {
    const bookId = matchPublish[1]!;
    const bookRow = await db.select().from(publishedBooksStore).where(eq(publishedBooksStore.id, bookId)).get();
    if (!bookRow) return Response.json({ error: 'Book not found' }, { status: 404 });
    if (asString(bookRow.authorId) !== user.uid) return Response.json({ error: 'Not authorized' }, { status: 403 });

    const data = JSON.parse(bookRow.dataJson || '{}') as Record<string, unknown>;
    if (data.status === 'published') return Response.json({ error: 'Already published' }, { status: 400 });

    const chapterRows = await db.select({ dataJson: publishedChapters.dataJson })
      .from(publishedChapters).where(eq(publishedChapters.bookId, bookId)).orderBy(asc(publishedChapters.index)).all();
    const totalCharacters = chapterRows.reduce((sum, ch) => sum + asPositiveInt(JSON.parse(ch.dataJson || '{}').characterCount), 0);
    if (totalCharacters < 30000) return Response.json({ error: 'Minimum 30,000 characters required', current: totalCharacters }, { status: 400 });

    const now = nowIso();
    data.status = 'published';
    data.chapterCount = chapterRows.length;
    data.totalCharacters = totalCharacters;
    data.publishedAt = now;
    data.updatedAt = now;
    await db.update(publishedBooksStore).set({
      dataJson: JSON.stringify(data),
      status: 'published',
      updatedAt: now,
    }).where(eq(publishedBooksStore.id, bookId)).run();

    return Response.json({ published: true, book: { id: bookId, ...data } });
  }

  // 5. PATCH /api/v2/publishing/books/:bookId/publish
  if (method === "PATCH" && matchPublish) {
    const bookId = matchPublish[1]!;
    return handleUpsertChapters(request, bookId);
  }

  // 6. POST /api/v2/publishing/import/extract
  if (method === "POST" && pathname === "/api/v2/publishing/import/extract") {
    const form = await request.formData();
    const file = form.get('file');
    const formatHint = asString(form.get('format_hint') || 'auto');
    const languageHint = asString(form.get('language_hint') || 'auto').trim() || 'auto';

    if (!(file instanceof File)) return Response.json({ error: 'file is required.' }, { status: 400 });
    const hint = resolveImportHint(formatHint, file.type, file.name);
    if (!hint) return Response.json({ error: 'Unsupported file type. Use TXT, PDF, or image.' }, { status: 400 });

    const buffer = await file.arrayBuffer();
    if (buffer.byteLength === 0) return Response.json({ error: 'Uploaded file is empty.' }, { status: 400 });
    if (buffer.byteLength > MAX_IMPORT_BYTES) return Response.json({ error: 'File is too large. Maximum 24MB.' }, { status: 413 });

    const warnings: string[] = [];
    let pageStats: ImportPageStat[] = [];
    let mode = 'txt';
    let rawText = '';

    try {
      if (hint === 'txt') {
        const decoder = new TextDecoder('utf-8', { fatal: false });
        rawText = decoder.decode(buffer);
        if (rawText.includes('\uFFFD')) warnings.push('txt_decode_replaced_invalid_bytes');
        mode = 'txt';
      } else if (hint === 'pdf') {
        mode = 'pdf_text';
        try {
          const extracted = extractPdfTextLayer(buffer);
          rawText = extracted.text;
          pageStats = extracted.pageStats;
          if (extracted.likelyScanned) {
            warnings.push('pdf_text_layer_low_density');
            rawText = await extractGeminiText(buffer, 'application/pdf', languageHint, 'PDF document', process.env);
            mode = 'pdf_ai_fallback';
          }
        } catch (error) {
          warnings.push(`pdf_parser_failed:${error instanceof Error ? error.message : String(error)}`);
          rawText = await extractGeminiText(buffer, 'application/pdf', languageHint, 'PDF document', process.env);
          mode = 'pdf_ai_fallback';
        }
      } else {
        const mimeType = asString(file.type) || 'image/png';
        rawText = await extractGeminiText(buffer, mimeType, languageHint, 'image document', process.env);
        mode = 'image_ai';
      }
    } catch (error) {
      return Response.json({ error: (error instanceof Error ? error.message : String(error)) || 'Novel import extraction failed.' }, { status: 422 });
    }

    const normalizedText = normalizeImportText(rawText);
    if (!normalizedText) return Response.json({ error: 'No text could be extracted from the uploaded file.' }, { status: 422 });

    return Response.json({ ok: true, rawText: normalizedText, diagnostics: { mode, warnings, usedAiFallback: mode !== 'txt' && mode !== 'pdf_text' }, pageStats });
  }

  // 7. POST /api/v2/publishing/import/split
  if (method === "POST" && pathname === "/api/v2/publishing/import/split") {
    let body: { rawText?: unknown; strategy?: unknown } = {};
    try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON body.' }, { status: 400 }); }

    const rawText = normalizeImportText(asString(body.rawText));
    const strategy = asString(body.strategy || 'auto').trim().toLowerCase();

    if (!rawText) return Response.json({ error: 'rawText is required.' }, { status: 400 });
    const normalizedStrategy = strategy === 'heading_first' || strategy === 'length_fallback' || strategy === 'auto' ? strategy : 'auto';

    const warnings: string[] = [];
    let chapters: ImportChapterPreview[] = [];

    if (normalizedStrategy === 'heading_first' || normalizedStrategy === 'auto') {
      chapters = splitTextByHeadings(rawText);
      if (normalizedStrategy === 'heading_first' && chapters.length === 0) warnings.push('heading_split_no_matches');
    }

    if (chapters.length === 0) {
      chapters = splitTextByLength(rawText);
      if (normalizedStrategy === 'auto') warnings.push('used_length_fallback');
    }

    if (chapters.length === 0) {
      chapters = [{ title: 'Chapter 001', text: rawText, startOffset: 0, endOffset: rawText.length }];
    }

    return Response.json({ ok: true, chapters, warnings });
  }

  return Response.json({ error: "Not Found" }, { status: 404 });
});
