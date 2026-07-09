/**
 * useProfileStore.test.ts
 *
 * Tests for the profile Zustand store: stats, history, cloned voices,
 * entitlements, and subscription modal.
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import { useProfileStore } from "../src/features/profile/stores/useProfileStore";
import { INITIAL_STATS } from "../src/constants";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
vi.mock("@services/accountService", () => ({
  fetchAccountEntitlements: vi.fn(),
  fetchGenerationHistory: vi.fn(),
  clearGenerationHistory: vi.fn(),
}));

vi.mock("@services/authHttpClient", () => ({
  authFetch: vi.fn().mockResolvedValue({ ok: true }),
}));

vi.mock("@services/clonedVoiceSessionStore", () => ({
  addSessionClonedVoice: vi.fn(),
  clearSessionClonedVoices: vi.fn(),
}));

import { fetchAccountEntitlements, fetchGenerationHistory, clearGenerationHistory } from "@services/accountService";
import { authFetch } from "@services/authHttpClient";
import { addSessionClonedVoice, clearSessionClonedVoices } from "@services/clonedVoiceSessionStore";

const mockFetchAccountEntitlements = vi.mocked(fetchAccountEntitlements);
const mockFetchGenerationHistory = vi.mocked(fetchGenerationHistory);
const mockClearGenerationHistory = vi.mocked(clearGenerationHistory);
const mockAuthFetch = vi.mocked(authFetch);
const mockAddSessionClonedVoice = vi.mocked(addSessionClonedVoice);
const mockClearSessionClonedVoices = vi.mocked(clearSessionClonedVoices);

beforeEach(() => {
  useProfileStore.setState({
    stats: { ...INITIAL_STATS },
    history: [],
    clonedVoices: [],
    showSubscriptionModal: false,
  });
  vi.clearAllMocks();
});

/* ── Initial state ─────────────────────────────────────────────── */

describe("useProfileStore — initial state", () => {
  it("stats starts as INITIAL_STATS", () => {
    const { stats } = useProfileStore.getState();
    expect(stats.planName).toBe("Free");
    expect(stats.isPremium).toBe(false);
    expect(stats.generationsUsed).toBe(0);
  });

  it("history starts empty", () => {
    expect(useProfileStore.getState().history).toEqual([]);
  });

  it("clonedVoices starts empty", () => {
    expect(useProfileStore.getState().clonedVoices).toEqual([]);
  });

  it("showSubscriptionModal starts false", () => {
    expect(useProfileStore.getState().showSubscriptionModal).toBe(false);
  });
});

/* ── setStats / updateStats ────────────────────────────────────── */

describe("useProfileStore — setStats / updateStats", () => {
  it("setStats replaces stats", () => {
    const newStats = { ...INITIAL_STATS, planName: "Pro" as const, isPremium: true };
    useProfileStore.getState().setStats(newStats);
    expect(useProfileStore.getState().stats.planName).toBe("Pro");
  });

  it("setStats accepts a function updater", () => {
    useProfileStore.getState().setStats((prev) => ({ ...prev, generationsUsed: 5 }));
    expect(useProfileStore.getState().stats.generationsUsed).toBe(5);
  });

  it("updateStats merges partial fields", () => {
    useProfileStore.getState().updateStats({ isPremium: true, planName: "Creator" });
    const { stats } = useProfileStore.getState();
    expect(stats.isPremium).toBe(true);
    expect(stats.planName).toBe("Creator");
  });

  it("updateStats preserves nested wallet fields", () => {
    useProfileStore.getState().updateStats({ isPremium: true });
    expect(useProfileStore.getState().stats.wallet).toBeDefined();
    expect(useProfileStore.getState().stats.vfUsage).toBeDefined();
  });
});

/* ── setHistory / addToHistory / clearHistory ──────────────────── */

