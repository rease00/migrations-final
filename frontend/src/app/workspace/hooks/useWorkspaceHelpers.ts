import { useCallback, useRef, useMemo, startTransition } from "react";
import { useUser } from "@/contexts/UserContext";
import { useStudioStore } from "@/features/studio/stores/useStudioStore";
import { useShallow } from "zustand/react/shallow";
import { useCharacterUIStore } from "@/features/characters/stores/useCharacterStore";
import { useRuntimeStore } from "@/features/studio/stores/useRuntimeStore";
import { useNotifications } from "@/shared/notifications/NotificationProvider";
import { useWorkspaceViewport } from "@/shared/ui/useWorkspaceViewport";
import { ActiveTtsEngineKey, GenerationSettings, VoiceOption } from "@/types";
import {
  RuntimeAccessProbe,
  EngineRuntimeStatus,
  BUILT_IN_VOICE_IDS,
  ENGINE_ORDER,
} from "../studioTypes";
import { resolveEngineToken, parseMultiSpeakerScript, normalizePlanToken } from "../mainAppHelpers";
import { SUBSCRIPTION_PLANS, normalizePlanKey } from '@/shared/plans';
import { getEngineDisplayName } from "@services/engineDisplay";
import {
  isFalseFrontendOnlyRuntimeRestriction,
  createAbortError,
  awaitAbortablePromise,
  mergeRuntimeStatus,
} from "../studioUtils";
import {
  resolveVoiceAccessTier,
  resolveVoiceAgeGroup,
  resolveVoiceDisplayLabel,
  resolveVoiceDisplayMeta,
  resolveVoicePersonaLabel,
  isVoiceLockedForFreeTier,
  withVoiceMeta,
  getStaticVoicesForEngine,
  mergeVoiceCatalogs,
  getEngineVoiceCatalog as getEngineVoiceCatalogBase,
  getVoiceById as getVoiceByIdBase,
  getValidVoiceIdForEngine as getValidVoiceIdForEngineBase,
  selectVoiceIdFromCatalog as selectVoiceIdFromCatalogBase,
  getLanguageScopedVoiceCatalog as getLanguageScopedVoiceCatalogBase,
  applyFreeTierVoiceGate,
  resolveVoiceCountry,
} from "../studioVoiceLogic";
import {
  getRuntimeUrlForEngine,
  normalizeRuntimeUrl,
} from "../studioRuntimeLogic";
import { formatFrontendError } from "@/shared/errors/formatFrontendError";
import { sanitizeUiText } from "@/shared/ui/terminology";
import { fetchAccountProfile } from "@services/accountService";
import { refreshStudioSpeakerVoices } from "@/shared/voices/castAssignment";
import { useEngineOnline } from "@/features/studio/hooks/useEngineOnline";
import { useEngineActivation } from "@/features/studio/hooks/useEngineActivation";
import { mapGatewayEngineRuntimeToUiStatus } from "@/shared/runtime/runtimeStatusMapping";
import { createSelectedEngineTelemetry } from "../studioUtils";
import { API_ROUTE_FAMILIES } from "@/shared/api/routes";
import { LANGUAGES } from "@/constants";

