import { describe, expect, it } from 'vitest';
import { resolveSafeInternalNextPath } from '../navigation';
import { resolveInitialScreen, resolveSessionScreen } from './screenRouting';

describe('screenRouting', () => {
  it('keeps production entry on onboarding regardless of dev query hints', () => {
    expect(resolveInitialScreen('?vf-screen=login', false)).toBe('ONBOARDING');
  });

  it('respects dev deep links for supported screens', () => {
    expect(resolveInitialScreen('?vf-screen=login', true)).toBe('LOGIN');
    expect(resolveInitialScreen('?vf-screen=profile', true)).toBe('PROFILE');
    expect(resolveInitialScreen('?vf-screen=user-id', true)).toBe('MAIN');
  });

  it('holds routing decisions until auth bootstrap is ready', () => {
    expect(resolveSessionScreen({
      authReady: false,
      currentScreen: 'LOGIN',
      hasSession: true,
      canOpenAdminConsole: false,
    })).toBeNull();
  });

  it('redirects authenticated users away from login and onboarding', () => {
    expect(resolveSessionScreen({
      authReady: true,
      currentScreen: 'LOGIN',
      hasSession: true,
      canOpenAdminConsole: false,
    })).toBe('MAIN');

    expect(resolveSessionScreen({
      authReady: true,
      currentScreen: 'ONBOARDING',
      hasSession: true,
      canOpenAdminConsole: false,
    })).toBe('MAIN');
  });

  it('forces login when no session reaches profile', () => {
    expect(resolveSessionScreen({
      authReady: true,
      currentScreen: 'PROFILE',
      hasSession: false,
      canOpenAdminConsole: false,
    })).toBe('LOGIN');
  });

  it('keeps guest users in main workspace when no session is present', () => {
    expect(resolveSessionScreen({
      authReady: true,
      currentScreen: 'MAIN',
      hasSession: false,
      canOpenAdminConsole: false,
    })).toBeNull();
  });

  it('redirects legacy user-id setup screen into main workspace', () => {
    expect(resolveSessionScreen({
      authReady: true,
      currentScreen: 'USER_ID_SETUP',
      hasSession: true,
      canOpenAdminConsole: false,
    })).toBe('MAIN');
  });

  it('preserves internal next paths', () => {
    expect(resolveSafeInternalNextPath('/app/writing?from=notify#top')).toBe('/app/writing?from=notify#top');
  });

  it('lets admin-authenticated sessions bypass login screens', () => {
    expect(resolveSessionScreen({
      authReady: true,
      currentScreen: 'LOGIN',
      hasSession: true,
      canOpenAdminConsole: true,
    })).toBe('MAIN');
  });
});
