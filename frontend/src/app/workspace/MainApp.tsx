/* eslint-disable react-hooks/exhaustive-deps */
'use client';

import React, { Suspense, lazy, useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useUser } from '@/contexts/UserContext';
import { useNotifications } from '@/shared/notifications/NotificationProvider';
import { useUiStore } from '@/features/workspace/stores/useUiStore';
import { useStudioStore } from '@/features/studio/stores/useStudioStore';
import { useAudioStore } from '@/features/studio/stores/useAudioStore';
import { useCharacterStore } from '@/features/workspace/stores/useCharacterStore';
import { useBillingStore } from '@/features/billing/stores/useBillingStore';
import { useAssistantStore } from '@/features/assistant/stores/useAssistantStore';
import { useRuntimeStore } from '@/features/studio/stores/useRuntimeStore';
import { AppScreen, GenerationSettings, VoiceOption, CharacterProfile, ActiveTtsEngineKey } from '@/types';
import { WorkspaceTab as Tab } from '@/features/workspace/model/tabs';
import { STORAGE_KEYS } from '@/shared/storage/keys';
import { writeStorageJson, writeStorageString } from '@/shared/storage/localStore';
import { resolveHistoryVoiceLabel } from '@/shared/voices/historyVoiceLabel';
import { resolveWorkspaceRoutePath, normalizeSpeakerMapKey, resolveTokenPackDiscountPercent, normalizeSpeakerHeaderScript, normalizePlanToken, resolveWorkspaceTabFromPathname } from './mainAppHelpers';
import { resolveLoginPath, APP_ROUTE_PATHS } from '../navigation';
import { useBillingActions } from '@/features/billing/hooks/useBillingActions';
import { formatInr } from './mainAppHelpers';
import { resolvePublicVoiceLabel } from '@/shared/voices/voicePublicName';
import {
  resolveVoiceDisplayLabel,
  resolveVoiceDisplayMeta,
  resolveVoicePersonaLabel,
  resolveVoiceAccessTier,
  resolveVoiceCountry,
  isVoiceLockedForFreeTier
} from './studioVoiceLogic';

import { useWorkspaceViewport } from '@/shared/ui/useWorkspaceViewport';

// Import hooks
import { useWorkspaceHelpers } from './hooks/useWorkspaceHelpers';
import { useTtsRequest } from '@/features/studio/hooks/useTtsRequest';
import { useStudioLayout } from '@/features/studio/hooks/useStudioLayout';
import { useStudioGenerate } from '@/features/studio/hooks/useStudioGenerate';
import { useVoicePreview } from '@/features/voices/hooks/useVoicePreview';
import { useCharacterManagement } from '@/features/characters/hooks/useCharacterManagement';
import { useAiTools } from '@/features/studio/hooks/useAiTools';
import { useTranslation } from '@/features/studio/hooks/useTranslation';
import { useAssistant } from '@/features/assistant/hooks/useAssistant';
import { useCharacterLibrary } from './hooks/useCharacterLibrary';

// Import UI components
import { MobileNavDrawer } from '@/features/workspace/ui/MobileNavDrawer';
import { WorkspaceHeader } from '@/features/workspace/ui/WorkspaceHeader';
import { SidebarRail } from '@/features/workspace/ui/SidebarRail';
import { StudioWorkspaceView } from '@/features/studio/ui/StudioWorkspaceView';
import { V2RightPanel } from '@/features/studio/ui/V2RightPanel';
import { SettingsPanel } from './components/SettingsPanel';
import {
  getEngineLabel,
  getEngineSubLabel,
  getEngineDescription,
  getEngineRateLabel,
  getEngineCharsPerVfLabel,
  getRuntimeStateLabel,
  getRuntimeStateClasses
} from './studioRuntimeLogic';
import { applyBrandThemeToDocument, applyThemeModeToDocument } from '@/shared/theme/themeDom';

