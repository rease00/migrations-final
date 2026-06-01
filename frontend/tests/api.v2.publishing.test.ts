import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Builder mock for Drizzle client
const mockDb = {
  select: vi.fn().mockReturnThis(),
  from: vi.fn().mockReturnThis(),
  where: vi.fn().mockReturnThis(),
  orderBy: vi.fn().mockReturnThis(),
  limit: vi.fn().mockReturnThis(),
  get: vi.fn().mockImplementation(() => Promise.resolve(null)),
  all: vi.fn().mockImplementation(() => Promise.resolve([])),
  insert: vi.fn().mockReturnThis(),
  values: vi.fn().mockReturnThis(),
  update: vi.fn().mockReturnThis(),
  set: vi.fn().mockReturnThis(),
  run: vi.fn().mockImplementation(() => Promise.resolve({ success: true })),
  onConflictDoUpdate: vi.fn().mockReturnThis(),
  onConflictDoNothing: vi.fn().mockReturnThis(),
  transaction: vi.fn(),
  // Make it thenable for await
  then: (onFullfilled: any) => Promise.resolve(mockDb).then(onFullfilled),
};

vi.mock('../src/server/db/drizzleClient', () => ({
  db: mockDb,
  getDrizzleDb: () => mockDb,
}));

vi.mock('../src/server/auth/d1Auth', () => ({
  verifyFirebaseToken: vi.fn().mockResolvedValue({
    uid: 'test-user-id',
    email: 'test@example.com',
    displayName: 'Test User',
  }),
}));

vi.mock('../src/server/auth/better-auth', () => ({
  getBetterAuth: vi.fn(),
  auth: {
    api: {
      getSession: vi.fn().mockImplementation(async ({ headers }) => {
        const authHeader = typeof headers.get === 'function' ? headers.get('authorization') : headers?.authorization;
        if (authHeader === 'Bearer valid-token' || authHeader === 'Bearer valid-token') {
          return {
            user: {
              id: 'test-user-id',
              email: 'test@example.com',
              name: 'Test User',
              role: 'user',
            },
            session: {
              id: 'test-session-id',
            },
          };
        }
        return null;
      }),
    },
  },
}));

vi.mock('../src/server/middleware/entitlements', () => ({
  getCachedEntitlements: vi.fn().mockResolvedValue({
    isAdmin: false,
    role: 'user',
  }),
  buildEntitlements: vi.fn(),
}));

vi.mock('../src/server/services/vertex', () => ({
  getVertexSaJsonFromEnv: vi.fn().mockReturnValue('{}'),
  callVertexGenerateContent: vi.fn().mockResolvedValue({}),
  extractVertexText: vi.fn().mockReturnValue('extracted content'),
}));

describe('/api/v2/publishing route handlers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDb.transaction.mockImplementation(async (cb) => cb(mockDb));
    // Default rate limit check to success
    mockDb.get.mockResolvedValue(null);
  });

  afterEach(() => {
    vi.resetModules();
  });

  it('GET /api/v2/publishing/books returns 401 with missing auth', async () => {
    const { loader } = await import('../app/routes/api.v2.publishing');
    const response = await loader({
      request: new Request('http://localhost/api/v2/publishing/books'),
      params: {},
    });

    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body.error).toContain('Missing Authorization');
  });

  it('GET /api/v2/publishing/books returns books when authenticated', async () => {
    // Mock the books list returned from db
    mockDb.all.mockResolvedValueOnce([
      {
        id: 'book-123',
        authorId: 'test-user-id',
        dataJson: JSON.stringify({
          title: 'My Awesome Novel',
          description: 'A great story',
          authorName: 'Test User',
        }),
        createdAt: '2026-05-28T00:00:00Z',
      },
    ]);

    const { loader } = await import('../app/routes/api.v2.publishing');
    const response = await loader({
      request: new Request('http://localhost/api/v2/publishing/books', {
        headers: { authorization: 'Bearer valid-token' },
      }),
      params: {},
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.books).toHaveLength(1);
    expect(body.books[0]).toMatchObject({
      id: 'book-123',
      title: 'My Awesome Novel',
      description: 'A great story',
    });
  });

  it('POST /api/v2/publishing/books creates a new book', async () => {
    mockDb.run.mockResolvedValueOnce({} as any);

    const { action } = await import('../app/routes/api.v2.publishing');
    const response = await action({
      request: new Request('http://localhost/api/v2/publishing/books', {
        method: 'POST',
        headers: {
          authorization: 'Bearer valid-token',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          novelProjectId: 'proj-123',
          title: 'New Book Title',
          description: 'New Book Description',
          genre: 'Sci-Fi',
          language: 'English',
          chapterPrice: 1.99,
          tags: ['scifi', 'space'],
        }),
      }),
      params: {},
    });

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.book).toBeDefined();
    expect(body.book.title).toBe('New Book Title');
    expect(body.book.genre).toBe('Sci-Fi');
    expect(body.book.chapterPrice).toBe(1.99);
  });

  it('POST /api/v2/publishing/import/split splits text by length or headings', async () => {
    const { action } = await import('../app/routes/api.v2.publishing');
    const response = await action({
      request: new Request('http://localhost/api/v2/publishing/import/split', {
        method: 'POST',
        headers: {
          authorization: 'Bearer valid-token',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          rawText: 'Chapter One\nThis is the content of the first chapter.\n\nChapter Two\nThis is chapter two.',
          strategy: 'heading_first',
        }),
      }),
      params: {},
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.chapters.length).toBeGreaterThanOrEqual(1);
  });

  it('POST /api/v2/publishing/import/extract extracts text from a file', async () => {
    const formData = new FormData();
    const mockFile = new File(['Hello World TXT import'], 'novel.txt', { type: 'text/plain' });
    formData.append('file', mockFile);
    formData.append('format_hint', 'txt');

    const { action } = await import('../app/routes/api.v2.publishing');
    const response = await action({
      request: new Request('http://localhost/api/v2/publishing/import/extract', {
        method: 'POST',
        headers: {
          authorization: 'Bearer valid-token',
        },
        body: formData,
      }),
      params: {},
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.rawText).toBe('Hello World TXT import');
    expect(body.diagnostics.mode).toBe('txt');
  });

  it('POST /api/v2/publishing/books/:bookId/chapters prevents overwriting chapters from another book', async () => {
    // 0. Rate limit check (consumed by apiHandler)
    mockDb.get.mockResolvedValueOnce(null);

    // 1. Mock the book lookup
    mockDb.get.mockResolvedValueOnce({
      id: 'target-book-id',
      authorId: 'test-user-id',
      dataJson: JSON.stringify({ title: 'Target Book' }),
    });

    // 2. Mock the chapter lookup (returning a chapter that belongs to a different book)
    mockDb.get.mockResolvedValueOnce({
      bookId: 'other-book-id',
    });

    const { action } = await import('../app/routes/api.v2.publishing');
    const response = await action({
      request: new Request('http://localhost/api/v2/publishing/books/target-book-id/chapters', {
        method: 'POST',
        headers: {
          authorization: 'Bearer valid-token',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          chapters: [
            {
              id: 'stolen-chapter-id',
              title: 'Chapter 1',
              index: 1,
              characterCount: 1000,
              price: 0,
            }
          ],
        }),
      }),
      params: { bookId: 'target-book-id' },
    });

    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body.error).toContain('does not belong to book');
  });
});