describe("useProfileStore — history", () => {
  it("setHistory replaces history array", () => {
    const items = [
      { id: "h1", text: "Hello", voiceName: "Alice", timestamp: 1000 },
    ];
    useProfileStore.getState().setHistory(items as any);
    expect(useProfileStore.getState().history).toHaveLength(1);
    expect(useProfileStore.getState().history[0].id).toBe("h1");
  });

  it("setHistory accepts a function updater", () => {
    useProfileStore.getState().setHistory([
      { id: "h1", text: "A", voiceName: "A", timestamp: 1000 },
    ] as any);
    useProfileStore.getState().setHistory((prev) => [
      { id: "h2", text: "B", voiceName: "B", timestamp: 2000 },
      ...prev,
    ] as any);
    expect(useProfileStore.getState().history).toHaveLength(2);
    expect(useProfileStore.getState().history[0].id).toBe("h2");
  });

  it("addToHistory prepends item to history", () => {
    useProfileStore.getState().addToHistory({
      id: "item1",
      text: "First",
      voiceName: "Voice1",
      timestamp: 100,
      audioUrl: "http://example.com/a.mp3",
    } as any);
    expect(useProfileStore.getState().history).toHaveLength(1);
    expect(useProfileStore.getState().history[0].id).toBe("item1");
  });

  it("addToHistory deduplicates by id", () => {
    useProfileStore.getState().addToHistory({
      id: "dup",
      text: "Original",
      voiceName: "V",
      timestamp: 100,
      audioUrl: "http://example.com/a.mp3",
    } as any);
    useProfileStore.getState().addToHistory({
      id: "dup",
      text: "Updated",
      voiceName: "V",
      timestamp: 200,
      audioUrl: "http://example.com/b.mp3",
    } as any);
    expect(useProfileStore.getState().history).toHaveLength(1);
    expect(useProfileStore.getState().history[0].text).toBe("Updated");
  });

  it("addToHistory caps at MAX_IN_MEMORY_HISTORY_ITEMS (30)", () => {
    for (let i = 0; i < 35; i++) {
      useProfileStore.getState().addToHistory({
        id: `item-${i}`,
        text: `Text ${i}`,
        voiceName: "V",
        timestamp: i,
        audioUrl: "http://example.com/a.mp3",
      } as any);
    }
    expect(useProfileStore.getState().history.length).toBeLessThanOrEqual(30);
  });

  it("addToHistory persists to backend when audioUrl is present", async () => {
    mockAuthFetch.mockResolvedValue({ ok: true } as any);
    useProfileStore.getState().addToHistory({
      id: "persist1",
      text: "Persist me",
      voiceName: "V",
      timestamp: 100,
      audioUrl: "http://example.com/audio.mp3",
    } as any);
    // async persist — wait a tick
    await new Promise((r) => setTimeout(r, 10));
    expect(mockAuthFetch).toHaveBeenCalled();
  });

  it("clearHistory calls backend and resets history", async () => {
    useProfileStore.getState().addToHistory({
      id: "c1",
      text: "X",
      voiceName: "V",
      timestamp: 100,
      audioUrl: "http://example.com/a.mp3",
    } as any);
    mockClearGenerationHistory.mockResolvedValue(undefined);

    await useProfileStore.getState().clearHistory();

    expect(useProfileStore.getState().history).toEqual([]);
    expect(mockClearGenerationHistory).toHaveBeenCalled();
  });

  it("clearHistory resets even if backend fails", async () => {
    useProfileStore.getState().addToHistory({
      id: "c2",
      text: "Y",
      voiceName: "V",
      timestamp: 100,
      audioUrl: "http://example.com/a.mp3",
    } as any);
    mockClearGenerationHistory.mockRejectedValue(new Error("fail"));

    await useProfileStore.getState().clearHistory();

    expect(useProfileStore.getState().history).toEqual([]);
  });
});

/* ── clonedVoices ──────────────────────────────────────────────── */

describe("useProfileStore — clonedVoices", () => {
  const mkVoice = (id: string, name: string) =>
    ({ id, name, originalSampleUrl: "", dateCreated: 0, description: "" } as any);

  it("setClonedVoices replaces array", () => {
    useProfileStore.getState().setClonedVoices([mkVoice("v1", "A")]);
    expect(useProfileStore.getState().clonedVoices).toHaveLength(1);
  });

  it("setClonedVoices accepts function updater", () => {
    useProfileStore.getState().setClonedVoices([mkVoice("v1", "A")]);
    useProfileStore.getState().setClonedVoices((prev) => [...prev, mkVoice("v2", "B")]);
    expect(useProfileStore.getState().clonedVoices).toHaveLength(2);
  });

  it("addClonedVoice prepends voice and calls session store", () => {
    useProfileStore.getState().addClonedVoice(mkVoice("vc1", "Clone1"));
    expect(useProfileStore.getState().clonedVoices[0].id).toBe("vc1");
    expect(mockAddSessionClonedVoice).toHaveBeenCalled();
  });

  it("addClonedVoice deduplicates by id", () => {
    useProfileStore.getState().addClonedVoice(mkVoice("vc1", "V1"));
    useProfileStore.getState().addClonedVoice(mkVoice("vc1", "V1-updated"));
    expect(useProfileStore.getState().clonedVoices).toHaveLength(1);
  });

  it("clearProfileClonedVoices empties array and calls session store", () => {
    useProfileStore.getState().addClonedVoice(mkVoice("vc1", "A"));
    useProfileStore.getState().clearProfileClonedVoices();
    expect(useProfileStore.getState().clonedVoices).toEqual([]);
    expect(mockClearSessionClonedVoices).toHaveBeenCalled();
  });
});

