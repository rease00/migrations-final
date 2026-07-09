/**
 * Geo Region Detection — Maps country codes to user regions.
 * Used by the landing page to show localized pricing.
 */

import type { SupportedCurrency } from '@/shared/billing/currency';

export type UserRegion =
  | 'india'
  | 'united-states'
  | 'europe'
  | 'united-kingdom'
  | 'asia-pacific'
  | 'latin-america'
  | 'middle-east-africa'
  | 'other';

/** Map ISO 3166-1 alpha-2 country code to a user region. */
export function countryToRegion(cc: string): UserRegion {
  const code = (cc || '').toUpperCase().trim();
  if (!code) return 'other';
  if (code === 'IN') return 'india';
  if (code === 'US') return 'united-states';
  if (code === 'GB') return 'united-kingdom';
  const EU = new Set(['DE','FR','IT','ES','NL','BE','AT','CH','PT','IE','FI','SE','DK','NO','PL','CZ','RO','HU','GR','BG','HR','SK','SI','LT','LV','EE','CY','LU','MT','IS']);
  if (EU.has(code)) return 'europe';
  const APAC = new Set(['AU','NZ','SG','JP','KR','TW','HK','MY','TH','PH','ID','VN','PK','BD','LK','NP','MM','KH','LA','BN']);
  if (APAC.has(code)) return 'asia-pacific';
  const LATAM = new Set(['BR','MX','AR','CL','CO','PE','EC','VE','UY','PY','BO','CR','PA','DO','GT','HN','SV','NI','CU']);
  if (LATAM.has(code)) return 'latin-america';
  const MEA = new Set(['AE','SA','TR','IL','EG','ZA','NG','KE','GH','MA','TN','DZ','QA','KW','BH','OM','JO','LB','IQ','IR']);
  if (MEA.has(code)) return 'middle-east-africa';
  return 'other';
}

/** Default display currency for each region. */
export function regionDefaultCurrency(region: UserRegion): SupportedCurrency {
  const map: Record<UserRegion, SupportedCurrency> = {
    india: 'INR', 'united-states': 'USD', europe: 'EUR',
    'united-kingdom': 'GBP', 'asia-pacific': 'USD',
    'latin-america': 'USD', 'middle-east-africa': 'USD', other: 'USD',
  };
  return map[region];
}

export const REGION_COOKIE = 'vf-region';
