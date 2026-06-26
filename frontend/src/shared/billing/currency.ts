/**
 * V-Flow AI — Currency Conversion Module
 * Shared currency conversion for ALL billing displays.
 * Prices are stored in INR as source of truth.
 * Conversion rates are for display only — actual charges are INR via Razorpay.
 *
 * Rates in CURRENCIES are static fallbacks. Use the useLiveCurrency hook
 * to get live rates from frankfurter.app and pass them via the liveRate
 * parameter of formatPrice.
 */

export type SupportedCurrency =
  | 'INR' | 'USD' | 'EUR' | 'GBP' | 'JPY' | 'BRL' | 'CAD'
  | 'AUD' | 'AED' | 'KRW' | 'SGD' | 'HKD' | 'TWD' | 'THB'
  | 'MYR' | 'PHP' | 'IDR' | 'VND' | 'MXN' | 'ZAR' | 'NGN'
  | 'EGP' | 'PKR' | 'BDT' | 'LKR' | 'NPR' | 'TRY' | 'RUB'
  | 'PLN' | 'SEK' | 'CHF' | 'NZD';

export interface CurrencyConfig {
  code: SupportedCurrency;
  symbol: string;
  name: string;
  /** INR → target fallback rate (1 INR = X target). Overridden by live rates. */
  rate: number;
  minDigits: number;
  maxDigits: number;
  countryCodes: readonly string[];
}

