import { useCallback, useRef } from 'react';
import { useStudioStore } from '@/features/studio/stores/useStudioStore';
import { useUser } from '@/contexts/UserContext';
import { useNotifications } from '@/shared/notifications/NotificationProvider';
import { GenerationSettings, VoiceOption } from '@/types';
import { resolveEngineToken, parseMultiSpeakerScript } from '@/app/workspace/mainAppHelpers';
import { getEngineDisplayName } from '@services/engineDisplay';
import { shouldResumeSingleGenerationFromLedger, formatGenerationDuration } from '@/app/workspace/studioUtils';
import { checkStudioGenerationBudget } from '@/app/workspace/studioGenerationBudget';
import { createSynthesisTraceId } from '@services/synthesisContractService';
import { cancelTtsJob } from '@/shared/api/gatewayClient';
import { globalStreamPool } from '@/shared/audio/streamUrlPool';

const getEngineLabel = getEngineDisplayName;

const loadGeminiService = (() => {
  let cached: Promise<typeof import('@services/geminiService')> | null = null;
  return () => {
    cached ??= import('@services/geminiService');
    return cached;
  };
})();

// Lazy-load SSE streaming service
let _streamTtsViaSSE: typeof import('@/services/gemini/geminiTtsService').streamTtsViaSSE | null = null;
let _createPlaybackScheduler: typeof import('@/services/gemini/geminiTtsService').createPlaybackScheduler | null = null;
async function loadSseStreaming() {
  if (!_streamTtsViaSSE) {
    const mod = await import('@/services/gemini/geminiTtsService');
    _streamTtsViaSSE = mod.streamTtsViaSSE;
    _createPlaybackScheduler = mod.createPlaybackScheduler;
  }
  return { streamTtsViaSSE: _streamTtsViaSSE!, createPlaybackScheduler: _createPlaybackScheduler! };
}

interface UseStudioGenerateProps {
  hasUnlimitedAccess?: boolean;
  isPaidBillingPlan?: boolean;
  walletPaidVfBalance?: number;
  currentEngineSpendable?: number;
  currentEngineVfRate?: number;
  maxCharsPerGeneration?: number;
  studioTextLanguageCode?: string;
  isStudioQueueModeEnabled?: boolean;
  setStudioQueueModeEnabled?: (enabled: boolean) => void;
  isStudioMultiSpeakerEnabled?: boolean;
  setStudioRailTab?: (tab: any) => void;
  toggleStudioMultiSpeaker?: () => void;
  studioDirectorPreview?: any;
  singleInflightLedgerRef?: React.MutableRefObject<any>;
  clearSingleInflightGenerationLedger?: () => void;
  patchSingleInflightGenerationLedger?: (patch: any) => any;
  syncActiveGatewayIds?: (requestId: string, jobId?: string) => void;
  setGeneratedAudioUrlManaged?: (url: string | null) => void;
  setLiveAudioChunks?: React.Dispatch<React.SetStateAction<any[]>>;
  seenLiveChunkKeysRef?: React.MutableRefObject<Set<string>>;
  startSimulation?: (estTime: number, label: string, mode: string) => void;
  stopSimulation?: () => void;
  setLiveProgress?: (p: number, stage: string) => void;
  ensureEngineOnline?: (engine: any, opts: any) => Promise<any>;
  getEngineVoiceCatalog?: (engine: any) => any[];
  getLanguageScopedVoiceCatalog?: (engine: any, langCode: string, allowedVoiceIds: string[]) => any[];
  selectVoiceIdFromCatalog?: (engine: any, catalog: any[], voiceId: string) => string;
  getVoiceById?: (id: string) => any;
  runSingleFlightTtsRequest?: (requestId: string, run: () => Promise<AudioBuffer>) => Promise<AudioBuffer>;
  loadStudioMixService?: () => Promise<any>;
  resolveCustomMusicTrackUrlForSettings?: (settings: GenerationSettings) => string;
  audioBufferToWav?: (buffer: AudioBuffer) => Blob;
  loadTtsGatewayJobService?: () => Promise<any>;
  getAudioContext?: () => any;
  syncCast?: (speakers: string[]) => void;
  presentStudioBudgetBlock?: (input: any) => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
  syncRuntimeBlockedStateFromError?: (engine: any, error: any) => void;
  startStudioQueuedGeneration?: () => Promise<void>;
  isStudioQueueRunActiveRef?: React.MutableRefObject<boolean>;
  queueRunnerLockRef?: React.MutableRefObject<boolean>;
}

