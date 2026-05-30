import type { NextRequest } from 'next/server';
import { eq, and, desc } from 'drizzle-orm';

import { db } from '../db/drizzleClient';
import * as schema from '../db/schema';
import { verifyFirebaseToken } from '../auth/d1Auth';
import type { Book } from '../../features/library/model/types';
import type { PublishedBook, PublishedChapter } from '../../features/publishing/model/types';
import { handleAudioNovelJobCreateRoute } from '../audioNovel/service';

type ChapterUpsertInput = {
  id?: string;
  title: string;
  index: number;
  driveFileId?: string;
  r2CacheKey?: string;
  text?: string;
  characterCount: number;
  price: number;
  isFree: boolean;
  audioKey?: string;
  syncKey?: string;
  audioHash?: string;
  generatedAt?: string;
};

const verifyRequest = async (request: NextRequest): Promise<{ uid: string }> => {
  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    throw new Error('Missing authorization');
  }
  const token = authHeader.slice(7);
  const decoded = await verifyFirebaseToken(token);
  return { uid: decoded.uid };
};

const tryResolveUserId = async (request: Request): Promise<string | null> => {
  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return null;
  }
  try {
    const token = authHeader.slice(7);
    const decoded = await verifyFirebaseToken(token);
    return String(decoded.uid || '').trim() || null;
  } catch {
    return null;
  }
};

