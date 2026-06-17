import { create } from "zustand";
import type {
  UserStats,
  HistoryItem,
  ClonedVoice,
  GenerationSettings,
  ActiveTtsEngineKey,
} from "@/types";
import { INITIAL_STATS } from "@/constants";
import {
  ensureStatsUsageWindows,
  ensureVfUsageStats,
} from "@services/usageMetering";
import {
  AccountEntitlements,
  clearGenerationHistory,
  fetchAccountEntitlements,
  fetchGenerationHistory,
} from "@services/accountService";
import { authFetch } from "@services/authHttpClient";
import {
  addSessionClonedVoice,
  clearSessionClonedVoices,
} from "@services/clonedVoiceSessionStore";

const MAX_IN_MEMORY_HISTORY_ITEMS = 30;

const normalizePlanNameForStats = (value: unknown): UserStats["planName"] => {
  const token = String(value || "")
    .trim()
    .toLowerCase();
  if (token === "launcher" || token === "launch") return "Launcher";
  if (token === "starter") return "Starter";
  if (token === "creator") return "Creator";
  if (token === "pro") return "Pro";
  if (
    token === "scale" ||
    token === "plus" ||
    token === "pro_plus" ||
    token === "pro-plus"
  )
    return "Scale";
  if (token === "enterprise") return "Enterprise";
  return "Free";
};

const isPaidPlanName = (planName: UserStats["planName"]): boolean =>
  planName === "Launcher" ||
  planName === "Starter" ||
  planName === "Creator" ||
  planName === "Pro" ||
  planName === "Scale" ||
  planName === "Enterprise";

const normalizeActiveEngine = (value: unknown): ActiveTtsEngineKey => {
  const token = String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return token === "PRIME_V2" ? "PRIME_V2" : token === "PRIME" ? "PRIME" : "VECTOR";
};

const normalizeAllowedEngines = (input: unknown): ActiveTtsEngineKey[] => {
  if (!Array.isArray(input)) return ["VECTOR"];
  const allowed = new Set<ActiveTtsEngineKey>();
  for (const value of input) {
    allowed.add(normalizeActiveEngine(value));
  }
  return allowed.size > 0 ? Array.from(allowed) : ["VECTOR"];
};

const readCanonicalEngineBucket = (
  bucket: Record<string, { chars: number; vf: number }> | undefined,
  engine: ActiveTtsEngineKey,
): { chars: number; vf: number } => ({
  chars: Math.max(0, Number(bucket?.[engine]?.chars || 0)),
  vf: Math.max(0, Number(bucket?.[engine]?.vf || 0)),
});

const createEmptyWalletStats = () => ({
  monthlyFreeRemaining: 0,
  monthlyFreeLimit: 0,
  vffBalance: 0,
  paidVfBalance: 0,
  vcFreeBalance: 0,
  vcGrantedBalance: 0,
  vcPaidBalance: 0,
  vcSpendableBalance: 0,
  spendableNowByEngine: { VECTOR: 0, PRIME: 0, PRIME_V2: 0 },
  vffMonthKey: undefined,
  vcMonthKey: undefined,
});

const mapEntitlementRatesToUsage = (
  entitlements: AccountEntitlements,
  fallback: UserStats["vfUsage"]["rates"],
): UserStats["vfUsage"]["rates"] => {
  const vfRates = (entitlements?.limits?.vfRates || {}) as Record<
    string,
    unknown
  >;
  return {
    VECTOR: Number.isFinite(vfRates.VECTOR)
      ? Math.max(0, Number(vfRates.VECTOR))
      : fallback.VECTOR,
    PRIME: Number.isFinite(vfRates.PRIME)
      ? Math.max(0, Number(vfRates.PRIME))
      : fallback.PRIME,
    PRIME_V2: Number.isFinite(vfRates.PRIME_V2)
      ? Math.max(0, Number(vfRates.PRIME_V2))
      : fallback.PRIME_V2,
  };
};