export function useWorkspaceHelpers() {
  const {
    user,
    stats,
    clonedVoices,
    characterLibrary,
    updateCharacter,
    isAdmin,
    hasUnlimitedAccess,
    setShowSubscriptionModal,
  } = useUser();

  const { emit } = useNotifications();
  const { mode: viewportMode, isPhone } = useWorkspaceViewport();

  const {
    settings,
    setSettings,
    managedActiveEngine,
    setManagedActiveEngine,
    engineSwitchInProgress,
    setEngineSwitchInProgress,
    ttsRuntimeStatus,
    setTtsRuntimeStatus,
    ttsAccessState,
    setTtsAccessState,
    text,
    setText,
    setStudioRailTab,
    setDetectedSpeakers,
    setIsAiWriting,
  } = useStudioStore(
    useShallow((s) => ({
      settings: s.settings,
      setSettings: s.setSettings,
      managedActiveEngine: s.managedActiveEngine,
      setManagedActiveEngine: s.setManagedActiveEngine,
      engineSwitchInProgress: s.engineSwitchInProgress,
      setEngineSwitchInProgress: s.setEngineSwitchInProgress,
      ttsRuntimeStatus: s.ttsRuntimeStatus,
      setTtsRuntimeStatus: s.setTtsRuntimeStatus,
      ttsAccessState: s.ttsAccessState,
      setTtsAccessState: s.setTtsAccessState,
      text: s.text,
      setText: s.setText,
      setStudioRailTab: s.setStudioRailTab,
      setDetectedSpeakers: s.setDetectedSpeakers,
      setIsAiWriting: s.setIsAiWriting,
    }))
  );

  const {
    runtimeVoiceCatalogs,
    setRuntimeVoiceCatalogs,
    setSelectedEngineTelemetry,
  } = useRuntimeStore();

  const { setIsAutoAssigningCast } = useCharacterUIStore();

  // Local helper variables
  const isFreeTierUser = !hasUnlimitedAccess && !stats.planName;
  const isPaidBillingPlan = Boolean(stats.planName);
  const walletMonthlyFree = stats.wallet?.monthlyFreeRemaining ?? 0;
  const walletMonthlyFreeLimit = stats.wallet?.monthlyFreeLimit ?? 0;
  const walletPaidVfBalance = stats.wallet?.paidVfBalance ?? 0;
  const walletPaid = walletPaidVfBalance;

  const currentEngineSpendable = stats.wallet?.monthlyFreeRemaining ?? 0;
  const currentEngineVfRate = Math.max(
    0,
    Number(stats?.vfUsage?.rates?.[settings.engine] || 0),
  );
  const maxCharsPerGeneration = stats.limits?.maxCharsPerGeneration ?? 8000;

  const activePlanLabel = hasUnlimitedAccess
    ? "Unlimited"
    : isPaidBillingPlan
      ? String(stats.planName || "Paid")
      : "Free";
  const isStudioMultiSpeakerEnabled = settings.multiSpeakerEnabled === true;

  const isPrimeEngineAllowed = useCallback(
    (engine: ActiveTtsEngineKey) => {
      if (isAdmin) return true;
      // Check actual plan's allowedEngines instead of blanket isPaidBillingPlan.
      // Starter has ['VECTOR', 'PRIME'] — no PRIME_V2.
      const planKey = normalizePlanKey(stats.planName);
      const planConfig = SUBSCRIPTION_PLANS[planKey];
      if (planConfig) {
        return (planConfig.allowedEngines as readonly string[]).includes(engine);
      }
      return engine === "VECTOR";
    },
    [isAdmin, stats.planName],
  );

  const isPrimeV2EngineAllowed = useCallback(
    (engine: ActiveTtsEngineKey) => {
      if (isAdmin) return engine === "PRIME_V2";
      // Check actual plan's allowedEngines instead of blanket isPaidBillingPlan.
      const planKey = normalizePlanKey(stats.planName);
      const planConfig = SUBSCRIPTION_PLANS[planKey];
      if (planConfig) {
        return (planConfig.allowedEngines as readonly string[]).includes("PRIME_V2") && engine === "PRIME_V2";
      }
      return false;
    },
    [isAdmin, stats.planName],
  );

  const isGemRuntimeEngine = useCallback(
    (engine: GenerationSettings["engine"]) =>
      engine === "PRIME" || engine === "VECTOR" || engine === "PRIME_V2",
    [],
  );

  const normalizeLanguageCode = useCallback((value?: string | null): string => {
    const raw = String(value || "")
      .trim()
      .toLowerCase();
    if (!raw) return "en";
    if (raw === "auto") return "en";
    return raw.split(/[-_]/)[0] || "en";
  }, []);

  const inferLanguageFromSample = useCallback((sample: string): string => {
    const value = String(sample || "");
    if (!value.trim()) return "unknown";
    if (/[\u0900-\u097F]/.test(value)) return "hi";
    if (
      /\b(kya|kyu|kaise|main|tum|aap|hai|hain|tha|thi|kar|mera|meri|nahi|acha|accha)\b/i.test(
        value,
      )
    )
      return "hi";
    if (/[\u4e00-\u9fff]/.test(value)) return "zh";
    if (/[\u3040-\u309f\u30a0-\u30ff]/.test(value)) return "ja";
    if (/[\uac00-\ud7af]/.test(value)) return "ko";
    return "en";
  }, []);

  const resolveTextLanguageCode = useCallback(
    (sample: string): string => {
      if (settings.language && settings.language !== "Auto") {
        const configured = LANGUAGES.find(
          (entry) =>
            entry.name === settings.language ||
            entry.code.toLowerCase() === settings.language.toLowerCase(),
        );
        return normalizeLanguageCode(configured?.code || settings.language);
      }
      const inferred = inferLanguageFromSample(sample);
      if (inferred !== "unknown") return normalizeLanguageCode(inferred);
      if (settings.engine === "VECTOR") return "auto";
      return "en";
    },
    [
      inferLanguageFromSample,
      normalizeLanguageCode,
      settings.engine,
      settings.language,
    ],
  );

  const activeScriptLanguageCode = useMemo(
    () => resolveTextLanguageCode(text),
    [resolveTextLanguageCode, text],
  );

  const showToast = useCallback(
    (msg: string, type: "success" | "error" | "info" = "info") => {
      emit("custom.message", {
        message: sanitizeUiText(msg),
        severity:
          type === "success" ? "success" : type === "error" ? "error" : "info",
        category: type === "error" ? "system" : "activity",
        channel: "toast",
      });
    },
    [emit],
  );

  // Helper callbacks
  const requireSignedInForAiTool = useCallback(
    (actionLabel: string): boolean => {
      if (!user.uid) {
        emit("custom.message", {
          title: "Authentication Required",
          message: `Sign in to use the ${actionLabel} tool.`,
          severity: "info",
          channel: "toast",
        });
        return false;
      }
      return true;
    },
    [user.uid, emit],
  );

  // Auth access probe logic
  const ttsAccessProbeRef = useRef<any>(null);
  const ttsAccessProbeInFlightRef = useRef<any>(null);
  const ttsAccessProbeAbortControllerRef = useRef<any>(null);
  const runtimePollRefreshInFlightRef = useRef<any>(null);

  const hasSessionIdentity = Boolean(String(user.uid || "").trim());
  const hasAdminConsoleAccess = useMemo(() => isAdmin, [isAdmin]);

  const toUserFriendlySystemMessage = useCallback(
    (raw: unknown, fallback: string): string => {
      return formatFrontendError(raw, {
        fallback,
        context: "runtime",
        isAdmin: hasAdminConsoleAccess,
      }).publicMessage;
    },
    [hasAdminConsoleAccess],
  );

  const normalizeRuntimeErrorMessage = useCallback(
    (raw: unknown, fallback: string): string => {
      const formatted = formatFrontendError(raw, {
        fallback,
        context: "runtime",
        isAdmin: hasAdminConsoleAccess,
      });
      const safePublicMessage =
        sanitizeUiText(String(formatted.publicMessage || "").trim()) ||
        fallback;
      if (
        isFalseFrontendOnlyRuntimeRestriction({
          rawMessage: raw,
          publicMessage: safePublicMessage,
        })
      ) {
        return "Runtime access could not be verified right now. Please retry in a moment.";
      }
      return safePublicMessage;
    },
    [hasAdminConsoleAccess],
  );

  const isAuthOrProfileBlockingMessage = useCallback(
    (raw: unknown): boolean => {
      const lowered = String(raw || "")
        .trim()
        .toLowerCase();
      if (!lowered) return false;
      return (
        lowered.includes("authentication required") ||
        lowered.includes("missing bearer token") ||
        lowered.includes("invalid auth token") ||
        lowered.includes("unauthorized") ||
        lowered.includes("auth token did not include uid") ||
        lowered.includes("authentication failed") ||
        lowered.includes("complete your userid") ||
        lowered.includes("complete your user id") ||
        lowered.includes("requireduserid") ||
        lowered.includes("token used too early") ||
        lowered.includes("token is not yet valid") ||
        lowered.includes("status code 401") ||
        lowered.includes("status code 428") ||
        lowered.includes("(401)") ||
        lowered.includes("(428)")
      );
    },
    [],
  );

  const isTokenTimingAuthMessage = useCallback((raw: unknown): boolean => {
    const lowered = String(raw || "")
      .trim()
      .toLowerCase();
    if (!lowered) return false;
    return (
      lowered.includes("token used too early") ||
      lowered.includes("token is not yet valid") ||
      lowered.includes("clock is out of sync") ||
      lowered.includes("check that your computer's clock is set correctly")
    );
  }, []);

  const mapTtsAccessBlockReason = useCallback(
    (raw: unknown, fallback: string): string => {
      const source = sanitizeUiText(String(raw || "").trim());
      if (isTokenTimingAuthMessage(source)) {
        return "System clock is out of sync. Sync your device clock, then sign in again to enable AI/TTS requests.";
      }
      const normalized = normalizeRuntimeErrorMessage(raw, fallback);
      const lowered = normalized.toLowerCase();
      if (
        lowered.includes("authentication failed") ||
        lowered.includes("authentication required") ||
        lowered.includes("missing bearer token") ||
        lowered.includes("invalid auth token")
      ) {
        return "Sign in again to enable AI/TTS requests.";
      }
      if (
        lowered.includes("complete your userid") ||
        lowered.includes("complete your user id")
      ) {
        return "Complete your user ID setup to enable AI/TTS requests.";
      }
      return normalized;
    },
    [isTokenTimingAuthMessage, normalizeRuntimeErrorMessage],
  );

  const probeProtectedTtsAccess = useCallback(
    async (options?: {
      force?: boolean;
      signal?: AbortSignal;
    }): Promise<RuntimeAccessProbe> => {
      const now = Date.now();
      const force = Boolean(options?.force);
      const cached = ttsAccessProbeRef.current;
      if (!hasSessionIdentity) {
        ttsAccessProbeAbortControllerRef.current?.abort();
        const detail = "Sign in to enable AI/TTS requests.";
        const signedOutProbe = { ok: false, detail, checkedAt: now };
        ttsAccessProbeRef.current = signedOutProbe;
        return signedOutProbe;
      }
      if (!force && cached && now - cached.checkedAt < 15_000) {
        return cached;
      }

      const externalSignal = options?.signal;
      const inFlight = ttsAccessProbeInFlightRef.current;
      if (inFlight) {
        return awaitAbortablePromise(inFlight, externalSignal);
      }

      const controller = new AbortController();
      const forwardAbort = () => controller.abort();
      if (externalSignal) {
        if (externalSignal.aborted) {
          controller.abort();
        } else {
          externalSignal.addEventListener("abort", forwardAbort, {
            once: true,
          });
        }
      }

      const pendingProbe = (async (): Promise<RuntimeAccessProbe> => {
        try {
          const accountProfile = await fetchAccountProfile(undefined, {
            signal: controller.signal,
          });
          if (controller.signal.aborted || externalSignal?.aborted) {
            throw createAbortError();
          }
          if (Boolean(accountProfile?.requiredUserId)) {
            const detail =
              "Complete your user ID setup to enable AI/TTS requests.";
            const blockedProbe = { ok: false, detail, checkedAt: now };
            ttsAccessProbeRef.current = blockedProbe;
            return blockedProbe;
          }
          const detail = "Authenticated";
          const authenticatedProbe = { ok: true, detail, checkedAt: now };
          ttsAccessProbeRef.current = authenticatedProbe;
          return authenticatedProbe;
        } catch (error: unknown) {
          if (
            controller.signal.aborted ||
            externalSignal?.aborted ||
            (error instanceof Error && error.name === "AbortError")
          ) {
            throw error instanceof Error && error.name === "AbortError"
              ? error
              : createAbortError();
          }
          const detail = sanitizeUiText(
            mapTtsAccessBlockReason(
              error instanceof Error ? error.message : error,
              "Authentication required.",
            ),
          );
          const safeDetail =
            detail || "Sign in again to enable AI/TTS requests.";
          const shouldBlockForAuth = isAuthOrProfileBlockingMessage(safeDetail);
          const errorProbe = {
            ok: !shouldBlockForAuth,
            detail: safeDetail,
            checkedAt: now,
          };
          ttsAccessProbeRef.current = errorProbe;
          return errorProbe;
        }
      })();

      ttsAccessProbeAbortControllerRef.current = controller;
      ttsAccessProbeInFlightRef.current = pendingProbe;
      return pendingProbe.finally(() => {
        if (ttsAccessProbeInFlightRef.current === pendingProbe) {
          ttsAccessProbeInFlightRef.current = null;
        }
      });
    },
    [
      hasSessionIdentity,
      isAuthOrProfileBlockingMessage,
      mapTtsAccessBlockReason,
      user.email,
      user.uid,
    ],
  );

  const refreshTtsAccessState = useCallback(
    async (
      force: boolean = false,
      options?: { signal?: AbortSignal },
    ): Promise<RuntimeAccessProbe> => {
      const probeOptions = options?.signal
        ? { force, signal: options.signal }
        : { force };
      const probe = await probeProtectedTtsAccess(probeOptions);
      const checkedAt =
        probe.checkedAt ?? ttsAccessProbeRef.current?.checkedAt ?? Date.now();
      const safeDetail = sanitizeUiText(
        probe.detail ||
          (probe.ok
            ? "Authenticated"
            : "Sign in again to enable AI/TTS requests."),
      );
      const detail =
        safeDetail ||
        (probe.ok
          ? "Authenticated"
          : "Sign in again to enable AI/TTS requests.");
      setTtsAccessState({
        blocked: !probe.ok,
        detail,
        checkedAt,
      });
      return {
        ok: probe.ok,
        detail,
        checkedAt,
      };
    },
    [probeProtectedTtsAccess, setTtsAccessState],
  );

  const syncRuntimeBlockedStateFromError = useCallback(
    (_engine: GenerationSettings["engine"], error: unknown) => {
      const raw = String(
        (error as { message?: string })?.message || error || "",
      ).trim();
      if (!isAuthOrProfileBlockingMessage(raw)) return;
      const detail = sanitizeUiText(
        mapTtsAccessBlockReason(raw, "Authentication required."),
      );
      const safeDetail = detail || "Sign in again to enable AI/TTS requests.";
      ttsAccessProbeRef.current = {
        ok: false,
        detail: safeDetail,
        checkedAt: Date.now(),
      };
      setTtsAccessState({
        blocked: true,
        detail: safeDetail,
        checkedAt: Date.now(),
      });
    },
    [
      isAuthOrProfileBlockingMessage,
      mapTtsAccessBlockReason,
      setTtsAccessState,
    ],
  );

  const getEngineVoiceCatalog = useCallback(
    (engine: GenerationSettings["engine"]): VoiceOption[] => {
      const runtimeVoices = runtimeVoiceCatalogs[engine] || [];
      if (isGemRuntimeEngine(engine)) {
        const runtimeBase = runtimeVoices.map((voice) =>
          withVoiceMeta(voice, engine),
        );
        const staticBase = getStaticVoicesForEngine(
          engine,
          clonedVoices,
          withVoiceMeta,
        );
        const baseVoices = mergeVoiceCatalogs(runtimeBase, staticBase);
        const cloneVoices = clonedVoices
          .filter((voice: any) => {
            const sourceEngine = String(voice.sourceVoiceEngine || "").trim();
            if (!sourceEngine) return true;
            return resolveEngineToken(sourceEngine) === engine;
          })
          .map((voice) =>
            withVoiceMeta(
              {
                ...voice,
                country: voice.country || "Unknown",
                ageGroup: voice.ageGroup || "Unknown",
              },
              engine,
            ),
          );
        return mergeVoiceCatalogs(baseVoices, cloneVoices);
      }
      const runtimeCatalog = runtimeVoices.map((voice) =>
        withVoiceMeta(voice, engine),
      );
      const staticCatalog = getStaticVoicesForEngine(
        engine,
        clonedVoices,
        withVoiceMeta,
      );
      return mergeVoiceCatalogs(runtimeCatalog, staticCatalog);
    },
    [clonedVoices, isGemRuntimeEngine, runtimeVoiceCatalogs],
  );

  const getVoiceById = useCallback(
    (voiceId: string): VoiceOption | undefined => {
      return getVoiceByIdBase(voiceId, getEngineVoiceCatalog);
    },
    [getEngineVoiceCatalog],
  );

  const getValidVoiceIdForEngine = useCallback(
    (engine: GenerationSettings["engine"], candidateId: string): string => {
      return getValidVoiceIdForEngineBase(
        engine,
        candidateId,
        getEngineVoiceCatalog,
        isFreeTierUser,
      );
    },
    [getEngineVoiceCatalog, isFreeTierUser],
  );

  const selectVoiceIdFromCatalog = useCallback(
    (
      engine: GenerationSettings["engine"],
      catalog: VoiceOption[],
      candidateId: string,
    ): string => {
      return selectVoiceIdFromCatalogBase(
        engine,
        catalog,
        candidateId,
        isFreeTierUser,
      );
    },
    [isFreeTierUser],
  );

  const loadTtsVoiceRegistryService = useCallback(async () => {
    return import("@services/ttsVoiceRegistryService");
  }, []);

  const refreshEngineVoiceCatalog = useCallback(
    async (
      engine: GenerationSettings["engine"],
      _runtimeUrl?: string,
    ): Promise<VoiceOption[]> => {
      try {
        const { fetchEngineRuntimeVoices } =
          await loadTtsVoiceRegistryService();
        const voices = await fetchEngineRuntimeVoices(
          engine,
          API_ROUTE_FAMILIES.studio,
          7000,
        );
        const normalizedVoices = voices.map((voice) =>
          withVoiceMeta(voice, engine),
        );
        const staticVoices = getStaticVoicesForEngine(
          engine,
          clonedVoices,
          withVoiceMeta,
        );
        const mergedVoices = mergeVoiceCatalogs(normalizedVoices, staticVoices);
        setRuntimeVoiceCatalogs((prev) => ({
          ...prev,
          [engine]: mergedVoices,
        }));
        return mergedVoices;
      } catch {
        const staticVoices = getStaticVoicesForEngine(
          engine,
          clonedVoices,
          withVoiceMeta,
        );
        setRuntimeVoiceCatalogs((prev) => ({
          ...prev,
          [engine]: staticVoices,
        }));
        return staticVoices;
      }
    },
    [clonedVoices, setRuntimeVoiceCatalogs, loadTtsVoiceRegistryService],
  );

  const getLanguageScopedVoiceCatalog = useCallback(
    (
      engine: GenerationSettings["engine"],
      langCode: string,
      preserveVoiceIds: string[] = [],
    ): VoiceOption[] => {
      return getLanguageScopedVoiceCatalogBase(
        engine,
        langCode,
        getEngineVoiceCatalog,
        isGemRuntimeEngine,
        preserveVoiceIds,
      );
    },
    [getEngineVoiceCatalog, isGemRuntimeEngine],
  );

  const findSpeakerMappingKey = useCallback(
    (mapping: Record<string, string> | undefined, speaker: string): string => {
      if (!mapping || typeof mapping !== "object") return "";
      const rawSpeaker = String(speaker || "");
      if (!rawSpeaker.trim()) return "";
      if (mapping[rawSpeaker]) return rawSpeaker;
      const trimmed = rawSpeaker.trim();
      if (trimmed && mapping[trimmed]) return trimmed;
      const normalizedTarget = rawSpeaker
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
      if (!normalizedTarget) return "";
      for (const key of Object.keys(mapping)) {
        if (!key) continue;
        if (key.toLowerCase().replace(/[^a-z0-9]/g, "") === normalizedTarget)
          return key;
      }
      return "";
    },
    [],
  );

  const upsertSpeakerVoiceMapping = useCallback(
    (
      speaker: string,
      voiceId: string,
      mapping?: Record<string, string>,
    ): Record<string, string> => {
      const nextMapping = { ...(mapping || settings.speakerMapping || {}) };
      const canonical = String(speaker || "").trim();
      if (!canonical) return nextMapping;
      const matchedKey = findSpeakerMappingKey(nextMapping, canonical);
      if (matchedKey && matchedKey !== canonical)
        delete nextMapping[matchedKey];
      nextMapping[canonical] = String(voiceId || "").trim();
      return nextMapping;
    },
    [findSpeakerMappingKey, settings.speakerMapping],
  );

  // Probes & Polling Runtime Checks
  const loadMediaBackendService = useCallback(
    () => import("@services/mediaBackendService"),
    [],
  );
  const getRuntimeOfflineMessage = useCallback(
    (engine: GenerationSettings["engine"]) =>
      `${getEngineDisplayName(engine)} runtime is offline. Start services or retry activation.`,
    [],
  );
  const getRuntimeNotConfiguredMessage = useCallback(
    (engine: GenerationSettings["engine"]) =>
      `${getEngineDisplayName(engine)} runtime is not configured.`,
    [],
  );

  const ttsRuntimeStatusRef = useRef<any>({});
  ttsRuntimeStatusRef.current = ttsRuntimeStatus;

  const refreshTtsRuntimeStatus = useCallback(
    async (options?: { broadcast?: boolean }): Promise<void> => {
      if (runtimePollRefreshInFlightRef.current) {
        return runtimePollRefreshInFlightRef.current;
      }
      const selectedRuntimeEngine = managedActiveEngine || settings.engine;
      const idleDetail = `Idle (active: ${getEngineDisplayName(selectedRuntimeEngine)}). Switch to activate.`;
      const inFlight = (async () => {
        try {
          const { fetchTtsEngineStatus } = await loadMediaBackendService();
          const runtimePayload = await fetchTtsEngineStatus(
            API_ROUTE_FAMILIES.studio,
            {
              engine: "all",
              forceRefresh: Boolean(options?.broadcast),
            },
          );
          const runtimeRows =
            runtimePayload?.engines &&
            typeof runtimePayload.engines === "object"
              ? runtimePayload.engines
              : {};

          const mappedStatuses = ENGINE_ORDER.reduce(
            (acc, engine) => {
              const rawStatus = runtimeRows[engine];
              if (rawStatus) {
                acc[engine] = mapGatewayEngineRuntimeToUiStatus(rawStatus);
              }
              return acc;
            },
            {} as Partial<Record<ActiveTtsEngineKey, EngineRuntimeStatus>>,
          );

          const selectedStatus = mappedStatuses[selectedRuntimeEngine] ||
            ttsRuntimeStatusRef.current[selectedRuntimeEngine] || {
              state:
                engineSwitchInProgress === selectedRuntimeEngine
                  ? "starting"
                  : "checking",
              detail:
                engineSwitchInProgress === selectedRuntimeEngine
                  ? "Starting runtime..."
                  : "Checking runtime status...",
            };

          setSelectedEngineTelemetry((prev) => {
            const existing =
              prev[selectedRuntimeEngine] ?? createSelectedEngineTelemetry();
            return {
              ...prev,
              [selectedRuntimeEngine]: {
                ...existing,
                kind: "network",
                label: "Status",
                detail:
                  sanitizeUiText(
                    selectedStatus.detail || "Runtime status updated.",
                  ) || "Runtime status updated.",
                latencyMs: null,
                measuredAtMs: Date.now(),
              },
            };
          });

          setTtsRuntimeStatus((prev) => {
            const next = { ...prev };
            for (const engine of ENGINE_ORDER) {
              const mapped = mappedStatuses[engine];
              if (mapped) {
                next[engine] = mergeRuntimeStatus(prev[engine], mapped);
                continue;
              }
              if (engine === selectedRuntimeEngine) {
                next[engine] = mergeRuntimeStatus(prev[engine], selectedStatus);
                continue;
              }
              next[engine] = mergeRuntimeStatus(prev[engine], {
                state: "standby",
                detail: idleDetail,
              });
            }
            return next;
          });
        } catch (error: any) {
          const runtimeErrorDetail =
            sanitizeUiText(
              toUserFriendlySystemMessage(
                error?.message || error,
                "Runtime health check failed.",
              ),
            ) || "Runtime health check failed.";

          setSelectedEngineTelemetry((prev) => {
            const existing =
              prev[selectedRuntimeEngine] ?? createSelectedEngineTelemetry();
            return {
              ...prev,
              [selectedRuntimeEngine]: {
                ...existing,
                kind: "error",
                label: "Status",
                detail: runtimeErrorDetail,
                latencyMs: null,
                measuredAtMs: Date.now(),
              },
            };
          });

          setTtsRuntimeStatus((prev) => {
            const next = { ...prev };
            const currentSelected = prev[selectedRuntimeEngine];
            next[selectedRuntimeEngine] = mergeRuntimeStatus(currentSelected, {
              state:
                engineSwitchInProgress === selectedRuntimeEngine
                  ? "starting"
                  : currentSelected?.state === "online"
                    ? "online"
                    : "offline",
              detail: runtimeErrorDetail,
            });
            for (const engine of ENGINE_ORDER) {
              if (engine === selectedRuntimeEngine) continue;
              if (next[engine]?.state !== "checking") continue;
              next[engine] = mergeRuntimeStatus(next[engine], {
                state: "standby",
                detail: idleDetail,
              });
            }
            return next;
          });
        } finally {
          runtimePollRefreshInFlightRef.current = null;
        }
      })();
      runtimePollRefreshInFlightRef.current = inFlight;
      return inFlight;
    },
    [
      managedActiveEngine,
      settings.engine,
      engineSwitchInProgress,
      setSelectedEngineTelemetry,
      setTtsRuntimeStatus,
      toUserFriendlySystemMessage,
      loadMediaBackendService,
    ],
  );

  const { ensureEngineOnline } = useEngineOnline({
    isPrimeEngineAllowed,
    getRuntimeUrlForEngine: (engine: any) =>
      getRuntimeUrlForEngine(engine, settings, isGemRuntimeEngine),
    refreshTtsAccessState,
    normalizeRuntimeUrl,
    refreshEngineVoiceCatalog,
    getEngineVoiceCatalog,
    selectVoiceIdFromCatalog,
    loadMediaBackendService,
    getRuntimeNotConfiguredMessage,
    getRuntimeOfflineMessage,
    showToast,
    refreshTtsRuntimeStatus,
  });

  const { activateTtsEngine } = useEngineActivation({
    hasUnlimitedAccess,
    isPaidBillingPlan,
    walletPaidVfBalance,
    setShowSubscriptionModal,
    showToast,
    isPrimeEngineAllowed,
    getEngineVoiceCatalog,
    getValidVoiceIdForEngine,
    selectVoiceIdFromCatalog,
    ensureEngineOnline,
    cancelRuntimeAutoSelectProbe: () => {},
  });

  const autoAssignCastVoices = useCallback(async () => {
    if (!isStudioMultiSpeakerEnabled) {
      showToast("Enable Multi-Speaker Mode first.", "info");
      return;
    }
    const explicitStudioSpeakers = parseMultiSpeakerScript(String(text || ""));
    if (explicitStudioSpeakers.speakersList.length < 2) {
      showToast(
        'Add at least two speaker-tagged lines like "[Speaker 1]: Dialogue" to use cast auto-assign.',
        "info",
      );
      return;
    }

    const scopedCatalog = getLanguageScopedVoiceCatalog(
      settings.engine,
      activeScriptLanguageCode,
    );
    const catalog =
      scopedCatalog.length > 0
        ? scopedCatalog
        : getEngineVoiceCatalog(settings.engine);
    const effectiveCatalog = isFreeTierUser
      ? catalog.filter(
          (voice) => resolveVoiceAccessTier(settings.engine, voice) === "free",
        )
      : catalog;
    if (!effectiveCatalog.length) {
      showToast("No voices available for auto-assignment.", "error");
      return;
    }

    const sourceScript = String(text || "").trim();
    if (!sourceScript) {
      showToast("Write or paste a script first.", "info");
      return;
    }
    const normalizeStudioSpeakerHeaders = (source: string) => source;
    const canonicalSourceScript = normalizeStudioSpeakerHeaders(sourceScript);
    if (canonicalSourceScript !== sourceScript) {
      setText(canonicalSourceScript);
    }
    setIsAutoAssigningCast(true);
    try {
      const loadGeminiService = () => import("@services/geminiService");
      const { inferSpeakerTraitHintsWithAi } = await loadGeminiService();
      const parsedSource = parseMultiSpeakerScript(canonicalSourceScript);
      const parsedSpeakers = parsedSource.speakersList
        .map((speaker) => String(speaker || "").trim())
        .filter((speaker) => speaker && speaker.toUpperCase() !== "SFX");
      let resolvedSpeakers = [...parsedSpeakers];
      let traitHints: Record<
        string,
        {
          gender?: "Male" | "Female" | "Unknown";
          ageGroup?: "Child" | "Adult" | "Elderly" | "Unknown";
          tone?: "calm" | "energetic" | "serious";
        }
      > = {};

      try {
        const aiAnalysis = await inferSpeakerTraitHintsWithAi(
          canonicalSourceScript,
          settings,
          parsedSpeakers,
        );
        if (aiAnalysis.speakers.length > 0) {
          resolvedSpeakers = aiAnalysis.speakers;
        }
        traitHints = aiAnalysis.traitHints;
      } catch (error) {
        // kept for prod error visibility
        console.warn(
          "[studio-cast] ai speaker detection failed, using local fallback",
          error,
        );
      }

      if (!resolvedSpeakers.length) {
        showToast("No cast speakers found to map.", "info");
        return;
      }

      const autoAssignOptions = {
        speakers: resolvedSpeakers,
        script: canonicalSourceScript,
        voices: effectiveCatalog,
        characterLibrary,
        traitHints,
        ...(settings.speakerMapping
          ? { currentMapping: settings.speakerMapping }
          : {}),
      };
      const { mapping: nextMapping, assignments } =
        refreshStudioSpeakerVoices(autoAssignOptions);

      if (!Object.keys(nextMapping).length) {
        showToast("No cast speakers available to auto-assign.", "info");
        return;
      }

      startTransition(() => {
        setDetectedSpeakers(resolvedSpeakers);
      });

      assignments.forEach(
        ({ speaker, voice, inferredGender, inferredAgeGroup }) => {
          if (BUILT_IN_VOICE_IDS.has(voice.id)) return;
          const existingCharacter = characterLibrary.find(
            (item) => item.name.toLowerCase() === speaker.toLowerCase(),
          );
          updateCharacter({
            id: existingCharacter?.id || crypto.randomUUID(),
            name: speaker,
            voiceId: voice.id,
            gender: voice.gender !== "Unknown" ? voice.gender : inferredGender,
            age:
              resolveVoiceAgeGroup(voice) !== "Unknown"
                ? resolveVoiceAgeGroup(voice)
                : inferredAgeGroup !== "Unknown"
                  ? inferredAgeGroup
                  : "Adult",
            avatarColor: existingCharacter?.avatarColor || "#6366f1",
            description:
              existingCharacter?.description || "Auto-assigned from AI cast",
          });
        },
      );

      setSettings((prev) => ({
        ...prev,
        speakerMapping: nextMapping,
      }));
      const mappedCount = assignments.length;
      const detectedCount = resolvedSpeakers.length;
      showToast(
        `AI refreshed ${detectedCount} speaker${detectedCount === 1 ? "" : "s"} and assigned ${mappedCount} voice${mappedCount === 1 ? "" : "s"}.`,
        "success",
      );
    } finally {
      setIsAutoAssigningCast(false);
    }
  }, [
    activeScriptLanguageCode,
    characterLibrary,
    getEngineVoiceCatalog,
    getLanguageScopedVoiceCatalog,
    isFreeTierUser,
    isStudioMultiSpeakerEnabled,
    resolveVoiceAccessTier,
    settings,
    setText,
    text,
    updateCharacter,
    setIsAutoAssigningCast,
    setSettings,
    setDetectedSpeakers,
    showToast,
  ]);

  const studioVoiceOptions = useMemo(() => {
    return getEngineVoiceCatalog(settings.engine);
  }, [getEngineVoiceCatalog, settings.engine]);

  const castVoiceOptions = useMemo(() => {
    return getEngineVoiceCatalog(settings.engine);
  }, [getEngineVoiceCatalog, settings.engine]);

  const galleryVoicePool = useMemo(() => {
    return getEngineVoiceCatalog(settings.engine);
  }, [getEngineVoiceCatalog, settings.engine]);

  const castSpeakers = useMemo(() => {
    return parseMultiSpeakerScript(text).speakersList;
  }, [text]);

  return {
    isFreeTierUser,
    isPaidBillingPlan,
    walletMonthlyFree,
    walletMonthlyFreeLimit,
    walletPaidVfBalance,
    walletPaid,
    currentEngineSpendable,
    currentEngineVfRate,
    maxCharsPerGeneration,
    activePlanLabel,
    activeScriptLanguageCode,
    requireSignedInForAiTool,
    hasSessionIdentity,
    hasAdminConsoleAccess,
    toUserFriendlySystemMessage,
    normalizeRuntimeErrorMessage,
    isAuthOrProfileBlockingMessage,
    isTokenTimingAuthMessage,
    mapTtsAccessBlockReason,
    probeProtectedTtsAccess,
    refreshTtsAccessState,
    syncRuntimeBlockedStateFromError,
    getEngineVoiceCatalog,
    getVoiceById,
    getValidVoiceIdForEngine,
    selectVoiceIdFromCatalog,
    refreshEngineVoiceCatalog,
    getLanguageScopedVoiceCatalog,
    findSpeakerMappingKey,
    upsertSpeakerVoiceMapping,
    autoAssignCastVoices,
    studioVoiceOptions,
    castVoiceOptions,
    galleryVoicePool,
    castSpeakers,
    isPrimeEngineAllowed,
    viewportMode,
    isPhone,
    showToast,
    ensureEngineOnline,
    activateTtsEngine,
    refreshTtsRuntimeStatus,
  };
}
