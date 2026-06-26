/**
 * useCharacterStore.test.ts
 *
 * Contract tests for the character library Zustand store.
 * Covers: default state, setCharacterLibrary, hydrateCharacterLibrary,
 * getVoiceForCharacter, resetCharacterLibrary, bootstrapCharacterSync,
 * and updateCharacter.
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import type { CharacterProfile } from "@/types";

// ── Module mocks ────────────────────────────────────────────────────────────

vi.mock("@/services/authHttpClient", () => ({
  authFetch: vi.fn(),
}));

// speakerScriptService is used by syncCast — mock to avoid import-chain issues
vi.mock("@services/speakerScriptService", () => ({
  guessGenderFromName: vi.fn(() => "Unknown" as const),
}));

// ── Imports (after mocks — vitest hoists vi.mock) ──────────────────────────

import { useCharacterStore } from "../../../../src/features/characters/stores/useCharacterStore";
import { authFetch } from "@/services/authHttpClient";
import { STORAGE_KEYS } from "../../../../src/shared/storage/keys";

const mockAuthFetch = vi.mocked(authFetch);

// ── Helpers ─────────────────────────────────────────────────────────────────

const DEFAULT_NARRATOR: CharacterProfile = {
  id: "def_narrator",
  name: "Narrator",
  voiceId: "v1",
  gender: "Male",
  age: "Adult",
  avatarColor: "#3b82f6",
  description: "Standard storytelling voice, neutral tone.",
};

const DEFAULT_HOST: CharacterProfile = {
  id: "def_host",
  name: "Host",
  voiceId: "v2",
  gender: "Female",
  age: "Young Adult",
  avatarColor: "#ec4899",
  description: "Energetic podcast host.",
};

const DEFAULTS = [DEFAULT_NARRATOR, DEFAULT_HOST];

const makeMockResponse = (
  overrides: Partial<{
    ok: boolean;
    status: number;
    json: () => Promise<unknown>;
  }> = {},
): Response =>
  ({
    ok: true,
    status: 200,
    headers: new Headers({ "content-type": "application/json" }),
    json: async () => ({}),
    text: async () => "",
    clone() {
      return { ...this, json: this.json, text: this.text };
    },
    ...overrides,
  }) as Response;

// ── Setup / teardown ────────────────────────────────────────────────────────

beforeEach(() => {
  // Reset store to its initial state
  useCharacterStore.setState({
    characterLibrary: [...DEFAULTS],
    isSyncing: false,
  });
  localStorage.clear();
  vi.clearAllMocks();
});

// ══════════════════════════════════════════════════════════════════════════════
// 1. Default state
// ══════════════════════════════════════════════════════════════════════════════

describe("useCharacterStore — default state", () => {
  it("characterLibrary starts with Narrator and Host", () => {
    const { characterLibrary } = useCharacterStore.getState();
    expect(characterLibrary).toEqual(DEFAULTS);
    expect(characterLibrary).toHaveLength(2);
  });

  it("has the correct default Narrator character", () => {
    const { characterLibrary } = useCharacterStore.getState();
    const narrator = characterLibrary.find((c) => c.id === "def_narrator");
    expect(narrator).toBeDefined();
    expect(narrator!.name).toBe("Narrator");
    expect(narrator!.voiceId).toBe("v1");
    expect(narrator!.gender).toBe("Male");
  });

  it("has the correct default Host character", () => {
    const { characterLibrary } = useCharacterStore.getState();
    const host = characterLibrary.find((c) => c.id === "def_host");
    expect(host).toBeDefined();
    expect(host!.name).toBe("Host");
    expect(host!.voiceId).toBe("v2");
    expect(host!.gender).toBe("Female");
  });

  it("isSyncing starts as false", () => {
    expect(useCharacterStore.getState().isSyncing).toBe(false);
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// 2. setCharacterLibrary
// ══════════════════════════════════════════════════════════════════════════════

describe("useCharacterStore — setCharacterLibrary", () => {
  it("replaces library with a direct array value", () => {
    const replacement: CharacterProfile[] = [
      { id: "c1", name: "Alice", voiceId: "v3" },
      { id: "c2", name: "Bob", voiceId: "v4" },
    ];
    useCharacterStore.getState().setCharacterLibrary(replacement);
    expect(useCharacterStore.getState().characterLibrary).toHaveLength(2);
    expect(useCharacterStore.getState().characterLibrary[0].name).toBe("Alice");
  });

  it("replaces library with an empty array", () => {
    useCharacterStore.getState().setCharacterLibrary([]);
    expect(useCharacterStore.getState().characterLibrary).toEqual([]);
  });

  it("updates library using a function updater that appends a character", () => {
    const newChar: CharacterProfile = {
      id: "c3",
      name: "Charlie",
      voiceId: "v5",
    };
    useCharacterStore
      .getState()
      .setCharacterLibrary((prev) => [...prev, newChar]);
    expect(useCharacterStore.getState().characterLibrary).toHaveLength(3);
    expect(
      useCharacterStore.getState().characterLibrary[2].name,
    ).toBe("Charlie");
  });

  it("updates library using a function updater that filters characters", () => {
    useCharacterStore.getState().setCharacterLibrary((prev) =>
      prev.filter((c) => c.name === "Narrator"),
    );
    expect(useCharacterStore.getState().characterLibrary).toHaveLength(1);
    expect(
      useCharacterStore.getState().characterLibrary[0].name,
    ).toBe("Narrator");
  });

  it("function updater receives the current state", () => {
    const spy = vi.fn((_: CharacterProfile[]) => []);
    useCharacterStore.getState().setCharacterLibrary(spy);
    expect(spy).toHaveBeenCalledWith(DEFAULTS);
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// 3. hydrateCharacterLibrary
// ══════════════════════════════════════════════════════════════════════════════

describe("useCharacterStore — hydrateCharacterLibrary", () => {
  it("restores library from localStorage when valid data exists", () => {
    const stored: CharacterProfile[] = [
      { id: "s1", name: "Restored Char", voiceId: "v7" },
    ];
    localStorage.setItem(
      STORAGE_KEYS.characterLibrary,
      JSON.stringify(stored),
    );

    useCharacterStore.getState().hydrateCharacterLibrary();

    const library = useCharacterStore.getState().characterLibrary;
    expect(library).toHaveLength(1);
    expect(library[0].name).toBe("Restored Char");
    expect(library[0].voiceId).toBe("v7");
  });

  it("normalizes stored data (trims names, fills missing id)", () => {
    const raw = [
      { name: "  Padded Name  ", voiceId: "  v3  " },
    ];
    localStorage.setItem(
      STORAGE_KEYS.characterLibrary,
      JSON.stringify(raw),
    );

    useCharacterStore.getState().hydrateCharacterLibrary();

    const library = useCharacterStore.getState().characterLibrary;
    expect(library).toHaveLength(1);
    expect(library[0].name).toBe("Padded Name");
    expect(library[0].voiceId).toBe("v3");
    expect(library[0].id).toBeTruthy(); // id was generated
  });

  it("filters out entries with missing name or voiceId", () => {
    const raw = [
      { id: "valid", name: "Valid", voiceId: "v3" },
      { id: "no-name", name: "", voiceId: "v4" },
      { id: "no-voice", name: "No Voice", voiceId: "" },
      { id: "both-empty", name: "", voiceId: "" },
    ];
    localStorage.setItem(
      STORAGE_KEYS.characterLibrary,
      JSON.stringify(raw),
    );

    useCharacterStore.getState().hydrateCharacterLibrary();

    const library = useCharacterStore.getState().characterLibrary;
    expect(library).toHaveLength(1);
    expect(library[0].name).toBe("Valid");
  });

  it("falls back to defaults when localStorage is empty", () => {
    useCharacterStore.getState().hydrateCharacterLibrary();
    expect(useCharacterStore.getState().characterLibrary).toEqual(DEFAULTS);
  });

  it("falls back to defaults when localStorage contains invalid JSON", () => {
    localStorage.setItem(STORAGE_KEYS.characterLibrary, "not-json");
    useCharacterStore.getState().hydrateCharacterLibrary();
    expect(useCharacterStore.getState().characterLibrary).toEqual(DEFAULTS);
  });

  it("falls back to defaults when stored data is not an array", () => {
    localStorage.setItem(
      STORAGE_KEYS.characterLibrary,
      JSON.stringify({ name: "object" }),
    );
    useCharacterStore.getState().hydrateCharacterLibrary();
    expect(useCharacterStore.getState().characterLibrary).toEqual(DEFAULTS);
  });

  it("falls back to defaults when stored array is empty", () => {
    localStorage.setItem(STORAGE_KEYS.characterLibrary, JSON.stringify([]));
    useCharacterStore.getState().hydrateCharacterLibrary();
    expect(useCharacterStore.getState().characterLibrary).toEqual(DEFAULTS);
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// 4. getVoiceForCharacter
// ══════════════════════════════════════════════════════════════════════════════

describe("useCharacterStore — getVoiceForCharacter", () => {
  it("returns voiceId for a known character by exact name", () => {
    const voiceId = useCharacterStore
      .getState()
      .getVoiceForCharacter("Narrator");
    expect(voiceId).toBe("v1");
  });

  it("returns voiceId case-insensitively", () => {
    const voiceId = useCharacterStore
      .getState()
      .getVoiceForCharacter("narrator");
    expect(voiceId).toBe("v1");
  });

  it("returns voiceId for mixed-case name", () => {
    const voiceId = useCharacterStore
      .getState()
      .getVoiceForCharacter("HOST");
    expect(voiceId).toBe("v2");
  });

  it("returns undefined for a character not in the library", () => {
    const voiceId = useCharacterStore
      .getState()
      .getVoiceForCharacter("Ghost");
    expect(voiceId).toBeUndefined();
  });

  it("returns undefined when given an empty string", () => {
    const voiceId = useCharacterStore
      .getState()
      .getVoiceForCharacter("");
    expect(voiceId).toBeUndefined();
  });

  it("returns voiceId for a custom character added to the library", () => {
    const custom: CharacterProfile = {
      id: "custom",
      name: "Custom Voice",
      voiceId: "v15",
    };
    useCharacterStore.getState().setCharacterLibrary([custom]);
    const voiceId = useCharacterStore
      .getState()
      .getVoiceForCharacter("Custom Voice");
    expect(voiceId).toBe("v15");
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// 5. resetCharacterLibrary
// ══════════════════════════════════════════════════════════════════════════════

describe("useCharacterStore — resetCharacterLibrary", () => {
  it("resets to defaults after library was replaced", () => {
    useCharacterStore.getState().setCharacterLibrary([]);
    useCharacterStore.getState().resetCharacterLibrary();
    expect(useCharacterStore.getState().characterLibrary).toEqual(DEFAULTS);
  });

  it("resets to defaults after library was modified", () => {
    useCharacterStore.getState().setCharacterLibrary((prev) => [
      ...prev,
      { id: "x", name: "Extra", voiceId: "v99" },
    ]);
    useCharacterStore.getState().resetCharacterLibrary();
    expect(useCharacterStore.getState().characterLibrary).toHaveLength(2);
    expect(
      useCharacterStore.getState().characterLibrary.find((c) => c.name === "Extra"),
    ).toBeUndefined();
  });

  it("is idempotent — calling reset twice gives same result", () => {
    useCharacterStore.getState().resetCharacterLibrary();
    useCharacterStore.getState().resetCharacterLibrary();
    expect(useCharacterStore.getState().characterLibrary).toEqual(DEFAULTS);
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// 6. bootstrapCharacterSync
// ══════════════════════════════════════════════════════════════════════════════

describe("useCharacterStore — bootstrapCharacterSync", () => {
  it("fetches characters from server and sets library on success", async () => {
    const serverChars: CharacterProfile[] = [
      { id: "sv1", name: "Server Char 1", voiceId: "v10" },
      { id: "sv2", name: "Server Char 2", voiceId: "v11" },
    ];
    mockAuthFetch.mockResolvedValueOnce(
      makeMockResponse({
        json: async () => ({ data: { characters: serverChars } }),
      }),
    );

    await useCharacterStore.getState().bootstrapCharacterSync("uid-123");

    // Called the correct endpoint
    expect(mockAuthFetch).toHaveBeenCalledWith(
      "/api/v2/characters",
      undefined,
      { requireAuth: true },
    );
    // Library updated with server data
    expect(useCharacterStore.getState().characterLibrary).toEqual(serverChars);
    expect(useCharacterStore.getState().isSyncing).toBe(false);
  });

  it("filters out invalid characters from server response", async () => {
    const mixed = [
      { id: "v", name: "Valid", voiceId: "v3" },
      { id: "nv", name: "", voiceId: "v4" },
      { id: "nv2", name: "No Voice", voiceId: "" },
    ];
    mockAuthFetch.mockResolvedValueOnce(
      makeMockResponse({
        json: async () => ({ data: { characters: mixed } }),
      }),
    );

    await useCharacterStore.getState().bootstrapCharacterSync("uid-123");

    const library = useCharacterStore.getState().characterLibrary;
    expect(library).toHaveLength(1);
    expect(library[0].name).toBe("Valid");
  });

  it("uploads localStorage characters when server returns empty", async () => {
    // GET returns empty characters
    mockAuthFetch.mockResolvedValueOnce(
      makeMockResponse({
        json: async () => ({ data: { characters: [] } }),
      }),
    );
    // POST uploads succeed
    mockAuthFetch.mockResolvedValue(
      makeMockResponse(),
    );

    // Seed localStorage with characters
    const localChars: CharacterProfile[] = [
      { id: "l1", name: "Local One", voiceId: "v20" },
    ];
    localStorage.setItem(
      STORAGE_KEYS.characterLibrary,
      JSON.stringify(localChars),
    );

    await useCharacterStore.getState().bootstrapCharacterSync("uid-123");

    // POST was called for each local character
    expect(mockAuthFetch).toHaveBeenCalledWith(
      "/api/v2/characters",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: expect.stringContaining("Local One"),
      }),
      { requireAuth: true },
    );
    // Library set from localStorage data
    expect(useCharacterStore.getState().characterLibrary).toEqual(localChars);
    expect(useCharacterStore.getState().isSyncing).toBe(false);
    // localStorage key was cleaned up
    expect(
      localStorage.getItem(STORAGE_KEYS.characterLibrary),
    ).toBeNull();
  });

  it("falls back to defaults when server returns empty and localStorage is empty", async () => {
    mockAuthFetch.mockResolvedValueOnce(
      makeMockResponse({
        json: async () => ({ data: { characters: [] } }),
      }),
    );

    await useCharacterStore.getState().bootstrapCharacterSync("uid-123");

    expect(useCharacterStore.getState().characterLibrary).toEqual(DEFAULTS);
    expect(useCharacterStore.getState().isSyncing).toBe(false);
  });

  it("falls back to localStorage on network error", async () => {
    mockAuthFetch.mockRejectedValue(new Error("Network failure"));

    const localChars: CharacterProfile[] = [
      { id: "f1", name: "Fallback Char", voiceId: "v30" },
    ];
    localStorage.setItem(
      STORAGE_KEYS.characterLibrary,
      JSON.stringify(localChars),
    );

    await useCharacterStore.getState().bootstrapCharacterSync("uid-123");

    expect(useCharacterStore.getState().characterLibrary).toEqual(localChars);
    expect(useCharacterStore.getState().isSyncing).toBe(false);
  });

  it("falls back to defaults on network error when localStorage is empty", async () => {
    mockAuthFetch.mockRejectedValue(new Error("Network failure"));

    await useCharacterStore.getState().bootstrapCharacterSync("uid-123");

    expect(useCharacterStore.getState().characterLibrary).toEqual(DEFAULTS);
    expect(useCharacterStore.getState().isSyncing).toBe(false);
  });

  it("handles non-ok HTTP response from server", async () => {
    mockAuthFetch.mockResolvedValueOnce(
      makeMockResponse({ ok: false, status: 500 }),
    );

    await useCharacterStore.getState().bootstrapCharacterSync("uid-123");

    // Falls through to catch, then reads localStorage (empty) → defaults
    expect(useCharacterStore.getState().characterLibrary).toEqual(DEFAULTS);
    expect(useCharacterStore.getState().isSyncing).toBe(false);
  });

  it("handles malformed server JSON (payload.characters missing)", async () => {
    mockAuthFetch.mockResolvedValueOnce(
      makeMockResponse({
        json: async () => ({ data: { notCharacters: true } }),
      }),
    );

    await useCharacterStore.getState().bootstrapCharacterSync("uid-123");

    // items becomes [] → falls to localStorage fallback (empty) → defaults
    expect(useCharacterStore.getState().characterLibrary).toEqual(DEFAULTS);
    expect(useCharacterStore.getState().isSyncing).toBe(false);
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// 7. updateCharacter (store integration)
// ══════════════════════════════════════════════════════════════════════════════

describe("useCharacterStore — updateCharacter", () => {
  it("calls authFetch with POST to the correct endpoint", async () => {
    mockAuthFetch.mockResolvedValue(makeMockResponse());

    const updated: CharacterProfile = {
      id: "def_narrator",
      name: "Narrator",
      voiceId: "v3",
      gender: "Male",
    };

    // Fire-and-forget — returns void, so wait for the internal promise
    useCharacterStore.getState().updateCharacter(updated);

    await vi.waitFor(() => {
      expect(mockAuthFetch).toHaveBeenCalledWith(
        "/api/v2/characters",
        expect.objectContaining({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: expect.any(String),
        }),
        { requireAuth: true },
      );
    });

    // Verify the payload body
    const callBody = JSON.parse(
      (mockAuthFetch.mock.calls[0][1] as RequestInit).body as string,
    );
    expect(callBody.id).toBe("def_narrator");
    expect(callBody.voiceId).toBe("v3");
  });

  it("generates a new id when character has none", async () => {
    mockAuthFetch.mockResolvedValue(makeMockResponse());

    const charNoId: CharacterProfile = {
      id: "",
      name: "No ID Char",
      voiceId: "v5",
    };

    useCharacterStore.getState().updateCharacter(charNoId);

    await vi.waitFor(() => {
      expect(mockAuthFetch).toHaveBeenCalledTimes(1);
    });

    const callBody = JSON.parse(
      (mockAuthFetch.mock.calls[0][1] as RequestInit).body as string,
    );
    // id should have been generated (non-empty)
    expect(callBody.id).toBeTruthy();
    expect(callBody.id).not.toBe("");
    // Original fields preserved
    expect(callBody.name).toBe("No ID Char");
  });

  it("retries on first failure and succeeds on retry", async () => {
    // First call fails, second call succeeds
    mockAuthFetch
      .mockRejectedValueOnce(new Error("First failure"))
      .mockResolvedValueOnce(makeMockResponse());

    const updated: CharacterProfile = {
      id: "def_host",
      name: "Host",
      voiceId: "v7",
    };

    useCharacterStore.getState().updateCharacter(updated);

    await vi.waitFor(() => {
      // Should have been called twice (first try + retry)
      expect(mockAuthFetch).toHaveBeenCalledTimes(2);
    });
  });

  it("does not throw when authFetch fails after both attempts", async () => {
    // Both calls fail
    mockAuthFetch.mockRejectedValue(new Error("Persistent failure"));

    const updated: CharacterProfile = {
      id: "def_narrator",
      name: "Narrator",
      voiceId: "v99",
    };

    // Should not throw — fire-and-forget with warning
    expect(() => {
      useCharacterStore.getState().updateCharacter(updated);
    }).not.toThrow();

    // Wait for both retry attempts
    await vi.waitFor(() => {
      expect(mockAuthFetch).toHaveBeenCalledTimes(2);
    });
  });

  it("sends the full character payload in the request body", async () => {
    mockAuthFetch.mockResolvedValue(makeMockResponse());

    const fullChar: CharacterProfile = {
      id: "def_narrator",
      name: "Narrator",
      voiceId: "v1",
      gender: "Male",
      age: "Adult",
      avatarColor: "#3b82f6",
      description: "Standard storytelling voice, neutral tone.",
    };

    useCharacterStore.getState().updateCharacter(fullChar);

    await vi.waitFor(() => {
      expect(mockAuthFetch).toHaveBeenCalledTimes(1);
    });

    const callBody = JSON.parse(
      (mockAuthFetch.mock.calls[0][1] as RequestInit).body as string,
    );
    expect(callBody).toMatchObject({
      id: "def_narrator",
      name: "Narrator",
      voiceId: "v1",
      gender: "Male",
      age: "Adult",
      avatarColor: "#3b82f6",
      description: "Standard storytelling voice, neutral tone.",
    });
  });
});