const mapEntitlementsToStats = (
  entitlements: AccountEntitlements,
  prev: UserStats,
): UserStats => {
  const usage = ensureVfUsageStats(prev.vfUsage);
  const monthlyByEngine = entitlements.monthly?.byEngine || {};
  const dailyByEngine = entitlements.daily?.byEngine || {};
  const walletFallback = createEmptyWalletStats();
  const wallet = entitlements.wallet || walletFallback;
  const planName = normalizePlanNameForStats(entitlements.plan);

  const dailyUsage = {
    VECTOR: readCanonicalEngineBucket(dailyByEngine, "VECTOR"),
    PRIME: readCanonicalEngineBucket(dailyByEngine, "PRIME"),
    PRIME_V2: readCanonicalEngineBucket(dailyByEngine, "PRIME_V2"),
  };
  const monthlyUsage = {
    VECTOR: readCanonicalEngineBucket(monthlyByEngine, "VECTOR"),
    PRIME: readCanonicalEngineBucket(monthlyByEngine, "PRIME"),
    PRIME_V2: readCanonicalEngineBucket(monthlyByEngine, "PRIME_V2"),
  };

  const dailyTotalChars = dailyUsage.VECTOR.chars + dailyUsage.PRIME.chars + dailyUsage.PRIME_V2.chars;
  const monthlyTotalChars =
    monthlyUsage.VECTOR.chars + monthlyUsage.PRIME.chars + monthlyUsage.PRIME_V2.chars;

  return ensureStatsUsageWindows({
    ...prev,
    generationsUsed: Math.max(
      0,
      Number(entitlements.daily?.generationUsed || 0),
    ),
    isPremium: isPaidPlanName(planName),
    planName,
    billingCountry:
      String(
        entitlements.billing?.billingCountry || prev.billingCountry || "",
      ).trim() || undefined,
    lastResetDate: entitlements.daily?.periodKey,
    vfUsage: {
      ...usage,
      rates: mapEntitlementRatesToUsage(entitlements, usage.rates),
      daily: {
        ...usage.daily,
        key: entitlements.daily?.periodKey || usage.daily.key,
        totalChars: dailyTotalChars,
        totalVf: Math.max(0, Number(entitlements.daily?.vfUsed || 0)),
        byEngine: {
          ...usage.daily.byEngine,
          VECTOR: dailyUsage.VECTOR,
          PRIME: dailyUsage.PRIME,
        },
      },
      monthly: {
        ...usage.monthly,
        key: entitlements.monthly?.periodKey || usage.monthly.key,
        totalChars: monthlyTotalChars,
        totalVf: Math.max(0, Number(entitlements.monthly?.vfUsed || 0)),
        byEngine: {
          ...usage.monthly.byEngine,
          VECTOR: monthlyUsage.VECTOR,
          PRIME: monthlyUsage.PRIME,
        },
      },
    },
    wallet: {
      monthlyFreeRemaining: Math.max(
        0,
        Number(wallet.monthlyFreeRemaining || 0),
      ),
      monthlyFreeLimit: Math.max(0, Number(wallet.monthlyFreeLimit || 0)),
      vffBalance: Math.max(0, Number(wallet.vffBalance || 0)),
      paidVfBalance: Math.max(0, Number(wallet.paidVfBalance || 0)),
      vcFreeBalance: Math.max(0, Number(wallet.vcFreeBalance || 0)),
      vcGrantedBalance: Math.max(0, Number(wallet.vcGrantedBalance || 0)),
      vcPaidBalance: Math.max(0, Number(wallet.vcPaidBalance || 0)),
      vcSpendableBalance: Math.max(0, Number(wallet.vcSpendableBalance || 0)),
      spendableNowByEngine: {
        VECTOR: Math.max(0, Number(wallet.spendableNowByEngine?.VECTOR || 0)),
        PRIME: Math.max(0, Number(wallet.spendableNowByEngine?.PRIME || 0)),
        PRIME_V2: Math.max(0, Number(wallet.spendableNowByEngine?.PRIME_V2 || 0)),
      },
      vffMonthKey: wallet.vffMonthKey,
      vcMonthKey: wallet.vcMonthKey,
    },
    limits: {
      maxCharsPerGeneration: Math.max(
        1,
        Number(
          entitlements?.limits?.maxCharsPerGeneration ||
            prev.limits?.maxCharsPerGeneration ||
            8000,
        ),
      ),
      allowedEngines: normalizeAllowedEngines(
        entitlements?.limits?.allowedEngines || prev.limits?.allowedEngines,
      ),
      tokenPackDiscountPercent: Number.isFinite(
        entitlements?.limits?.tokenPackDiscountPercent,
      )
        ? Math.max(0, Number(entitlements.limits.tokenPackDiscountPercent))
        : prev.limits?.tokenPackDiscountPercent,
      vcTokenPackDiscountPercent: Number.isFinite(
        entitlements?.limits?.vcTokenPackDiscountPercent,
      )
        ? Math.max(0, Number(entitlements.limits.vcTokenPackDiscountPercent))
        : prev.limits?.vcTokenPackDiscountPercent,
    },
    features: {
      earlyAccess: Boolean(entitlements?.features?.earlyAccess),
    },
  });
};

// TODO: fix type — textPreview and voice_id are legacy API fields not yet in HistoryItem
const normalizeHistoryItem = (item: HistoryItem): HistoryItem => {
  const textPreview = String(
    (item as unknown as Record<string, unknown>).textPreview || item.text || "",
  ).trim();
  const voiceId = String(
    item.voiceId || (item as unknown as Record<string, unknown>).voice_id || "",
  ).trim();
  return {
    ...item,
    text: textPreview,
    audioUrl: typeof item.audioUrl === "string" ? item.audioUrl : undefined,
    voiceName: item.voiceName,
    voiceId: voiceId || undefined,
    timestamp: Number.isFinite(item.timestamp) ? item.timestamp : Date.now(),
    chars: Number.isFinite(item.chars)
      ? Math.max(0, Number(item.chars))
      : undefined,
  };
};

