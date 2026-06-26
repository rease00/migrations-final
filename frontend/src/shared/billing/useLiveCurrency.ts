/**
 * useLiveCurrency — React hook that fetches live INR → target currency rates.
 *
 * Uses frankfurter.app (free, no API key) as primary source.
 * Falls back to static rates from currency.ts if API fails.
 * Caches rates for 30 minutes in memory.
 */
import { useEffect, useState, useCallback } from 'react';
import { CURRENCIES, type SupportedCurrency } from './currency';

interface LiveRates {
  rates: Record<SupportedCurrency, number>;
  fetchedAt: number;
  source: 'api' | 'fallback';
}

const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const API_URL = 'https://api.frankfurter.app/latest?from=INR';

let cachedRates: LiveRates | null = null;

// Frankfurter returns rates for these currencies that we support
const SUPPORTED_IN_API = new Set([
  'USD', 'EUR', 'GBP', 'JPY', 'BRL', 'CAD', 'AUD', 'SGD', 'HKD',
  'SEK', 'CHF', 'PLN', 'NZD', 'MXN', 'THB', 'PHP', 'IDR', 'VND',
  'KRW', 'TRY', 'RUB', 'ZAR', 'SEK', 'NOK', 'DKK',
]);

function buildFallbackRates(): Record<SupportedCurrency, number> {
  const rates: Record<string, number> = {};
  for (const [code, config] of Object.entries(CURRENCIES)) {
    rates[code] = config.rate;
  }
  return rates as Record<SupportedCurrency, number>;
}

async function fetchLiveRates(): Promise<LiveRates> {
  // Check cache
  if (cachedRates && Date.now() - cachedRates.fetchedAt < CACHE_TTL_MS) {
    return cachedRates;
  }

  try {
    const res = await fetch(API_URL);
    if (!res.ok) throw new Error(`API ${res.status}`);
    const data = (await res.json()) as { rates?: Record<string, number> };

    // Frankfurter returns rates relative to INR
    const apiRates: Record<string, number> = data.rates || {};

    // Merge: API rates where available, static fallback for the rest
    const fallback = buildFallbackRates();
    const merged: Record<string, number> = {};

    for (const code of Object.keys(CURRENCIES) as SupportedCurrency[]) {
      if (SUPPORTED_IN_API.has(code) && apiRates[code] != null) {
        merged[code] = apiRates[code]; // Live rate
      } else {
        merged[code] = fallback[code]; // Static fallback
      }
    }

    // Ensure INR = 1
    merged['INR'] = 1;

    cachedRates = {
      rates: merged as Record<SupportedCurrency, number>,
      fetchedAt: Date.now(),
      source: 'api',
    };
    return cachedRates;
  } catch {
    // API failed — use fallback
    cachedRates = {
      rates: buildFallbackRates(),
      fetchedAt: Date.now(),
      source: 'fallback',
    };
    return cachedRates;
  }
}

/**
 * React hook that provides live INR→target currency conversion rates.
 *
 * On mount, fetches live rates from frankfurter.app (free, no API key).
 * If the API is unreachable, falls back to static rates from CURRENCIES.
 * Rates are cached in memory for 30 minutes.
 *
 * @returns rates - Record of SupportedCurrency → INR-to-target rate
 * @returns source - 'api' if live rates were fetched, 'fallback' if static
 * @returns refresh - Function to force a re-fetch (clears cache)
 */
export function useLiveCurrency() {
  const [rates, setRates] = useState<Record<SupportedCurrency, number>>(buildFallbackRates);
  const [source, setSource] = useState<'api' | 'fallback'>('fallback');

  useEffect(() => {
    let cancelled = false;
    fetchLiveRates().then((result) => {
      if (!cancelled) {
        setRates(result.rates);
        setSource(result.source);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const refresh = useCallback(() => {
    cachedRates = null; // Force re-fetch
    fetchLiveRates().then((result) => {
      setRates(result.rates);
      setSource(result.source);
    });
  }, []);

  return { rates, source, refresh };
}
