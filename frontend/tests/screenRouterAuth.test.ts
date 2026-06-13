import { describe, expect, it } from 'vitest';
import { requiresAuthenticatedScreen, resolveScreenFromSearch } from '../src/app/router/screenRouting';

describe('requiresAuthenticatedScreen', () => {
  it('requires authentication for main and profile screens', () => {
    expect(requiresAuthenticatedScreen('MAIN')).toBe(true);
    expect(requiresAuthenticatedScreen('PROFILE')).toBe(true);
    expect(requiresAuthenticatedScreen('USER_ID_SETUP')).toBe(false);
  });

  it('does not require authentication for onboarding and login', () => {
    expect(requiresAuthenticatedScreen('ONBOARDING')).toBe(false);
    expect(requiresAuthenticatedScreen('LOGIN')).toBe(false);
  });
});

describe('resolveScreenFromSearch', () => {
  it('resolves login and profile deep links from query string', () => {
    expect(resolveScreenFromSearch('?vf-screen=login')).toBe('LOGIN');
    expect(resolveScreenFromSearch('?vf-screen=profile')).toBe('PROFILE');
  });

  it('maps legacy uid deep links into the main app screen and ignores unknown values', () => {
    expect(resolveScreenFromSearch('?vf-screen=user-id')).toBe('MAIN');
    expect(resolveScreenFromSearch('?vf-screen=unknown')).toBeNull();
    expect(resolveScreenFromSearch('')).toBeNull();
  });
});