/* ── setShowSubscriptionModal ──────────────────────────────────── */

describe("useProfileStore — showSubscriptionModal", () => {
  it("toggles subscription modal", () => {
    useProfileStore.getState().setShowSubscriptionModal(true);
    expect(useProfileStore.getState().showSubscriptionModal).toBe(true);
    useProfileStore.getState().setShowSubscriptionModal(false);
    expect(useProfileStore.getState().showSubscriptionModal).toBe(false);
  });
});

/* ── refreshEntitlements ───────────────────────────────────────── */

describe("useProfileStore — refreshEntitlements", () => {
  it("resets stats when uid is undefined", () => {
    useProfileStore.getState().updateStats({ planName: "Pro" });
    useProfileStore.getState().refreshEntitlements(undefined);
    expect(useProfileStore.getState().stats.planName).toBe("Free");
  });

  it("fetches entitlements and updates stats on success", async () => {
    mockFetchAccountEntitlements.mockResolvedValue({
      plan: "pro",
      daily: { generationUsed: 5, vfUsed: 100, periodKey: "2024-01" },
      monthly: { byEngine: {}, periodKey: "2024-01" },
      wallet: {
        monthlyFreeRemaining: 50,
        monthlyFreeLimit: 100,
        vffBalance: 200,
        paidVfBalance: 100,
      },
      limits: { maxCharsPerGeneration: 12000, allowedEngines: ["VECTOR", "PRIME"] },
      features: { earlyAccess: true },
    } as any);

    await useProfileStore.getState().refreshEntitlements("uid-123");

    const { stats } = useProfileStore.getState();
    expect(stats.planName).toBe("Pro");
    expect(stats.isPremium).toBe(true);
    expect(stats.generationsUsed).toBe(5);
    expect(stats.features.earlyAccess).toBe(true);
  });

  it("keeps current stats when backend fails", async () => {
    useProfileStore.getState().updateStats({ planName: "Creator Pro" });
    mockFetchAccountEntitlements.mockRejectedValue(new Error("fail"));

    await useProfileStore.getState().refreshEntitlements("uid-123");

    expect(useProfileStore.getState().stats.planName).toBe("Creator Pro");
  });
});

/* ── loadHistory ───────────────────────────────────────────────── */

describe("useProfileStore — loadHistory", () => {
  it("clears history when uid is undefined", () => {
    useProfileStore.getState().setHistory([
      { id: "h1", text: "A", voiceName: "V", timestamp: 100 },
    ] as any);
    useProfileStore.getState().loadHistory(undefined);
    expect(useProfileStore.getState().history).toEqual([]);
  });

  it("loads and normalizes history on success", async () => {
    mockFetchGenerationHistory.mockResolvedValue([
      { id: "h1", text: "Hello", voiceName: "Alice", timestamp: 200 },
      { id: "h2", text: "World", voiceName: "Bob", timestamp: 100 },
    ] as any);

    await useProfileStore.getState().loadHistory("uid-1", 30);

    expect(useProfileStore.getState().history).toHaveLength(2);
    // Should be sorted by timestamp descending
    expect(useProfileStore.getState().history[0].timestamp).toBeGreaterThanOrEqual(
      useProfileStore.getState().history[1].timestamp,
    );
  });

  it("keeps current history when backend fails", async () => {
    useProfileStore.getState().setHistory([
      { id: "h1", text: "Existing", voiceName: "V", timestamp: 100 },
    ] as any);
    mockFetchGenerationHistory.mockRejectedValue(new Error("fail"));

    await useProfileStore.getState().loadHistory("uid-1");

    expect(useProfileStore.getState().history).toHaveLength(1);
    expect(useProfileStore.getState().history[0].id).toBe("h1");
  });
});

/* ── recordTtsUsage ────────────────────────────────────────────── */

describe("useProfileStore — recordTtsUsage", () => {
  it("calls refreshEntitlements when uid is provided", async () => {
    mockFetchAccountEntitlements.mockResolvedValue({
      plan: "free",
      daily: {},
      monthly: {},
      wallet: {},
      limits: {},
      features: {},
    } as any);
    useProfileStore.getState().recordTtsUsage("uid-1");
    // Allow microtask to flush
    await new Promise((r) => setTimeout(r, 10));
    expect(mockFetchAccountEntitlements).toHaveBeenCalled();
  });

  it("does nothing when uid is falsy", () => {
    useProfileStore.getState().recordTtsUsage(undefined);
    expect(mockFetchAccountEntitlements).not.toHaveBeenCalled();
  });
});
