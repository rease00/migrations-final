// Legacy screen routing — replaced by React Router v7 declarative routing.
// All navigation now uses useNavigate() with path strings directly.
// These functions are kept for backward compatibility with test files.

type LegacyScreen = string;

const SCREENS: Record<string, string> = {
  ONBOARDING: '/app/onboarding',
  LOGIN: '/app/login',
  USER_ID_SETUP: '/app/user-id-setup',
  MAIN: '/app',
  PROFILE: '/app/profile',
};

export const requiresAuthenticatedScreen = (screen: LegacyScreen): boolean => (
  screen === 'MAIN' ||
  screen === 'PROFILE'
);

export const resolveScreenFromSearch = (search: string): LegacyScreen | null => {
  const forced = String(new URLSearchParams(search).get('vf-screen') || '').trim().toLowerCase();
  if (forced === 'login') return 'LOGIN';
  if (forced === 'profile') return 'PROFILE';
  if (forced === 'uid' || forced === 'userid' || forced === 'user-id') return 'MAIN';
  if (forced === 'main') return 'MAIN';
  return null;
};

export const resolveInitialScreen = (search: string, isDev: boolean): LegacyScreen => {
  if (!isDev) return 'ONBOARDING';
  const forced = String(new URLSearchParams(search).get('vf-screen') || '').trim().toLowerCase();
  if (forced === 'login') return 'LOGIN';
  if (forced === 'uid' || forced === 'userid' || forced === 'user-id') return 'MAIN';
  if (forced === 'main') return 'MAIN';
  if (forced === 'profile') return 'PROFILE';
  return 'ONBOARDING';
};

export interface ResolveSessionScreenArgs {
  authReady: boolean;
  currentScreen: LegacyScreen;
  hasSession: boolean;
  canOpenAdminConsole: boolean;
}

export const resolveSessionScreen = ({
  authReady,
  currentScreen,
  hasSession,
  canOpenAdminConsole,
}: ResolveSessionScreenArgs): LegacyScreen | null => {
  if (!authReady) return null;

  if (!hasSession) {
    if (currentScreen === 'USER_ID_SETUP') return 'LOGIN';
    if (currentScreen === 'PROFILE') return 'LOGIN';
    return null;
  }

  if (canOpenAdminConsole) {
    if (
      currentScreen === 'LOGIN' ||
      currentScreen === 'ONBOARDING'
    ) {
      return 'MAIN';
    }
    return null;
  }
  if (currentScreen === 'USER_ID_SETUP') {
    return 'MAIN';
  }

  if (currentScreen === 'LOGIN' || currentScreen === 'ONBOARDING') {
    return 'MAIN';
  }

  return null;
};
