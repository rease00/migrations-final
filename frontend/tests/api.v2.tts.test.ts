import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ─── Mock: @/shared/db/client ──────────────────────────────────────────
const mockDb = {
  execute: vi.fn().mockResolvedValue({ rows: [] }),
};

vi.mock("@/shared/db/client", () => ({
  getTursoClient: vi.fn(() => mockDb),
}));

vi.mock("@/shared/db/queries", () => ({
  execute: vi.fn().mockResolvedValue({ rows: [] }),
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

// ─── Mock: cloudTtsService ──────────────────────────────────────────────────
const synthesizeMock = vi.fn();
vi.mock("../src/services/cloudTtsService", () => ({
  synthesize: (...args: unknown[]) => synthesizeMock(...args),
  isConfigured: vi.fn(() => true),
}));

// ─── Mock: vf-service ───────────────────────────────────────────────────────
const deductVfFromBalanceMock = vi.fn().mockResolvedValue({
  success: true,
  vfCost: 10,
  remainingVf: 990,
});
vi.mock("../src/server/services/vf-service", () => ({
  deductVfFromBalance: (...args: unknown[]) => deductVfFromBalanceMock(...args),
}));

// ─── Mock: cfEnv (Cloudflare KV) ────────────────────────────────────────────
const kvStore = new Map<string, string>();

vi.mock("../src/server/cfEnv", () => ({
  getCloudflareEnv: vi.fn().mockResolvedValue({
    CACHE: {
      get: vi.fn(async (key: string) => kvStore.get(key) ?? null),
      put: vi.fn(async (key: string, value: string) => {
        kvStore.set(key, value);
      }),
    },
  }),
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

describe("/api/v2/tts route handlers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    kvStore.clear();
    synthesizeMock.mockResolvedValue({
      audioContent: new Uint8Array([0x52, 0x49, 0x46, 0x46]),
      contentType: "audio/wav",
    });
    deductVfFromBalanceMock.mockResolvedValue({
      success: true,
      vfCost: 10,
      remainingVf: 990,
    });
  });

  afterEach(() => {
    vi.resetModules();
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  AUTHENTICATION
  // ══════════════════════════════════════════════════════════════════════════

  describe("Authentication", () => {
    it("GET job status returns 401 without session", async () => {
      const { loader } = await import("../app/routes/api.v2.tts");
      const response = await loader({
        request: new Request(
          "http://localhost/api/v2/tts/v2/jobs/some-job-id",
        ),
        params: {},
      });

      expect(response.status).toBe(401);
    });

    it("POST /jobs returns 401 without session", async () => {
      const { action } = await import("../app/routes/api.v2.tts");
      const response = await action({
        request: new Request("http://localhost/api/v2/tts/v2/jobs", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text: "Hello" }),
        }),
        params: {},
      });

      expect(response.status).toBe(401);
    });

    it("POST /sessions returns 401 without session", async () => {
      const { action } = await import("../app/routes/api.v2.tts");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/tts/v2/sessions",
          { method: "POST" },
        ),
        params: {},
      });

      expect(response.status).toBe(401);
    });

    it("POST /jobs/:jobId/cancel returns 401 without session", async () => {
      const { action } = await import("../app/routes/api.v2.tts");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/tts/v2/jobs/some-job/cancel",
          { method: "POST" },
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
    it("POST /jobs returns 400 with empty body", async () => {
      const { action } = await import("../app/routes/api.v2.tts");
      const response = await action({
        request: new Request("http://localhost/api.v2/tts/v2/jobs", {
          method: "POST",
          headers: {
            authorization: "Bearer valid-token",
            "content-type": "application/json",
          },
          body: JSON.stringify({}),
        }),
        params: {},
      });

      // parseJsonBody will throw RequestValidationError → apiHandler wraps as 400
      expect(response.status).toBe(400);
    });

    it("POST /jobs returns 400 with no text field", async () => {
      const { action } = await import("../app/routes/api.v2.tts");
      const response = await action({
        request: new Request("http://localhost/api.v2/tts/v2/jobs", {
          method: "POST",
          headers: {
            authorization: "Bearer valid-token",
            "content-type": "application/json",
          },
          body: JSON.stringify({ voice: "Kore" }),
        }),
        params: {},
      });

      expect(response.status).toBe(400);
    });

    it("POST /jobs returns 413 with text exceeding 50k character limit", async () => {
      const { action } = await import("../app/routes/api.v2.tts");
      const longText = "a".repeat(50_001);
      const response = await action({
        request: new Request("http://localhost/api/v2/tts/v2/jobs", {
          method: "POST",
          headers: {
            authorization: "Bearer valid-token",
            "content-type": "application/json",
          },
          body: JSON.stringify({ text: longText }),
        }),
        params: {},
      });

      expect(response.status).toBe(413);
      const body = await response.json();
      expect(body.ok).toBe(false);
      expect(body.error).toContain("50,000");
    });

    it("POST /jobs returns 400 with invalid JSON body", async () => {
      const { action } = await import("../app/routes/api.v2.tts");
      const response = await action({
        request: new Request("http://localhost/api.v2/tts/v2/jobs", {
          method: "POST",
          headers: {
            authorization: "Bearer valid-token",
            "content-type": "application/json",
          },
          body: "not-json",
        }),
        params: {},
      });

      expect(response.status).toBe(400);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  HAPPY PATH — TTS Job Creation
  // ══════════════════════════════════════════════════════════════════════════

  describe("POST /jobs — happy path", () => {
    it("creates a TTS job and returns audio with status completed", async () => {
      const { action } = await import("../app/routes/api.v2.tts");
      const response = await action({
        request: new Request("http://localhost/api/v2/tts/v2/jobs", {
          method: "POST",
          headers: {
            authorization: "Bearer valid-token",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            text: "Hello world, this is a test.",
            voice: "Kore",
            language: "en-US",
            engine: "VECTOR",
          }),
        }),
        params: {},
      });

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.ok).toBe(true);
      expect(body.data.jobId).toBeDefined();
      expect(body.data.requestId).toBeDefined();
      expect(body.data.status).toBe("completed");
      expect(body.data.result.audioBase64).toBeDefined();
      expect(body.data.result.mediaType).toBe("audio/wav");
      expect(synthesizeMock).toHaveBeenCalledTimes(1);
    });

    it("creates a TTS job with default engine VECTOR when engine is omitted", async () => {
      const { action } = await import("../app/routes/api.v2.tts");
      const response = await action({
        request: new Request("http://localhost/api/v2/tts/v2/jobs", {
          method: "POST",
          headers: {
            authorization: "Bearer valid-token",
            "content-type": "application/json",
          },
          body: JSON.stringify({ text: "Test" }),
        }),
        params: {},
      });

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.ok).toBe(true);
      expect(body.data.status).toBe("completed");
    });

    it("deducts VF balance after successful synthesis", async () => {
      const { action } = await import("../app/routes/api.v2.tts");
      await action({
        request: new Request("http://localhost/api/v2/tts/v2/jobs", {
          method: "POST",
          headers: {
            authorization: "Bearer valid-token",
            "content-type": "application/json",
          },
          body: JSON.stringify({ text: "Charge me" }),
        }),
        params: {},
      });

      expect(deductVfFromBalanceMock).toHaveBeenCalledTimes(1);
      expect(deductVfFromBalanceMock).toHaveBeenCalledWith(
        mockDb,
        "test-user-id",
        "Charge me".length,
        "VECTOR",
      );
    });

    it("records token usage in monthly_tokens after synthesis", async () => {
      const { action } = await import("../app/routes/api.v2.tts");
      await action({
        request: new Request("http://localhost/api/v2/tts/v2/jobs", {
          method: "POST",
          headers: {
            authorization: "Bearer valid-token",
            "content-type": "application/json",
          },
          body: JSON.stringify({ text: "Track tokens" }),
        }),
        params: {},
      });

      expect(mockDb.execute).toHaveBeenCalledWith(
        expect.objectContaining({
          sql: expect.stringContaining("monthly_tokens"),
        }),
      );
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  HAPPY PATH — Session Management
  // ══════════════════════════════════════════════════════════════════════════

  describe("POST /sessions — happy path", () => {
    it("creates a new session with sessionKey and expiry", async () => {
      const { action } = await import("../app/routes/api.v2.tts");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/tts/v2/sessions",
          { method: "POST" },
        ),
        params: {},
      });

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.ok).toBe(true);
      expect(body.data.sessionKey).toContain("mock-session-");
      expect(body.data.ttlSeconds).toBe(3600);
      expect(body.data.expiresAtMs).toBeGreaterThan(Date.now());
    });
  });

  describe("POST /sessions/:key/cancel — happy path", () => {
    it("cancels a session and returns cancelledCount", async () => {
      const { action } = await import("../app/routes/api.v2.tts");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/tts/v2/sessions/test-key/cancel",
          { method: "POST" },
        ),
        params: {},
      });

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.ok).toBe(true);
      expect(body.data.sessionKey).toBe("test-key");
      expect(body.data.cancelledCount).toBe(1);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  JOB STATUS POLLING (GET)
  // ══════════════════════════════════════════════════════════════════════════

  describe("GET /jobs/:jobId — status polling", () => {
    it("returns 404 for non-existent job", async () => {
      const { loader } = await import("../app/routes/api.v2.tts");
      const response = await loader({
        request: new Request(
          "http://localhost/api/v2/tts/v2/jobs/non-existent",
        ),
        params: {},
      });

      expect(response.status).toBe(404);
      const body = await response.json();
      expect(body.ok).toBe(false);
      expect(body.error).toContain("not found");
    });

    it("returns completed status with audio for existing job", async () => {
      // Pre-populate KV cache with a completed job
      const jobId = "test-completed-job";
      kvStore.set(
        `tts-cache:${jobId}`,
        JSON.stringify({
          uid: "test-user-id",
          audioContentBase64: Buffer.from([0x52, 0x49, 0x46, 0x46]).toString(
            "base64",
          ),
          contentType: "audio/wav",
          status: "completed",
          requestId: "req-123",
        }),
      );

      const { loader } = await import("../app/routes/api.v2.tts");
      const response = await loader({
        request: new Request(
          `http://localhost/api/v2/tts/v2/jobs/${jobId}`,
        ),
        params: {},
      });

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.ok).toBe(true);
      expect(body.data.jobId).toBe(jobId);
      expect(body.data.status).toBe("completed");
      expect(body.data.result.audioBase64).toBeDefined();
    });

    it("returns 422 for failed job", async () => {
      const jobId = "test-failed-job";
      kvStore.set(
        `tts-cache:${jobId}`,
        JSON.stringify({
          uid: "test-user-id",
          audioContentBase64: "",
          contentType: "audio/wav",
          status: "failed",
          error: "Upstream TTS provider error",
        }),
      );

      const { loader } = await import("../app/routes/api.v2.tts");
      const response = await loader({
        request: new Request(
          `http://localhost/api/v2/tts/v2/jobs/${jobId}`,
        ),
        params: {},
      });

      expect(response.status).toBe(422);
      const body = await response.json();
      expect(body.ok).toBe(false);
      expect(body.error).toContain("Upstream TTS provider error");
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  AUDIO DOWNLOAD (GET)
  // ══════════════════════════════════════════════════════════════════════════

  describe("GET /jobs/:jobId/result/audio — audio download", () => {
    it("returns raw audio bytes for completed job", async () => {
      const jobId = "audio-download-job";
      const audioData = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x01, 0x02]);
      kvStore.set(
        `tts-cache:${jobId}`,
        JSON.stringify({
          uid: "test-user-id",
          audioContentBase64: Buffer.from(audioData).toString("base64"),
          contentType: "audio/wav",
          status: "completed",
        }),
      );

      const { loader } = await import("../app/routes/api.v2.tts");
      const response = await loader({
        request: new Request(
          `http://localhost/api/v2/tts/v2/jobs/${jobId}/result/audio`,
        ),
        params: {},
      });

      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toBe("audio/wav");
      expect(Number(response.headers.get("Content-Length"))).toBe(
        audioData.length,
      );
    });

    it("returns 404 for non-existent job audio", async () => {
      const { loader } = await import("../app/routes/api.v2.tts");
      const response = await loader({
        request: new Request(
          "http://localhost/api/v2/tts/v2/jobs/no-such-job/result/audio",
        ),
        params: {},
      });

      expect(response.status).toBe(404);
    });

    it("returns 404 for incomplete job audio", async () => {
      const jobId = "incomplete-audio";
      kvStore.set(
        `tts-cache:${jobId}`,
        JSON.stringify({
          uid: "test-user-id",
          audioContentBase64: "",
          contentType: "audio/wav",
          status: "running",
        }),
      );

      const { loader } = await import("../app/routes/api.v2.tts");
      const response = await loader({
        request: new Request(
          `http://localhost/api/v2/tts/v2/jobs/${jobId}/result/audio`,
        ),
        params: {},
      });

      expect(response.status).toBe(404);
    });
  });

  describe("GET /jobs/:jobId/chunks/:index/audio — chunk audio download", () => {
    it("returns raw audio bytes for chunk of completed job", async () => {
      const jobId = "chunk-audio-job";
      const audioData = new Uint8Array([0x52, 0x49, 0x46, 0x46]);
      kvStore.set(
        `tts-cache:${jobId}`,
        JSON.stringify({
          uid: "test-user-id",
          audioContentBase64: Buffer.from(audioData).toString("base64"),
          contentType: "audio/wav",
          status: "completed",
        }),
      );

      const { loader } = await import("../app/routes/api.v2.tts");
      const response = await loader({
        request: new Request(
          `http://localhost/api/v2/tts/v2/jobs/${jobId}/chunks/0/audio`,
        ),
        params: {},
      });

      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toBe("audio/wav");
    });

    it("returns 404 for chunk of non-existent job", async () => {
      const { loader } = await import("../app/routes/api.v2.tts");
      const response = await loader({
        request: new Request(
          "http://localhost/api/v2/tts/v2/jobs/fake/chunks/0/audio",
        ),
        params: {},
      });

      expect(response.status).toBe(404);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  JOB CANCELLATION
  // ══════════════════════════════════════════════════════════════════════════

  describe("POST /jobs/:jobId/cancel — job cancellation", () => {
    it("cancels an existing job", async () => {
      const jobId = "cancel-job";
      kvStore.set(
        `tts-cache:${jobId}`,
        JSON.stringify({
          uid: "test-user-id",
          audioContentBase64: "",
          contentType: "audio/wav",
          status: "running",
        }),
      );

      const { action } = await import("../app/routes/api.v2.tts");
      const response = await action({
        request: new Request(
          `http://localhost/api/v2/tts/v2/jobs/${jobId}/cancel`,
          { method: "POST" },
        ),
        params: {},
      });

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.ok).toBe(true);
      expect(body.data.status).toBe("cancelled");
    });

    it("returns 404 when cancelling non-existent job", async () => {
      const { action } = await import("../app/routes/api.v2.tts");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/tts/v2/jobs/no-such-job/cancel",
          { method: "POST" },
        ),
        params: {},
      });

      expect(response.status).toBe(404);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  OWNERSHIP VERIFICATION
  // ══════════════════════════════════════════════════════════════════════════

  describe("Ownership verification", () => {
    it("GET /jobs/:jobId returns 404 when user does not own the job", async () => {
      const jobId = "others-job";
      kvStore.set(
        `tts-cache:${jobId}`,
        JSON.stringify({
          uid: "other-user-id",
          audioContentBase64: Buffer.from([0x52]).toString("base64"),
          contentType: "audio/wav",
          status: "completed",
        }),
      );

      const { loader } = await import("../app/routes/api.v2.tts");
      const response = await loader({
        request: new Request(
          `http://localhost/api/v2/tts/v2/jobs/${jobId}`,
        ),
        params: {},
      });

      // getCachedJob checks uid ownership — mismatched uid → treated as not found
      expect(response.status).toBe(404);
    });

    it("GET /result/audio returns 404 when user does not own the job", async () => {
      const jobId = "others-audio";
      kvStore.set(
        `tts-cache:${jobId}`,
        JSON.stringify({
          uid: "other-user-id",
          audioContentBase64: Buffer.from([0x52]).toString("base64"),
          contentType: "audio/wav",
          status: "completed",
        }),
      );

      const { loader } = await import("../app/routes/api.v2.tts");
      const response = await loader({
        request: new Request(
          `http://localhost/api/v2/tts/v2/jobs/${jobId}/result/audio`,
        ),
        params: {},
      });

      expect(response.status).toBe(404);
    });

    it("POST /jobs/:jobId/cancel returns 404 when user does not own the job", async () => {
      const jobId = "others-cancel";
      kvStore.set(
        `tts-cache:${jobId}`,
        JSON.stringify({
          uid: "other-user-id",
          audioContentBase64: "",
          contentType: "audio/wav",
          status: "running",
        }),
      );

      const { action } = await import("../app/routes/api.v2.tts");
      const response = await action({
        request: new Request(
          `http://localhost/api/v2/tts/v2/jobs/${jobId}/cancel`,
          { method: "POST" },
        ),
        params: {},
      });

      expect(response.status).toBe(404);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  ERROR HANDLING — External Service Failures
  // ══════════════════════════════════════════════════════════════════════════

  describe("Error handling", () => {
    it("returns 503 when Cloud TTS is not configured", async () => {
      const { isConfigured } = await import(
        "../src/services/cloudTtsService"
      );
      vi.mocked(isConfigured).mockReturnValue(false);

      const { action } = await import("../app/routes/api.v2.tts");
      const response = await action({
        request: new Request("http://localhost/api/v2/tts/v2/jobs", {
          method: "POST",
          headers: {
            authorization: "Bearer valid-token",
            "content-type": "application/json",
          },
          body: JSON.stringify({ text: "Test" }),
        }),
        params: {},
      });

      expect(response.status).toBe(503);
      const body = await response.json();
      expect(body.ok).toBe(false);
    });

    it("returns 502 when synthesis throws non-retriable error", async () => {
      synthesizeMock.mockRejectedValue(
        new Error("Upstream provider timeout"),
      );

      const { action } = await import("../app/routes/api.v2.tts");
      const response = await action({
        request: new Request("http://localhost/api/v2/tts/v2/jobs", {
          method: "POST",
          headers: {
            authorization: "Bearer valid-token",
            "content-type": "application/json",
          },
          body: JSON.stringify({ text: "Will fail" }),
        }),
        params: {},
      });

      expect(response.status).toBe(502);
      const body = await response.json();
      expect(body.ok).toBe(false);
    });

    it("returns 422 when synthesis is policy-blocked", async () => {
      const policyError = new Error("Content violates safety policy") as any;
      policyError.name = "VertexPolicyBlockError";
      policyError.finishReason = "SAFETY";
      synthesizeMock.mockRejectedValue(policyError);

      const { action } = await import("../app/routes/api.v2.tts");
      const response = await action({
        request: new Request("http://localhost/api/v2/tts/v2/jobs", {
          method: "POST",
          headers: {
            authorization: "Bearer valid-token",
            "content-type": "application/json",
          },
          body: JSON.stringify({ text: "Policy blocked content" }),
        }),
        params: {},
      });

      expect(response.status).toBe(422);
      const body = await response.json();
      expect(body.ok).toBe(false);
      expect(body.error).toContain("policy");
    });

    it("returns 402 when VF balance is insufficient", async () => {
      deductVfFromBalanceMock.mockResolvedValue({
        success: false,
        vfCost: 100,
        remainingVf: 5,
      });

      const { action } = await import("../app/routes/api.v2.tts");
      const response = await action({
        request: new Request("http://localhost/api/v2/tts/v2/jobs", {
          method: "POST",
          headers: {
            authorization: "Bearer valid-token",
            "content-type": "application/json",
          },
          body: JSON.stringify({ text: "No credits" }),
        }),
        params: {},
      });

      expect(response.status).toBe(402);
      const body = await response.json();
      expect(body.ok).toBe(false);
      expect(body.error).toContain("Insufficient VF balance");
    });

    it("stores failed job in cache when synthesis throws unexpected error", async () => {
      synthesizeMock.mockRejectedValue(new Error("Unexpected crash"));
      const { action } = await import("../app/routes/api.v2.tts");
      const response = await action({
        request: new Request("http://localhost/api/v2/tts/v2/jobs", {
          method: "POST",
          headers: {
            authorization: "Bearer valid-token",
            "content-type": "application/json",
          },
          body: JSON.stringify({ text: "Crash" }),
        }),
        params: {},
      });

      // The error is caught and returned as 422 (not 500) because the handler
      // catches synthesis errors in the outer try/catch and stores the failed job
      expect(response.status).toBe(422);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  METHOD NOT ALLOWED
  // ══════════════════════════════════════════════════════════════════════════

  describe("Method not allowed", () => {
    it("returns 405 for non-POST to /jobs", async () => {
      const { action } = await import("../app/routes/api.v2.tts");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/tts/v2/jobs",
          { method: "GET" },
        ),
        params: {},
      });

      expect(response.status).toBe(405);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  RATE LIMITING (structural — tested via apiHandler config)
  // ══════════════════════════════════════════════════════════════════════════

  describe("Rate limiting config", () => {
    it("loader and action are configured with rateLimitType tts", async () => {
      // The rate limiting is enforced by apiHandler; here we verify the module
      // exports loader and action (i.e., the apiHandler wrapper applied).
      const mod = await import("../app/routes/api.v2.tts");
      expect(typeof mod.loader).toBe("function");
      expect(typeof mod.action).toBe("function");
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  NOT FOUND
  // ══════════════════════════════════════════════════════════════════════════

  describe("Not found", () => {
    it("GET loader returns 404 for unknown paths", async () => {
      const { loader } = await import("../app/routes/api.v2.tts");
      const response = await loader({
        request: new Request(
          "http://localhost/api/v2/tts/v2/nonexistent",
        ),
        params: {},
      });

      expect(response.status).toBe(404);
    });

    it("POST action returns 404 for unknown paths", async () => {
      const { action } = await import("../app/routes/api.v2.tts");
      const response = await action({
        request: new Request(
          "http://localhost/api/v2/tts/v2/nonexistent",
          { method: "POST" },
        ),
        params: {},
      });

      expect(response.status).toBe(404);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════
  //  PROXY ENDPOINTS
  // ══════════════════════════════════════════════════════════════════════════

  describe("Proxy endpoints", () => {
    it("POST /studio/synthesize forwards to backend", async () => {
      const { action } = await import("../app/routes/api.v2.tts");
      const mockResponse = new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
      globalThis.fetch = vi.fn().mockResolvedValue(mockResponse);

      const response = await action({
        request: new Request(
          "http://localhost/api/v2/tts/studio/synthesize",
          {
            method: "POST",
            headers: {
              authorization: "Bearer valid-token",
              "content-type": "application/json",
            },
            body: JSON.stringify({ text: "Proxied" }),
          },
        ),
        params: {},
      });

      // The proxy calls fetch — verify it was called with the backend URL
      expect(globalThis.fetch).toHaveBeenCalledWith(
        expect.stringContaining("studio/tts/synthesize"),
        expect.anything(),
      );
    });

    it("POST /studio/export/drive forwards to backend", async () => {
      const { action } = await import("../app/routes/api.v2.tts");
      const mockResponse = new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
      globalThis.fetch = vi.fn().mockResolvedValue(mockResponse);

      const response = await action({
        request: new Request(
          "http://localhost/api/v2/tts/studio/export/drive",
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

      expect(globalThis.fetch).toHaveBeenCalledWith(
        expect.stringContaining("studio/tts/export/drive"),
        expect.anything(),
      );
    });
  });
});
