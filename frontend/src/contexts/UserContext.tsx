import React, { createContext, useCallback, useContext, useEffect, useMemo, ReactNode } from 'react';
import { useLocation } from 'react-router';
import { dispatchGlobalToast } from '@/shared/notifications/toastBridge';
import {
  CharacterProfile,
  UserContextType,
  UserProfile,
} from '@/types';
import { ACCOUNT_DELETE_CONFIRM_PHRASE, deleteAccount as deleteAccountRequest } from '@services/accountService';
import { fetchAdminActor } from '@services/adminService';
import { hasActiveAdminActor } from '@/shared/auth/adminAccess';
import { clearDriveTokenCache } from '@services/driveAuthService';
import { shouldBootstrapAccountDataForPath } from '@/app/navigation';
import { STORAGE_KEYS } from '@/shared/storage/keys';
import { removeStorageKey } from '@/shared/storage/localStore';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { useProfileStore } from '@/features/profile/stores/useProfileStore';
import { useCharacterStore } from '@/features/characters/stores/useCharacterStore';
import { startSessionMonitor, stopSessionMonitor } from '@/services/sessionRefreshService';
import { minutesUntilSessionExpiry } from '@/shared/auth/sessionValidator';

export const BLANK_USER: UserProfile = {
  name: '',
  email: '',
  googleId: '',
  role: 'user',
  isAdmin: false,
  providers: [],
  adminActor: null,
};


interface ExtendedUserContextType extends Omit<UserContextType, 'deleteAccount'> {
  syncCast: (cast: string[] | CharacterProfile[]) => void;
  isSyncing: boolean;
  sessionCookieReady: boolean;
  refreshEntitlements: () => Promise<void>;
  deleteAccount: () => Promise<void>;
}

const UserContext = createContext<ExtendedUserContextType | undefined>(undefined);
export const USER_CONTEXT_CHARACTER_SYNC_WARNING_EVENT = 'voiceflow:user-character-sync-warning';

const CANONICAL_API_BASE = '/api/v2';

export const buildEmailVerificationActionSettings = (): { url: string; handleCodeInApp: false } | undefined => {
  const isProd = typeof process !== 'undefined' && process.env?.NODE_ENV === 'production';
  const configured = String(import.meta.env.VITE_AUTH_EMAIL_VERIFY_CONTINUE_URL || '').trim();
  
  if (isProd && !configured) {
    return undefined;
  }

  if (configured) {
    try {
      const parsed = new URL(configured);
      if (isProd && parsed.protocol !== 'https:') {
        return undefined;
      }
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return { url: parsed.toString(), handleCodeInApp: false };
      }
    } catch { /* no-op */ }
  }

  if (isProd) {
    return undefined;
  }

  if (typeof window === 'undefined' || !window.location) return undefined;
  const url = new URL(window.location.href);
  url.pathname = '/app/login';
  url.search = '';
  return { url: url.toString(), handleCodeInApp: false };
};

export const buildUnverifiedEmailSignInResult = (message = 'Verify your email before signing in. Check your inbox/spam and then try again.') => ({
  ok: false,
  error: message,
  requiresEmailVerification: true,
  canResendVerification: true,
});