// Lazy loaded components
const BillingCenter = lazy(() => import('@/features/billing/AppBillingPage').then(m => ({ default: m.BillingCenter })));
const BillingModal = lazy(() => import('@/features/billing/components/BillingModal').then(m => ({ default: m.BillingModal })));
const WorkspaceTour = lazy(() => import('./components/WorkspaceTour').then(m => ({ default: m.WorkspaceTour })));
const AdminTabContent = lazy(() => import('@/features/admin/components/AdminTabContent').then(m => ({ default: m.AdminTabContent })));
const VoicesWorkspace = lazy(() => import('@/features/voices/VoicesWorkspace').then(m => ({ default: m.VoicesWorkspace })));
const VoiceCloneModal = lazy(() => import('@/features/voice-cloning/VoiceCloneModal').then(m => ({ default: m.VoiceCloneModal })));

export function MainApp({ setScreen }: { setScreen: (screen: AppScreen) => void }) {
  const navigate = useNavigate();
  const location = useLocation();
  const pathname = location.pathname;

  const router = useMemo(() => ({
    push: (url: string) => navigate(url),
    replace: (url: string) => navigate(url, { replace: true }),
  }), [navigate]);

  // Unified helpers
  const helpers = useWorkspaceHelpers();

  // Local Layout States
  const { isPhone } = useWorkspaceViewport();
  const [v2RightActiveTab, setV2RightActiveTab] = useState<'voices' | 'presets' | 'settings' | 'mix' | 'translate' | 'history'>('voices');
  const [v2RightPanelOpen, setV2RightPanelOpen] = useState(false);

  // Automatically collapse right panel on mobile viewports
  useEffect(() => {
    if (isPhone) {
      setV2RightPanelOpen(false);
    }
  }, [isPhone]);
  const [v2Stability, setV2Stability] = useState(0.75);
  const [v2HeaderEngineDropdownOpen, setV2HeaderEngineDropdownOpen] = useState(false);
  const v2HeaderEngineDropdownRef = useRef<HTMLDivElement>(null);
  const [v2StyleExaggeration, setV2StyleExaggeration] = useState(0.85);
  const [v2BgMusicVolume, setV2BgMusicVolume] = useState(25);
  const [v2DeletedHistoryIds, setV2DeletedHistoryIds] = useState<string[]>([]);
  const [v2DockStatus, setV2DockStatus] = useState<'idle' | 'generating' | 'playing' | 'paused' | 'error'>('idle');
  const [isBillingModalOpen, setIsBillingModalOpen] = useState(false);
  const [showTour, setShowTour] = useState(false);

  // Audio/Studio Refs
  const audioPlayerRef = useRef<any>(null);
  const studioImportInputRef = useRef<HTMLInputElement>(null);
  const customMusicTrackInputRef = useRef<HTMLInputElement>(null);
  const seenLiveChunkKeysRef = useRef<Set<string>>(new Set());
  const voiceCloneTargetRef = useRef<any>(null);
  const settingsPanelRef = useRef<HTMLDivElement>(null);

  const [playerState, setPlayerState] = useState({
    isPlaying: false,
    isBuffering: false,
    currentTime: 0,
    duration: 0,
    isDownloading: false,
    isSavingToDrive: false,
    driveNotice: '',
    driveNoticeTone: 'success' as 'success' | 'error',
  });

  const [v2Presets, setV2Presets] = useState<any[]>([
    { id: 'hero', name: 'Dramatic Narrator', voiceId: 'v3', speed: 1.1, pitch: 'Medium' },
    { id: 'calm', name: 'Calm Storyteller', voiceId: 'v4', speed: 0.95, pitch: 'Low' }
  ]);

  // Context & Stores
  const { user, clonedVoices, characterLibrary, stats, signOutUser, refreshEntitlements, history, hasUnlimitedAccess, isAdmin, setShowSubscriptionModal } = useUser();
  const { emit, unreadCount, setCenterOpen, prefs, setPrefs } = useNotifications();
  const { activeTab, setActiveTab, isMobileMenuOpen, setIsMobileMenuOpen, setShowSettings, initialAdminOpsTab, resolvedTheme, uiTheme, setUiTheme, uiBrandTheme, setUiBrandTheme, uiFontScale, setUiFontScale, showSettings, setResolvedTheme } = useUiStore();
  const { settings, setSettings, isGenerating, progress, text, setText, setStudioRailTab, isStudioEditorFullscreen, setIsStudioEditorFullscreen, studioEditorMode, setStudioEditorMode, studioDirectorPreview, setStudioDirectorPreview, customMusicTrackUpload, setCustomMusicTrackUpload, targetLang, setTargetLang, isAiWriting, setIsAiWriting, isStudioImporting, detectedLang, detectedSpeakers, previewState, setPreviewState, ttsRuntimeStatus, engineSwitchInProgress, managedActiveEngine, ttsAccessState } = useStudioStore();
  const { generatedAudioUrl, audioPlayerAutoplayNonce, audioPlayerSessionKey, liveAudioChunks, setLiveAudioChunks, studioQueueState } = useAudioStore();
  const { speakerVcReferenceMap, setSpeakerVcReferenceMap, isVoiceCloneModalOpen, setIsVoiceCloneModalOpen, voiceCloneTarget, setVoiceCloneTarget, isAutoAssigningCast } = useCharacterStore();
  const { couponCode, setCouponCode, setIsRedeemingCoupon, setIsBuyingTokenPack, selectedTokenPack } = useBillingStore();

  const isGuestSession = Boolean(String(user.email || '').trim().toLowerCase() === 'guest@voiceflow.local');
  const tokenPackDiscountPercent = resolveTokenPackDiscountPercent(
    normalizePlanToken(stats.planName),
    stats.limits?.tokenPackDiscountPercent || 0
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
    normalizeRuntimeUrl: (url) => (url || '').trim().replace(/\/+$/, ''),
    isGemRuntimeEngine: (engine) => engine === 'PRIME' || engine === 'VECTOR',
    loadGeminiService: () => import('@services/geminiService'),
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
    loadGeminiService: () => import('@services/geminiService'),
  });

  const translation = useTranslation({
    ...helpers,
    text,
    setText,
    targetLang,
    settings,
    setIsAiWriting,
    loadGeminiService: () => import('@services/geminiService'),
  });

  const assistant = useAssistant({
    ...helpers,
    loadGeminiService: () => import('@services/geminiService'),
  });

  const billingActions = useBillingActions({
    baseUrl: '/api/v2',
    returnPath: typeof window !== 'undefined' ? window.location.pathname : '/app/studio'
  });

  // Derived variables
  const v2HistoryItems = useMemo(() => {
    return (history || []).map((item: any) => {
      const voiceLabel = resolveHistoryVoiceLabel(item);
      const timestampString = item.timestamp
        ? new Date(Number(item.timestamp)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : '';
      return {
        id: item.id || '',
        text: item.text || '',
        voiceName: voiceLabel,
        timestamp: timestampString,
        duration: item.duration || '0:24',
        audioUrl: item.audioUrl || '',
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

  // Synchronize workspace appearance choices to document DOM
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    
    const updateTheme = () => {
      const resolved = uiTheme === 'system' ? (media.matches ? 'dark' : 'light') : uiTheme as 'light' | 'dark';
      setResolvedTheme(resolved);
      applyThemeModeToDocument(document, uiTheme, resolved);
    };

    updateTheme();
    media.addEventListener('change', updateTheme);
    return () => media.removeEventListener('change', updateTheme);
  }, [uiTheme, setResolvedTheme]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    applyBrandThemeToDocument(document, uiBrandTheme);
  }, [uiBrandTheme]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    // Handle font scale scaling on HTML document element
    document.documentElement.style.fontSize = `${uiFontScale * 100}%`;
  }, [uiFontScale]);

  // Sync URL pathname with active tab in UI store
  useEffect(() => {
    const nextTab = resolveWorkspaceTabFromPathname(pathname);
    if (nextTab && nextTab !== activeTab) {
      setActiveTab(nextTab);
    }
  }, [pathname, activeTab]);

  const openBillingCenter = useCallback(() => {
    const sourceParam = (activeTab as any) === Tab.LIBRARY || (activeTab as any) === Tab.NOVEL ? 'novels' : 'studio';
    if (helpers.hasSessionIdentity && !isGuestSession) {
      setIsMobileMenuOpen(false);
      setIsBillingModalOpen(true);
      return;
    }
    writeStorageString(STORAGE_KEYS.authIntent, 'login');
    setIsMobileMenuOpen(false);
    const returnPathWithBillingOpen = sourceParam === 'novels' ? `/app/library?billing_open=1` : `/app/studio?billing_open=1`;
    router.push(resolveLoginPath('login', returnPathWithBillingOpen));
  }, [helpers.hasSessionIdentity, isGuestSession, activeTab]);

  const handleSignOut = async () => {
    try {
      await signOutUser();
      setIsMobileMenuOpen(false);
      setScreen(AppScreen.LOGIN);
      helpers.showToast('Signed out successfully.', 'success');
    } catch (error: any) {
      helpers.showToast(error?.message || 'Sign out failed.', 'error');
    }
  };

  const handleRedeemCoupon = async () => {
    const code = couponCode.trim();
    if (!code) return;
    setIsRedeemingCoupon(true);
    try {
      const result = await billingActions.redeemWalletCoupon(code);
      setCouponCode('');
      helpers.showToast(`Coupon applied: +${result.creditedVf.toLocaleString()} VF`, 'success');
      await refreshEntitlements();
    } catch (error: any) {
      helpers.showToast(error?.message || 'Coupon redeem failed.', 'error');
    } finally {
      setIsRedeemingCoupon(false);
    }
  };

  const handleBuyTokenPack = async () => {
    setIsBuyingTokenPack(true);
    try {
      const result = await billingActions.startTokenPackCheckout(selectedTokenPack);
      await billingActions.launchCheckout(result, {
        onSuccess: () => {
          router.push(`${APP_ROUTE_PATHS.billing}?billing=success`);
        },
        onDismiss: () => {
          setIsBuyingTokenPack(false);
        },
      });
      if (Number.isFinite(result.packVf) && Number.isFinite(result.finalAmountInr)) {
        const checkoutDiscount = Math.max(0, Number(result.discountPercent ?? tokenPackDiscountPercent));
        helpers.showToast(
          `Checkout: ${(result.packVf || 0).toLocaleString()} VF for ${formatInr(result.finalAmountInr || 0)}${checkoutDiscount > 0 ? ` after ${checkoutDiscount}% plan savings` : ''}.`,
          'info'
        );
      }
    } catch (error: any) {
      helpers.showToast(error?.message || 'Could not start token pack checkout.', 'error');
    } finally {
      setIsBuyingTokenPack(false);
    }
  };

  const enableStudioMultiSpeaker = useCallback(() => {
    setSettings((prev) => (prev.multiSpeakerEnabled === false ? { ...prev, multiSpeakerEnabled: true } : prev));
    setStudioRailTab('cast');
  }, []);

  const toggleStudioMultiSpeaker = useCallback(() => {
    if (settings.multiSpeakerEnabled) {
      setSettings((prev) => ({ ...prev, multiSpeakerEnabled: false }));
      setStudioRailTab('voice');
      return;
    }
    setSettings((prev) => ({ ...prev, multiSpeakerEnabled: true }));
    setStudioRailTab('cast');
  }, [settings.multiSpeakerEnabled]);

  const openVoiceConversionForVoiceId = useCallback((voiceId: string, speakerName?: string, characterId?: string) => {
    enableStudioMultiSpeaker();
    const voice = helpers.getVoiceById(voiceId);
    const sourceVoiceLabel = voice ? (resolvePublicVoiceLabel(voice.name, voice.geminiVoiceName, voice.id) || voice.name) : String(speakerName || 'Selected speaker').trim() || 'Selected speaker';
    setVoiceCloneTarget({
      voiceId,
      speakerName: speakerName ? String(speakerName).trim() : undefined,
      characterId,
      sourceVoiceLabel,
      sourceVoiceEngine: String(voice?.engine || settings.engine || '').trim(),
      sourceVoiceUrl: '',
      sourceVoiceUrlNeedsCleanup: false,
    });
    setIsVoiceCloneModalOpen(true);
  }, [enableStudioMultiSpeaker, helpers.getVoiceById, settings.engine]);

  const handleVoiceCloneCreated = useCallback((result: any) => {
    const target = voiceCloneTargetRef.current;
    const speakerName = String(target?.speakerName || '').trim();
    if (!speakerName) {
      setIsVoiceCloneModalOpen(false);
      helpers.showToast('Reference audio saved for this session.', 'success');
      return;
    }
    const speakerKey = normalizeSpeakerMapKey(speakerName);
    if (!speakerKey) {
      setIsVoiceCloneModalOpen(false);
      helpers.showToast('Reference audio saved for this session.', 'success');
      return;
    }
    const nextReference = {
      referenceArtifactId: String(result.referenceArtifactId || '').trim() || undefined,
      referenceAudioUrl: String(result.referenceAudioUrl || '').trim(),
      referenceAudioName: String(result.referenceAudioName || 'reference.wav').trim() || 'reference.wav',
      sourceVoiceId: String(result.sourceVoiceId || target?.voiceId || '').trim(),
      sourceVoiceName: String(result.sourceVoiceName || target?.sourceVoiceLabel || speakerName).trim(),
      sourceVoiceEngine: String(result.sourceVoiceEngine || target?.sourceVoiceEngine || settings.engine || '').trim(),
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
      existingReference ? `Reference audio updated for ${speakerName}.` : `Reference audio added for ${speakerName}.`,
      'success'
    );
  }, [settings.engine, helpers.showToast, speakerVcReferenceMap]);

  const handleApplyPreset = (preset: any) => {
    setSettings((prev) => ({
      ...prev,
      voiceId: preset.voiceId,
      speed: preset.speed,
      pitch: preset.pitch as any,
    }));
    setV2RightActiveTab('settings');
  };

  const handleStudioImportInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      await aiTools.handleStudioImportFiles(files);
    }
  };

  return (
    <div data-studio-v2="true" className="fixed inset-0 h-screen w-screen bg-[#020b16] text-white flex flex-col overflow-hidden select-none">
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
      />
      <div className="flex-1 flex flex-row w-full h-[calc(100vh-52px)] overflow-hidden relative">
        <SidebarRail
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          hasAdminConsoleAccess={helpers.hasAdminConsoleAccess}
          router={router}
          setShowSettings={setShowSettings}
        />
        <div className="flex-1 h-full overflow-y-auto flex flex-col z-10 relative bg-transparent studio-scrollbar">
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
              handleDiscardStudioDirectorPreview={() => setStudioDirectorPreview(null)}
              text={text}
              setText={setText}
              studioEditorMode={studioEditorMode}
              castSpeakers={helpers.castSpeakers}
              normalizeStudioSpeakerHeaders={(s) => normalizeSpeakerHeaderScript(String(s || ''))}
              STUDIO_EDITOR_HARD_CAP={8000}
              handleDirectorAI={aiTools.handleDirectorAI}
              isAiWriting={isAiWriting}
              showToast={helpers.showToast}
              setStudioEditorMode={setStudioEditorMode}
              isStudioEditorFullscreen={isStudioEditorFullscreen}
              setIsStudioEditorFullscreen={setIsStudioEditorFullscreen}
              handleProofread={aiTools.handleProofread}
              detectedLang={detectedLang || ''}
              isStudioImporting={isStudioImporting}
              setGeneratedAudioUrlManaged={ttsRequest.setGeneratedAudioUrlManaged}
              maxCharsPerGeneration={helpers.maxCharsPerGeneration}
              isStudioQueueModeEnabled={false}
              setStudioQueueModeEnabled={() => {}}
              isGenerating={isGenerating}
              studioQueueState={studioQueueState}
              isStudioMultiSpeakerEnabled={settings.multiSpeakerEnabled === true}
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
            <Suspense fallback={null}>
              <VoicesWorkspace
                layoutMode={helpers.viewportMode}
                backendBaseUrl="/api/v2"
                selectedEngine={settings.engine}
                characterLibrary={characterLibrary}
                clonedVoices={clonedVoices}
                galleryVoicePool={helpers.galleryVoicePool}
                previewState={previewState}
                createCharacterDraft={(presetVoiceId) => characterLibraryHook.handleCreateCharacterDraft(presetVoiceId, helpers.getValidVoiceIdForEngine, helpers.getEngineVoiceCatalog)}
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
                isVoiceLockedForFreeTier={(engine, voice) => isVoiceLockedForFreeTier(helpers.isFreeTierUser, engine, voice)}
              />
            </Suspense>
          )}
          {activeTab === Tab.BILLING && (
            <Suspense fallback={null}>
              <BillingCenter />
            </Suspense>
          )}
          {activeTab === Tab.ADMIN && helpers.hasAdminConsoleAccess && (
            <Suspense fallback={null}>
              <AdminTabContent
                adminApiBaseUrl="/api/v2/admin"
                onToast={helpers.showToast}
                onRefreshEntitlements={refreshEntitlements}
                initialOpsTab={initialAdminOpsTab}
              />
            </Suspense>
          )}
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
      </div>
      <Suspense fallback={null}>
        <WorkspaceTour
          isOpen={showTour}
          onClose={() => setShowTour(false)}
        />
        <BillingModal
          isOpen={isBillingModalOpen}
          onClose={() => setIsBillingModalOpen(false)}
        />
        {showSettings && (
          <SettingsPanel
            isDarkUi={resolvedTheme === 'dark'}
            setShowSettings={setShowSettings}
            settingsPanelRef={settingsPanelRef}
            uiBrandTheme={uiBrandTheme}
            setUiBrandTheme={setUiBrandTheme}
            uiTheme={uiTheme}
            setUiTheme={setUiTheme}
            resolvedTheme={resolvedTheme}
            uiFontScale={uiFontScale}
            setUiFontScale={setUiFontScale}
            managedActiveEngine={managedActiveEngine}
            engine={settings.engine}
            ttsRuntimeStatus={ttsRuntimeStatus}
            engineSwitchInProgress={engineSwitchInProgress}
            isPrimeEngineAllowed={helpers.isPrimeEngineAllowed}
            ttsAccessState={ttsAccessState || { blocked: false }}
            setShowSubscriptionModal={setShowSubscriptionModal}
            showToast={helpers.showToast}
            activateTtsEngine={helpers.activateTtsEngine}
            getEngineLabel={getEngineLabel}
            getEngineSubLabel={getEngineSubLabel}
            getEngineDescription={getEngineDescription}
            getEngineRateLabel={(eng) => getEngineRateLabel(eng, stats.vfUsage)}
            getEngineCharsPerVfLabel={(eng) => getEngineCharsPerVfLabel(eng, stats.vfUsage)}
            getRuntimeStateLabel={getRuntimeStateLabel}
            getRuntimeStateClasses={(state) => getRuntimeStateClasses(state, resolvedTheme)}
          />
        )}
        {isVoiceCloneModalOpen && (
          <VoiceCloneModal
            isOpen={isVoiceCloneModalOpen}
            onClose={() => setIsVoiceCloneModalOpen(false)}
            onCloneCreated={handleVoiceCloneCreated}
            sourceVoiceId={voiceCloneTarget?.voiceId || ''}
            sourceVoiceLabel={voiceCloneTarget?.sourceVoiceLabel || ''}
            sourceVoiceEngine={voiceCloneTarget?.sourceVoiceEngine || ''}
            sourceVoiceUrl={voiceCloneTarget?.sourceVoiceUrl || ''}
          />
        )}
      </Suspense>
    </div>
  );
}