export function useStudioGenerate(props?: Partial<UseStudioGenerateProps>) {
  const {
    hasUnlimitedAccess = false,
    isPaidBillingPlan = false,
    walletPaidVfBalance = 0,
    currentEngineSpendable = 0,
    currentEngineVfRate = 0,
    maxCharsPerGeneration = 8000,
    studioTextLanguageCode = 'en',
    isStudioQueueModeEnabled = false,
    setStudioQueueModeEnabled = () => {},
    isStudioMultiSpeakerEnabled = false,
    setStudioRailTab = () => {},
    toggleStudioMultiSpeaker = () => {},
    studioDirectorPreview = null,
    clearSingleInflightGenerationLedger = () => {},
    patchSingleInflightGenerationLedger = () => null,
    syncActiveGatewayIds = () => {},
    setGeneratedAudioUrlManaged = () => {},
    setLiveAudioChunks = () => {},
    startSimulation = () => {},
    stopSimulation = () => {},
    setLiveProgress = () => {},
    ensureEngineOnline = async () => ({ runtimeUrl: '', catalog: [] }),
    getEngineVoiceCatalog = () => [],
    getLanguageScopedVoiceCatalog = () => [],
    selectVoiceIdFromCatalog = () => '',
    getVoiceById = () => null,
    runSingleFlightTtsRequest = async (id: string, run: () => Promise<AudioBuffer>) => run(),
    loadStudioMixService = async () => import('@/services/studioMixService'),
    resolveCustomMusicTrackUrlForSettings = () => '',
    audioBufferToWav = () => new Blob(),
    loadTtsGatewayJobService = async () => import('@/services/ttsGatewayJobService'),
    getAudioContext = () => null,
    syncCast = () => {},
    presentStudioBudgetBlock = () => {},
    showToast = () => {},
    syncRuntimeBlockedStateFromError = () => {},
    startStudioQueuedGeneration = async () => {},
  } = props || {};

  const fallbackSingleInflightLedgerRef = useRef<any>(null);
  const activeSingleInflightLedgerRef = props?.singleInflightLedgerRef || fallbackSingleInflightLedgerRef;
  const singleInflightLedgerRef = activeSingleInflightLedgerRef;

  const fallbackSeenLiveChunkKeysRef = useRef<Set<string>>(new Set());
  const activeSeenLiveChunkKeysRef = props?.seenLiveChunkKeysRef || fallbackSeenLiveChunkKeysRef;
  const seenLiveChunkKeysRef = activeSeenLiveChunkKeysRef;

  const fallbackIsStudioQueueRunActiveRef = useRef<boolean>(false);
  const activeIsStudioQueueRunActiveRef = props?.isStudioQueueRunActiveRef || fallbackIsStudioQueueRunActiveRef;
  const isStudioQueueRunActiveRef = activeIsStudioQueueRunActiveRef;

  const fallbackQueueRunnerLockRef = useRef<boolean>(false);
  const activeQueueRunnerLockRef = props?.queueRunnerLockRef || fallbackQueueRunnerLockRef;
  const queueRunnerLockRef = activeQueueRunnerLockRef;

  const {
    text,
    setText,
    settings,
    isGenerating,
    progress,
    setGenerationTiming,
    managedActiveEngine,
    setTtsRuntimeStatus,
    setStudioEditorMode,
    ttsRuntimeStatus,
    engineSwitchInProgress,
  } = useStudioStore();

  const { addToHistory } = useUser();
  const { emit } = useNotifications();

  const singleRunLockRef = useRef(false);
  const generationAbortController = useRef<AbortController | null>(null);
  const generationAbortReasonRef = useRef<'' | 'manual' | 'stall'>('');
  const generationRunStartedAtRef = useRef<number>(0);
  const generationFirstAudioAtRef = useRef<number>(0);
  const generationFailureBurstRef = useRef(0);

  const performGeneration = useCallback(async (
    scriptText: string,
    signal?: AbortSignal,
    settingsOverride?: GenerationSettings,
    options?: { createObjectUrl?: boolean; requestId?: string }
  ) => {
    if (!scriptText.trim()) throw new Error("Text is empty");
    if (signal?.aborted) throw new Error("AbortError");
    const studioSettings = settingsOverride ?? settings;
    const multiSpeakerEnabled = studioSettings.multiSpeakerEnabled === true;
    const runtimePrepStage = `Checking ${studioSettings.engine} runtime...`;
    setLiveProgress(14, runtimePrepStage);
    
    const engineState = await ensureEngineOnline(studioSettings.engine, {
      silent: true,
      syncVoiceId: studioSettings.voiceId,
      requireAccess: true,
      ...(signal ? { signal } : {}),
    });
    if (signal?.aborted) throw new Error("AbortError");
    setLiveProgress(28, 'Runtime ready. Preparing voice selection...');
    
    const parsedForRun = parseMultiSpeakerScript(scriptText);
    const runSpeakers = parsedForRun.speakersList
      .map((speaker) => String(speaker || '').trim())
      .filter((speaker) => speaker && speaker.toUpperCase() !== 'SFX');
    const shouldUseMultiSpeakerForRun = multiSpeakerEnabled;

    if (shouldUseMultiSpeakerForRun) {
      syncCast(runSpeakers);
    }

    const freshCatalog = engineState.catalog.length > 0
      ? engineState.catalog
      : getEngineVoiceCatalog(studioSettings.engine);
    const requestedVoiceId = engineState.syncedVoiceId || studioSettings.voiceId;
    const scopedCatalog = freshCatalog; // Simple fallback/mocking logic matches MainApp
    const voiceId = selectVoiceIdFromCatalog(
      studioSettings.engine,
      scopedCatalog.length > 0 ? scopedCatalog : freshCatalog,
      requestedVoiceId
    );
    const selectedVoice = getVoiceById(voiceId);
    const voiceNameDisplay = selectedVoice?.name || 'AI Voice';
    const engineVoiceName = selectedVoice?.geminiVoiceName || voiceId || 'Fenrir';
    const generationSettings = {
      ...studioSettings,
      multiSpeakerEnabled: shouldUseMultiSpeakerForRun,
      voiceId,
      geminiTtsServiceUrl: engineState.runtimeUrl || studioSettings.geminiTtsServiceUrl,
      runtimeVoiceCatalog: freshCatalog,
    } as GenerationSettings & { runtimeVoiceCatalog?: VoiceOption[] };

    setLiveProgress(40, 'Generating audio...');
    const generationSpeechOptions: any = {
      context: 'studio',
      preferLiveChunks: true,
      ...(options?.requestId ? { requestId: String(options.requestId).trim() } : {}),
    };
    const generationRequestId = String(generationSpeechOptions.requestId || '').trim();
    if (signal?.aborted) throw new Error("AbortError");

    // ── SSE Streaming Attempt (progressive playback for long text) ──
    let ttsBuffer: AudioBuffer;
    const useSse = scriptText.length > 1000 && !signal?.aborted;

    if (useSse) {
      try {
        const { streamTtsViaSSE } = await loadSseStreaming();
        const ctx = getAudioContext();
        const sseBuffers = await streamTtsViaSSE({
          text: scriptText,
          voiceId: engineVoiceName,
          engine: String(generationSettings.engine || 'VECTOR'),
          speed: generationSettings.speed ?? 1.0,
          // pitch is a string enum ("Low"|"Medium"|"High") in GenerationSettings
          // but the SSE backend expects a number. Pass 0 (neutral) — the engine
          // handles pitch via text instructions if needed.
          signal,
          onProgress: (pct, stage) => {
            setLiveProgress(Math.max(40, Math.min(74, 40 + pct * 0.34)), `SSE: ${stage}`);
          },
        });

        if (sseBuffers.length > 0) {
          // Merge SSE chunks into single buffer
          const { mergeChunkBuffersWithCrossfade } = await import('@/services/ttsLongTextService');
          ttsBuffer = sseBuffers.length === 1
            ? sseBuffers[0]!
            : mergeChunkBuffersWithCrossfade(ctx, sseBuffers, 30);
        } else {
          // SSE returned no buffers — fall back
          const { generateSpeech } = await loadGeminiService();
          ttsBuffer = await runSingleFlightTtsRequest(generationRequestId, async () => (
            generateSpeech(
              scriptText,
              engineVoiceName,
              generationSettings,
              'speech',
              signal,
              generationSpeechOptions
            )
          ));
        }
      } catch {
        // SSE failed — fall back to standard path
        const { generateSpeech } = await loadGeminiService();
        ttsBuffer = await runSingleFlightTtsRequest(generationRequestId, async () => (
          generateSpeech(
            scriptText,
            engineVoiceName,
            generationSettings,
            'speech',
            signal,
            generationSpeechOptions
          )
        ));
      }
    } else {
      const { generateSpeech } = await loadGeminiService();
      ttsBuffer = await runSingleFlightTtsRequest(generationRequestId, async () => (
        generateSpeech(
          scriptText,
          engineVoiceName,
          generationSettings,
          'speech',
          signal,
          generationSpeechOptions
        )
      ));
    }

    if (signal?.aborted) throw new Error("AbortError");
    setLiveProgress(74, 'TTS response received. Applying studio mix...');
    const { applyStudioAudioMix } = await loadStudioMixService();
    const mixedBuffer = await applyStudioAudioMix(ttsBuffer, generationSettings, {
      customMusicTrackUrl: resolveCustomMusicTrackUrlForSettings(generationSettings),
    });
    if (signal?.aborted) throw new Error("AbortError");
    setLiveProgress(90, 'Rendering final audio buffer...');
    const wavBlob = audioBufferToWav(mixedBuffer);
    const url = options?.createObjectUrl === false ? null : globalStreamPool.acquire(wavBlob, `studio-gen:${wavBlob.size}:${Date.now()}`);
    
    return {
      url,
      wavBlob,
      firstAudioAtMs: generationFirstAudioAtRef.current || 0,
      voiceNameDisplay,
      usedMultiSpeaker: shouldUseMultiSpeakerForRun,
      speakerCount: runSpeakers.length,
      runtimeColdStart: false,
    };
  }, [settings, setLiveProgress, ensureEngineOnline, getEngineVoiceCatalog, selectVoiceIdFromCatalog, getVoiceById, loadGeminiService, runSingleFlightTtsRequest, loadStudioMixService, resolveCustomMusicTrackUrlForSettings, audioBufferToWav, syncCast]);

  const runSingleGeneration = useCallback(async (options?: {
    inflightLedger?: any;
    treatAsRecovery?: boolean;
  }) => {
    const inflightLedger = options?.inflightLedger || null;
    const recoveryText = String(inflightLedger?.textSnapshot || '');
    const generationText = inflightLedger ? recoveryText : text;
    if (!generationText.trim()) {
      if (inflightLedger) clearSingleInflightGenerationLedger();
      showToast('Please enter some text.', 'info');
      return;
    }
    if (singleRunLockRef.current) return;
    singleRunLockRef.current = true;

    if (generationAbortController.current) generationAbortController.current.abort();
    const controller = new AbortController();
    generationAbortController.current = controller;
    const resumedStartedAtMs = Number(inflightLedger?.startedAtMs || 0);
    const generationStartedAtMs = Number.isFinite(resumedStartedAtMs) && resumedStartedAtMs > 0
      ? resumedStartedAtMs
      : Date.now();
    generationRunStartedAtRef.current = generationStartedAtMs;
    generationFirstAudioAtRef.current = 0;
    setGenerationTiming(null);
    const generationEngine = managedActiveEngine || settings.engine;
    const generationRequestId = String(inflightLedger?.requestId || '').trim()
      || createSynthesisTraceId(resolveEngineToken(generationEngine) as GenerationSettings['engine']);
    let activeRequestId = generationRequestId;
    let currentJobId = String(inflightLedger?.jobId || '').trim();
    if (!currentJobId) {
      const generationBudgetCheck = checkStudioGenerationBudget({
        charCount: generationText.length,
        vfRate: currentEngineVfRate,
        spendableBalance: currentEngineSpendable,
        hasUnlimitedAccess,
      });
      if (!generationBudgetCheck.allowed) {
        generationAbortController.current = null;
        singleRunLockRef.current = false;
        presentStudioBudgetBlock({
          scopeLabel: options?.treatAsRecovery ? 'Recovered generation' : 'Generation',
          engine: generationEngine,
          estimatedCost: generationBudgetCheck.estimatedCost,
          shortfall: generationBudgetCheck.shortfall,
        });
        return;
      }
    }
    patchSingleInflightGenerationLedger({
      mode: 'single',
      requestId: activeRequestId,
      jobId: currentJobId,
      textSnapshot: generationText,
      startedAtMs: generationStartedAtMs,
    });
    syncActiveGatewayIds(activeRequestId, currentJobId);

    setGeneratedAudioUrlManaged(null);
    setLiveAudioChunks([]);
    seenLiveChunkKeysRef.current.clear();

    const estTime = Math.max(3, Math.ceil(generationText.length / 14));
    const generationNotificationKey = `single:${generationEngine}`;
    const preparingLabel = options?.treatAsRecovery
      ? 'Reconnecting generation...'
      : 'Preparing generation...';
    startSimulation(estTime, preparingLabel, 'live');
    emit('generation.started', {
      title: 'Generation Started',
      message: options?.treatAsRecovery ? 'Reconnecting existing generation.' : 'Generation started.',
      entityKey: generationNotificationKey,
      dedupeKey: `generation-started:${generationEngine}`,
      channel: 'inbox',
    });

    try {
      let generationResult: any = null;
      let retryCount = 0;
      while (!generationResult) {
        try {
          if (currentJobId) {
            const runSettings = settings;
            const normalizedRunEngine = resolveEngineToken(runSettings.engine);
            const { pollTtsGatewayJobForAudio } = await loadTtsGatewayJobService();
            const queuedResult = await pollTtsGatewayJobForAudio({
              baseUrl: '/api/v2',
              jobId: currentJobId,
              runtimeLabel: getEngineDisplayName(normalizedRunEngine as GenerationSettings['engine']),
              engine: normalizedRunEngine as GenerationSettings['engine'],
              signal: controller.signal,
            });
            const decoded = await getAudioContext().decodeAudioData(queuedResult.audioBytes.slice(0));
            const { applyStudioAudioMix } = await loadStudioMixService();
            const mixedBuffer = await applyStudioAudioMix(decoded, runSettings, {
              customMusicTrackUrl: resolveCustomMusicTrackUrlForSettings(runSettings),
            });
            const wavBlob = audioBufferToWav(mixedBuffer);
            const parsedForRun = parseMultiSpeakerScript(generationText);
            const runSpeakers = parsedForRun.speakersList
              .map((speaker) => String(speaker || '').trim())
              .filter((speaker) => speaker && speaker.toUpperCase() !== 'SFX');
            const selectedVoice = getVoiceById(runSettings.voiceId);
            generationResult = {
              url: globalStreamPool.acquire(wavBlob, `studio-gen-alt:${wavBlob.size}:${Date.now()}`),
              wavBlob,
              firstAudioAtMs: generationFirstAudioAtRef.current || 0,
              voiceNameDisplay: selectedVoice?.name || 'AI Voice',
              usedMultiSpeaker: runSettings.multiSpeakerEnabled === true,
              speakerCount: runSpeakers.length,
              runtimeColdStart: false,
            };
          } else {
            generationResult = await performGeneration(
              generationText,
              controller.signal,
              undefined,
              { requestId: activeRequestId }
            );
          }
        } catch (attemptError: any) {
          if (attemptError?.name === 'AbortError') throw attemptError;
          const shouldRetry = retryCount < 3;
          if (!shouldRetry) throw attemptError;
          retryCount += 1;
          const staleJobId = String(currentJobId || '').trim();
          if (staleJobId) {
            try {
              await cancelTtsJob(staleJobId, { baseUrl: '/api/v2' });
            } catch {}
          }
          currentJobId = '';
          syncActiveGatewayIds(activeRequestId, undefined);
          patchSingleInflightGenerationLedger({
            mode: 'single',
            requestId: activeRequestId,
            jobId: '',
            textSnapshot: generationText,
            startedAtMs: generationStartedAtMs,
          });
          setLiveAudioChunks([]);
          seenLiveChunkKeysRef.current.clear();
          setLiveProgress(50, 'Temporary delay detected. Retrying now...');
          showToast('We hit a temporary delay. Retrying now.', 'info');
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
      const { url, voiceNameDisplay, usedMultiSpeaker, speakerCount, runtimeColdStart } = generationResult;
      if (!url) throw new Error('Generated audio URL missing.');
      setLiveProgress(96, 'Finalizing output and updating history...');
      setGeneratedAudioUrlManaged(url);
      const completedAtMs = Date.now();
      const startedAtMs = generationRunStartedAtRef.current || completedAtMs;
      const firstAudioAtMs = generationResult.firstAudioAtMs || completedAtMs;
      const totalGenerationMs = Math.max(0, completedAtMs - startedAtMs);
      const timeToFirstAudioMs = Math.max(0, firstAudioAtMs - startedAtMs);
      setGenerationTiming({
        mode: 'single',
        startedAtMs,
        firstAudioAtMs,
        completedAtMs,
        timeToFirstAudioMs,
        totalGenerationMs,
        partCount: 1,
        partDurationsMs: [totalGenerationMs],
        coldStart: Boolean(runtimeColdStart),
      });

      addToHistory({
        id: Date.now().toString(),
        text: generationText.substring(0, 100) + (generationText.length > 100 ? '...' : ''),
        audioUrl: url,
        voiceName: usedMultiSpeaker
          ? `Cast (${speakerCount})`
          : voiceNameDisplay,
        timestamp: Date.now(),
      });

      clearSingleInflightGenerationLedger();
      generationFailureBurstRef.current = 0;
      const completionMessage = `Audio generated in ${formatGenerationDuration(totalGenerationMs)}. First audio ${formatGenerationDuration(timeToFirstAudioMs)}.`;
      emit('generation.completed', {
        title: 'Generation Completed',
        message: completionMessage,
        entityKey: generationNotificationKey,
        dedupeKey: `generation-completed-single:${generationEngine}`,
        channel: 'inbox',
      });
      showToast(completionMessage, 'success');
    } catch (e: any) {
      if (e.name === 'AbortError' || e.message === 'AbortError') {
        if (generationAbortReasonRef.current === 'manual') {
          clearSingleInflightGenerationLedger();
        }
      } else {
        clearSingleInflightGenerationLedger();
        syncRuntimeBlockedStateFromError(generationEngine, e);
        generationFailureBurstRef.current += 1;
        showToast(e.message || 'Generation failed.', 'error');
      }
    } finally {
      singleRunLockRef.current = false;
      stopSimulation();
      generationAbortController.current = null;
      syncActiveGatewayIds('', '');
      generationAbortReasonRef.current = '';
      generationRunStartedAtRef.current = 0;
      generationFirstAudioAtRef.current = 0;
    }
  }, [text, settings, performGeneration, addToHistory, clearSingleInflightGenerationLedger, emit, managedActiveEngine, patchSingleInflightGenerationLedger, presentStudioBudgetBlock, resolveCustomMusicTrackUrlForSettings, showToast, stopSimulation, syncActiveGatewayIds, syncRuntimeBlockedStateFromError, setLiveProgress, setGeneratedAudioUrlManaged, setLiveAudioChunks, seenLiveChunkKeysRef, startSimulation, setGenerationTiming, loadTtsGatewayJobService, loadStudioMixService, getAudioContext, audioBufferToWav, getVoiceById, currentEngineSpendable, currentEngineVfRate, hasUnlimitedAccess]);

  const handleGenerate = async () => {
    if (isGenerating || singleRunLockRef.current) return;
    if (isStudioQueueRunActiveRef.current || queueRunnerLockRef.current) return;
    if (engineSwitchInProgress) {
      showToast('Wait for the engine switch to finish before generating.', 'info');
      return;
    }
    if (studioDirectorPreview) {
      showToast('Apply or discard the AI Director preview first. The directed pass is waiting for review.', 'info');
      return;
    }
    const inflightSingle = singleInflightLedgerRef.current;
    if (inflightSingle) {
      if (!shouldResumeSingleGenerationFromLedger(text, inflightSingle)) {
        clearSingleInflightGenerationLedger();
      } else {
        await runSingleGeneration({ inflightLedger: inflightSingle, treatAsRecovery: true });
        return;
      }
    }
    if (!text.trim()) return showToast("Please enter some text.", "info");
    const activeEngineForGeneration = managedActiveEngine || settings.engine;
    if (text.length > maxCharsPerGeneration) {
      if (!isStudioQueueModeEnabled) {
        emit('custom.message', {
          title: 'Queue Recommended',
          message: `This script is ${text.length.toLocaleString()} chars. Single generation is capped at ${maxCharsPerGeneration.toLocaleString()} chars.`,
          dedupeKey: 'studio-queue-recommended',
          channel: 'inbox',
          action: {
            label: 'Enable Queue',
            onClick: () => {
              if (isGenerating || isStudioQueueRunActiveRef.current) return;
              setStudioQueueModeEnabled(true);
              setStudioRailTab('queue');
              void startStudioQueuedGeneration();
            },
          },
        });
        return showToast(`Single generation is capped at ${maxCharsPerGeneration.toLocaleString()} chars. Tap "Enable Queue" to run this script.`, 'info');
      }
      setStudioRailTab('queue');
      await startStudioQueuedGeneration();
      return;
    }
    const singleBudgetCheck = checkStudioGenerationBudget({
      charCount: text.length,
      vfRate: currentEngineVfRate,
      spendableBalance: currentEngineSpendable,
      hasUnlimitedAccess,
    });
    if (!singleBudgetCheck.allowed) {
      presentStudioBudgetBlock({
        scopeLabel: 'Generation',
        engine: activeEngineForGeneration,
        estimatedCost: singleBudgetCheck.estimatedCost,
        shortfall: singleBudgetCheck.shortfall,
      });
      return;
    }
    await runSingleGeneration();
  };

  const handleCancelGeneration = useCallback(() => {
    generationAbortReasonRef.current = 'manual';
    if (generationAbortController.current) {
      generationAbortController.current.abort();
    }
  }, []);

  const synthesize = useCallback(async (
    text: string,
    settings: GenerationSettings,
    mode: 'speech' | 'singing' = 'speech',
    signal?: AbortSignal
  ) => {
    const { generateSpeech } = await loadGeminiService();
    const voiceName = String(settings.voiceId || '').trim() || 'alloy';
    return generateSpeech(text, voiceName, settings, mode, signal, { context: 'studio', preferLiveChunks: true });
  }, [loadGeminiService]);

  return {
    singleRunLockRef,
    generationAbortController,
    performGeneration,
    runSingleGeneration,
    handleGenerate,
    handleCancelGeneration,
    synthesize,
  };
}
