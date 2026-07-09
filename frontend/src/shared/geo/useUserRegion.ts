/**
 * useUserRegion — React hook to read the user's detected region from cookie.
 */
import { useState, useEffect } from 'react';
import { countryToRegion, REGION_COOKIE, type UserRegion } from './region';

function readRegionFromCookie(): UserRegion | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`${REGION_COOKIE}=([a-zA-Z]{2})`));
  if (match?.[1]) return countryToRegion(match[1]);
  return null;
}

function readRegionFromGlobal(): UserRegion | null {
  if (typeof window === 'undefined') return null;
  const r = (window as any).__VF_USER_REGION__;
  return typeof r === 'string' && r ? (r as UserRegion) : null;
}

export function useUserRegion(): UserRegion {
  const [region, setRegion] = useState<UserRegion>('other');
  useEffect(() => {
    const fromCookie = readRegionFromCookie();
    if (fromCookie) { setRegion(fromCookie); return; }
    const fromGlobal = readRegionFromGlobal();
    if (fromGlobal) setRegion(fromGlobal);
  }, []);
  return region;
}