export interface ProfileState {
  stats: UserStats;
  history: HistoryItem[];
  clonedVoices: ClonedVoice[];
  showSubscriptionModal: boolean;

  setStats: (stats: UserStats | ((prev: UserStats) => UserStats)) => void;
  updateStats: (partial: Partial<UserStats>) => void;
  setHistory: (
    history: HistoryItem[] | ((prev: HistoryItem[]) => HistoryItem[]),
  ) => void;
  setClonedVoices: (
    voices: ClonedVoice[] | ((prev: ClonedVoice[]) => ClonedVoice[]),
  ) => void;
  setShowSubscriptionModal: (show: boolean) => void;

  refreshEntitlements: (uid?: string) => Promise<void>;
  loadHistory: (uid?: string, limit?: number) => Promise<void>;
  addToHistory: (item: HistoryItem) => void;
  clearHistory: () => Promise<void>;
  addClonedVoice: (voice: ClonedVoice) => void;
  clearProfileClonedVoices: () => void;
  recordTtsUsage: (uid?: string) => void;
}

export const useProfileStore = create<ProfileState>((set, get) => ({
  stats: INITIAL_STATS,
  history: [],
  clonedVoices: [],
  showSubscriptionModal: false,

  setStats: (stats) =>
    set((state) => ({
      stats: typeof stats === "function" ? stats(state.stats) : stats,
    })),
  updateStats: (partial) =>
    set((state) => ({
      stats: ensureStatsUsageWindows({
        ...state.stats,
        ...partial,
        vfUsage: ensureVfUsageStats(partial.vfUsage ?? state.stats.vfUsage),
        wallet: {
          ...state.stats.wallet,
          ...(partial.wallet || {}),
          spendableNowByEngine: {
            ...state.stats.wallet.spendableNowByEngine,
            ...((partial.wallet || {}).spendableNowByEngine || {}),
          },
        },
      }),
    })),
  setHistory: (history) =>
    set((state) => ({
      history: typeof history === "function" ? history(state.history) : history,
    })),
  setClonedVoices: (voices) =>
    set((state) => ({
      clonedVoices:
        typeof voices === "function" ? voices(state.clonedVoices) : voices,
    })),
  setShowSubscriptionModal: (show) => set({ showSubscriptionModal: show }),

  refreshEntitlements: async (uid) => {
    if (!uid) {
      set({ stats: INITIAL_STATS });
      return;
    }
    try {
      const entitlements = await fetchAccountEntitlements();
      set((prev) => ({
        stats: mapEntitlementsToStats(entitlements, prev.stats),
      }));
    } catch {
      // Keep current stats if backend is not reachable.
    }
  },

  loadHistory: async (uid, limit = 30) => {
    if (!uid) {
      set({ history: [] });
      return;
    }
    try {
      const rows = await fetchGenerationHistory(undefined, limit);
      const normalized = Array.isArray(rows)
        ? rows
            .map((item) => normalizeHistoryItem(item))
            .sort((a, b) => Number(b.timestamp || 0) - Number(a.timestamp || 0))
        : [];
      set({ history: normalized });
    } catch {
      // Keep current in-memory history when backend is unavailable.
    }
  },

  addToHistory: (item) => {
    const normalizedItem = normalizeHistoryItem(item);
    set((prev) => {
      const normalizedId = String(normalizedItem.id || "");
      const withoutDuplicate = normalizedId
        ? prev.history.filter(
            (entry) => String(entry.id || "") !== normalizedId,
          )
        : prev.history;
      return {
        history: [normalizedItem, ...withoutDuplicate].slice(
          0,
          MAX_IN_MEMORY_HISTORY_ITEMS,
        ),
      };
    });
    const persistHistory = async () => {
      try {
        await authFetch(
          "/api/v1/account/generation-history",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ item: normalizedItem }),
          },
          { requireAuth: true },
        );
      } catch (err) {
        // kept for prod error visibility
        console.warn("Failed to persist history item", err);
      }
    };
    if (normalizedItem.audioUrl) {
      persistHistory();
    }
  },

  clearHistory: async () => {
    try {
      await clearGenerationHistory();
    } catch {
      // Keep client behavior deterministic even when backend clear fails.
    } finally {
      set({ history: [] });
    }
  },

  addClonedVoice: (voice) => {
    addSessionClonedVoice(voice);
    set((prev) => ({
      clonedVoices: [
        voice,
        ...prev.clonedVoices.filter((item) => item.id !== voice.id),
      ],
    }));
  },

  clearProfileClonedVoices: () => {
    clearSessionClonedVoices();
    set({ clonedVoices: [] });
  },

  recordTtsUsage: (uid) => {
    if (uid) get().refreshEntitlements(uid);
  },
}));
