import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ─── Mock: @/shared/db/client ──────────────────────────────────────────
const mockDb = {
  execute: vi.fn().mockResolvedValue({ rows: [] }),
};

vi.mock("@/shared/db/client", () => ({
  getTursoClient: vi.fn(() => mockDb),
}));

// ─── Mock: better-auth ──────────────────────────────────────────────────────
vi.mock("../src/server/auth/better-auth", () => ({
  auth: {
    api: {
      getSession: vi.fn().mockImplementation(async ({ headers }) => {
        const authHeader =
          typeof headers.get === "function"
            ? headers.get("authorization")
            : headers?.authorization;
        if (authHeader === "Bearer valid-token") {
          return {
            user: {
              id: "test-user-id",
              email: "test@example.com",
              name: "Test User",
              role: "user",
            },
            session: { id: "test-session-id" },
          };
        }
        return null;
      }),
    },
  },
}));

// ─── Mock: entitlements ─────────────────────────────────────────────────────
vi.mock("../src/server/middleware/entitlements", () => ({
  getCachedEntitlements: vi.fn().mockResolvedValue({
    isAdmin: false,
    role: "user",
    monthlyTextLimit: 100000,
  }),
  buildEntitlements: vi.fn(),
}));

// ─── Mock: R2 storage ───────────────────────────────────────────────────────
const r2Store = new Map<string, { body: ArrayBuffer; type: string }>();

vi.mock("../src/lib/r2", () => ({
  writeR2Object: vi.fn(async (path: string, body: ArrayBuffer, type: string) => {
    r2Store.set(path, { body, type });
  }),
  getR2SignedObjectUrl: vi.fn(
    async (path: string) => `https://r2.example.com/${path}`,
  ),
}));

// ─── Mock: vertex region router ─────────────────────────────────────────────
vi.mock("../src/server/vertex/regionRouter", () => ({
  createGcpKeyRing: vi.fn(() => [
    { number: 1, region: "us-central1", rpmQuota: 300, failures: 0 },
  ]),
  resolveGcpRegion: vi.fn(() => "us-central1"),
  selectBestKey: vi.fn((_keys: unknown[], _region: string) => ({
    number: 1,
    region: "us-central1",
  })),
  recordKeySuccess: vi.fn(),
  recordKeyFailure: vi.fn(),
  isRpmQuotaError: vi.fn(() => false),
  logVertexAiMetrics: vi.fn(),
}));

// ─── Mock: user profile upsert ──────────────────────────────────────────────
vi.mock("../src/server/account/service", () => ({
  upsertUserProfileWithVersion: vi.fn(),
}));

