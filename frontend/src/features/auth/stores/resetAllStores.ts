/**
 * resetAllStores — Centralized Zustand store reset on logout.
 *
 * When a user signs out, all user-specific Zustand stores must be
 * reset to their initial/empty state to prevent stale data from
 * persisting across sessions.
 *
 * Call this function from the logout flow after the auth session
 * has been cleared.
 */

import { useBillingStore } from '@/features/billing/stores/useBillingStore';
import { useAssistantStore } from '@/features/assistant/stores/useAssistantStore';
import { useRuntimeStore } from '@/features/studio/stores/useRuntimeStore';
import { useAudioStore } from '@/features/studio/stores/useAudioStore';
import { useProfileStore } from '@/features/profile/stores/useProfileStore';
import { useStudioStore as useStudioV2Store } from '@/features/studio/v2/studioStore';
import { INITIAL_STATS } from '@/constants';
import { createInitialSelectedEngineTelemetry } from '@/app/workspace/studioUtils';
import { EMPTY_RUNTIME_CATALOG } from '@/app/workspace/studioTypes';

/**
 * Reset every user-scoped Zustand store to its initial/empty state.
 *
 * Each store uses `setState(partial)` which performs a shallow merge,
 * so action functions (setters) are preserved — only data properties
 * are overwritten.
 */
export function resetAllStores(): void {
  /* ── Billing ─────────────────────────────────────────── */
  useBillingStore.setState({
    couponCode: '',
    isRedeemingCoupon: false,
    isBuyingTokenPack: false,
    selectedTokenPack: 'pack1',
    isRefreshingHistory: false,
    isClearingHistory: false,
  });

  /* ── Assistant ───────────────────────────────────────── */
  useAssistantStore.setState({
    isChatOpen: false,
    chatInput: '',
    chatHistory: [
      {
        role: 'ai',
        text: "Hello! I'm your creative assistant. I can help you write, edit, or direct your video.",
      },
    ],
    isChatLoading: false,
    assistantAutoApply: true,
    assistantApplyMode: 'append',
    lastAssistantDraft: '',
  });

  /* ── Runtime (engine telemetry, voice catalogs) ──────── */
  useRuntimeStore.setState({
    selectedEngineTelemetry: createInitialSelectedEngineTelemetry(),
    runtimeVoiceCatalogs: EMPTY_RUNTIME_CATALOG,
    backendHealth: null,
    isCheckingBackend: false,
  });

  /* ── Audio (playback, live chunks, queue) ────────────── */
  useAudioStore.setState({
    generatedAudioUrl: null,
    audioPlayerAutoplayNonce: 0,
    audioPlayerSessionKey: '',
    liveAudioChunks: [],
    studioQueueState: null,
    studioQueueAudioUrls: {},
  });

  /* ── Profile (stats, history, cloned voices) ─────────── */
  useProfileStore.setState({
    stats: INITIAL_STATS,
    history: [],
    clonedVoices: [],
    showSubscriptionModal: false,
  });

  /* ── Studio v2 (generation lifecycle) ────────────────── */
  useStudioV2Store.getState().reset();
}