const sanitize = (input: string): string => {
  return String(input || '').replace(/["`${}]/g, '').trim();
};

const sanitizeOptional = (input: unknown): string | undefined => {
  const safe = sanitize(String(input || ''));
  return safe || undefined;
};

const toPublishedBook = (row: any): PublishedBook | null => {
  if (!row) return null;
  const data = typeof row.dataJson === 'string' ? JSON.parse(row.dataJson) : row;
  return {
    id: row.id,
    ...data,
  };
};

const toPublishedChapter = (row: any): PublishedChapter => {
  const data = typeof row.dataJson === 'string' ? JSON.parse(row.dataJson) : row;
  return {
    id: row.id,
    ...data,
  };
};

export const readCanonicalOrLegacyBookChapters = async (bookId: string): Promise<PublishedChapter[]> => {
  const rows = await db.select()
    .from(schema.publishedChapters)
    .where(eq(schema.publishedChapters.bookId, bookId))
    .orderBy(schema.publishedChapters.index);
  return rows.map(toPublishedChapter);
};

export const mapPublishedBookToLibraryBook = (book: PublishedBook): Book => {
  return {
    id: book.id,
    title: book.title,
    authors: [{ name: book.authorName || 'Anonymous' }],
    translators: [],
    subjects: book.tags || [],
    bookshelves: book.tags || [],
    languages: [String(book.language || 'en').trim()],
    copyright: true,
    media_type: 'Text',
    formats: {},
    download_count: Number(book.downloadCount || 0),
    source: 'published',
    description: book.description,
    authorId: book.authorId,
    coverUrl: book.coverUrl,
    genre: book.genre,
    vnPrice: Number(book.chapterPrice || 0),
    ...(book.publishedAt ? { publishedAt: book.publishedAt } : {}),
  };
};

export const readPublishedBookById = async (bookId: string): Promise<PublishedBook | null> => {
  const rows = await db.select()
    .from(schema.publishedBooksStore)
    .where(eq(schema.publishedBooksStore.id, bookId))
    .limit(1);
  return toPublishedBook(rows[0]);
};

const toSortableTimestamp = (value: string | undefined): number => {
  const normalized = String(value || '').trim();
  if (!normalized) return 0;
  const timestamp = Date.parse(normalized);
  return Number.isFinite(timestamp) ? timestamp : 0;
};

export const listPublishedBooksForLibrary = async (input?: {
  search?: string;
  topic?: string;
  languages?: string;
}): Promise<Book[]> => {
  const rows = await db.select()
    .from(schema.publishedBooksStore)
    .where(eq(schema.publishedBooksStore.status, 'published'))
    .limit(100);

  const search = String(input?.search || '').trim().toLowerCase();
  const topic = String(input?.topic || '').trim().toLowerCase();
  const languages = String(input?.languages || '').trim().toLowerCase();

  return rows
    .map(toPublishedBook)
    .filter((book: PublishedBook | null): book is PublishedBook => Boolean(book))
    .filter((book: PublishedBook) => {
      if (languages && languages !== 'all' && String(book.language || '').trim().toLowerCase() !== languages) {
        return false;
      }
      if (topic && topic !== 'all') {
        const haystack = `${book.genre || ''} ${(book.tags || []).join(' ')}`.toLowerCase();
        if (!haystack.includes(topic)) return false;
      }
      if (search) {
        const haystack = `${book.title} ${book.description} ${book.authorName}`.toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    })
    .sort((left: PublishedBook, right: PublishedBook) => {
      const rightPublishedAt = toSortableTimestamp(right.publishedAt || right.createdAt);
      const leftPublishedAt = toSortableTimestamp(left.publishedAt || left.createdAt);
      return rightPublishedAt - leftPublishedAt;
    })
    .slice(0, 50)
    .map((book: PublishedBook) => mapPublishedBookToLibraryBook(book));
};

export const handlePublishingBooksRoute = async (request: NextRequest): Promise<Response> => {
  try {
    const { uid } = await verifyRequest(request);
    const url = new URL(request.url);
    const bookId = String(url.searchParams.get('bookId') || '').trim();
    const includeChapters = url.searchParams.get('chapters') === 'true';

    if (request.method === 'GET') {
      if (bookId && includeChapters) {
        const book = await readPublishedBookById(bookId);
        if (!book) {
          return Response.json({ error: 'Book not found' }, { status: 404 });
        }
        if (book.authorId !== uid) {
          return Response.json({ error: 'Not authorized to view this book' }, { status: 403 });
        }
        return Response.json({ chapters: await readCanonicalOrLegacyBookChapters(bookId) });
      }

      if (bookId) {
        const book = await readPublishedBookById(bookId);
        if (!book) {
          return Response.json({ error: 'Book not found' }, { status: 404 });
        }
        if (book.authorId !== uid) {
          return Response.json({ error: 'Not authorized to view this book' }, { status: 403 });
        }
        return Response.json({ book });
      }

      const rows = await db.select()
        .from(schema.publishedBooksStore)
        .where(eq(schema.publishedBooksStore.authorId, uid))
        .orderBy(desc(schema.publishedBooksStore.createdAt));
      
      const books = rows
        .map(toPublishedBook)
        .filter((book: PublishedBook | null): book is PublishedBook => Boolean(book));
      return Response.json({ books });
    }

    if (request.method === 'POST') {
      const body = await request.json();
      const { novelProjectId, title, description, genre, language, chapterPrice } = body || {};
      if (!novelProjectId || !title || !description || !genre || !language || chapterPrice === undefined) {
        return Response.json(
          { error: 'Missing required fields: novelProjectId, title, description, genre, language, chapterPrice' },
          { status: 400 },
        );
      }

      if (typeof chapterPrice !== 'number' || chapterPrice < 0 || chapterPrice > 1000) {
        return Response.json({ error: 'chapterPrice must be a number between 0 and 1000' }, { status: 400 });
      }
      if (body.fullNovelPrice !== undefined && body.fullNovelPrice !== null) {
        if (typeof body.fullNovelPrice !== 'number' || body.fullNovelPrice < 0) {
          return Response.json({ error: 'fullNovelPrice must be a non-negative number' }, { status: 400 });
        }
      }

      const tags: string[] = (body.tags ?? []).slice(0, 10).map((entry: unknown) => sanitize(String(entry)));
      const userRows = await db.select().from(schema.users).where(eq(schema.users.uid, uid)).limit(1);
      const userData = userRows[0];

      const newBookId = crypto.randomUUID();
      const now = new Date().toISOString();
      const bookData: PublishedBook & { novelProjectId: string } = {
        id: newBookId,
        authorId: uid,
        authorName: String(userData?.displayName || 'Anonymous'),
        title: sanitize(title),
        description: sanitize(description),
        genre: sanitize(genre),
        language: sanitize(language),
        coverUrl: sanitize(String(body.coverUrl || '')),
        status: 'draft',
        chapterCount: 0,
        totalCharacters: 0,
        chapterPrice,
        fullNovelPrice: body.fullNovelPrice || null,
        driveRootFolderId: String(novelProjectId),
        novelProjectId: String(novelProjectId),
        tags,
        rating: 0,
        ratingCount: 0,
        downloadCount: 0,
        createdAt: now,
        updatedAt: now,
      };

      await db.insert(schema.publishedBooksStore).values({
        id: newBookId,
        authorId: uid,
        dataJson: JSON.stringify(bookData),
        status: 'draft',
        chapterCount: 0,
        totalCharacters: 0,
        createdAt: now,
        updatedAt: now,
      });

      return Response.json({ book: bookData }, { status: 201 });
    }

    if (request.method === 'PATCH') {
      const body = await request.json();
      const targetBookId = String(body?.bookId || '').trim();
      if (!targetBookId) {
        return Response.json({ error: 'bookId is required' }, { status: 400 });
      }

      const bookRows = await db.select().from(schema.publishedBooksStore).where(eq(schema.publishedBooksStore.id, targetBookId)).limit(1);
      const book = toPublishedBook(bookRows[0]);
      if (!book) {
        return Response.json({ error: 'Book not found' }, { status: 404 });
      }
      if (book.authorId !== uid) {
        return Response.json({ error: 'Not authorized to update this book' }, { status: 403 });
      }

      const updates: Record<string, unknown> = { ...book };
      if (body.title !== undefined) updates.title = sanitize(String(body.title));
      if (body.description !== undefined) updates.description = sanitize(String(body.description));
      if (body.genre !== undefined) updates.genre = sanitize(String(body.genre));
      if (body.coverUrl !== undefined) updates.coverUrl = sanitize(String(body.coverUrl));
      if (body.tags !== undefined) {
        updates.tags = (body.tags ?? []).slice(0, 10).map((entry: unknown) => sanitize(String(entry)));
      }
      if (body.chapterPrice !== undefined) {
        if (typeof body.chapterPrice !== 'number' || body.chapterPrice < 0 || body.chapterPrice > 1000) {
          return Response.json({ error: 'chapterPrice must be a number between 0 and 1000' }, { status: 400 });
        }
        updates.chapterPrice = body.chapterPrice;
      }
      if (body.status !== undefined) {
        const nextStatus = sanitize(String(body.status));
        const validStatuses = ['draft', 'review', 'published', 'suspended'];
        if (!validStatuses.includes(nextStatus)) {
          return Response.json({ error: 'Invalid status. Must be one of: draft, review, published, suspended' }, { status: 400 });
        }
        updates.status = nextStatus;
      }
      if (book.fullNovelPrice != null && body.fullNovelPrice !== undefined) {
        return Response.json({ error: 'fullNovelPrice is locked and cannot be changed' }, { status: 400 });
      }
      const now = new Date().toISOString();
      updates.updatedAt = now;
      
      await db.update(schema.publishedBooksStore)
        .set({
          dataJson: JSON.stringify(updates),
          status: (updates.status as any) || 'draft',
          updatedAt: now,
        })
        .where(eq(schema.publishedBooksStore.id, targetBookId));

      const updated = await readPublishedBookById(targetBookId);
      return Response.json({ book: updated });
    }

    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Internal server error';
    const status = message === 'Missing authorization' ? 401 : 500;
    return Response.json({ error: message }, { status });
  }
};

export const handlePublishingBookChaptersRoute = async (
  request: NextRequest,
  bookId: string,
): Promise<Response> => {
  try {
    const { uid } = await verifyRequest(request);
    const book = await readPublishedBookById(bookId);
    if (!book) {
      return Response.json({ error: 'Book not found' }, { status: 404 });
    }
    if (book.authorId !== uid) {
      return Response.json({ error: 'Not authorized to access this book' }, { status: 403 });
    }

    if (request.method === 'GET') {
      return Response.json({ chapters: await readCanonicalOrLegacyBookChapters(bookId) });
    }

    if (request.method === 'POST') {
      const body = await request.json();
      const chapterInputs = Array.isArray(body?.chapters)
        ? body.chapters
        : Array.isArray(body)
          ? body
          : [];

      if (chapterInputs.length <= 0) {
        return Response.json({ error: 'chapters array is required' }, { status: 400 });
      }

      const upserted: PublishedChapter[] = [];
      let totalCharacters = 0;
      const now = new Date().toISOString();

      for (const raw of chapterInputs.slice(0, 200)) {
        const chapterInput = raw as Partial<ChapterUpsertInput>;
        if (!chapterInput.title || typeof chapterInput.index !== 'number' || chapterInput.index < 0) {
          return Response.json({ error: 'Invalid chapter: title and non-negative index required' }, { status: 400 });
        }
        if (typeof chapterInput.characterCount !== 'number' || chapterInput.characterCount < 0) {
          return Response.json({ error: 'Invalid chapter: characterCount must be >= 0' }, { status: 400 });
        }
        if (typeof chapterInput.price !== 'number' || chapterInput.price < 0) {
          return Response.json({ error: 'Invalid chapter: price must be >= 0' }, { status: 400 });
        }

        const chapterId = String(chapterInput.id || crypto.randomUUID()).trim();
        const r2CacheKey = sanitizeOptional(chapterInput.r2CacheKey);
        const text = typeof chapterInput.text === 'string' ? chapterInput.text : undefined;
        const audioKey = sanitizeOptional(chapterInput.audioKey);
        const syncKey = sanitizeOptional(chapterInput.syncKey);
        const audioHash = sanitizeOptional(chapterInput.audioHash);
        const generatedAt = sanitizeOptional(chapterInput.generatedAt);
        
        const chapterPayload: PublishedChapter = {
          id: chapterId,
          bookId,
          title: String(chapterInput.title),
          index: chapterInput.index,
          driveFileId: sanitizeOptional(chapterInput.driveFileId) || '',
          characterCount: chapterInput.characterCount,
          price: chapterInput.price,
          isFree: Boolean(chapterInput.isFree),
          ...(r2CacheKey ? { r2CacheKey } : {}),
          ...(text ? { text } : {}),
          ...(audioKey ? { audioKey } : {}),
          ...(syncKey ? { syncKey } : {}),
          ...(audioHash ? { audioHash } : {}),
          ...(generatedAt ? { generatedAt } : {}),
          createdAt: now,
          updatedAt: now,
        };

        await db.insert(schema.publishedChapters).values({
          id: chapterId,
          bookId,
          authorId: uid,
          index: chapterInput.index,
          dataJson: JSON.stringify(chapterPayload),
          price: chapterInput.price,
          charCount: chapterInput.characterCount,
          createdAt: now,
          updatedAt: now,
        }).onConflictDoUpdate({
          target: schema.publishedChapters.id,
          set: {
            dataJson: JSON.stringify(chapterPayload),
            index: chapterInput.index,
            price: chapterInput.price,
            charCount: chapterInput.characterCount,
            updatedAt: now,
          }
        });

        upserted.push(chapterPayload);
        totalCharacters += chapterPayload.characterCount;
      }

      await db.update(schema.publishedBooksStore)
        .set({
          chapterCount: upserted.length,
          totalCharacters,
          updatedAt: now,
        })
        .where(eq(schema.publishedBooksStore.id, bookId));

      return Response.json({
        chapters: upserted,
        bookUpdate: {
          chapterCount: upserted.length,
          totalCharacters,
        },
      });
    }

    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Internal server error';
    const status = message === 'Missing authorization' ? 401 : 500;
    return Response.json({ error: message }, { status });
  }
};

export const handlePublishingBookPublishRoute = async (
  request: NextRequest,
  bookId: string,
): Promise<Response> => {
  try {
    const { uid } = await verifyRequest(request);
    const book = await readPublishedBookById(bookId);
    if (!book) {
      return Response.json({ error: 'Book not found' }, { status: 404 });
    }
    if (book.authorId !== uid) {
      return Response.json({ error: 'Not authorized' }, { status: 403 });
    }
    if (request.method === 'PATCH') {
      return handlePublishingBookChaptersRoute(request, bookId);
    }
    if (book.status === 'published') {
      return Response.json({ error: 'Already published' }, { status: 400 });
    }

    const userRows = await db.select().from(schema.users).where(eq(schema.users.uid, uid)).limit(1);
    const userData = userRows[0];
    if (userData?.kycStatus !== 'verified') {
      return Response.json({ error: 'KYC verification required' }, { status: 403 });
    }
    if (!userData?.agreementSigned) {
      return Response.json({ error: 'Publisher agreement required' }, { status: 403 });
    }

    const chapters = await readCanonicalOrLegacyBookChapters(bookId);
    const totalCharacters = chapters.reduce((sum, chapter) => sum + Number(chapter.characterCount || 0), 0);
    if (totalCharacters < 30000) {
      return Response.json(
        { error: 'Minimum 30,000 characters required', current: totalCharacters },
        { status: 400 },
      );
    }

    const now = new Date().toISOString();
    const updatedData = {
      ...book,
      status: 'published',
      chapterCount: chapters.length,
      totalCharacters,
      publishedAt: now,
      updatedAt: now,
    };

    await db.update(schema.publishedBooksStore)
      .set({
        status: 'published',
        chapterCount: chapters.length,
        totalCharacters,
        dataJson: JSON.stringify(updatedData),
        updatedAt: now,
      })
      .where(eq(schema.publishedBooksStore.id, bookId));

    const updated = await readPublishedBookById(bookId);
    return Response.json({
      published: true,
      book: updated,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Internal server error';
    const status = message === 'Missing authorization' ? 401 : 500;
    return Response.json({ error: message }, { status });
  }
};

export const handlePublishingChapterAudioRoute = async (
  request: NextRequest,
  bookId: string,
  chapterId: string,
): Promise<Response> => {
  try {
    const { uid } = await verifyRequest(request);
    const book = await readPublishedBookById(bookId);
    if (!book) {
      return Response.json({ error: 'Book not found' }, { status: 404 });
    }
    if (book.authorId !== uid) {
      return Response.json({ error: 'Not authorized to generate chapter audio' }, { status: 403 });
    }

    const chapters = await readCanonicalOrLegacyBookChapters(bookId);
    const chapter = chapters.find((entry) => String(entry.id) === String(chapterId));
    if (!chapter) {
      return Response.json({ error: 'Chapter not found' }, { status: 404 });
    }

    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    const text = String(body.text || chapter.text || '').trim();
    if (!text) {
      return Response.json({ error: 'Chapter text is required to generate audio.' }, { status: 400 });
    }

    return handleAudioNovelJobCreateRoute(new Request(request.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        mode: 'novel',
        bookId,
        chapterId,
        text,
        language: sanitizeOptional(body.language) || String(book.language || 'en-US'),
        targetLanguage: sanitizeOptional(body.targetLanguage),
        voice: sanitizeOptional(body.voice) || 'Kore',
        engine: sanitizeOptional(body.engine) || 'VECTOR',
        speed: Number.isFinite(Number(body.speed)) ? Number(body.speed) : 1,
        pitch: Number.isFinite(Number(body.pitch)) ? Number(body.pitch) : 0,
        speakerConfigs: Array.isArray(body.speakerConfigs) ? body.speakerConfigs : [],
      }),
    }));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Internal server error';
    const status = message === 'Missing authorization' ? 401 : 500;
    return Response.json({ error: message }, { status });
  }
};

export const handleLibraryPublishedBookChaptersRoute = async (
  request: NextRequest,
  bookId: string,
): Promise<Response> => {
  try {
    const book = await readPublishedBookById(bookId);
    if (!book) {
      return Response.json({ error: 'Book not found' }, { status: 404 });
    }

    const requesterUid = await tryResolveUserId(request);
    const isOwner = requesterUid && requesterUid === book.authorId;
    if (book.status !== 'published' && !isOwner) {
      return Response.json({ error: 'Book not available' }, { status: 403 });
    }

    return Response.json({
      chapters: await readCanonicalOrLegacyBookChapters(bookId),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load chapters';
    return Response.json({ error: message }, { status: 500 });
  }
};
