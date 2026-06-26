import React, {
  Suspense,
  lazy,
  useState,
  useRef,
  useEffect,
  useMemo,
  useCallback,
} from "react";
import { useLocation, useNavigate } from "react-router";
import { useUser } from "@/contexts/UserContext";
import { useNotifications } from "@/shared/notifications/NotificationProvider";
import { useUiStore } from "@/features/workspace/stores/useUiStore";
import { useStudioStore } from "@/features/studio/stores/useStudioStore";
import { useAudioStore } from "@/features/studio/stores/useAudioStore";
import { useCharacterUIStore } from "@/features/characters/stores/useCharacterStore";
import { useBillingStore } from "@/features/billing/stores/useBillingStore";
import { useShallow } from "zustand/react/shallow";
import { WorkspaceTab as Tab } from "@/features/workspace/model/tabs";
import { STORAGE_KEYS } from "@/shared/storage/keys";
import {
  writeStorageJson,
  writeStorageString,
} from "@/shared/storage/localStore";
import { resolveHistoryVoiceLabel } from "@/shared/voices/historyVoiceLabel";
import {
  normalizeSpeakerMapKey,
  resolveTokenPackDiscountPercent,
  normalizeSpeakerHeaderScript,
  normalizePlanToken,
  resolveWorkspaceTabFromPathname,
} from "./mainAppHelpers";
import { resolveLoginPath, APP_ROUTE_PATHS } from "../navigation";
import { useBillingActions } from "@/features/billing/hooks/useBillingActions";
import { formatInr } from "./mainAppHelpers";
import { resolvePublicVoiceLabel } from "@/shared/voices/voicePublicName";
import {
  resolveVoiceDisplayLabel,
  resolveVoiceDisplayMeta,
  resolveVoicePersonaLabel,
  resolveVoiceAccessTier,
  resolveVoiceCountry,
  isVoiceLockedForFreeTier,
} from "./studioVoiceLogic";

import { useWorkspaceViewport } from "@/shared/ui/useWorkspaceViewport";

// Import hooks
import { useWorkspaceHelpers } from "./hooks/useWorkspaceHelpers";
import { useTtsRequest } from "@/features/studio/hooks/useTtsRequest";
import { useStudioGenerate } from "@/features/studio/hooks/useStudioGenerate";
import { useVoicePreview } from "@/features/voices/hooks/useVoicePreview";
import { useCharacterManagement } from "@/features/characters/hooks/useCharacterManagement";
import { useAiTools } from "@/features/studio/hooks/useAiTools";
import { useTranslation } from "@/features/studio/hooks/useTranslation";
import { useAssistant } from "@/features/assistant/hooks/useAssistant";
import { useCharacterLibrary } from "./hooks/useCharacterLibrary";

// Import UI components
import { MobileNavDrawer } from "@/features/workspace/ui/MobileNavDrawer";
import { WorkspaceHeader } from "@/features/workspace/ui/WorkspaceHeader";
import { SidebarRail } from "@/features/workspace/ui/SidebarRail";
import { StudioWorkspaceView } from "@/features/studio/ui/StudioWorkspaceView";
import { V2RightPanel } from "@/features/studio/ui/V2RightPanel";
import {
  getEngineLabel,
  getEngineDescription,
  getEngineRateLabel,
  getEngineCharsPerVfLabel,
  getRuntimeStateLabel,
  getRuntimeStateClasses,
} from "./studioRuntimeLogic";
import { Skeleton } from "@/ui/Skeleton";
import { RouteLoadingShell } from "@/ui/RouteLoadingShell";

// Skeleton fallback helpers (inline Suspense loaders)
function VoiceCardSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 w-full">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl border border-[color:var(--vf-border)]/40 p-4 bg-[color:var(--vf-surface)]/30 backdrop-blur-md flex flex-col gap-3.5"
          style={{ height: '144px' }}
        >
          <div className="flex items-center gap-3">
            <Skeleton variant="circle" className="h-10 w-10 shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3 w-1/3" />
              <Skeleton className="h-2 w-1/2 opacity-70" />
            </div>
          </div>
          <div className="space-y-1.5 mt-2">
            <Skeleton className="h-2 w-5/6" />
            <Skeleton className="h-2 w-4/6" />
          </div>
        </div>
      ))}
    </div>
  );
}

function CardSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="grid gap-4 w-full">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl border border-[color:var(--vf-border)]/40 p-4 bg-[color:var(--vf-surface)]/30 backdrop-blur-md flex flex-col gap-3"
        >
          <div className="flex items-center gap-3">
            <Skeleton variant="rect" className="h-16 w-16" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-3/4 opacity-70" />
            </div>
          </div>
          <div className="space-y-1.5 mt-2">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-5/6" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-2 w-full">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-lg border border-[color:var(--vf-border)]/40 p-3 bg-[color:var(--vf-surface)]/30 backdrop-blur-md flex items-center gap-3"
        >
          <Skeleton variant="circle" className="h-8 w-8 shrink-0" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-2 w-2/3 opacity-70" />
          </div>
        </div>
      ))}
    </div>
  );
}

// Lazy loaded components
const BillingCenter = lazy(() =>
  import("@/features/billing/AppBillingPage").then((m) => ({
    default: m.BillingCenter,
  })),
);
const AdminTabContent = lazy(() =>
  import("@/features/admin/components/AdminTabContent").then((m) => ({
    default: m.AdminTabContent,
  })),
);
const VoicesWorkspace = lazy(() =>
  import("@/features/voices/VoicesWorkspace").then((m) => ({
    default: m.VoicesWorkspace,
  })),
);
const WorkspaceModals = lazy(() =>
  import("./components/WorkspaceModals").then((m) => ({
    default: m.WorkspaceModals,
  })),
);

const LiveWallpaper = lazy(() =>
  import("@/components/LiveWallpaper").then((m) => ({
    default: m.LiveWallpaper,
  })),
);

