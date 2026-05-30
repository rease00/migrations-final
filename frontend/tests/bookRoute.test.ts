import { afterEach, describe, expect, it, vi } from "vitest";

// Hoisted mock builder for Drizzle client
const mockDb = vi.hoisted(() => ({
  select: vi.fn().mockReturnThis(),
  from: vi.fn().mockReturnThis(),
  where: vi.fn().mockReturnThis(),
  orderBy: vi.fn().mockReturnThis(),
  limit: vi.fn().mockReturnThis(),
  get: vi.fn(),
  all: vi.fn(),
  insert: vi.fn().mockReturnThis(),
  values: vi.fn().mockReturnThis(),
  update: vi.fn().mockReturnThis(),
  set: vi.fn().mockReturnThis(),
  run: vi.fn(),
  onConflictDoUpdate: vi.fn().mockReturnThis(),
  onConflictDoNothing: vi.fn().mockReturnThis(),
  transaction: vi.fn(),
}));

// Setup actual transaction implementation
mockDb.transaction.mockImplementation((cb) => cb(mockDb));

vi.mock("../src/server/db/drizzleClient", () => ({
  db: mockDb,
  getDrizzleDb: () => mockDb,
}));

vi.mock("../src/server/auth/better-auth", () => ({
  getBetterAuth: vi.fn(),
  auth: {
    api: {
      getSession: vi.fn().mockImplementation(async () => {
        return {
          user: {
            id: "test-user-id",
            email: "test@example.com",
            name: "Test User",
            role: "user",
          },
          session: {
            id: "test-session-id",
          },
        };
      }),
    },
  },
}));

vi.mock("../src/server/middleware/entitlements", () => ({
  getCachedEntitlements: vi.fn().mockResolvedValue({
    isAdmin: false,
    role: "user",
    monthlyTextLimit: 100000,
  }),
  buildEntitlements: vi.fn(),
}));

import { loader } from "../app/routes/api.v2.library";

const jsonResponse = (payload: unknown, status: number = 200): Response => new Response(
  JSON.stringify(payload),
  {
    status,
    headers: {
      "content-type": "application/json",
    },
  },
);

describe("book api route (v2 library loader)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("returns combined discovery results through the same-origin proxy route", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);

      if (url.startsWith("https://gutendex.com/books")) {
        return jsonResponse({
          count: 1,
          next: null,
          previous: null,
          results: [
            {
              id: 84,
              title: "Frankenstein",
              authors: [{ name: "Shelley, Mary Wollstonecraft", birth_year: 1797, death_year: 1851 }],
              translators: [],
              subjects: ["Science fiction"],
              bookshelves: [],
              languages: ["en"],
              copyright: false,
              media_type: "Text",
              formats: {
                "text/plain; charset=utf-8": "https://www.gutenberg.org/files/84/84-0.txt",
              },
              download_count: 10,
            },
          ],
        });
      }

      if (url.startsWith("https://archive.org/advancedsearch.php")) {
        return jsonResponse({
          response: {
            docs: [
              {
                identifier: "fantasticmrfoxpl0000reid",
                title: "Fantastic Mr. Fox",
                creator: "Roald Dahl",
                subject: ["Animals", "Adventure"],
                date: "1970",
              },
            ],
          },
        });
      }

      throw new Error(`Unexpected fetch: ${url}`);
    });

    vi.stubGlobal("fetch", fetchMock as typeof fetch);

    // Mock DB queries for checking rate limiting or cached books
    mockDb.get.mockReturnValue(null); // No rate limit counter, no cached books

    const response = await loader({
      request: new Request("https://voiceflow.local/api/v2/library/books?languages=en", {
        headers: {
          authorization: "Bearer valid-token",
        },
      }),
      params: {},
    });

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data).toMatchObject({
      count: 2,
      results: [
        expect.objectContaining({ id: "fantasticmrfoxpl0000reid", source: "published" }),
        expect.objectContaining({ id: 84 }),
      ],
    });
  });

  it("can load an Open Library book by key for the reader route", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);

      if (url.startsWith("https://openlibrary.org/works/OL45804W.json")) {
        return jsonResponse({
          key: "/works/OL45804W",
          title: "Fantastic Mr. Fox",
          subjects: ["Animals", "Adventure"],
          covers: [6498519],
        });
      }

      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    vi.stubGlobal("fetch", fetchMock as typeof fetch);

    mockDb.get.mockReturnValue(null);

    const response = await loader({
      request: new Request("https://voiceflow.local/api/v2/library/books/OL45804W?source=openlibrary", {
        headers: {
          authorization: "Bearer valid-token",
        },
      }),
      params: {},
    });

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data).toMatchObject({
      book: expect.objectContaining({
        id: "/works/OL45804W",
        source: "openlibrary",
        title: "Fantastic Mr. Fox",
      }),
    });
  });
});
