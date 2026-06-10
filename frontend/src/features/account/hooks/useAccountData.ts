import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouteLoaderData } from 'react-router';
import { useUser } from '@/contexts/UserContext';
import { useNotifications } from '@/shared/notifications/NotificationProvider';
import { useBillingActions } from '@/features/billing/hooks/useBillingActions';
import { APP_ROUTE_PATHS } from '@/app/navigation';
import {
  fetchAccountEntitlements,
  fetchAccountProfile,
  fetchAccountBillingSummary,
  fetchMySupportConversations,
  upsertAccountProfile,
  createBillingPortalSession,
  postSupportMessage,
  markSupportConversationUnresolved,
  cancelBillingSubscription,
  resumeBillingSubscription,
  type AccountUserProfile,
  type AccountEntitlements,
  type AccountBillingSummary,
  type SupportConversation,
} from '@services/accountService';

import {
  readStorageString,
  writeStorageString,
  readStorageJson
} from '@/shared/storage/localStore';
import { STORAGE_KEYS } from '@/shared/storage/keys';
import { useUiStore } from '@/features/workspace/stores/useUiStore';
import { type UiBrandThemeId } from '@/shared/theme/brandThemes';
import {
  applyBrandThemeToDocument,
  applyFontScaleToDocument,
  applyMotionLevelToDocument,
  applyStaticModeToDocument,
  applyThemeModeToDocument,
  type ResolvedUiThemeMode,
  type UiThemeMode,
} from '@/shared/theme/themeDom';
import { writeThemeCookie } from '@/shared/theme/themeCookie';
import { sanitizeUiText } from '@/shared/ui/terminology';
import type { RootLoaderData } from '../../../../app/root';
import {
  resolveAccountTabFromSearch,
  DEFAULT_ACCOUNT_TAB,
  shouldLazyLoadAccountTab,
  normalizeAccountTab,
  type AccountTabKey
} from '../model/tabs';
import {
  ThemeChoice,
  SupportLoadState,
  SupportLoadOptions,
  BillingProfileSaveState,
  ReadersWorkspaceSnapshot,
} from '../model/types';
import { consumeBillingReturnState } from '../services/billingReturnState';
import {
  normalizePlanKey,
  toPlanName,
  buildFallbackBillingSummary,
  EMPTY_ACCOUNT_BILLING_PROFILE,
  normalizeBillingProfileDraft,
  serializeBillingProfileDraft,
  toBillingProfilePayload
} from './accountUtils';
import { resolveHistoryVoiceLabel } from '@/shared/voices/historyVoiceLabel';
import { getEngineDisplayName } from '@services/engineDisplay';
import { resolvePrimeAllowedEngines, normalizeEngineToken } from '@/shared/workspace/mainAppHelpers';
import { statusToneFromConversation, statusToneFromPriority, describePaymentMethod, formatDate } from '../components/AccountShared';
import { getBillingActionVisibility } from '@/components/account/accountCenterLayout';

const EAGER_ACCOUNT_TABS: AccountTabKey[] = ['account'];

const SUPPORTED_THEME_CHOICES: ReadonlySet<ThemeChoice> = new Set<ThemeChoice>(['light', 'dark', 'system']);
const SUPPORTED_BRAND_CHOICES: ReadonlySet<UiBrandThemeId> = new Set<UiBrandThemeId>([
  'vflow',
  'neon',
  'aurora',
  'sunset',
  'emerald',
  'midnight',
]);

const normalizeThemeChoice = (value: string | null | undefined): ThemeChoice => {
  const token = String(value || '').trim().toLowerCase();
  if (SUPPORTED_THEME_CHOICES.has(token as ThemeChoice)) {
    return token as ThemeChoice;
  }
  return 'system';
};

const normalizeBrandChoice = (value: string | null | undefined): UiBrandThemeId => {
  const token = String(value || '').trim().toLowerCase();
  if (SUPPORTED_BRAND_CHOICES.has(token as UiBrandThemeId)) {
    return token as UiBrandThemeId;
  }
  return 'vflow';
};