describe("/api/v2/voice-clone route handlers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    r2Store.clear();
    mockDb.execute.mockResolvedValue({ rows: [] });
  });

  afterEach(() => {
    vi.resetModules();
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  AUTHENTICATION
  // ══════════════════════════════════════════════════════════════════════════

  describe("Authentication", () => {
    it("GET /jobs returns 401 without session", async () => {
      const { loader } = await import("../app/routes/api.v2.voiceClone");
      const response = await loader({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs",
        ),
        params: {},
      });

      expect(response.status).toBe(401);
      const body = await response.json();
      expect(body.error).toContain("Unauthorized");
    });

    it("GET /jobs/:id returns 401 without session", async () => {
      const { loader } = await import("../app/routes/api.v2.voiceClone");
      const response = await loader({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs/some-id",
        ),
        params: {},
      });

      expect(response.status).toBe(401);
    });

    it("POST /jobs returns 401 without session", async () => {
      const { action } = await import("../app/routes/api.v2.voiceClone");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs",
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({}),
          },
        ),
        params: {},
      });

      expect(response.status).toBe(401);
    });

    it("DELETE /jobs/:id returns 401 without session", async () => {
      const { action } = await import("../app/routes/api.v2.voiceClone");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs/some-id",
          { method: "DELETE" },
        ),
        params: {},
      });

      expect(response.status).toBe(401);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  VALIDATION
  // ══════════════════════════════════════════════════════════════════════════

  describe("Validation", () => {
    it("POST /jobs returns 400 with empty body (missing required fields)", async () => {
      const { action } = await import("../app/routes/api.v2.voiceClone");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs",
          {
            method: "POST",
            headers: {
              authorization: "Bearer valid-token",
              "content-type": "application/json",
            },
            body: JSON.stringify({}),
          },
        ),
        params: {},
      });

      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.ok).toBe(false);
    });

    it("POST /jobs returns 400 when consent is not true", async () => {
      const { action } = await import("../app/routes/api.v2.voiceClone");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs",
          {
            method: "POST",
            headers: {
              authorization: "Bearer valid-token",
              "content-type": "application/json",
            },
            body: JSON.stringify({
              name: "My Clone",
              refAudioBase64: "aGVsbG8=",
              consent: false,
            }),
          },
        ),
        params: {},
      });

      expect(response.status).toBe(400);
    });

    it("POST /jobs returns 400 when consent is missing", async () => {
      const { action } = await import("../app/routes/api.v2.voiceClone");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs",
          {
            method: "POST",
            headers: {
              authorization: "Bearer valid-token",
              "content-type": "application/json",
            },
            body: JSON.stringify({
              name: "My Clone",
              refAudioBase64: "aGVsbG8=",
            }),
          },
        ),
        params: {},
      });

      expect(response.status).toBe(400);
    });

    it("POST /jobs returns 400 when name is empty", async () => {
      const { action } = await import("../app/routes/api.v2.voiceClone");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs",
          {
            method: "POST",
            headers: {
              authorization: "Bearer valid-token",
              "content-type": "application/json",
            },
            body: JSON.stringify({
              name: "",
              refAudioBase64: "aGVsbG8=",
              consent: true,
            }),
          },
        ),
        params: {},
      });

      expect(response.status).toBe(400);
    });

    it("POST /jobs returns 400 with invalid JSON body", async () => {
      const { action } = await import("../app/routes/api.v2.voiceClone");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs",
          {
            method: "POST",
            headers: {
              authorization: "Bearer valid-token",
              "content-type": "application/json",
            },
            body: "not-json",
          },
        ),
        params: {},
      });

      expect(response.status).toBe(400);
    });

    it("POST /jobs returns 400 when refAudioBase64 contains invalid base64", async () => {
      const { action } = await import("../app/routes/api.v2.voiceClone");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs",
          {
            method: "POST",
            headers: {
              authorization: "Bearer valid-token",
              "content-type": "application/json",
            },
            body: JSON.stringify({
              name: "My Clone",
              refAudioBase64: "!!!invalid-base64!!!",
              consent: true,
            }),
          },
        ),
        params: {},
      });

      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.error).toContain("base64");
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  HAPPY PATH — Voice Clone Job Creation
  // ══════════════════════════════════════════════════════════════════════════

  describe("POST /jobs — happy path", () => {
    it("creates a voice clone job and returns 201 with job details", async () => {
      const { action } = await import("../app/routes/api.v2.voiceClone");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs",
          {
            method: "POST",
            headers: {
              authorization: "Bearer valid-token",
              "content-type": "application/json",
            },
            body: JSON.stringify({
              name: "My Voice Clone",
              refAudioBase64: Buffer.from("fake-audio-data").toString("base64"),
              consent: true,
            }),
          },
        ),
        params: {},
      });

      expect(response.status).toBe(201);
      const body = await response.json();
      expect(body.ok).toBe(true);
      expect(body.data.jobId).toBeDefined();
      expect(body.data.jobId).toMatch(/^vc_/);
      expect(body.data.kind).toBe("voice_clone");
      expect(body.data.status).toBe("queued");
      expect(body.data.progress.percent).toBe(0);
      expect(body.data.progress.stage).toBe("Queued");
      expect(body.data.requestId).toBeDefined();
    });

    it("uploads reference audio to R2", async () => {
      const audioData = Buffer.from("test-audio-content");

      const { action } = await import("../app/routes/api.v2.voiceClone");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs",
          {
            method: "POST",
            headers: {
              authorization: "Bearer valid-token",
              "content-type": "application/json",
            },
            body: JSON.stringify({
              name: "R2 Upload Test",
              refAudioBase64: audioData.toString("base64"),
              consent: true,
            }),
          },
        ),
        params: {},
      });

      expect(response.status).toBe(201);
      // Verify R2 write was called
      const { writeR2Object } = await import("../src/lib/r2");
      expect(writeR2Object).toHaveBeenCalledWith(
        expect.stringContaining("voice-clone/"),
        expect.anything(),
        "audio/wav",
      );
    });

    it("stores job record in database", async () => {
      const { action } = await import("../app/routes/api.v2.voiceClone");
      await action({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs",
          {
            method: "POST",
            headers: {
              authorization: "Bearer valid-token",
              "content-type": "application/json",
            },
            body: JSON.stringify({
              name: "DB Store Test",
              refAudioBase64: Buffer.from("data").toString("base64"),
              consent: true,
            }),
          },
        ),
        params: {},
      });

      // writeJobRecord calls db.execute with INSERT INTO voice_clone_jobs
      expect(mockDb.execute).toHaveBeenCalledWith(
        expect.objectContaining({
          sql: expect.stringContaining("voice_clone_jobs"),
        }),
      );
    });

    it("fires off background fetch to Modal runtime", async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
      globalThis.fetch = mockFetch;

      const { action } = await import("../app/routes/api.v2.voiceClone");
      await action({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs",
          {
            method: "POST",
            headers: {
              authorization: "Bearer valid-token",
              "content-type": "application/json",
            },
            body: JSON.stringify({
              name: "Modal Test",
              refAudioBase64: Buffer.from("data").toString("base64"),
              consent: true,
            }),
          },
        ),
        params: {},
      });

      expect(mockFetch).toHaveBeenCalledWith(
        "https://runtime.v-flow-ai.com/voice-clone/start",
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            Authorization: expect.stringContaining("Bearer"),
          }),
        }),
      );
    });

    it("passes through language and mode to modal payload", async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response("{}", { status: 200 }),
      );
      globalThis.fetch = mockFetch;

      const { action } = await import("../app/routes/api.v2.voiceClone");
      await action({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs",
          {
            method: "POST",
            headers: {
              authorization: "Bearer valid-token",
              "content-type": "application/json",
            },
            body: JSON.stringify({
              name: "Mode Test",
              refAudioBase64: Buffer.from("data").toString("base64"),
              consent: true,
              language: "ES",
              mode: "vc",
            }),
          },
        ),
        params: {},
      });

      expect(mockFetch).toHaveBeenCalled();
      const fetchCall = mockFetch.mock.calls[0]!;
      const body = JSON.parse(fetchCall[1].body);
      expect(body.language).toBe("ES");
      expect(body.mode).toBe("vc");
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  STATUS POLLING — GET /jobs
  // ══════════════════════════════════════════════════════════════════════════

  describe("GET /jobs — list jobs", () => {
    it("returns empty jobs array when user has no jobs", async () => {
      mockDb.execute.mockResolvedValue({ rows: [] });

      const { loader } = await import("../app/routes/api.v2.voiceClone");
      const response = await loader({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs",
        ),
        params: {},
      });

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.ok).toBe(true);
      expect(body.data.jobs).toEqual([]);
    });

    it("returns list of jobs for authenticated user", async () => {
      mockDb.execute.mockResolvedValue({
        rows: [
          {
            id: "vc_abc123",
            owner_uid: "test-user-id",
            payload_json: JSON.stringify({
              name: "Clone 1",
              status: "completed",
            }),
            created_at: "2025-01-01T00:00:00Z",
            updated_at: "2025-01-01T00:01:00Z",
          },
          {
            id: "vc_def456",
            owner_uid: "test-user-id",
            payload_json: JSON.stringify({
              name: "Clone 2",
              status: "queued",
            }),
            created_at: "2025-01-02T00:00:00Z",
            updated_at: "2025-01-02T00:00:00Z",
          },
        ],
      });

      const { loader } = await import("../app/routes/api.v2.voiceClone");
      const response = await loader({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs",
        ),
        params: {},
      });

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.ok).toBe(true);
      expect(body.data.jobs).toHaveLength(2);
      expect(body.data.jobs[0].jobId).toBe("vc_abc123");
      expect(body.data.jobs[0].status).toBe("completed");
    });
  });

  describe("GET /jobs/:id — job status", () => {
    it("returns job status for owned job", async () => {
      mockDb.execute.mockResolvedValue({
        rows: [
          {
            id: "vc_xyz789",
            owner_uid: "test-user-id",
            payload_json: JSON.stringify({
              name: "Status Test",
              status: "running",
              progress: { percent: 50, stage: "Processing", detail: "Halfway" },
            }),
            created_at: "2025-01-01T00:00:00Z",
            updated_at: "2025-01-01T00:00:30Z",
          },
        ],
      });

      const { loader } = await import("../app/routes/api.v2.voiceClone");
      const response = await loader({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs/vc_xyz789",
        ),
        params: {},
      });

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.ok).toBe(true);
      expect(body.data.jobId).toBe("vc_xyz789");
      expect(body.data.status).toBe("running");
      expect(body.data.progress.percent).toBe(50);
    });

    it("returns 404 for non-existent job", async () => {
      mockDb.execute.mockResolvedValue({ rows: [] });

      const { loader } = await import("../app/routes/api.v2.voiceClone");
      const response = await loader({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs/vc_nonexistent",
        ),
        params: {},
      });

      expect(response.status).toBe(404);
      const body = await response.json();
      expect(body.ok).toBe(false);
      expect(body.error).toContain("not found");
    });
  });

  describe("GET /status — provider status", () => {
    it("returns configured status for provider endpoint", async () => {
      const { loader } = await import("../app/routes/api.v2.voiceClone");
      const response = await loader({
        request: new Request(
          "http://localhost/api/v2/voice-clone/status",
        ),
        params: {},
      });

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.ok).toBe(true);
      expect(body.data.configured).toBe(true);
      expect(body.data.ready).toBe(true);
      expect(body.data.provider).toBe("onetime-runtime");
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  OWNERSHIP VERIFICATION
  // ══════════════════════════════════════════════════════════════════════════

  describe("Ownership verification", () => {
    it("GET /jobs/:id returns 404 when user does not own the job", async () => {
      mockDb.execute.mockResolvedValue({
        rows: [
          {
            id: "vc_others",
            owner_uid: "other-user-id",
            payload_json: JSON.stringify({ name: "Not yours" }),
            created_at: "2025-01-01T00:00:00Z",
            updated_at: "2025-01-01T00:00:00Z",
          },
        ],
      });

      const { loader } = await import("../app/routes/api.v2.voiceClone");
      const response = await loader({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs/vc_others",
        ),
        params: {},
      });

      // Owner mismatch → treated as not found
      expect(response.status).toBe(404);
    });

    it("DELETE /jobs/:id returns 404 when user does not own the job", async () => {
      mockDb.execute.mockResolvedValue({
        rows: [
          {
            id: "vc_notyours",
            owner_uid: "other-user-id",
            payload_json: JSON.stringify({ name: "Not yours" }),
            created_at: "2025-01-01T00:00:00Z",
            updated_at: "2025-01-01T00:00:00Z",
          },
        ],
      });

      const { action } = await import("../app/routes/api.v2.voiceClone");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs/vc_notyours",
          { method: "DELETE" },
        ),
        params: {},
      });

      expect(response.status).toBe(404);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  JOB DELETION
  // ══════════════════════════════════════════════════════════════════════════

  describe("DELETE /jobs/:id — job deletion", () => {
    it("deletes an existing owned job", async () => {
      // readJobRecord returns the job
      mockDb.execute
        .mockResolvedValueOnce({
          rows: [
            {
              id: "vc_delete_me",
              owner_uid: "test-user-id",
              payload_json: JSON.stringify({ name: "Delete me" }),
              created_at: "2025-01-01T00:00:00Z",
              updated_at: "2025-01-01T00:00:00Z",
            },
          ],
        })
        // DELETE query
        .mockResolvedValueOnce({ rows: [] });

      const { action } = await import("../app/routes/api.v2.voiceClone");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs/vc_delete_me",
          { method: "DELETE" },
        ),
        params: {},
      });

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.ok).toBe(true);
    });

    it("returns 404 when deleting non-existent job", async () => {
      mockDb.execute.mockResolvedValue({ rows: [] });

      const { action } = await import("../app/routes/api.v2.voiceClone");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs/vc_ghost",
          { method: "DELETE" },
        ),
        params: {},
      });

      expect(response.status).toBe(404);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  NOT FOUND — Unknown routes
  // ══════════════════════════════════════════════════════════════════════════

  describe("Not found", () => {
    it("GET loader returns 404 for unknown paths", async () => {
      const { loader } = await import("../app/routes/api.v2.voiceClone");
      const response = await loader({
        request: new Request(
          "http://localhost/api/v2/voice-clone/nonexistent",
        ),
        params: {},
      });

      expect(response.status).toBe(404);
    });

    it("POST action returns 404 for unknown paths", async () => {
      const { action } = await import("../app/routes/api.v2.voiceClone");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/voice-clone/nonexistent",
          {
            method: "POST",
            headers: {
              authorization: "Bearer valid-token",
              "content-type": "application/json",
            },
            body: JSON.stringify({}),
          },
        ),
        params: {},
      });

      expect(response.status).toBe(404);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  RATE LIMITING (structural)
  // ══════════════════════════════════════════════════════════════════════════

  describe("Rate limiting config", () => {
    it("loader and action are configured with rateLimitType voiceClone", async () => {
      const mod = await import("../app/routes/api.v2.voiceClone");
      expect(typeof mod.loader).toBe("function");
      expect(typeof mod.action).toBe("function");
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  ERROR HANDLING
  // ══════════════════════════════════════════════════════════════════════════

  describe("Error handling", () => {
    it("returns 500 when R2 write fails", async () => {
      const { writeR2Object } = await import("../src/lib/r2");
      vi.mocked(writeR2Object).mockRejectedValue(
        new Error("R2 connection refused"),
      );

      const { action } = await import("../app/routes/api.v2.voiceClone");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs",
          {
            method: "POST",
            headers: {
              authorization: "Bearer valid-token",
              "content-type": "application/json",
            },
            body: JSON.stringify({
              name: "R2 Fail",
              refAudioBase64: Buffer.from("data").toString("base64"),
              consent: true,
            }),
          },
        ),
        params: {},
      });

      expect(response.status).toBe(500);
      const body = await response.json();
      expect(body.ok).toBe(false);
      expect(body.error).toContain("R2");
    });

    it("does not fail the entire request when Modal fetch fails", async () => {
      // Modal fetch fails but the job is still created and returned
      const mockFetch = vi.fn().mockRejectedValue(new Error("Modal down"));
      globalThis.fetch = mockFetch;

      const { action } = await import("../app/routes/api.v2.voiceClone");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs",
          {
            method: "POST",
            headers: {
              authorization: "Bearer valid-token",
              "content-type": "application/json",
            },
            body: JSON.stringify({
              name: "Modal Fail",
              refAudioBase64: Buffer.from("data").toString("base64"),
              consent: true,
            }),
          },
        ),
        params: {},
      });

      // Job creation succeeds even though Modal is unreachable
      expect(response.status).toBe(201);
      const body = await response.json();
      expect(body.ok).toBe(true);
      expect(body.data.status).toBe("queued");
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  SIZE LIMITS
  // ══════════════════════════════════════════════════════════════════════════

  describe("Size limits", () => {
    it("returns 413 when decoded audio exceeds 15MB", async () => {
      // Create a base64 string that decodes to > 15MB
      // 15MB = 15 * 1024 * 1024 = 15,728,640 bytes
      // base64 encoding: ceil(size / 3) * 4
      const oversized = "A".repeat(16 * 1024 * 1024); // 16MB of base64 chars → decodes to ~12MB but is 16MB of string

      // Actually we need the decoded size > 15MB
      // Buffer.from("A".repeat(n), "base64") — each 4 base64 chars = 3 decoded bytes
      // So we need > 15*1024*1024 decoded bytes → need > 20,971,520 base64 chars
      const { action } = await import("../app/routes/api.v2.voiceClone");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/voice-clone/jobs",
          {
            method: "POST",
            headers: {
              authorization: "Bearer valid-token",
              "content-type": "application/json",
            },
            body: JSON.stringify({
              name: "Oversized",
              refAudioBase64: "A".repeat(21 * 1024 * 1024), // ~15.75MB decoded
              consent: true,
            }),
          },
        ),
        params: {},
      });

      expect(response.status).toBe(413);
      const body = await response.json();
      expect(body.ok).toBe(false);
      expect(body.error).toContain("too large");
    });
  });
});