export function MainApp() {
  const navigate = useNavigate();
  const location = useLocation();
  const pathname = location.pathname;

  const router = useMemo(
    () => ({
      push: (url: string) => navigate(url),
      replace: (url: string) => navigate(url, { replace: true }),
    }),
    [navigate],
  );

  // Unified helpers
  const helpers = useWorkspaceHelpers();

  // Local Layout States
  const { isPhone } = useWorkspaceViewport();
  const [v2RightActiveTab, setV2RightActiveTab] = useState<
    "voices" | "presets" | "settings" | "mix" | "translate" | "history"
  >("voices");
  const [v2RightPanelOpen, setV2RightPanelOpen] = useState(false);

  // Automatically collapse right panel on mobile viewports
  useEffect(() => {
    if (isPhone) {
      setV2RightPanelOpen(false);
    }
  }, [isPhone, setV2RightPanelOpen]);
  const [v2Stability, setV2Stability] = useState(0.75);
  const [v2HeaderEngineDropdownOpen, setV2HeaderEngineDropdownOpen] =
    useState(false);
  const v2HeaderEngineDropdownRef = useRef<HTMLDivElement>(null);
  const [v2StyleExaggeration, setV2StyleExaggeration] = useState(0.85);
  const [v2BgMusicVolume, setV2BgMusicVolume] = useState(25);
  const [v2DeletedHistoryIds, setV2DeletedHistoryIds] = useState<string[]>([]);
  const [v2DockStatus, setV2DockStatus] = useState<
    "idle" | "generating" | "playing" | "paused" | "error"
  >("idle");
  const [isBillingModalOpen, setIsBillingModalOpen] = useState(false);
  const [showTour, setShowTour] = useState(false);

  // Audio/Studio Refs
  const audioPlayerRef = useRef<any>(null);
  const studioImportInputRef = useRef<HTMLInputElement>(null);
  const customMusicTrackInputRef = useRef<HTMLInputElement>(null);
  const seenLiveChunkKeysRef = useRef<Set<string>>(new Set());
  const voiceCloneTargetRef = useRef<any>(null);

  const [playerState, setPlayerState] = useState({
    isPlaying: false,
    isBuffering: false,
    currentTime: 0,
    duration: 0,
    isDownloading: false,
    isSavingToDrive: false,
    driveNotice: "",
    driveNoticeTone: "success" as "success" | "error",
  });

  const [v2Presets, setV2Presets] = useState<any[]>([
    {
      id: "hero",
      name: "Dramatic Narrator",
      voiceId: "v3",
      speed: 1.1,
      pitch: "Medium",
    },
    {
      id: "calm",
      name: "Calm Storyteller",
      voiceId: "v4",
      speed: 0.95,
      pitch: "Low",
    },
  ]);

  // Context & Stores
  const {
    user,
    clonedVoices,
    characterLibrary,
    stats,
    signOutUser,
    refreshEntitlements,
    history,
    hasUnlimitedAccess,
    isAdmin,
    setShowSubscriptionModal,
  } = useUser();
  const { emit, unreadCount, setCenterOpen, prefs, setPrefs } =
    useNotifications();
  const {
    activeTab,
    setActiveTab,
    isMobileMenuOpen,
    setIsMobileMenuOpen,
    setShowSettings,
    initialAdminOpsTab,
    resolvedTheme,
    uiTheme,
    setUiTheme,
    uiBrandTheme,
    setUiBrandTheme,
    uiFontScale,
    setUiFontScale,
    showSettings,
    setResolvedTheme,
    uiMotionLevel,
    setUiMotionLevel,
    uiStaticMode,
    setUiStaticMode,
  } = useUiStore(
    useShallow((s) => ({
      activeTab: s.activeTab,
      setActiveTab: s.setActiveTab,
      isMobileMenuOpen: s.isMobileMenuOpen,
      setIsMobileMenuOpen: s.setIsMobileMenuOpen,
      setShowSettings: s.setShowSettings,
      initialAdminOpsTab: s.initialAdminOpsTab,
      resolvedTheme: s.resolvedTheme,
      uiTheme: s.uiTheme,
      setUiTheme: s.setUiTheme,
      uiBrandTheme: s.uiBrandTheme,
      setUiBrandTheme: s.setUiBrandTheme,
      uiFontScale: s.uiFontScale,
      setUiFontScale: s.setUiFontScale,
      showSettings: s.showSettings,
      setResolvedTheme: s.setResolvedTheme,
      uiMotionLevel: s.uiMotionLevel,
      setUiMotionLevel: s.setUiMotionLevel,
      uiStaticMode: s.uiStaticMode,
      setUiStaticMode: s.setUiStaticMode,
    }))
  );
  const {
    settings,
    setSettings,
    isGenerating,
    progress,
    text,
    setText,
    setStudioRailTab,
    isStudioEditorFullscreen,
    setIsStudioEditorFullscreen,
    studioEditorMode,
    setStudioEditorMode,
    studioDirectorPreview,
    setStudioDirectorPreview,
    customMusicTrackUpload,
    setCustomMusicTrackUpload,
    targetLang,
    setTargetLang,
    isAiWriting,
    setIsAiWriting,
    isStudioImporting,
    detectedLang,
    detectedSpeakers,
    previewState,
    setPreviewState,
    ttsRuntimeStatus,
    engineSwitchInProgress,
    managedActiveEngine,
    ttsAccessState,
  } = useStudioStore(
    useShallow((s) => ({
      settings: s.settings,
      setSettings: s.setSettings,
      isGenerating: s.isGenerating,
      progress: s.progress,
      text: s.text,
      setText: s.setText,
      setStudioRailTab: s.setStudioRailTab,
      isStudioEditorFullscreen: s.isStudioEditorFullscreen,
      setIsStudioEditorFullscreen: s.setIsStudioEditorFullscreen,
      studioEditorMode: s.studioEditorMode,
      setStudioEditorMode: s.setStudioEditorMode,
      studioDirectorPreview: s.studioDirectorPreview,
      setStudioDirectorPreview: s.setStudioDirectorPreview,
      customMusicTrackUpload: s.customMusicTrackUpload,
      setCustomMusicTrackUpload: s.setCustomMusicTrackUpload,
      targetLang: s.targetLang,
      setTargetLang: s.setTargetLang,
      isAiWriting: s.isAiWriting,
      setIsAiWriting: s.setIsAiWriting,
      isStudioImporting: s.isStudioImporting,
      detectedLang: s.detectedLang,
      detectedSpeakers: s.detectedSpeakers,
      previewState: s.previewState,
      setPreviewState: s.setPreviewState,
      ttsRuntimeStatus: s.ttsRuntimeStatus,
      engineSwitchInProgress: s.engineSwitchInProgress,
      managedActiveEngine: s.managedActiveEngine,
      ttsAccessState: s.ttsAccessState,
    }))
  );
  const {
    generatedAudioUrl,
    audioPlayerAutoplayNonce,
    audioPlayerSessionKey,
    liveAudioChunks,
    setLiveAudioChunks,
    studioQueueState,
  } = useAudioStore(
    useShallow((s) => ({
      generatedAudioUrl: s.generatedAudioUrl,
      audioPlayerAutoplayNonce: s.audioPlayerAutoplayNonce,
      audioPlayerSessionKey: s.audioPlayerSessionKey,
      liveAudioChunks: s.liveAudioChunks,
      setLiveAudioChunks: s.setLiveAudioChunks,
      studioQueueState: s.studioQueueState,
    }))
  );
  const {
    speakerVcReferenceMap,
    setSpeakerVcReferenceMap,
    isVoiceCloneModalOpen,
    setIsVoiceCloneModalOpen,
    voiceCloneTarget,
    setVoiceCloneTarget,
    isAutoAssigningCast,
  } = useCharacterUIStore(
    useShallow((s) => ({
      speakerVcReferenceMap: s.speakerVcReferenceMap,
      setSpeakerVcReferenceMap: s.setSpeakerVcReferenceMap,
      isVoiceCloneModalOpen: s.isVoiceCloneModalOpen,
      setIsVoiceCloneModalOpen: s.setIsVoiceCloneModalOpen,
      voiceCloneTarget: s.voiceCloneTarget,
      setVoiceCloneTarget: s.setVoiceCloneTarget,
      isAutoAssigningCast: s.isAutoAssigningCast,
    }))
  );
  const {
    couponCode,
    setCouponCode,
    setIsRedeemingCoupon,
    setIsBuyingTokenPack,
    selectedTokenPack,
  } = useBillingStore(
    useShallow((s) => ({
      couponCode: s.couponCode,
      setCouponCode: s.setCouponCode,
      setIsRedeemingCoupon: s.setIsRedeemingCoupon,
      setIsBuyingTokenPack: s.setIsBuyingTokenPack,
      selectedTokenPack: s.selectedTokenPack,
    }))
  );

  const isGuestSession = Boolean(
    String(user.email || "")
      .trim()
      .toLowerCase() === "guest@voiceflow.local",
  );
  const tokenPackDiscountPercent = resolveTokenPackDiscountPercent(
    normalizePlanToken(stats.planName),
    stats.limits?.tokenPackDiscountPercent || 0,
  );

  // Sub-hooks Setup
  const ttsRequest = useTtsRequest(helpers.isFreeTierUser);
  const characterLibraryHook = useCharacterLibrary();

  const studioGenerate = useStudioGenerate({
    ...helpers,
    ...ttsRequest,
    isStudioQueueModeEnabled: false,
    isStudioMultiSpeakerEnabled: settings.multiSpeakerEnabled === true,
    setStudioRailTab,
    studioDirectorPreview,
    setLiveAudioChunks,
    seenLiveChunkKeysRef,
  });

  const voicePreview = useVoicePreview({
    ...helpers,
    ...ttsRequest,
    normalizeRuntimeUrl: (url) => (url || "").trim().replace(/\/+$/, ""),
    isGemRuntimeEngine: (engine) => engine === "PRIME" || engine === "VECTOR",
    loadGeminiService: () => import("@services/geminiService"),
    audioBufferToWav: (buffer) => new Blob(),
  });

  const characterManagement = useCharacterManagement(helpers.showToast);

  const aiTools = useAiTools({
    ...helpers,
    ...ttsRequest,
    text,
    setText,
    settings,
    setSettings,
    isAiWriting,
    setIsAiWriting,
    studioDirectorModeState: {},
    setStudioDirectorPreview,
    setStudioEditorMode,
    setDetectedSpeakers: () => {},
    syncCast: () => {},
    characterLibrary,
    setIsStudioImporting: () => {},
    toUserFriendlySystemMessage: helpers.toUserFriendlySystemMessage,
    setCustomMusicTrackUploadManaged: setCustomMusicTrackUpload,
    customMusicTrackInputRef,
    loadGeminiService: () => import("@services/geminiService"),
  });

  const translation = useTranslation({
    ...helpers,
    text,
    setText,
    targetLang,
    settings,
    setIsAiWriting,
    loadGeminiService: () => import("@services/geminiService"),
  });

  const assistant = useAssistant({
    ...helpers,
    loadGeminiService: () => import("@services/geminiService"),
  });

  const billingActions = useBillingActions({
    baseUrl: "/api/v2",
    returnPath:
      typeof window !== "undefined" ? window.location.pathname : "/app/studio",
  });

  // Derived variables
  const v2HistoryItems = useMemo(() => {
    return (history || []).map((item: any) => {
      const voiceLabel = resolveHistoryVoiceLabel(item);
      const timestampString = item.timestamp
        ? new Date(Number(item.timestamp)).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })
        : "";
      return {
        id: item.id || "",
        text: item.text || "",
        voiceName: voiceLabel,
        timestamp: timestampString,
        duration: item.duration || "0:24",
        audioUrl: item.audioUrl || "",
      };
    });
  }, [history]);

  useEffect(() => {
    voiceCloneTargetRef.current = voiceCloneTarget;
  }, [voiceCloneTarget]);

  // Settings sync effect
  useEffect(() => {
    if (user.uid) {
      writeStorageJson(STORAGE_KEYS.settings, settings);
    }
  }, [user.uid, settings]);

  // Delegated cursor glow handler for premium SaaS hover effects
  useEffect(() => {
    if (typeof window === "undefined") return;
    let rafId: number | null = null;

    const handleMouseMove = (e: MouseEvent) => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        const targets = document.querySelectorAll(
          ".vf-glow-card, .vf-glow-border",
        );
        targets.forEach((el) => {
          const rect = el.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          // Performance safeguard: only compute custom style updates if the cursor is relatively close to the component box
          if (
            x >= -100 &&
            x <= rect.width + 100 &&
            y >= -100 &&
            y <= rect.height + 100
          ) {
            (el as HTMLElement).style.setProperty("--mouse-x", `${x}px`);
            (el as HTMLElement).style.setProperty("--mouse-y", `${y}px`);
          }
        });
        rafId = null;
      });
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  // Sync URL pathname with active tab in UI store
  useEffect(() => {
    const nextTab = resolveWorkspaceTabFromPathname(pathname);
    if (nextTab && nextTab !== activeTab) {
      setActiveTab(nextTab);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, activeTab]);

  const openBillingCenter = useCallback(() => {
    if (helpers.hasSessionIdentity && !isGuestSession) {
      setIsMobileMenuOpen(false);
      setIsBillingModalOpen(true);
      return;
    }
    writeStorageString(STORAGE_KEYS.authIntent, "login");
    setIsMobileMenuOpen(false);
    const returnPathWithBillingOpen = `/app/studio?billing_open=1`;
    router.push(resolveLoginPath("login", returnPathWithBillingOpen));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [helpers.hasSessionIdentity, isGuestSession]);

  const handleSignOut = async () => {
    try {
      await signOutUser();
      setIsMobileMenuOpen(false);
      navigate('/app/login');
      helpers.showToast("Signed out successfully.", "success");
    } catch (error: any) {
      helpers.showToast(error?.message || "Sign out failed.", "error");
    }
  };

  const handleRedeemCoupon = async () => {
    const code = couponCode.trim();
    if (!code) return;
    setIsRedeemingCoupon(true);
    try {
      const result = await billingActions.redeemWalletCoupon(code);
      setCouponCode("");
      helpers.showToast(
        `Coupon applied: +${result.creditedVf.toLocaleString()} VF`,
        "success",
      );
      await refreshEntitlements();
    } catch (error: any) {
      helpers.showToast(error?.message || "Coupon redeem failed.", "error");
    } finally {
      setIsRedeemingCoupon(false);
    }
  };

  const handleBuyTokenPack = async () => {
    setIsBuyingTokenPack(true);
    try {
      const result =
        await billingActions.startTokenPackCheckout(selectedTokenPack);
      await billingActions.launchCheckout(result, {
        onSuccess: () => {
          router.push(`/app/profile?billing=success`);
        },
        onDismiss: () => {
          setIsBuyingTokenPack(false);
        },
      });
      if (
        Number.isFinite(result.packVf) &&
        Number.isFinite(result.finalAmountInr)
      ) {
        const checkoutDiscount = Math.max(
          0,
          Number(result.discountPercent ?? tokenPackDiscountPercent),
        );
        helpers.showToast(
          `Checkout: ${(result.packVf || 0).toLocaleString()} VF for ${formatInr(result.finalAmountInr || 0)}${checkoutDiscount > 0 ? ` after ${checkoutDiscount}% plan savings` : ""}.`,
          "info",
        );
      }
    } catch (error: any) {
      helpers.showToast(
        error?.message || "Could not start token pack checkout.",
        "error",
      );
    } finally {
      setIsBuyingTokenPack(false);
    }
  };

  const enableStudioMultiSpeaker = useCallback(() => {
    setSettings((prev) =>
      prev.multiSpeakerEnabled === false
        ? { ...prev, multiSpeakerEnabled: true }
        : prev,
    );
    setStudioRailTab("cast");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleStudioMultiSpeaker = useCallback(() => {
    if (settings.multiSpeakerEnabled) {
      setSettings((prev) => ({ ...prev, multiSpeakerEnabled: false }));
      setStudioRailTab("voice");
      return;
    }
    setSettings((prev) => ({ ...prev, multiSpeakerEnabled: true }));
    setStudioRailTab("cast");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.multiSpeakerEnabled]);

  const openVoiceConversionForVoiceId = useCallback(
    (voiceId: string, speakerName?: string, characterId?: string) => {
      enableStudioMultiSpeaker();
      const voice = helpers.getVoiceById(voiceId);
      const sourceVoiceLabel = voice
        ? resolvePublicVoiceLabel(
            voice.name,
            voice.geminiVoiceName,
            voice.id,
          ) || voice.name
        : String(speakerName || "Selected speaker").trim() ||
          "Selected speaker";
      setVoiceCloneTarget({
        voiceId,
        speakerName: speakerName ? String(speakerName).trim() : undefined,
        characterId,
        sourceVoiceLabel,
        sourceVoiceEngine: String(
          voice?.engine || settings.engine || "",
        ).trim(),
        sourceVoiceUrl: "",
        sourceVoiceUrlNeedsCleanup: false,
      });
      setIsVoiceCloneModalOpen(true);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enableStudioMultiSpeaker, helpers.getVoiceById, settings.engine],
  );

  const handleVoiceCloneCreated = useCallback(
    (result: any) => {
      const target = voiceCloneTargetRef.current;
      const speakerName = String(target?.speakerName || "").trim();
      if (!speakerName) {
        setIsVoiceCloneModalOpen(false);
        helpers.showToast("Reference audio saved for this session.", "success");
        return;
      }
      const speakerKey = normalizeSpeakerMapKey(speakerName);
      if (!speakerKey) {
        setIsVoiceCloneModalOpen(false);
        helpers.showToast("Reference audio saved for this session.", "success");
        return;
      }
      const nextReference = {
        referenceArtifactId:
          String(result.referenceArtifactId || "").trim() || undefined,
        referenceAudioUrl: String(result.referenceAudioUrl || "").trim(),
        referenceAudioName:
          String(result.referenceAudioName || "reference.wav").trim() ||
          "reference.wav",
        sourceVoiceId: String(
          result.sourceVoiceId || target?.voiceId || "",
        ).trim(),
        sourceVoiceName: String(
          result.sourceVoiceName || target?.sourceVoiceLabel || speakerName,
        ).trim(),
        sourceVoiceEngine: String(
          result.sourceVoiceEngine ||
            target?.sourceVoiceEngine ||
            settings.engine ||
            "",
        ).trim(),
        consumedVcUnits: Math.max(0, Number(result.consumedVcUnits || 0)),
        updatedAt: Date.now(),
      };
      const existingReference = speakerVcReferenceMap[speakerKey];
      setSpeakerVcReferenceMap((prev: any) => ({
        ...prev,
        [speakerKey]: nextReference,
      }));
      setIsVoiceCloneModalOpen(false);
      helpers.showToast(
        existingReference
          ? `Reference audio updated for ${speakerName}.`
          : `Reference audio added for ${speakerName}.`,
        "success",
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings.engine, helpers.showToast, speakerVcReferenceMap],
  );

  const handleApplyPreset = (preset: any) => {
    setSettings((prev) => ({
      ...prev,
      voiceId: preset.voiceId,
      speed: preset.speed,
      pitch: preset.pitch as any,
    }));
    setV2RightActiveTab("settings");
  };

  const handleStudioImportInputChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      await aiTools.handleStudioImportFiles(files);
    }
  };

  const liveWallpaperMode =
    uiMotionLevel === "off"
      ? "saver"
      : uiMotionLevel === "balanced"
        ? "balanced"
        : "quality";
  const showLiveWallpaper =
    !uiStaticMode && (uiBrandTheme === "vflow" || activeTab === Tab.STUDIO);

  return (
    <div
      data-studio-v2="true"
      className="fixed inset-0 h-[100dvh] w-full bg-[image:var(--vf-brand-backdrop)] text-[color:var(--vf-text)] flex flex-col overflow-hidden select-none"
    >
      {showLiveWallpaper && <LiveWallpaper mode={liveWallpaperMode} />}
      <MobileNavDrawer
        isPhone={helpers.isPhone}
        isMobileMenuOpen={isMobileMenuOpen}
        setIsMobileMenuOpen={setIsMobileMenuOpen}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        hasAdminConsoleAccess={helpers.hasAdminConsoleAccess}
        router={router}
        setShowSettings={setShowSettings}
      />
      <WorkspaceHeader
        isPhone={helpers.isPhone}
        isMobileMenuOpen={isMobileMenuOpen}
        setIsMobileMenuOpen={setIsMobileMenuOpen}
        engineSwitchInProgress={engineSwitchInProgress || false}
        settings={settings}
        activateTtsEngine={helpers.activateTtsEngine}
        isGenerating={isGenerating}
        hasUnlimitedAccess={hasUnlimitedAccess}
        currentEngineSpendable={helpers.currentEngineSpendable}
        walletMonthlyFree={helpers.walletMonthlyFree}
        walletMonthlyFreeLimit={helpers.walletMonthlyFreeLimit}
        walletPaid={helpers.walletPaid}
        vcSpendableBalance={stats.wallet?.vcSpendableBalance}
        activePlanLabel={helpers.activePlanLabel}
        openBillingCenter={openBillingCenter}
        unreadCount={unreadCount}
        setCenterOpen={setCenterOpen}
        v2HeaderEngineDropdownOpen={v2HeaderEngineDropdownOpen}
        setV2HeaderEngineDropdownOpen={setV2HeaderEngineDropdownOpen}
        v2HeaderEngineDropdownRef={v2HeaderEngineDropdownRef}
        showToast={helpers.showToast}
        activeGenerationEngine={settings.engine}
        setShowSettings={setShowSettings}
        v2RightPanelOpen={v2RightPanelOpen}
      />
      <div className="flex-1 flex flex-row w-full h-[calc(100dvh-52px)] overflow-hidden relative">
        <SidebarRail
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          hasAdminConsoleAccess={helpers.hasAdminConsoleAccess}
          router={router}
          setShowSettings={setShowSettings}
        />
        <div
          key={activeTab}
          className="flex-1 h-full overflow-y-auto flex flex-col z-10 relative bg-[color:var(--vf-bg)] studio-scrollbar vf-workspace-panel pb-16 md:pb-0"
          style={
            activeTab === Tab.STUDIO
              ? {
                  paddingRight: isPhone
                    ? "0rem"
                    : v2RightPanelOpen
                      ? "26rem"
                      : "4rem",
                }
              : undefined
          }
        >
          {activeTab === Tab.STUDIO && (
            <StudioWorkspaceView
              studioImportInputRef={studioImportInputRef}
              handleStudioImportInputChange={handleStudioImportInputChange}
              studioDirectorPreview={studioDirectorPreview}
              handleApplyStudioDirectorPreview={() => {
                if (studioDirectorPreview?.previewText) {
                  setText(studioDirectorPreview.previewText);
                }
                setStudioDirectorPreview(null);
              }}
              handleDiscardStudioDirectorPreview={() =>
                setStudioDirectorPreview(null)
              }
              text={text}
              setText={setText}
              studioEditorMode={studioEditorMode}
              castSpeakers={helpers.castSpeakers}
              normalizeStudioSpeakerHeaders={(s) =>
                normalizeSpeakerHeaderScript(String(s || ""))
              }
              STUDIO_EDITOR_HARD_CAP={8000}
              handleDirectorAI={aiTools.handleDirectorAI}
              isAiWriting={isAiWriting}
              showToast={helpers.showToast}
              setStudioEditorMode={setStudioEditorMode}
              isStudioEditorFullscreen={isStudioEditorFullscreen}
              setIsStudioEditorFullscreen={setIsStudioEditorFullscreen}
              handleProofread={aiTools.handleProofread}
              detectedLang={detectedLang || ""}
              isStudioImporting={isStudioImporting}
              setGeneratedAudioUrlManaged={
                ttsRequest.setGeneratedAudioUrlManaged
              }
              maxCharsPerGeneration={helpers.maxCharsPerGeneration}
              isStudioQueueModeEnabled={false}
              setStudioQueueModeEnabled={() => {}}
              isGenerating={isGenerating}
              studioQueueState={studioQueueState}
              isStudioMultiSpeakerEnabled={
                settings.multiSpeakerEnabled === true
              }
              setStudioRailTab={setStudioRailTab}
              toggleStudioMultiSpeaker={toggleStudioMultiSpeaker}
              isPhone={helpers.isPhone}
              v2RightActiveTab={v2RightActiveTab}
              setV2RightActiveTab={setV2RightActiveTab}
              v2RightPanelOpen={v2RightPanelOpen}
              setV2RightPanelOpen={setV2RightPanelOpen}
              playerState={playerState}
              generatedAudioUrl={generatedAudioUrl}
              progress={progress}
              audioPlayerRef={audioPlayerRef}
              handleGenerate={studioGenerate.handleGenerate}
              handleCancelGeneration={studioGenerate.handleCancelGeneration}
              generationTiming={null}
              audioPlayerSessionKey={audioPlayerSessionKey}
              liveAudioChunks={liveAudioChunks}
              settings={settings}
              audioPlayerAutoplayNonce={audioPlayerAutoplayNonce}
              setPlayerState={setPlayerState}
              setLiveAudioChunks={setLiveAudioChunks}
              seenLiveChunkKeysRef={seenLiveChunkKeysRef}
              syncActiveGatewayIds={ttsRequest.syncActiveGatewayIds}
              activeGenerationEngine={settings.engine}
            />
          )}
          {activeTab === Tab.VOICE_CLONING && (
            <Suspense
              fallback={<VoiceCardSkeleton count={6} />}
            >
              <VoicesWorkspace
                layoutMode={helpers.viewportMode}
                backendBaseUrl="/api/v2"
                selectedEngine={settings.engine}
                characterLibrary={characterLibrary}
                clonedVoices={clonedVoices}
                galleryVoicePool={helpers.galleryVoicePool}
                previewState={previewState}
                createCharacterDraft={(presetVoiceId) =>
                  characterLibraryHook.handleCreateCharacterDraft(
                    presetVoiceId,
                    helpers.getValidVoiceIdForEngine,
                    helpers.getEngineVoiceCatalog,
                  )
                }
                onPreviewCharacter={voicePreview.handlePreviewCharacter}
                onPreviewVoice={voicePreview.handleVoicePreview}
                onSaveCharacter={characterManagement.handleSaveCharacter}
                onDeleteCharacter={characterManagement.handleDeleteCharacter}
                onToast={helpers.showToast}
                onRequireUpgrade={() => {}}
                resolveVoiceDisplayLabel={resolveVoiceDisplayLabel}
                resolveVoiceDisplayMeta={resolveVoiceDisplayMeta}
                resolveVoicePersonaLabel={resolveVoicePersonaLabel}
                resolveVoiceAccessTier={resolveVoiceAccessTier}
                resolveVoiceCountry={resolveVoiceCountry}
                isVoiceLockedForFreeTier={(engine, voice) =>
                  isVoiceLockedForFreeTier(
                    helpers.isFreeTierUser,
                    engine,
                    voice,
                  )
                }
              />
            </Suspense>
          )}
          {activeTab === Tab.ADMIN && helpers.hasAdminConsoleAccess && (
            <Suspense fallback={<ListSkeleton count={5} />}>
              <AdminTabContent
                adminApiBaseUrl="/api/v2/admin"
                onToast={helpers.showToast}
                onRefreshEntitlements={refreshEntitlements}
                initialOpsTab={initialAdminOpsTab}
              />
            </Suspense>
          )}
        </div>
      </div>
      {activeTab === Tab.STUDIO && (
        <V2RightPanel
          v2RightPanelOpen={v2RightPanelOpen}
          setV2RightPanelOpen={setV2RightPanelOpen}
          v2RightActiveTab={v2RightActiveTab}
          setV2RightActiveTab={setV2RightActiveTab}
          settings={settings}
          setSettings={setSettings}
          previewState={previewState}
          galleryVoicePool={helpers.galleryVoicePool}
          handleVoicePreview={voicePreview.handleVoicePreview}
          isStudioMultiSpeakerEnabled={settings.multiSpeakerEnabled === true}
          characterLibrary={characterLibrary}
          openVoiceConversionForVoiceId={openVoiceConversionForVoiceId}
          studioVoiceOptions={helpers.studioVoiceOptions}
          castSpeakers={helpers.castSpeakers}
          castVoiceOptions={helpers.castVoiceOptions}
          speakerVcReferenceMap={speakerVcReferenceMap}
          upsertSpeakerVoiceMapping={helpers.upsertSpeakerVoiceMapping}
          isAutoAssigningCast={isAutoAssigningCast}
          autoAssignCastVoices={helpers.autoAssignCastVoices}
          v2Presets={v2Presets}
          setV2Presets={setV2Presets}
          handleApplyPreset={handleApplyPreset}
          v2Stability={v2Stability}
          setV2Stability={setV2Stability}
          v2StyleExaggeration={v2StyleExaggeration}
          setV2StyleExaggeration={setV2StyleExaggeration}
          v2BgMusicVolume={v2BgMusicVolume}
          setV2BgMusicVolume={setV2BgMusicVolume}
          customMusicTrackUpload={customMusicTrackUpload}
          setCustomMusicTrackUploadManaged={setCustomMusicTrackUpload}
          text={text}
          setText={setText}
          v2HistoryItems={v2HistoryItems}
          v2DeletedHistoryIds={v2DeletedHistoryIds}
          setV2DeletedHistoryIds={setV2DeletedHistoryIds}
          setGeneratedAudioUrlManaged={ttsRequest.setGeneratedAudioUrlManaged}
          setV2DockStatus={setV2DockStatus}
          activateTtsEngine={helpers.activateTtsEngine}
        />
      )}
      <Suspense fallback={<RouteLoadingShell label="Loading workspace…" />}>
        <WorkspaceModals
          showTour={showTour}
          setShowTour={setShowTour}
          isBillingModalOpen={isBillingModalOpen}
          setIsBillingModalOpen={setIsBillingModalOpen}
          handleVoiceCloneCreated={handleVoiceCloneCreated}
          helpers={helpers}
        />
      </Suspense>
    </div>
  );
}