export const CURRENCIES: Record<SupportedCurrency, CurrencyConfig> = {
  INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee', rate: 1, minDigits: 0, maxDigits: 0, countryCodes: ['IN'] },
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', rate: 0.0117, minDigits: 2, maxDigits: 2, countryCodes: ['US', 'PR', 'VI', 'GU', 'AS', 'MP'] },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', rate: 0.0108, minDigits: 2, maxDigits: 2, countryCodes: ['DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'AT', 'PT', 'IE', 'FI', 'GR'] },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound', rate: 0.0093, minDigits: 2, maxDigits: 2, countryCodes: ['GB'] },
  JPY: { code: 'JPY', symbol: '¥', name: 'Japanese Yen', rate: 1.75, minDigits: 0, maxDigits: 0, countryCodes: ['JP'] },
  BRL: { code: 'BRL', symbol: 'R$', name: 'Brazilian Real', rate: 0.059, minDigits: 2, maxDigits: 2, countryCodes: ['BR'] },
  CAD: { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', rate: 0.016, minDigits: 2, maxDigits: 2, countryCodes: ['CA'] },
  AUD: { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', rate: 0.018, minDigits: 2, maxDigits: 2, countryCodes: ['AU'] },
  AED: { code: 'AED', symbol: 'د.إ', name: 'UAE Dirham', rate: 0.043, minDigits: 2, maxDigits: 2, countryCodes: ['AE', 'SA'] },
  KRW: { code: 'KRW', symbol: '₩', name: 'South Korean Won', rate: 15.8, minDigits: 0, maxDigits: 0, countryCodes: ['KR'] },
  SGD: { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', rate: 0.016, minDigits: 2, maxDigits: 2, countryCodes: ['SG'] },
  HKD: { code: 'HKD', symbol: 'HK$', name: 'Hong Kong Dollar', rate: 0.091, minDigits: 2, maxDigits: 2, countryCodes: ['HK'] },
  TWD: { code: 'TWD', symbol: 'NT$', name: 'Taiwan Dollar', rate: 0.38, minDigits: 0, maxDigits: 0, countryCodes: ['TW'] },
  THB: { code: 'THB', symbol: '฿', name: 'Thai Baht', rate: 0.41, minDigits: 2, maxDigits: 2, countryCodes: ['TH'] },
  MYR: { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', rate: 0.052, minDigits: 2, maxDigits: 2, countryCodes: ['MY'] },
  PHP: { code: 'PHP', symbol: '₱', name: 'Philippine Peso', rate: 0.66, minDigits: 2, maxDigits: 2, countryCodes: ['PH'] },
  IDR: { code: 'IDR', symbol: 'Rp', name: 'Indonesian Rupiah', rate: 186, minDigits: 0, maxDigits: 0, countryCodes: ['ID'] },
  VND: { code: 'VND', symbol: '₫', name: 'Vietnamese Dong', rate: 300, minDigits: 0, maxDigits: 0, countryCodes: ['VN'] },
  MXN: { code: 'MXN', symbol: 'Mex$', name: 'Mexican Peso', rate: 0.20, minDigits: 2, maxDigits: 2, countryCodes: ['MX'] },
  ZAR: { code: 'ZAR', symbol: 'R', name: 'South African Rand', rate: 0.22, minDigits: 2, maxDigits: 2, countryCodes: ['ZA'] },
  NGN: { code: 'NGN', symbol: '₦', name: 'Nigerian Naira', rate: 18.0, minDigits: 2, maxDigits: 2, countryCodes: ['NG'] },
  EGP: { code: 'EGP', symbol: 'E£', name: 'Egyptian Pound', rate: 0.57, minDigits: 2, maxDigits: 2, countryCodes: ['EG'] },
  PKR: { code: 'PKR', symbol: '₨', name: 'Pakistani Rupee', rate: 3.25, minDigits: 0, maxDigits: 0, countryCodes: ['PK'] },
  BDT: { code: 'BDT', symbol: '৳', name: 'Bangladeshi Taka', rate: 1.40, minDigits: 2, maxDigits: 2, countryCodes: ['BD'] },
  LKR: { code: 'LKR', symbol: 'Rs', name: 'Sri Lankan Rupee', rate: 3.50, minDigits: 2, maxDigits: 2, countryCodes: ['LK'] },
  NPR: { code: 'NPR', symbol: 'Rs', name: 'Nepalese Rupee', rate: 1.55, minDigits: 2, maxDigits: 2, countryCodes: ['NP'] },
  TRY: { code: 'TRY', symbol: '₺', name: 'Turkish Lira', rate: 0.40, minDigits: 2, maxDigits: 2, countryCodes: ['TR'] },
  RUB: { code: 'RUB', symbol: '₽', name: 'Russian Ruble', rate: 1.05, minDigits: 2, maxDigits: 2, countryCodes: ['RU'] },
  PLN: { code: 'PLN', symbol: 'zł', name: 'Polish Zloty', rate: 0.046, minDigits: 2, maxDigits: 2, countryCodes: ['PL'] },
  SEK: { code: 'SEK', symbol: 'kr', name: 'Swedish Krona', rate: 0.12, minDigits: 2, maxDigits: 2, countryCodes: ['SE'] },
  CHF: { code: 'CHF', symbol: 'Fr', name: 'Swiss Franc', rate: 0.010, minDigits: 2, maxDigits: 2, countryCodes: ['CH'] },
  NZD: { code: 'NZD', symbol: 'NZ$', name: 'New Zealand Dollar', rate: 0.020, minDigits: 2, maxDigits: 2, countryCodes: ['NZ'] },
};

// Build reverse lookup: country code → currency
const COUNTRY_MAP: Partial<Record<string, SupportedCurrency>> = {};
for (const [code, config] of Object.entries(CURRENCIES)) {
  for (const cc of config.countryCodes) {
    COUNTRY_MAP[cc] = code as SupportedCurrency;
  }
}

/** Resolve a billing country code to its native currency. Falls back to USD. */
export function getCurrencyForCountry(cc?: string | null): SupportedCurrency {
  const c = String(cc || '').trim().toUpperCase();
  return (c && COUNTRY_MAP[c]) || 'USD';
}

/** Detect currency from browser locale as secondary fallback. */
export function getCurrencyFromLocale(): SupportedCurrency {
  if (typeof navigator === 'undefined') return 'USD';
  const locales = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const locale of locales) {
    const m = String(locale).trim().match(/-([A-Z]{2})$/);
    const countryCode = m?.[1] ? COUNTRY_MAP[m[1]] : undefined;
    if (countryCode) return countryCode;
  }
  return 'USD';
}

/**
 * Resolve the user's display currency.
 * Priority: billingCountry → browser locale → USD.
 * INR is returned for Indian subcontinent users.
 */
export function resolveCurrency(billingCountry?: string | null): SupportedCurrency {
  if (billingCountry) {
    const fromCountry = getCurrencyForCountry(billingCountry);
    if (fromCountry !== 'USD') return fromCountry;
  }
  return getCurrencyFromLocale();
}

/**
 * Format a price in INR to the user's local currency.
 * Returns the formatted string (e.g., "$5.27", "€4.85", "₹450").
 * All prices are display-only — actual charges are always INR via Razorpay.
 *
 * @param liveRate - Optional live INR→target rate from useLiveCurrency hook.
 *                   When provided, overrides the static fallback rate.
 */
export function formatPrice(
  amountInr: number,
  currencyCode: SupportedCurrency,
  liveRate?: number,
): string {
  const config = CURRENCIES[currencyCode];
  const safe = Math.max(0, Number(amountInr || 0));
  const rate = liveRate ?? config.rate;

  if (currencyCode === 'INR') {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(safe);
  }

  const converted = safe * rate;
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: currencyCode,
    minimumFractionDigits: config.minDigits,
    maximumFractionDigits: config.maxDigits,
  }).format(converted);
}

/** Format a raw number with locale-aware separators (no currency symbol). */
export function formatNumber(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
  }).format(Math.max(0, Number(amount || 0)));
}

/** Format VF credits: "75K VF", "500K VF", "1M VF" */
export function formatVfCredits(vf: number): string {
  if (vf >= 1_000_000) return `${(vf / 1_000_000).toFixed(vf % 1_000_000 === 0 ? 0 : 1)}M`;
  if (vf >= 1_000) return `${Math.round(vf / 1_000)}K`;
  return String(vf);
}

/** Format voice clone minutes: "55 min", "2.6K min" */
export function formatMinutes(mins: number): string {
  if (mins >= 1_000) return `${(mins / 1_000).toFixed(mins % 1_000 === 0 ? 0 : 1)}K`;
  return String(mins);
}
