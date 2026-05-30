import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Builder mock for Drizzle client
const mockDb = {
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
};

vi.mock("../src/server/db/drizzleClient", () => ({
  db: mockDb,
  getDrizzleDb: () => mockDb,
}));

vi.mock("../src/server/auth/d1Auth", () => ({
  verifyFirebaseToken: vi.fn().mockResolvedValue({
    uid: "test-user-id",
    email: "test@example.com",
    displayName: "Test User",
  }),
}));

vi.mock("../src/server/auth/better-auth", () => ({
  getBetterAuth: vi.fn(),
  auth: {
    api: {
      getSession: vi.fn().mockImplementation(async ({ headers }) => {
        const authHeader = typeof headers.get === "function" ? headers.get("authorization") : headers?.authorization;
        if (authHeader === "Bearer valid-token" || authHeader === "Bearer valid-token") {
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
        }
        return null;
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

// Mock node:crypto for signing/generating private keys
vi.mock("node:crypto", async (importOriginal) => {
  const original = await importOriginal<typeof import("node:crypto")>();
  return {
    ...original,
    createPrivateKey: vi.fn().mockReturnValue({}),
    createSign: vi.fn().mockReturnValue({
      update: vi.fn(),
      sign: vi.fn().mockReturnValue(Buffer.from("mock-signature")),
    }),
  };
});

describe("/api/v2/ai route handlers", () => {
  const originalEnv = process.env;
  const mockFetch = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockDb.transaction.mockImplementation(async (cb) => cb(mockDb));
    mockDb.get.mockResolvedValue(null); // default rate limits and monthly tokens
    
    // Mock global fetch
    globalThis.fetch = mockFetch;

    // Set up mock env
    process.env = {
      ...originalEnv,
      VERTEX_SA_PROJECT_1: JSON.stringify({
        project_id: "test-project-1",
        client_email: "test-sa@test-project-1.iam.gserviceaccount.com",
        private_key: "-----BEGIN PRIVATE KEY-----\nMIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQC3\n-----END PRIVATE KEY-----",
      }),
    };
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.resetModules();
  });

  it("POST /api/v2/ai/generate-text returns 401 with missing auth", async () => {
    const { action } = await import("../app/routes/api.v2.ai");
    const response = await action({
      request: new Request("http://localhost/api/v2/ai/generate-text", {
        method: "POST",
      }),
      params: {},
    });

    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body.error).toContain("Missing Authorization");
  });

  it("POST /api/v2/ai/generate-text returns 400 when prompt is missing", async () => {
    const { action } = await import("../app/routes/api.v2.ai");
    const response = await action({
      request: new Request("http://localhost/api/v2/ai/generate-text", {
        method: "POST",
        headers: {
          authorization: "Bearer valid-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({}),
      }),
      params: {},
    });

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toBe("Prompt is required");
  });

  it("POST /api/v2/ai/generate-text returns 503 when service account is not configured", async () => {
    process.env.VERTEX_SA_PROJECT_1 = "";
    process.env.VERTEX_SA_SERVICE_ACCOUNT_JSON = "";
    process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON = "";

    const { action } = await import("../app/routes/api.v2.ai");
    const response = await action({
      request: new Request("http://localhost/api/v2/ai/generate-text", {
        method: "POST",
        headers: {
          authorization: "Bearer valid-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({ prompt: "Hello AI" }),
      }),
      params: {},
    });

    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.error).toBe("Vertex AI service account not configured.");
  });

  it("POST /api/v2/ai/generate-text returns generated text from Vertex AI", async () => {
    // 1st fetch: oauth token endpoint
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ access_token: "mock-access-token", expires_in: 3600 }),
    });

    // 2nd fetch: vertex generateContent endpoint
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [{ text: "Hello! I am a Gemini model." }],
            },
          },
        ],
      }),
    });

    const { action } = await import("../app/routes/api.v2.ai");
    const response = await action({
      request: new Request("http://localhost/api/v2/ai/generate-text", {
        method: "POST",
        headers: {
          authorization: "Bearer valid-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({ prompt: "Hello AI" }),
      }),
      params: {},
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.text).toBe("Hello! I am a Gemini model.");
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("POST /api/v2/ai/analyze-script returns structured script mapping", async () => {
    // 1st fetch: oauth token
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ access_token: "mock-access-token", expires_in: 3600 }),
    });

    // 2nd fetch: script generation text
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: `[Narrator|narration|normal|none]: The sea was calm.\n[Arjun|excited|normal|breath]: Hold the line!\n[Elizabeth|narration|normal|none]: We should go.`,
                },
              ],
            },
          },
        ],
      }),
    });

    const { action } = await import("../app/routes/api.v2.ai");
    const response = await action({
      request: new Request("http://localhost/api/v2/ai/analyze-script", {
        method: "POST",
        headers: {
          authorization: "Bearer valid-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({ text: 'The sea was calm. "Hold the line!" Arjun said.' }),
      }),
      params: {},
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.script).toEqual([
      { speaker: "Narrator", emotion: "narration", pace: "normal", cue: "none", text: "The sea was calm." },
      { speaker: "Arjun", emotion: "excited", pace: "normal", cue: "breath", text: "Hold the line!" },
      { speaker: "Elizabeth", emotion: "narration", pace: "normal", cue: "none", text: "We should go." },
    ]);
  });

  it("POST /api/v2/ai/generate-image returns 501 Not Implemented", async () => {
    const { action } = await import("../app/routes/api.v2.ai");
    const response = await action({
      request: new Request("http://localhost/api/v2/ai/generate-image", {
        method: "POST",
        headers: {
          authorization: "Bearer valid-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({}),
      }),
      params: {},
    });

    expect(response.status).toBe(501);
    const body = await response.json();
    expect(body.error).toBe("Image generation not yet implemented");
  });
});
