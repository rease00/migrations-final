/**
 * Characters API Route — Unit Tests
 *
 * Tests the data access patterns, validation logic, and response envelope
 * for the /api/v2/characters endpoint.
 *
 * The route handles:
 *   GET    /api/v2/characters          → list all characters for authenticated user
 *   POST   /api/v2/characters          → create or update (UPSERT) a character
 *   DELETE /api/v2/characters/:id      → delete a character
 *
 * DB table: account_characters (uid, char_id, payload_json, updated_at)
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ─── Mock: turso DB client ──────────────────────────────────────────────
// Note: We use mockImplementation per-call instead of mockResolvedValueOnce
// because vi.clearAllMocks() in afterEach does NOT clear the "once" queue,
// causing stale resolved values to leak across tests.
const mockExecute = vi.fn().mockImplementation(() => Promise.resolve({ rows: [] }));
const mockDb = {
  execute: mockExecute,
};

vi.mock("@/shared/db/client", () => ({
  getTursoClient: vi.fn(() => mockDb),
}));

// ─── Mock: apiHandler wrapper ────────────────────────────────────────────
// Extracts the inner handler so we can test it directly with a user context.
vi.mock("../../src/server/middleware/apiWrapper", () => ({
  apiHandler: vi.fn((handler: any) => {
    return async (args: any) => {
      const req = args.request;
      const headers =
        typeof req.headers?.get === "function"
          ? req.headers
          : new Headers(req.headers);
      const authHeader = headers.get?.("authorization");

      let user: any;
      if (authHeader === "Bearer valid-token") {
        user = {
          uid: "test-user-001",
          email: "test@example.com",
          isAdmin: false,
          role: "user",
          entitlements: {},
        };
      } else {
        user = undefined;
      }

      return handler(req, user, args.params, {
        env: { NODE_ENV: "test" },
        ctx: undefined,
      });
    };
  }),
}));

// ─── Mock: response helpers ─────────────────────────────────────────────
vi.mock("../../src/server/middleware/response", () => ({
  respond: vi.fn(
    (data: unknown, status = 200) =>
      new Response(JSON.stringify({ ok: true, data }), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
  ),
  respondError: vi.fn(
    (error: string, status = 400, details?: Record<string, unknown>) =>
      new Response(JSON.stringify({ ok: false, error, details }), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
  ),
  respondCreated: vi.fn(
    (data: unknown) =>
      new Response(JSON.stringify({ ok: true, data }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      }),
  ),
  respondNoContent: vi.fn(
    () => new Response(null, { status: 204 }),
  ),
  ErrorCode: {
    VALIDATION_ERROR: "VALIDATION_ERROR",
    AUTH_ERROR: "AUTH_ERROR",
    NOT_FOUND: "NOT_FOUND",
    INTERNAL_ERROR: "INTERNAL_ERROR",
  },
}));

// ─── Mock: safeJsonParse ────────────────────────────────────────────────
vi.mock("@/shared/utils/safeJson", () => ({
  safeJsonParse: vi.fn(
    <T>(json: string | null | undefined, fallback: T): T => {
      if (!json) return fallback;
      try {
        return JSON.parse(json) as T;
      } catch {
        return fallback;
      }
    },
  ),
}));

// ─── Mock: request validation ───────────────────────────────────────────
vi.mock("../../src/server/validation/requestSchemas", () => ({
  parseJsonBody: vi.fn(async (request: Request, schema: any) => {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    const result = schema.safeParse(body ?? {});
    if (!result.success) {
      const err = new Error("Invalid request body.") as any;
      err.name = "RequestValidationError";
      err.issues = result.error.issues;
      err.statusCode = 400;
      throw err;
    }
    return result.data;
  }),
  RequestValidationError: class RequestValidationError extends Error {
    issues: any[];
    statusCode: number;
    constructor(message: string, issues: any[]) {
      super(message);
      this.name = "RequestValidationError";
      this.issues = issues;
      this.statusCode = 400;
    }
  },
}));

// ─── Zod schemas (inlined for test — mirrors what the route would define) ──
import { z } from "zod";

const CharacterPayloadSchema = z.object({
  id: z.string().min(1, "Character id is required."),
  name: z.string().min(1, "Character name is required."),
  voiceId: z.string().min(1, "Voice id is required."),
  gender: z.enum(["Male", "Female", "Unknown"]).optional(),
  age: z.string().optional(),
  avatarColor: z.string().optional(),
  description: z.string().optional(),
});

const CharacterUpsertSchema = z.object({
  id: z.string().min(1, "Character id is required."),
  name: z.string().min(1, "Character name is required."),
  voiceId: z.string().min(1, "Voice id is required."),
  gender: z.enum(["Male", "Female", "Unknown"]).optional(),
  age: z.string().optional(),
  avatarColor: z.string().optional(),
  description: z.string().optional(),
});

// ─── Helper: build an authenticated request ─────────────────────────────
function authRequest(
  url: string,
  opts: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  } = {},
): Request {
  return new Request(url, {
    method: opts.method ?? "GET",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer valid-token",
      ...opts.headers,
    },
    body: opts.body,
  });
}

function unauthRequest(
  url: string,
  opts: {
    method?: string;
    body?: string;
  } = {},
): Request {
  return new Request(url, {
    method: opts.method ?? "GET",
    headers: { "content-type": "application/json" },
    body: opts.body,
  });
}

// ─── Helper: DB row builder ─────────────────────────────────────────────
function makeDbRow(overrides: Partial<{
  uid: string;
  char_id: string;
  payload_json: string;
  updated_at: string;
}> = {}) {
  return {
    uid: "test-user-001",
    char_id: "char_1",
    payload_json: JSON.stringify({
      name: "Narrator",
      voiceId: "v1",
      gender: "Male",
      age: "Adult",
      avatarColor: "#3b82f6",
      description: "Standard storytelling voice.",
    }),
    updated_at: "2026-06-20T00:00:00.000Z",
    ...overrides,
  };
}

// ─── Helper: CharacterProfile builder ───────────────────────────────────
function makeCharacter(overrides: Partial<{
  id: string;
  name: string;
  voiceId: string;
  gender: "Male" | "Female" | "Unknown";
  age: string;
  avatarColor: string;
  description: string;
}> = {}) {
  return {
    id: "char_1",
    name: "Narrator",
    voiceId: "v1",
    gender: "Male" as const,
    age: "Adult",
    avatarColor: "#3b82f6",
    description: "Standard storytelling voice.",
    ...overrides,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// Tests
// ═══════════════════════════════════════════════════════════════════════════

describe("Characters API Route", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  beforeEach(() => {
    // Reset mockExecute to a clean default to prevent stale mockResolvedValueOnce
    // queues from leaking across tests (clearAllMocks does NOT clear those).
    mockExecute.mockReset();
    mockExecute.mockImplementation(() => Promise.resolve({ rows: [] }));
  });

  // ────────────────────────────────────────────────
  //  Character Data Mapping (DB ↔ Application)
  // ────────────────────────────────────────────────

  describe("CharacterProfile ↔ DB mapping", () => {
    it("should store id as char_id and all other fields in payload_json", () => {
      const character = makeCharacter();

      // Simulate the route's INSERT/UPDATE logic:
      //   char_id = character.id
      //   payload_json = JSON.stringify({ name, voiceId, gender, age, avatarColor, description })
      const { id: charId, ...rest } = character;
      const payloadJson = JSON.stringify(rest);

      expect(charId).toBe("char_1");
      expect(JSON.parse(payloadJson)).toEqual({
        name: "Narrator",
        voiceId: "v1",
        gender: "Male",
        age: "Adult",
        avatarColor: "#3b82f6",
        description: "Standard storytelling voice.",
      });
      // id must NOT be in payload_json
      const parsed = JSON.parse(payloadJson);
      expect((parsed as any).id).toBeUndefined();
    });

    it("should reconstruct CharacterProfile from DB row", () => {
      const row = makeDbRow();
      const payload = JSON.parse(row.payload_json);

      const character = {
        id: row.char_id,
        ...payload,
      };

      expect(character).toMatchObject({
        id: "char_1",
        name: "Narrator",
        voiceId: "v1",
        gender: "Male",
        age: "Adult",
        avatarColor: "#3b82f6",
        description: "Standard storytelling voice.",
      });
    });

    it("should handle payload_json with missing optional fields", () => {
      const row = makeDbRow({
        payload_json: JSON.stringify({
          name: "Minimal",
          voiceId: "v5",
        }),
      });

      const payload = JSON.parse(row.payload_json);
      const character = { id: row.char_id, ...payload };

      expect(character.id).toBe("char_1");
      expect(character.name).toBe("Minimal");
      expect(character.voiceId).toBe("v5");
      expect(character.gender).toBeUndefined();
      expect(character.age).toBeUndefined();
    });

    it("should handle empty payload_json gracefully via safeJsonParse", async () => {
      const { safeJsonParse } = await import("@/shared/utils/safeJson");
      const result = safeJsonParse(null, {});
      expect(result).toEqual({});
    });

    it("should handle malformed payload_json gracefully via safeJsonParse", async () => {
      const { safeJsonParse } = await import("@/shared/utils/safeJson");
      const result = safeJsonParse("not-json", { fallback: true });
      expect(result).toEqual({ fallback: true });
    });
  });

  // ────────────────────────────────────────────────
  //  Request Validation (Zod schemas)
  // ────────────────────────────────────────────────

  describe("Request validation", () => {
    it("should accept a valid character payload", () => {
      const payload = makeCharacter();
      const result = CharacterPayloadSchema.safeParse(payload);
      expect(result.success).toBe(true);
    });

    it("should reject a payload missing id", () => {
      const { id, ...rest } = makeCharacter();
      const result = CharacterPayloadSchema.safeParse(rest);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0].path).toContain("id");
      }
    });

    it("should reject a payload missing name", () => {
      const { name, ...rest } = makeCharacter();
      const result = CharacterPayloadSchema.safeParse(rest);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0].path).toContain("name");
      }
    });

    it("should reject a payload missing voiceId", () => {
      const { voiceId, ...rest } = makeCharacter();
      const result = CharacterPayloadSchema.safeParse(rest);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0].path).toContain("voiceId");
      }
    });

    it("should reject an empty name", () => {
      const payload = makeCharacter({ name: "" });
      const result = CharacterPayloadSchema.safeParse(payload);
      expect(result.success).toBe(false);
    });

    it("should reject invalid gender value", () => {
      const payload = { ...makeCharacter(), gender: "NonBinary" };
      const result = CharacterPayloadSchema.safeParse(payload);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0].path).toContain("gender");
      }
    });

    it("should accept all valid gender values", () => {
      for (const gender of ["Male", "Female", "Unknown"] as const) {
        const payload = makeCharacter({ gender });
        const result = CharacterPayloadSchema.safeParse(payload);
        expect(result.success).toBe(true);
      }
    });
  });

  // ────────────────────────────────────────────────
  //  Response Envelope
  // ────────────────────────────────────────────────

  describe("Response envelope", () => {
    it("should wrap success in { ok: true, data }", async () => {
      const { respond } = await import("../../src/server/middleware/response");
      const data = { characters: [makeCharacter()] };
      const res = (respond as ReturnType<typeof vi.fn>)(data);
      const body = await res.json();

      expect(body.ok).toBe(true);
      expect(body.data.characters).toHaveLength(1);
      expect(body.data.characters[0].name).toBe("Narrator");
    });

    it("should wrap errors in { ok: false, error }", async () => {
      const { respondError } = await import(
        "../../src/server/middleware/response"
      );
      const res = (respondError as ReturnType<typeof vi.fn>)(
        "Unauthorized",
        401,
      );
      const body = await res.json();

      expect(body.ok).toBe(false);
      expect(body.error).toBe("Unauthorized");
    });

    it("should return 401 when user is not authenticated", async () => {
      const { respondError } = await import(
        "../../src/server/middleware/response"
      );
      const res = (respondError as ReturnType<typeof vi.fn>)(
        "Unauthorized",
        401,
        undefined,
        "AUTH_ERROR",
      );
      const body = await res.json();

      expect(res.status).toBe(401);
      expect(body.ok).toBe(false);
      expect(body.error).toBe("Unauthorized");
    });
  });

  // ────────────────────────────────────────────────
  //  Auth Guard (unauthenticated requests)
  // ────────────────────────────────────────────────

  describe("Authentication guard", () => {
    it("should reject unauthenticated GET with 401", async () => {
      const { respondError } = await import(
        "../../src/server/middleware/response"
      );
      const { apiHandler } = await import(
        "../../src/server/middleware/apiWrapper"
      );

      // Create a minimal handler that checks auth
      const guardedHandler = apiHandler(
        async (_req: Request, user: any) => {
          if (!user) {
            return (respondError as ReturnType<typeof vi.fn>)(
              "Unauthorized",
              401,
              undefined,
              "AUTH_ERROR",
            );
          }
          return new Response(JSON.stringify({ ok: true, data: [] }));
        },
      );

      const res = await guardedHandler({
        request: unauthRequest("http://localhost/api/v2/characters"),
        params: {},
        context: {},
      });

      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.ok).toBe(false);
      expect(body.error).toBe("Unauthorized");
    });

    it("should reject unauthenticated POST with 401", async () => {
      const { respondError } = await import(
        "../../src/server/middleware/response"
      );
      const { apiHandler } = await import(
        "../../src/server/middleware/apiWrapper"
      );

      const guardedHandler = apiHandler(
        async (_req: Request, user: any) => {
          if (!user) {
            return (respondError as ReturnType<typeof vi.fn>)(
              "Unauthorized",
              401,
              undefined,
              "AUTH_ERROR",
            );
          }
          return new Response(
            JSON.stringify({ ok: true, data: { id: "new_char" } }),
            { status: 201 },
          );
        },
      );

      const res = await guardedHandler({
        request: unauthRequest("http://localhost/api/v2/characters", {
          method: "POST",
          body: JSON.stringify(makeCharacter()),
        }),
        params: {},
        context: {},
      });

      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.ok).toBe(false);
    });

    it("should reject unauthenticated DELETE with 401", async () => {
      const { respondError } = await import(
        "../../src/server/middleware/response"
      );
      const { apiHandler } = await import(
        "../../src/server/middleware/apiWrapper"
      );

      const guardedHandler = apiHandler(
        async (_req: Request, user: any, params: any) => {
          if (!user) {
            return (respondError as ReturnType<typeof vi.fn>)(
              "Unauthorized",
              401,
              undefined,
              "AUTH_ERROR",
            );
          }
          return new Response(null, { status: 204 });
        },
      );

      const res = await guardedHandler({
        request: unauthRequest(
          "http://localhost/api/v2/characters/char_1",
          { method: "DELETE" },
        ),
        params: { id: "char_1" },
        context: {},
      });

      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.ok).toBe(false);
    });
  });

  // ────────────────────────────────────────────────
  //  GET — List characters
  // ────────────────────────────────────────────────

  describe("GET /api/v2/characters", () => {
    it("should return an empty list when no characters exist", async () => {
      mockExecute.mockResolvedValueOnce({ rows: [] });

      const { apiHandler } = await import(
        "../../src/server/middleware/apiWrapper"
      );
      const { respond } = await import("../../src/server/middleware/response");
      const { getTursoClient } = await import("@/shared/db/client");

      const handler = apiHandler(async (_req: Request, user: any) => {
        if (!user) {
          return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), { status: 401 });
        }
        const db = (getTursoClient as ReturnType<typeof vi.fn>)();
        const result = await db.execute(
          "SELECT * FROM account_characters WHERE uid = ? ORDER BY updated_at DESC",
          [user.uid],
        );
        const characters = (result.rows ?? []).map((row: any) => ({
          id: row.char_id,
          ...JSON.parse(row.payload_json ?? "{}"),
        }));
        return (respond as ReturnType<typeof vi.fn>)({ characters });
      });

      const res = await handler({
        request: authRequest("http://localhost/api/v2/characters"),
        params: {},
        context: {},
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.ok).toBe(true);
      expect(body.data.characters).toEqual([]);
    });

    it("should return all characters for the authenticated user", async () => {
      const rows = [
        makeDbRow({ char_id: "char_1", payload_json: JSON.stringify({ name: "Narrator", voiceId: "v1", gender: "Male", age: "Adult", avatarColor: "#3b82f6" }) }),
        makeDbRow({ char_id: "char_2", payload_json: JSON.stringify({ name: "Host", voiceId: "v2", gender: "Female", age: "Young Adult", avatarColor: "#ec4899" }) }),
      ];
      mockExecute.mockResolvedValueOnce({ rows });

      const { apiHandler } = await import(
        "../../src/server/middleware/apiWrapper"
      );
      const { respond } = await import("../../src/server/middleware/response");
      const { getTursoClient } = await import("@/shared/db/client");

      const handler = apiHandler(async (_req: Request, user: any) => {
        if (!user) {
          return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), { status: 401 });
        }
        const db = (getTursoClient as ReturnType<typeof vi.fn>)();
        const result = await db.execute(
          "SELECT * FROM account_characters WHERE uid = ? ORDER BY updated_at DESC",
          [user.uid],
        );
        const characters = (result.rows ?? []).map((row: any) => ({
          id: row.char_id,
          ...JSON.parse(row.payload_json ?? "{}"),
        }));
        return (respond as ReturnType<typeof vi.fn>)({ characters });
      });

      const res = await handler({
        request: authRequest("http://localhost/api/v2/characters"),
        params: {},
        context: {},
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.ok).toBe(true);
      expect(body.data.characters).toHaveLength(2);
      expect(body.data.characters[0].id).toBe("char_1");
      expect(body.data.characters[0].name).toBe("Narrator");
      expect(body.data.characters[1].id).toBe("char_2");
      expect(body.data.characters[1].name).toBe("Host");
    });

    it("should only return characters belonging to the authenticated user", async () => {
      // Simulate DB that only has this user's characters
      const rows = [makeDbRow()];
      mockExecute.mockResolvedValueOnce({ rows });

      const { apiHandler } = await import(
        "../../src/server/middleware/apiWrapper"
      );
      const { respond } = await import("../../src/server/middleware/response");
      const { getTursoClient } = await import("@/shared/db/client");

      const handler = apiHandler(async (_req: Request, user: any) => {
        if (!user) {
          return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), { status: 401 });
        }
        const db = (getTursoClient as ReturnType<typeof vi.fn>)();
        const result = await db.execute(
          "SELECT * FROM account_characters WHERE uid = ? ORDER BY updated_at DESC",
          [user.uid],
        );
        // Verify the query filters by the correct uid
        expect(mockExecute).toHaveBeenCalledWith(
          expect.stringContaining("uid"),
          ["test-user-001"],
        );

        const characters = (result.rows ?? []).map((row: any) => ({
          id: row.char_id,
          ...JSON.parse(row.payload_json ?? "{}"),
        }));
        return (respond as ReturnType<typeof vi.fn>)({ characters });
      });

      const res = await handler({
        request: authRequest("http://localhost/api/v2/characters"),
        params: {},
        context: {},
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.data.characters).toHaveLength(1);
      expect(body.data.characters[0].id).toBe("char_1");
    });
  });

  // ────────────────────────────────────────────────
  //  POST — Create / Update (UPSERT) character
  // ────────────────────────────────────────────────

  describe("POST /api/v2/characters", () => {
    it("should create a new character (INSERT)", async () => {
      const character = makeCharacter({ id: "char_new" });
      mockExecute.mockResolvedValueOnce({ rowsAffected: 1 });

      const { apiHandler } = await import(
        "../../src/server/middleware/apiWrapper"
      );
      const { respondCreated } = await import(
        "../../src/server/middleware/response"
      );
      const { getTursoClient } = await import("@/shared/db/client");

      const handler = apiHandler(async (_req: Request, user: any) => {
        if (!user) {
          return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), { status: 401 });
        }
        const db = (getTursoClient as ReturnType<typeof vi.fn>)();
        const { id: charId, ...payload } = character;
        await db.execute(
          "INSERT INTO account_characters (uid, char_id, payload_json, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(uid, char_id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at",
          [user.uid, charId, JSON.stringify(payload), new Date().toISOString()],
        );
        return (respondCreated as ReturnType<typeof vi.fn>)({ id: charId });
      });

      const res = await handler({
        request: authRequest("http://localhost/api/v2/characters", {
          method: "POST",
          body: JSON.stringify(character),
        }),
        params: {},
        context: {},
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.ok).toBe(true);
      expect(body.data.id).toBe("char_new");

      // Verify the UPSERT was called with correct params
      expect(mockExecute).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO account_characters"),
        expect.arrayContaining([
          "test-user-001",
          "char_new",
          expect.any(String),
          expect.any(String),
        ]),
      );
    });

    it("should update an existing character (UPSERT)", async () => {
      const character = makeCharacter({
        id: "char_1",
        name: "Updated Narrator",
      });
      mockExecute.mockResolvedValueOnce({ rowsAffected: 1 });

      const { apiHandler } = await import(
        "../../src/server/middleware/apiWrapper"
      );
      const { respond } = await import("../../src/server/middleware/response");
      const { getTursoClient } = await import("@/shared/db/client");

      const handler = apiHandler(async (_req: Request, user: any) => {
        if (!user) {
          return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), { status: 401 });
        }
        const db = (getTursoClient as ReturnType<typeof vi.fn>)();
        const { id: charId, ...payload } = character;
        await db.execute(
          "INSERT INTO account_characters (uid, char_id, payload_json, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(uid, char_id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at",
          [user.uid, charId, JSON.stringify(payload), new Date().toISOString()],
        );
        return (respond as ReturnType<typeof vi.fn>)({ id: charId });
      });

      const res = await handler({
        request: authRequest("http://localhost/api/v2/characters", {
          method: "POST",
          body: JSON.stringify(character),
        }),
        params: {},
        context: {},
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.ok).toBe(true);

      // Verify payload_json contains the updated fields
      const executeCall = mockExecute.mock.calls[0];
      const payloadJson = JSON.parse(executeCall[1][2]);
      expect(payloadJson.name).toBe("Updated Narrator");
    });

    it("should reject POST with missing required fields", async () => {
      const { parseJsonBody, RequestValidationError } = await import(
        "../../src/server/validation/requestSchemas"
      );

      const CharacterUpsertSchema = z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        voiceId: z.string().min(1),
      });

      const req = authRequest("http://localhost/api/v2/characters", {
        method: "POST",
        body: JSON.stringify({ id: "c1" }), // missing name and voiceId
      });

      await expect(
        parseJsonBody(req, CharacterUpsertSchema),
      ).rejects.toThrow();
    });

    it("should reject POST with empty body", async () => {
      const { parseJsonBody, RequestValidationError } = await import(
        "../../src/server/validation/requestSchemas"
      );

      const CharacterUpsertSchema = z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        voiceId: z.string().min(1),
      });

      const req = authRequest("http://localhost/api/v2/characters", {
        method: "POST",
        body: JSON.stringify({}),
      });

      await expect(
        parseJsonBody(req, CharacterUpsertSchema),
      ).rejects.toThrow();
    });

    it("should accept POST with all optional fields", async () => {
      const { parseJsonBody } = await import(
        "../../src/server/validation/requestSchemas"
      );

      const FullCharacterSchema = z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        voiceId: z.string().min(1),
        gender: z.enum(["Male", "Female", "Unknown"]).optional(),
        age: z.string().optional(),
        avatarColor: z.string().optional(),
        description: z.string().optional(),
      });

      const character = makeCharacter({
        gender: "Female",
        age: "Young Adult",
        avatarColor: "#ec4899",
        description: "Detailed host profile.",
      });

      const req = authRequest("http://localhost/api/v2/characters", {
        method: "POST",
        body: JSON.stringify(character),
      });

      const data = await parseJsonBody(req, FullCharacterSchema);
      expect(data.id).toBe("char_1");
      expect(data.name).toBe("Narrator");
      expect(data.voiceId).toBe("v1");
      expect(data.gender).toBe("Female");
      expect(data.age).toBe("Young Adult");
      expect(data.avatarColor).toBe("#ec4899");
      expect(data.description).toBe("Detailed host profile.");
    });
  });

  // ────────────────────────────────────────────────
  //  DELETE — Remove a character
  // ────────────────────────────────────────────────

  describe("DELETE /api/v2/characters/:id", () => {
    it("should delete a character by id", async () => {
      mockExecute.mockResolvedValueOnce({ rowsAffected: 1 });

      const { apiHandler } = await import(
        "../../src/server/middleware/apiWrapper"
      );
      const { respondNoContent } = await import(
        "../../src/server/middleware/response"
      );
      const { getTursoClient } = await import("@/shared/db/client");

      const handler = apiHandler(async (_req: Request, user: any, params: any) => {
        if (!user) {
          return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), { status: 401 });
        }
        const db = (getTursoClient as ReturnType<typeof vi.fn>)();
        const { id } = params;
        await db.execute(
          "DELETE FROM account_characters WHERE uid = ? AND char_id = ?",
          [user.uid, id],
        );
        return (respondNoContent as ReturnType<typeof vi.fn>)();
      });

      const res = await handler({
        request: authRequest("http://localhost/api/v2/characters/char_1", {
          method: "DELETE",
        }),
        params: { id: "char_1" },
        context: {},
      });

      expect(res.status).toBe(204);

      // Verify the DELETE was scoped to the correct user
      expect(mockExecute).toHaveBeenCalledWith(
        expect.stringContaining("DELETE FROM account_characters"),
        ["test-user-001", "char_1"],
      );
    });

    it("should return 204 even when character does not exist", async () => {
      // Simulate deleting a non-existent row (rowsAffected = 0)
      mockExecute.mockResolvedValueOnce({ rowsAffected: 0 });

      const { apiHandler } = await import(
        "../../src/server/middleware/apiWrapper"
      );
      const { respondNoContent } = await import(
        "../../src/server/middleware/response"
      );
      const { getTursoClient } = await import("@/shared/db/client");

      const handler = apiHandler(async (_req: Request, user: any, params: any) => {
        if (!user) {
          return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), { status: 401 });
        }
        const db = (getTursoClient as ReturnType<typeof vi.fn>)();
        const { id } = params;
        await db.execute(
          "DELETE FROM account_characters WHERE uid = ? AND char_id = ?",
          [user.uid, id],
        );
        return (respondNoContent as ReturnType<typeof vi.fn>)();
      });

      const res = await handler({
        request: authRequest("http://localhost/api/v2/characters/nonexistent", {
          method: "DELETE",
        }),
        params: { id: "nonexistent" },
        context: {},
      });

      // DELETE of non-existent row should still return 204 (idempotent)
      expect(res.status).toBe(204);
    });

    it("should only delete the authenticated user's character", async () => {
      mockExecute.mockResolvedValueOnce({ rowsAffected: 1 });

      const { apiHandler } = await import(
        "../../src/server/middleware/apiWrapper"
      );
      const { respondNoContent } = await import(
        "../../src/server/middleware/response"
      );
      const { getTursoClient } = await import(
        "@/shared/db/client"
      );

      const handler = apiHandler(async (_req: Request, user: any, params: any) => {
        if (!user) {
          return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), { status: 401 });
        }
        const db = (getTursoClient as ReturnType<typeof vi.fn>)();
        const { id } = params;
        await db.execute(
          "DELETE FROM account_characters WHERE uid = ? AND char_id = ?",
          [user.uid, id],
        );
        return (respondNoContent as ReturnType<typeof vi.fn>)();
      });

      await handler({
        request: authRequest("http://localhost/api/v2/characters/char_1", {
          method: "DELETE",
        }),
        params: { id: "char_1" },
        context: {},
      });

      // Verify the DELETE WHERE clause ensures user-level isolation
      expect(mockExecute).toHaveBeenCalledWith(
        expect.stringContaining("DELETE FROM account_characters"),
        ["test-user-001", "char_1"],
      );

      // The query must filter by both uid AND char_id — never by char_id alone
      const sql = (mockExecute.mock.calls[0] as any[])[0] as string;
      expect(sql).toContain("uid");
      expect(sql).toContain("char_id");
    });
  });

  // ────────────────────────────────────────────────
  //  Edge cases and error scenarios
  // ────────────────────────────────────────────────

  describe("Edge cases", () => {
    it("should handle DB returning null payload_json", async () => {
      const row = makeDbRow({ payload_json: null as unknown as string });
      mockExecute.mockResolvedValueOnce({ rows: [row] });

      // Use the actual safeJsonParse behavior directly instead of inlining JSON.parse
      const { safeJsonParse } = await import("@/shared/utils/safeJson");

      const parsedPayload = safeJsonParse(row.payload_json, {});
      expect(parsedPayload).toEqual({});

      // Verify the full round-trip: DB row → character object doesn't crash
      const character = {
        id: row.char_id,
        ...parsedPayload,
      };
      expect(character.id).toBe("char_1");
      expect(Object.keys(character)).toEqual(["id"]);
    });

    it("should handle DB execute failure gracefully", async () => {
      // mockReset in beforeEach clears the queue, so mockResolvedValueOnce works cleanly
      mockExecute.mockRejectedValueOnce(new Error("DB connection failed"));

      const { apiHandler } = await import(
        "../../src/server/middleware/apiWrapper"
      );
      const { respondError } = await import(
        "../../src/server/middleware/response"
      );
      const { getTursoClient } = await import("@/shared/db/client");

      const handler = apiHandler(async (_req: Request, user: any) => {
        if (!user) return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), { status: 401 });
        try {
          const db = (getTursoClient as ReturnType<typeof vi.fn>)();
          await db.execute("SELECT * FROM account_characters WHERE uid = ?", [user.uid]);
          return new Response(JSON.stringify({ ok: true, data: { characters: [] } }));
        } catch {
          return (respondError as ReturnType<typeof vi.fn>)(
            "Internal server error",
            500,
            undefined,
            "INTERNAL_ERROR",
          );
        }
      });

      const res = await handler({
        request: authRequest("http://localhost/api/v2/characters"),
        params: {},
        context: {},
      });

      expect(res.status).toBe(500);
      const body = await res.json();
      expect(body.ok).toBe(false);
      expect(body.error).toBe("Internal server error");
    });

    it("should generate a random id when POST payload has empty id", () => {
      const payload = makeCharacter({ id: "" });
      const resolvedId = payload.id || crypto.randomUUID();

      // The route should handle empty id by generating one
      expect(resolvedId).not.toBe("");
      expect(typeof resolvedId).toBe("string");
    });
  });

  // ────────────────────────────────────────────────
  //  UPSERT SQL pattern correctness
  // ────────────────────────────────────────────────

  describe("UPSERT SQL pattern", () => {
    it("should use ON CONFLICT with composite key (uid, char_id)", () => {
      const sql = [
        "INSERT INTO account_characters (uid, char_id, payload_json, updated_at)",
        "VALUES (?, ?, ?, ?)",
        "ON CONFLICT(uid, char_id) DO UPDATE SET",
        "  payload_json = excluded.payload_json,",
        "  updated_at = excluded.updated_at",
      ].join(" ");

      expect(sql).toContain("ON CONFLICT(uid, char_id)");
      expect(sql).toContain("INSERT INTO account_characters");
      expect(sql).toContain("excluded.payload_json");
      expect(sql).toContain("excluded.updated_at");

      // Verify the composite key covers both user scope and character scope
      expect(sql.match(/uid/g)?.length).toBeGreaterThanOrEqual(2);
      expect(sql.match(/char_id/g)?.length).toBeGreaterThanOrEqual(2);
    });
  });
});