export function useAccountData(initialTab?: AccountTabKey) {
  const {
    user,
    stats,
    history,
    isAdmin,
    hasUnlimitedAccess,
    deleteAccount,
    signOutUser,
    updateUser,
    setShowSubscriptionModal,
    loadHistory,
    refreshEntitlements,
  } = useUser();

  // Read the SSR-resolved theme from the root loader. This is the
  // single source of truth for the initial render; localStorage is
  // only consulted on the client when the loader data is unavailable
  // (e.g., during a hot reload that hasn't re-run the loader).
  const rootData = useRouteLoaderData<RootLoaderData>('root');

  const hasSessionIdentity = Boolean(String(user.uid || '').trim());
  const { emit, prefs, setPrefs } = useNotifications();
  const baseUrl = '/api/v1';
  const billingActions = useBillingActions({ baseUrl, returnPath: APP_ROUTE_PATHS.billing });

  const [themeChoice, setThemeChoiceState] = useState<ThemeChoice>(() => {
    if (rootData) {
      return normalizeThemeChoice(rootData.themeMode as UiThemeMode);
    }
    if (typeof window === 'undefined') return 'system';
    return normalizeThemeChoice(readStorageString(STORAGE_KEYS.uiTheme));
  });

  const [brandThemeChoice, setBrandThemeChoiceState] = useState<UiBrandThemeId>(() => {
    if (rootData) {
      return normalizeBrandChoice(rootData.brandTheme);
    }
    if (typeof window === 'undefined') return 'vflow';
    return normalizeBrandChoice(readStorageString(STORAGE_KEYS.uiBrandTheme));
  });

  const [resolvedTheme, setResolvedTheme] = useState<ResolvedUiThemeMode>(
    () => (rootData?.resolvedTheme ?? 'dark') as ResolvedUiThemeMode,
  );
  const [hasMounted, setHasMounted] = useState(false);

  // Pick up loader data when it arrives after initial mount.
  useEffect(() => {
    if (!rootData) return;
    setThemeChoiceState(normalizeThemeChoice(rootData.themeMode as UiThemeMode));
    setBrandThemeChoiceState(normalizeBrandChoice(rootData.brandTheme));
    setResolvedTheme(rootData.resolvedTheme as ResolvedUiThemeMode);
  }, [rootData]);

  // Sync resolved theme with system/choice
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => {
      const resolved = themeChoice === 'system' ? (media.matches ? 'dark' : 'light') : themeChoice as 'light' | 'dark';
      setResolvedTheme(resolved);
    };
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [themeChoice]);

  // Keep the document attribute set in sync with the loader-resolved
  // values (the root.tsx <html> attrs are already correct, but the
  // body-level classes need to match).
  // NOTE: ThemeWatcher (in FullAppProviders) now handles reactive DOM
  // sync from the Zustand store. This legacy effect is kept for the
  // SSR→client transition but the ThemeWatcher takes over afterwards.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    applyThemeModeToDocument(document, themeChoice as UiThemeMode, resolvedTheme);
    applyBrandThemeToDocument(document, brandThemeChoice);
    if (rootData) {
      applyMotionLevelToDocument(document, rootData.motionLevel);
      applyStaticModeToDocument(document, rootData.staticMode);
      const cleanupFont = applyFontScaleToDocument(document, rootData.fontScale);
      return () => {
        cleanupFont();
      };
    }
    return undefined;
  }, [themeChoice, resolvedTheme, brandThemeChoice, rootData]);

  const isDarkUi = resolvedTheme === 'dark';

  const setThemeChoice = useCallback((choice: ThemeChoice) => {
    setThemeChoiceState(choice);
    writeStorageString(STORAGE_KEYS.uiTheme, choice);
    writeThemeCookie('theme', choice);
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const resolved = choice === 'system' ? (media.matches ? 'dark' : 'light') : choice as 'light' | 'dark';
    setResolvedTheme(resolved);
    // Sync to Zustand store so ThemeWatcher handles DOM + cookie reactively
    const store = useUiStore.getState();
    store.setUiTheme(choice as UiThemeMode);
    store.setResolvedTheme(resolved);
  }, []);

  const setBrandThemeChoice = useCallback((id: UiBrandThemeId) => {
    setBrandThemeChoiceState(id);
    writeStorageString(STORAGE_KEYS.uiBrandTheme, id);
    writeThemeCookie('brand', id);
    // Sync to Zustand store so ThemeWatcher handles DOM + cookie reactively
    const store = useUiStore.getState();
    store.setUiBrandTheme(id);
  }, []);
  
  const [accountProfile, setAccountProfile] = useState<AccountUserProfile | null>(null);
  const [accountEntitlements, setAccountEntitlements] = useState<AccountEntitlements | null>(null);
  const [billingSummary, setBillingSummary] = useState<AccountBillingSummary | null>(null);
  
  const [supportText, setSupportText] = useState('');
  const [supportConversations, setSupportConversations] = useState<SupportConversation[]>([]);
  const [supportLoadState, setSupportLoadState] = useState<SupportLoadState>('idle');
  const [supportLoadError, setSupportLoadError] = useState('');
  const supportLoadAttemptedRef = useRef(false);
  
  const [isLoadingCore, setIsLoadingCore] = useState(true);
  const [isLoadingSupport, setIsLoadingSupport] = useState(false);
  const [isLoadingActivity, setIsLoadingActivity] = useState(false);
  const [isSendingSupport, setIsSendingSupport] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isOpeningBillingPortal, setIsOpeningBillingPortal] = useState(false);
  
  const [subscriptionAction, setSubscriptionAction] = useState<'cancel' | 'resume' | null>(null);
  const [isCancelDialogOpen, setIsCancelDialogOpen] = useState(false);
  const [showAllInvoices, setShowAllInvoices] = useState(false);
  
  const [billingProfileDraft, setBillingProfileDraft] = useState(EMPTY_ACCOUNT_BILLING_PROFILE);
  const [billingProfileSourceKey, setBillingProfileSourceKey] = useState('');
  const [billingProfileSaveState, setBillingProfileSaveState] = useState<BillingProfileSaveState>('idle');
  const [billingProfileSaveError, setBillingProfileSaveError] = useState('');

  // Sync draft with fetched profile
  useEffect(() => {
    if (accountProfile) {
      const draft = normalizeBillingProfileDraft(accountProfile.billingProfile);
      setBillingProfileDraft(draft);
      setBillingProfileSourceKey(serializeBillingProfileDraft(draft));
    }
  }, [accountProfile]);

  // Debounced Autosave Logic
  useEffect(() => {
    const currentKey = serializeBillingProfileDraft(billingProfileDraft);
    if (!currentKey || currentKey === billingProfileSourceKey || billingProfileSaveState === 'saving') return;

    const timer = setTimeout(async () => {
      setBillingProfileSaveState('saving');
      try {
        const payload = toBillingProfilePayload(billingProfileDraft);
        if (payload) {
          await upsertAccountProfile({ billingProfile: payload });
        }
        setBillingProfileSourceKey(currentKey);
        setBillingProfileSaveState('saved');
        setTimeout(() => setBillingProfileSaveState('idle'), 3000);
      } catch (err) {
        setBillingProfileSaveState('error');
        setBillingProfileSaveError('Failed to save changes');
      }
    }, 1500);

    return () => clearTimeout(timer);
  }, [billingProfileDraft, billingProfileSourceKey, billingProfileSaveState]);
  
  const [activeTab, setActiveTab] = useState<AccountTabKey>(() => {
    if (initialTab) return initialTab;
    if (typeof window !== 'undefined') {
      const path = window.location.pathname || '';
      if (path.endsWith('/billing') || path.includes('/billing')) {
        return 'billing';
      }
      const params = new URLSearchParams(window.location.search);
      const searchTab = params.get('vf-tab');
      if (searchTab) {
        return normalizeAccountTab(searchTab);
      }
    }
    return DEFAULT_ACCOUNT_TAB;
  });

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);
  const [readersSnapshot, setReadersSnapshot] = useState<ReadersWorkspaceSnapshot>({
    favoritesCount: 0,
    lastPlayedTitle: '',
    selectedProjectId: '',
    selectedChapterId: '',
  });
  
  const [highlightedConversationId, setHighlightedConversationId] = useState<string>('');
  const [deleteConfirmPhrase, setDeleteConfirmPhrase] = useState('');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState<string | null>(null);

  const conversationRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const syncCoreAccountData = useCallback(async (announceErrors: boolean) => {
    if (!hasSessionIdentity) return;
    const [refreshResult, profileResult, entitlementsResult, billingResult] = await Promise.allSettled([
      refreshEntitlements(),
      fetchAccountProfile(),
      fetchAccountEntitlements(),
      fetchAccountBillingSummary(),
    ]);

    if (profileResult.status === 'fulfilled') {
       setAccountProfile(profileResult.value.profile);
    }
    if (entitlementsResult.status === 'fulfilled') setAccountEntitlements(entitlementsResult.value);
    if (billingResult.status === 'fulfilled') {
      setBillingSummary(billingResult.value);
      const resolvedUserId = String(billingResult.value.profile.userId || '').trim().toLowerCase();
      if (resolvedUserId && resolvedUserId !== user.userId) {
        updateUser({ userId: resolvedUserId });
      }
    }
  }, [hasSessionIdentity, refreshEntitlements, updateUser, user.userId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setHasMounted(true);
    syncCoreAccountData(false);
  }, [syncCoreAccountData]);

  const summary = useMemo(
    () => buildFallbackBillingSummary(user, stats, accountProfile, accountEntitlements, billingSummary),
    [accountEntitlements, accountProfile, billingSummary, stats, user]
  );

  const planName = summary.plan.name;
  const isPaidPlan = summary.plan.key !== 'free';
  const monthlyUsed = Math.max(0, Number(stats.vfUsage.monthly.totalVf || 0));
  const monthlyLimit = Number(summary.plan.monthlyVfLimit || 0);
  const availableBalance = hasUnlimitedAccess
    ? Number.POSITIVE_INFINITY
    : Math.max(0, Number(stats.wallet?.monthlyFreeRemaining || 0) + Number(stats.wallet?.paidVfBalance || 0));

  const projectedUsage = useMemo(() => {
    if (hasUnlimitedAccess || monthlyUsed === 0) return 0;
    const now = new Date();
    const currentDay = now.getDate();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    return Math.round((monthlyUsed / currentDay) * daysInMonth);
  }, [hasUnlimitedAccess, monthlyUsed]);

  const isProjectedUsageVisible = !hasUnlimitedAccess && monthlyUsed > 50;
  
  const paymentMethodLabel = describePaymentMethod(summary);
  const memberSinceLabel = accountProfile?.createdAt ? formatDate(accountProfile.createdAt) : 'Unavailable';
  const canManageBilling = Boolean(summary.billing.hasBillingManagement ?? summary.billing.hasPortalAccess ?? isPaidPlan);
  const billingActionVisibility = useMemo(() => getBillingActionVisibility(summary), [summary]);
  
  const providerLabels = Array.isArray(user.providers) ? user.providers.filter(Boolean) : [];
  const providerSummary = providerLabels.length > 0 ? providerLabels.map((p: any) => p.includes('google') ? 'Google' : p.includes('pass') ? 'Email' : p).join(', ') : 'Email';

  const activityRows = useMemo(
    () => history.slice(0, 8).map((item) => ({
      id: item.id,
      timestampLabel: new Date(Number(item.timestamp || Date.now())).toLocaleDateString(),
      engineLabel: getEngineDisplayName(normalizeEngineToken(item.engine, 'PRIME')),
      voiceLabel: sanitizeUiText(resolveHistoryVoiceLabel(item)),
      charCount: Math.max(0, Number(item.chars || (item.text || '').length || 0)),
      statusTone: item.status === 'failed' ? 'warning' as const : 'success' as const,
      statusLabel: item.status || 'completed',
      preview: sanitizeUiText(String(item.text || '').replace(/\s+/g, ' ').trim()) || 'No preview available.',
    })),
    [history]
  );

  const supportConversationCards = useMemo(
    () => supportConversations.map((conv) => ({
      conversationId: conv.conversationId,
      canReopen: !['open', 'needs_human'].includes(String(conv.status || '').toLowerCase()),
      lastUpdated: conv.lastMessageAt || conv.updatedAt,
      statusTone: statusToneFromConversation(conv.status),
      statusLabel: conv.status || 'Open',
      priorityTone: statusToneFromPriority(conv.priority),
      priorityLabel: conv.priority || 'Normal',
    })),
    [supportConversations]
  );

  const readersFavoritesSummary = readersSnapshot.favoritesCount > 0
    ? `${readersSnapshot.favoritesCount} saved title${readersSnapshot.favoritesCount === 1 ? '' : 's'}`
    : 'No saved titles yet';
  const readersProgressSummary = readersSnapshot.lastPlayedTitle
    ? `Continue ${readersSnapshot.lastPlayedTitle}`
    : 'No reader resume point saved yet';
  const writerWorkspaceSummary = readersSnapshot.selectedProjectId
    ? readersSnapshot.selectedChapterId
      ? 'Project and chapter progress are saved locally'
      : 'Project selected and ready for chapter drafting'
    : 'No active writer project yet';

  const allowedEngines = useMemo(
    () => resolvePrimeAllowedEngines({
      hasUnlimitedAccess,
      isPaidBillingPlan: isPaidPlan,
      paidVfBalance: Number(stats.wallet?.paidVfBalance || 0),
    }),
    [hasUnlimitedAccess, isPaidPlan, stats.wallet?.paidVfBalance]
  );

  const allowedEngineSummary = allowedEngines.length > 0
    ? allowedEngines.map((engine) => getEngineDisplayName(engine)).join(', ') 
    : 'Awaiting entitlement sync';

  const accountOverviewItems = useMemo(() => ([
    { id: 'current-plan', label: 'Current plan', value: planName, detail: summary.subscription.status || 'Active' },
    { id: 'studio-access', label: 'Studio access', value: allowedEngineSummary, detail: 'Generation engines' },
    { id: 'readers', label: 'Novels', value: readersFavoritesSummary, detail: readersProgressSummary },
    { id: 'writer', label: 'Writer', value: readersSnapshot.selectedProjectId ? 'Draft in progress' : 'Writer ready', detail: writerWorkspaceSummary },
  ]), [allowedEngineSummary, planName, readersFavoritesSummary, readersProgressSummary, readersSnapshot.selectedProjectId, summary.subscription.status, writerWorkspaceSummary]);

  return {
    user,
    stats,
    summary,
    activityRows,
    supportConversationCards,
    isDarkUi,
    themeChoice,
    setThemeChoice,
    brandThemeChoice,
    setBrandThemeChoice,
    activeTab,
    setActiveTab,
    isLoadingCore,
    isLoadingSupport,
    isLoadingActivity,
    isRefreshing,
    billingProfileDraft,
    billingProfileSaveState,
    billingProfileSaveError,
    showAllInvoices,
    setShowAllInvoices,
    isCancelDialogOpen,
    setIsCancelDialogOpen,
    subscriptionAction,
    isOpeningBillingPortal,
    deleteConfirmPhrase,
    setDeleteConfirmPhrase,
    isDeletingAccount,
    deleteAccountError,
    planName,
    isPaidPlan,
    monthlyUsed,
    monthlyLimit,
    availableBalance,
    paymentMethodLabel,
    memberSinceLabel,
    canManageBilling,
    billingActionVisibility,
    providerSummary,
    readersFavoritesSummary,
    readersProgressSummary,
    writerWorkspaceSummary,
    allowedEngineSummary,
    accountOverviewItems,
    readersSnapshot,
    projectedUsage,
    isProjectedUsageVisible,
    supportText,
    setSupportText,
    supportLoadState,
    supportLoadError,
    highlightedConversationId,
    setHighlightedConversationId,
    hasUnlimitedAccess,
    isSendingSupport,
    // Actions
    handleRefresh: async () => {
       setIsRefreshing(true);
       await syncCoreAccountData(true);
       setIsRefreshing(false);
    },
    handleSendSupport: async () => {
      if (!supportText.trim()) return;
      setIsSendingSupport(true);
      try {
        await postSupportMessage({ text: supportText });
        setSupportText('');
        // Refresh conversations
        const items = await fetchMySupportConversations();
        setSupportConversations(items);
      } catch (err) {
        console.error('Failed to send support message:', err);
      } finally {
        setIsSendingSupport(false);
      }
    },
    handleMarkUnresolved: async (id: string) => {
      try {
        await markSupportConversationUnresolved(id);
        const items = await fetchMySupportConversations();
        setSupportConversations(items);
      } catch (err) {
        console.error('Failed to mark conversation unresolved:', err);
      }
    },
    handleDeleteAccount: async () => {
      if (deleteConfirmPhrase !== 'DELETE_MY_ACCOUNT') {
        setDeleteAccountError('Invalid confirmation phrase');
        return;
      }
      setIsDeletingAccount(true);
      setDeleteAccountError(null);
      try {
        await deleteAccount();
        await signOutUser();
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        setDeleteAccountError(error.message || 'Failed to delete account');
      } finally {
        setIsDeletingAccount(false);
      }
    },
    handleRecurringAction: async (intent: 'cancel' | 'resume') => {
      try {
        if (intent === 'cancel') {
          await cancelBillingSubscription();
        } else {
          await resumeBillingSubscription();
        }
        await syncCoreAccountData(true);
      } catch (err) {
        console.error(`Failed to ${intent} subscription:`, err);
      }
    },
    handleOpenBillingPortal: async () => {
      if (isOpeningBillingPortal) return;
      setIsOpeningBillingPortal(true);
      try {
        const session = await createBillingPortalSession(undefined, { returnUrl: window.location.href });
        window.location.href = session.url;
      } catch (err) {
        console.error('Failed to open billing portal:', err);
        setIsOpeningBillingPortal(false);
      }
    },
    handleBillingProfileFieldChange: (field: string, value: string) => {
      setBillingProfileDraft(prev => ({ ...prev, [field]: value }));
    },
    conversationRefs,
    prefs,
    setPrefs,
    isAdmin,
    signOutUser,
    deleteAccount,
    updateUser,
    setShowSubscriptionModal,
    refreshEntitlements,
    loadHistory,
    hasSessionIdentity,
    loadSupportData: async () => {
      if (supportLoadAttemptedRef.current) return;
      setIsLoadingSupport(true);
      setSupportLoadState('loading');
      try {
        const items = await fetchMySupportConversations();
        setSupportConversations(items);
        setSupportLoadState('ready');
        supportLoadAttemptedRef.current = true;
      } catch (err) {
        setSupportLoadState('error');
        setSupportLoadError('Failed to load conversations');
      } finally {
        setIsLoadingSupport(false);
      }
    },
    loadActivityData: async () => {
      setIsLoadingActivity(true);
      try {
        await loadHistory();
      } finally {
        setIsLoadingActivity(false);
      }
    },
  };
}