export const UserProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { pathname } = useLocation();

  const user = useAuthStore((s) => s.user);
  const authReady = useAuthStore((s) => s.authReady);
  const sessionCookieReady = useAuthStore((s) => s.sessionCookieReady);
  const signInWithEmail = useAuthStore((s) => s.signInWithEmail);
  const signUpWithEmail = useAuthStore((s) => s.signUpWithEmail);
  const signOutUser = useAuthStore((s) => s.signOutUser);
  const signInWithGoogle = useAuthStore((s) => s.signInWithGoogle);
  const resendEmailVerification = useAuthStore((s) => s.resendEmailVerification);
  const requestPasswordReset = useAuthStore((s) => s.requestPasswordReset);
  const loginAsGuest = useAuthStore((s) => s.loginAsGuest);
  const updateUser = useAuthStore((s) => s.updateUser);
  const setAuthReady = useAuthStore((s) => s.setAuthReady);
  const setSessionCookieReady = useAuthStore((s) => s.setSessionCookieReady);
  const bootstrapSession = useAuthStore((s) => s.bootstrapSession);

  const stats = useProfileStore((s) => s.stats);
  const history = useProfileStore((s) => s.history);
  const clonedVoices = useProfileStore((s) => s.clonedVoices);
  const showSubscriptionModal = useProfileStore((s) => s.showSubscriptionModal);
  const updateStats = useProfileStore((s) => s.updateStats);
  const setShowSubscriptionModal = useProfileStore((s) => s.setShowSubscriptionModal);
  const loadHistory = useProfileStore((s) => s.loadHistory);
  const addToHistory = useProfileStore((s) => s.addToHistory);
  const clearHistory = useProfileStore((s) => s.clearHistory);
  const addClonedVoice = useProfileStore((s) => s.addClonedVoice);
  const clearProfileClonedVoices = useProfileStore((s) => s.clearProfileClonedVoices);
  const profileRefreshEntitlements = useProfileStore((s) => s.refreshEntitlements);

  const characterLibrary = useCharacterStore((s) => s.characterLibrary);
  const isSyncing = useCharacterStore((s) => s.isSyncing);
  const updateCharacter = useCharacterStore((s) => s.updateCharacter);
  const deleteCharacter = useCharacterStore((s) => s.deleteCharacter);
  const syncCast = useCharacterStore((s) => s.syncCast);
  const getVoiceForCharacter = useCharacterStore((s) => s.getVoiceForCharacter);
  const bootstrapCharacterSync = useCharacterStore((s) => s.bootstrapCharacterSync);
  const resetCharacterLibrary = useCharacterStore((s) => s.resetCharacterLibrary);

  const shouldBootstrapAccountData = useMemo(
    () => shouldBootstrapAccountDataForPath(pathname),
    [pathname]
  );

  const isAdmin = Boolean(user.isAdmin);
  const isAuthenticated = Boolean(user.uid);
  const hasUnlimitedAccess = isAdmin;

  const refreshEntitlements = useCallback(async () => {
    await profileRefreshEntitlements(user.uid);
  }, [profileRefreshEntitlements, user.uid]);

  const refreshAdminActor = useCallback(async () => {
    const currentUid = String(user.uid || '').trim();
    if (!currentUid) {
      if (user.adminActor) updateUser({ adminActor: null });
      return;
    }
    try {
      const rawActor = await fetchAdminActor(CANONICAL_API_BASE);
      const actor = rawActor?.actor || rawActor;
      const actorPayload = {
        uid: String(actor.uid || '').trim() || currentUid,
        role: String(actor.role || 'super_admin'),
        status: String(actor.status || 'active'),
        permissions: Array.isArray(actor.permissions) ? actor.permissions.map((item: string) => String(item || '')) : [],
        ...(actor.userId ? { userId: actor.userId } : {}),
        ...(actor.source ? { source: actor.source } : {}),
      };
      const hasOperatorAccess = hasActiveAdminActor(actorPayload);
      const targetRole = user.isAdmin || hasOperatorAccess ? 'admin' : 'user';
      const targetAdminActor = hasOperatorAccess ? actorPayload : null;

      const roleChanged = user.role !== targetRole;
      let actorChanged = false;
      if (!user.adminActor && targetAdminActor) {
        actorChanged = true;
      } else if (user.adminActor && !targetAdminActor) {
        actorChanged = true;
      } else if (user.adminActor && targetAdminActor) {
        if (
          user.adminActor.uid !== targetAdminActor.uid ||
          user.adminActor.role !== targetAdminActor.role ||
          user.adminActor.status !== targetAdminActor.status ||
          user.adminActor.userId !== targetAdminActor.userId ||
          user.adminActor.source !== targetAdminActor.source ||
          user.adminActor.permissions.length !== targetAdminActor.permissions.length ||
          !user.adminActor.permissions.every((p: string, i: number) => p === targetAdminActor.permissions[i])
        ) {
          actorChanged = true;
        }
      }

      if ((roleChanged || actorChanged) && String(user.uid || '').trim() === currentUid) {
        updateUser({
          role: targetRole,
          adminActor: targetAdminActor,
        });
      }
    } catch {
      // No-op to avoid triggering state updates on errors
    }
  }, [user.uid, user.adminActor, user.isAdmin, user.role, updateUser]);

  const signOutUserAndCleanup: ExtendedUserContextType['deleteAccount'] = useCallback(async () => {
    setSessionCookieReady(false);
    await signOutUser();
    clearDriveTokenCache();
    removeStorageKey(STORAGE_KEYS.settings);
    removeStorageKey(STORAGE_KEYS.stats);
    removeStorageKey(STORAGE_KEYS.studioSidebarMode);
    removeStorageKey(STORAGE_KEYS.studioEditorMode);
    removeStorageKey(STORAGE_KEYS.studioDraftText);
    removeStorageKey(STORAGE_KEYS.studioDraftHistory);
    removeStorageKey(STORAGE_KEYS.workspaceActiveTab);
    removeStorageKey(STORAGE_KEYS.studioRailTab);
    removeStorageKey(STORAGE_KEYS.studioQueue);
    removeStorageKey(STORAGE_KEYS.studioSingleInflightGeneration);
    removeStorageKey(STORAGE_KEYS.studioSpeakerVcReferences);
    resetCharacterLibrary();
    setShowSubscriptionModal(false);
    clearProfileClonedVoices();
  }, [signOutUser, resetCharacterLibrary, setShowSubscriptionModal, clearProfileClonedVoices, setSessionCookieReady]);

  useEffect(() => {
    let isMounted = true;
    let authResolved = false;
    const markAuthReady = () => {
      if (!isMounted || authResolved) return;
      authResolved = true;
      setAuthReady(true);
    };
    const authReadyFallbackTimer = typeof window !== 'undefined'
      ? window.setTimeout(markAuthReady, 30000)
      : null;

    const initSession = async () => {
      await bootstrapSession();
      if (!isMounted) return;
      const currentUser = useAuthStore.getState().user;
      if (currentUser.uid) {
        void bootstrapCharacterSync(currentUser.uid);
      }
      markAuthReady();
    };

    void initSession();

    return () => {
      isMounted = false;
      if (authReadyFallbackTimer !== null) {
        window.clearTimeout(authReadyFallbackTimer);
      }
    };
    // Run only once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const safeUid = String(user.uid || '').trim();
    if (!safeUid) return;
    if (!shouldBootstrapAccountData) return;
    if (user.isAdmin) {
      void refreshAdminActor();
    }
  }, [refreshAdminActor, shouldBootstrapAccountData, user.isAdmin, user.uid]);

  useEffect(() => {
    const safeUid = String(user.uid || '').trim();
    if (!safeUid || !shouldBootstrapAccountData) return;
    void Promise.allSettled([refreshEntitlements(), loadHistory(user.uid)]);
  }, [loadHistory, refreshEntitlements, shouldBootstrapAccountData, user.uid]);

  // --- Client-side session monitoring ---
  // Proactively refreshes the session before expiry and shows
  // a toast warning when the session is about to expire.
  useEffect(() => {
    const safeUid = String(user.uid || '').trim();
    if (!safeUid) return;

    // Warn if session is expiring within 5 minutes
    const minsLeft = minutesUntilSessionExpiry();
    if (minsLeft !== null && minsLeft < 5 && minsLeft > 0) {
      dispatchGlobalToast(`Your session will expire in ${minsLeft} minutes.`, 'warning');
    }

    // Start the session monitor that auto-refreshes at 80% of expiry
    const cleanup = startSessionMonitor(
      undefined,
      () => {
        // Session expired — show toast then redirect
        dispatchGlobalToast('Your session has expired. Please sign in again.', 'error');
        setTimeout(() => { window.location.href = '/app/login'; }, 2000);
      }
    );

    return () => {
      cleanup();
      stopSessionMonitor();
    };
  }, [user.uid]);

  const contextValue = useMemo<ExtendedUserContextType>(() => ({
    user,
    authReady,
    sessionCookieReady,
    updateUser,
    stats,
    updateStats,
    history,
    loadHistory: async (limit?: number) => { await loadHistory(user.uid, limit); },
    addToHistory,
    clearHistory: async () => { await clearHistory(); },
    deleteAccount: async () => {
      await deleteAccountRequest(undefined, ACCOUNT_DELETE_CONFIRM_PHRASE);
      await signOutUserAndCleanup();
    },
    clonedVoices,
    addClonedVoice,
    showSubscriptionModal,
    setShowSubscriptionModal,
    recordTtsUsage: () => { void refreshEntitlements(); },
    characterLibrary,
    updateCharacter,
    deleteCharacter,
    getVoiceForCharacter,
    signInWithEmail,
    signUpWithEmail,
    resendEmailVerification,
    requestPasswordReset,
    signOutUser: signOutUserAndCleanup,
    signInWithGoogle,
    loginAsGuest,
    isAuthenticated,
    isAdmin,
    hasUnlimitedAccess,
    refreshAdminActor,
    syncCast,
    isSyncing,
    refreshEntitlements,
  }), [
    user, authReady, sessionCookieReady, updateUser, stats, updateStats,
    history, loadHistory, addToHistory, clearHistory,
    clonedVoices, addClonedVoice, showSubscriptionModal, setShowSubscriptionModal,
    characterLibrary, updateCharacter, deleteCharacter, getVoiceForCharacter,
    signInWithEmail, signUpWithEmail, resendEmailVerification, requestPasswordReset, signOutUserAndCleanup,
    signInWithGoogle, loginAsGuest,
    isAuthenticated, isAdmin, hasUnlimitedAccess, refreshAdminActor, refreshEntitlements,
    syncCast, isSyncing,
  ]);

  return <UserContext.Provider value={contextValue}>{children}</UserContext.Provider>;
};

export const useUser = () => {
  const context = useContext(UserContext);
  if (!context) throw new Error('useUser must be used within a UserProvider');
  return context;
};

export const useOptionalUser = () => useContext(UserContext);

