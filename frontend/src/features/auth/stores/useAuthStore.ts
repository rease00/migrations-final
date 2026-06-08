import { create } from 'zustand';
import type { UserProfile, AuthActionResult, SignInActionResult, SignUpActionResult } from '@/types';
import { authClient } from '@/services/authClient';

const BLANK_USER: UserProfile = {
  name: '',
  email: '',
  googleId: '',
  role: 'user',
  isAdmin: false,
  providers: [],
  adminActor: null,
};

interface SessionUser {
  id: string;
  name?: string | null;
  email?: string | null;
  role?: string | null;
  [key: string]: unknown;
}

const sessionUserToProfile = (user: SessionUser): UserProfile => ({
  uid: user.id,
  googleId: user.id,
  name: user.name || user.email || 'V FLOW AI User',
  email: user.email || '',
  role: user.role === 'admin' ? 'admin' : 'user',
  isAdmin: user.role === 'admin',
  providers: ['email'],
  adminActor: null,
});

export interface AuthState {
  user: UserProfile;
  authReady: boolean;
  sessionCookieReady: boolean;

  setUser: (user: UserProfile | ((prev: UserProfile) => UserProfile)) => void;
  setAuthReady: (ready: boolean) => void;
  setSessionCookieReady: (ready: boolean) => void;
  updateUser: (partial: Partial<UserProfile>) => void;

  signInWithEmail: (email: string, password: string) => Promise<SignInActionResult>;
  signUpWithEmail: (email: string, password: string, displayName?: string) => Promise<SignUpActionResult>;
  resendEmailVerification: (email: string, password: string) => Promise<AuthActionResult>;
  requestPasswordReset: (email: string) => Promise<AuthActionResult>;
  signOutUser: () => Promise<void>;
  signInWithGoogle: () => Promise<SignInActionResult>;
  signInWithFacebook: () => Promise<AuthActionResult>;
  startPhoneSignIn: (phoneNumber: string, recaptchaContainerId: string) => Promise<AuthActionResult>;
  confirmPhoneSignIn: (code: string) => Promise<AuthActionResult>;
  loginAsGuest: () => void;
  bootstrapSession: () => Promise<void>;

  clearAuthState: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: BLANK_USER,
  authReady: false,
  sessionCookieReady: false,

  setUser: (user) => set((state) => ({ user: typeof user === 'function' ? user(state.user) : user })),
  setAuthReady: (ready) => set({ authReady: ready }),
  setSessionCookieReady: (ready) => set({ sessionCookieReady: ready }),
  updateUser: (partial) => set((state) => ({ user: { ...state.user, ...partial } })),

  signInWithEmail: async (email, password) => {
    try {
      const res = await authClient.signIn.email({ email, password });
      if (res && res.data) {
        const profile = sessionUserToProfile(res.data.user);
        set({ user: profile, sessionCookieReady: true, authReady: true });
        return { ok: true };
      }
      return { ok: false, error: 'Sign-in failed. Please check your credentials.' };
    } catch (error: unknown) {
      return { ok: false, error: error instanceof Error ? error.message : 'Sign-in failed.' };
    }
  },

  signUpWithEmail: async (email, password, displayName) => {
    try {
      const res = await authClient.signUp.email({
        email,
        password,
        name: displayName || email,
      });
      if (res && res.data) {
        const profile = sessionUserToProfile(res.data.user);
        set({ user: profile, sessionCookieReady: true, authReady: true });
        return { ok: true };
      }
      return { ok: false, error: 'Registration failed.' };
    } catch (error: unknown) {
      return { ok: false, error: error instanceof Error ? error.message : 'Registration failed.' };
    }
  },

  resendEmailVerification: async () => {
    return { ok: false, error: 'Use settings page to resend verification.' };
  },

  requestPasswordReset: async (email) => {
    try {
      await authClient.requestPasswordReset({ email, redirectTo: '/app/reset-password' });
      return { ok: true };
    } catch (error: unknown) {
      return { ok: false, error: error instanceof Error ? error.message : 'Password reset request failed.' };
    }
  },

  signOutUser: async () => {
    try {
      await authClient.signOut();
    } catch (e: unknown) {
      // kept for prod error visibility
      console.warn('[useAuthStore] signout failed', e);
    }
    get().clearAuthState();
  },

  signInWithGoogle: async () => {
    try {
      await authClient.signIn.social({
        provider: 'google',
        callbackURL: '/app',
      });
      return { ok: true };
    } catch (error: unknown) {
      return { ok: false, error: error instanceof Error ? error.message : 'Google sign-in failed.' };
    }
  },

  signInWithFacebook: async () => {
    return { ok: false, error: 'Facebook sign-in is not available.' };
  },

  startPhoneSignIn: async () => {
    return { ok: false, error: 'Phone sign-in is not available.' };
  },

  confirmPhoneSignIn: async () => {
    return { ok: false, error: 'Phone verification is not available.' };
  },

  loginAsGuest: () => undefined,

  clearAuthState: () => {
    set({
      user: BLANK_USER,
      sessionCookieReady: false,
    });
  },

  bootstrapSession: async () => {
    try {
      const res = await authClient.getSession();
      if (res && res.data) {
        const profile = sessionUserToProfile(res.data.user);
        set({ user: profile, sessionCookieReady: true, authReady: true });
      } else {
        set({ user: BLANK_USER, sessionCookieReady: false, authReady: true });
      }
    } catch (error) {
      // kept for prod error visibility
      console.warn('[useAuthStore] session bootstrap failed', error);
      set({ user: BLANK_USER, sessionCookieReady: false, authReady: true });
    }
  },
}));
