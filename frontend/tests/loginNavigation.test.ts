import { describe, expect, it } from 'vitest';
import { APP_ROUTE_PATHS, resolveLoginPath, resolveSafeInternalNextPath } from '../src/app/navigation';

describe('login navigation helpers', () => {
  it('preserves mode and safe next path in the login URL', () => {
    const href = resolveLoginPath('signup', '/app/billing?resumeCheckout=1');

    // signup is currently locked so normalizeLoginRouteMode coerces it to login.
    expect(href).toBe('/app/login?mode=login&next=%2Fapp%2Fbilling%3FresumeCheckout%3D1');
  });

  it('accepts allowlisted internal next paths and rejects unsafe targets', () => {
    expect(resolveSafeInternalNextPath('/billing?resumeCheckout=1', null)).toBe('/billing?resumeCheckout=1');
    expect(resolveSafeInternalNextPath('/billing?billing=success', null)).toBe('/billing?billing=success');
    expect(resolveSafeInternalNextPath('/app/billing?billing=success', null)).toBe('/app/billing?billing=success');
    expect(resolveSafeInternalNextPath('/app/studio?source=quick', null)).toBe('/app/studio?source=quick');
    expect(resolveSafeInternalNextPath('/app/voices?tab=cloned', null)).toBe('/app/voices?tab=cloned');
    expect(resolveSafeInternalNextPath('/app/settings?section=audio', null)).toBe('/app/settings?section=audio');
    expect(resolveSafeInternalNextPath('/app/login', null)).toBeNull();
    expect(resolveSafeInternalNextPath('https://evil.example/phish', APP_ROUTE_PATHS.main)).toBe(APP_ROUTE_PATHS.main);
  });

  it('drops unsafe next paths from the login URL', () => {
    const href = resolveLoginPath('login', 'https://evil.example/phish');

    expect(href).toBe('/app/login?mode=login');
  });
});
