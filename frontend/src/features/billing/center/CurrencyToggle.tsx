/**
 * CurrencySelector — Polished currency dropdown for the billing center.
 *
 * Shows a pill button with flag emoji + code + symbol. Opens a dropdown with
 * all 32 supported currencies, searchable and keyboard-navigable.
 * Persists preference in localStorage under "vf-currency-preference".
 * All payments are processed in INR via Razorpay — this only toggles display.
 */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import type { SupportedCurrency } from '@/shared/billing/currency';

const STORAGE_KEY = 'vf-currency-preference';

// ── Currency display data with flag emojis ──────────────────────

interface CurrencyDisplayEntry {
  code: SupportedCurrency;
  flag: string;
  symbol: string;
  name: string;
}

const CURRENCY_DISPLAY: CurrencyDisplayEntry[] = [
  { code: 'INR', flag: '🇮🇳', symbol: '₹', name: 'Indian Rupee' },
  { code: 'USD', flag: '🇺🇸', symbol: '$', name: 'US Dollar' },
  { code: 'EUR', flag: '🇪🇺', symbol: '€', name: 'Euro' },
  { code: 'GBP', flag: '🇬🇧', symbol: '£', name: 'British Pound' },
  { code: 'JPY', flag: '🇯🇵', symbol: '¥', name: 'Japanese Yen' },
  { code: 'BRL', flag: '🇧🇷', symbol: 'R$', name: 'Brazilian Real' },
  { code: 'CAD', flag: '🇨🇦', symbol: 'C$', name: 'Canadian Dollar' },
  { code: 'AUD', flag: '🇦🇺', symbol: 'A$', name: 'Australian Dollar' },
  { code: 'SGD', flag: '🇸🇬', symbol: 'S$', name: 'Singapore Dollar' },
  { code: 'HKD', flag: '🇭🇰', symbol: 'HK$', name: 'Hong Kong Dollar' },
  { code: 'KRW', flag: '🇰🇷', symbol: '₩', name: 'South Korean Won' },
  { code: 'AED', flag: '🇦🇪', symbol: 'د.إ', name: 'UAE Dirham' },
  { code: 'THB', flag: '🇹🇭', symbol: '฿', name: 'Thai Baht' },
  { code: 'MYR', flag: '🇲🇾', symbol: 'RM', name: 'Malaysian Ringgit' },
  { code: 'PHP', flag: '🇵🇭', symbol: '₱', name: 'Philippine Peso' },
  { code: 'IDR', flag: '🇮🇩', symbol: 'Rp', name: 'Indonesian Rupiah' },
  { code: 'VND', flag: '🇻🇳', symbol: '₫', name: 'Vietnamese Dong' },
  { code: 'MXN', flag: '🇲🇽', symbol: 'Mex$', name: 'Mexican Peso' },
  { code: 'ZAR', flag: '🇿🇦', symbol: 'R', name: 'South African Rand' },
  { code: 'NGN', flag: '🇳🇬', symbol: '₦', name: 'Nigerian Naira' },
  { code: 'PKR', flag: '🇵🇰', symbol: '₨', name: 'Pakistani Rupee' },
  { code: 'BDT', flag: '🇧🇩', symbol: '৳', name: 'Bangladeshi Taka' },
  { code: 'LKR', flag: '🇱🇰', symbol: 'Rs', name: 'Sri Lankan Rupee' },
  { code: 'NPR', flag: '🇳🇵', symbol: 'Rs', name: 'Nepalese Rupee' },
  { code: 'TRY', flag: '🇹🇷', symbol: '₺', name: 'Turkish Lira' },
  { code: 'RUB', flag: '🇷🇺', symbol: '₽', name: 'Russian Ruble' },
  { code: 'PLN', flag: '🇵🇱', symbol: 'zł', name: 'Polish Zloty' },
  { code: 'SEK', flag: '🇸🇪', symbol: 'kr', name: 'Swedish Krona' },
  { code: 'CHF', flag: '🇨🇭', symbol: 'Fr', name: 'Swiss Franc' },
  { code: 'TWD', flag: '🇹🇼', symbol: 'NT$', name: 'Taiwan Dollar' },
  { code: 'EGP', flag: '🇪🇬', symbol: 'E£', name: 'Egyptian Pound' },
  { code: 'NZD', flag: '🇳🇿', symbol: 'NZ$', name: 'New Zealand Dollar' },
];

/** Fast lookup: code → display entry. */
const CURRENCY_MAP: Record<SupportedCurrency, CurrencyDisplayEntry> = Object.fromEntries(
  CURRENCY_DISPLAY.map((c) => [c.code, c]),
) as Record<SupportedCurrency, CurrencyDisplayEntry>;

// ── localStorage helpers ────────────────────────────────────────

function readSavedCurrency(): SupportedCurrency | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && saved in CURRENCY_MAP) return saved as SupportedCurrency;
  } catch {
    /* SSR / private browsing */
  }
  return null;
}

function persistCurrency(code: SupportedCurrency): void {
  try {
    localStorage.setItem(STORAGE_KEY, code);
  } catch {
    /* noop */
  }
}

// ── Props ───────────────────────────────────────────────────────

export interface CurrencySelectorProps {
  currency: SupportedCurrency;
  onChange: (currency: SupportedCurrency) => void;
  /** When true, shows a shorter trigger label. */
  compact?: boolean;
}

// ── CurrencySelector component ──────────────────────────────────

export function CurrencySelector({
  currency,
  onChange,
  compact = false,
}: CurrencySelectorProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const entry = CURRENCY_MAP[currency];

  // ── Filtered list ─────────────────────────────────────────────

  const filtered = useMemo(() => {
    if (!query.trim()) return CURRENCY_DISPLAY;
    const q = query.toLowerCase();
    return CURRENCY_DISPLAY.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.symbol.toLowerCase().includes(q),
    );
  }, [query]);

  // ── Close on outside click ────────────────────────────────────

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(e: PointerEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node) &&
        triggerRef.current &&
        !triggerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open]);

  // ── Focus search on open ──────────────────────────────────────

  useEffect(() => {
    if (open) {
      // Reset query and active index when opening
      setQuery('');
      setActiveIndex(0);
      // Small delay to ensure DOM is rendered
      requestAnimationFrame(() => searchRef.current?.focus());
    }
  }, [open]);

  // ── Keep active index in view ─────────────────────────────────

  useEffect(() => {
    if (!listRef.current) return;
    const item = listRef.current.children[activeIndex] as HTMLElement | undefined;
    item?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  // ── Keyboard navigation ───────────────────────────────────────

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!open) {
        // Open on Enter, Space, or ArrowDown from trigger
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
          e.preventDefault();
          setOpen(true);
        }
        return;
      }

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setActiveIndex((i) => (i + 1) % Math.max(1, filtered.length));
          break;
        case 'ArrowUp':
          e.preventDefault();
          setActiveIndex((i) => (i - 1 + filtered.length) % Math.max(1, filtered.length));
          break;
        case 'Enter':
          e.preventDefault();
          if (filtered[activeIndex]) {
            onChange(filtered[activeIndex].code);
            persistCurrency(filtered[activeIndex].code);
            setOpen(false);
            triggerRef.current?.focus();
          }
          break;
        case 'Escape':
          e.preventDefault();
          setOpen(false);
          triggerRef.current?.focus();
          break;
        case 'Tab':
          setOpen(false);
          break;
      }
    },
    [open, filtered, activeIndex, onChange],
  );

  // ── Reset active index when filter changes ────────────────────

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  // ── Select a currency ─────────────────────────────────────────

  const selectCurrency = useCallback(
    (code: SupportedCurrency) => {
      onChange(code);
      persistCurrency(code);
      setOpen(false);
      triggerRef.current?.focus();
    },
    [onChange],
  );

  // ── Render ────────────────────────────────────────────────────

  return (
    <div className="relative inline-block">
      {/* Trigger button */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        onKeyDown={handleKeyDown}
        className={`
          group inline-flex items-center gap-1.5 rounded-full
          border border-white/10 bg-white/5 backdrop-blur-sm
          text-xs font-medium text-slate-300
          transition-all duration-200 hover:bg-white/10 hover:text-white
          focus:outline-none focus:ring-2 focus:ring-cyan-500/50
          ${compact ? 'px-2.5 py-1' : 'px-3.5 py-1.5'}
        `}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Currency: ${entry.code} ${entry.symbol}. Click to change.`}
      >
        <span className="leading-none" aria-hidden="true">{entry.flag}</span>
        <span>{entry.code}</span>
        <span className="text-slate-400">{entry.symbol}</span>
        <ChevronDown
          className={`ml-0.5 h-3 w-3 text-slate-500 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {/* Dropdown */}
      {open && (
        <div
          ref={dropdownRef}
          className="
            absolute right-0 z-50 mt-2 w-72
            rounded-xl border border-white/10
            bg-slate-800/95 shadow-2xl shadow-black/40
            backdrop-blur-xl
            transition-all duration-150 ease-out
          "
          role="listbox"
          aria-label="Select currency"
          onKeyDown={handleKeyDown}
        >
          {/* Search input */}
          <div className="border-b border-white/10 p-2">
            <div className="relative">
              <Search
                className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search currencies…"
                className="
                  w-full rounded-lg border border-white/10 bg-white/5
                  py-1.5 pl-8 pr-8 text-xs text-slate-200
                  placeholder-slate-500
                  outline-none transition-colors
                  focus:border-cyan-500/40 focus:bg-white/[0.07]
                "
                aria-label="Filter currencies"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    searchRef.current?.focus();
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Currency list */}
          <div
            ref={listRef}
            className="max-h-80 overflow-y-auto py-1 scrollbar-thin"
          >
            {filtered.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-slate-500">
                No currencies matching "{query}"
              </div>
            ) : (
              filtered.map((c, i) => {
                const isSelected = c.code === currency;
                const isActive = i === activeIndex;
                return (
                  <button
                    key={c.code}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => selectCurrency(c.code)}
                    onMouseEnter={() => setActiveIndex(i)}
                    className={`
                      flex w-full items-center gap-3 px-3 py-2 text-left text-xs
                      transition-colors duration-100
                      ${
                        isActive
                          ? 'bg-white/10 text-white'
                          : isSelected
                            ? 'bg-cyan-500/10 text-cyan-300'
                            : 'text-slate-300 hover:bg-white/5'
                      }
                    `}
                  >
                    {/* Flag */}
                    <span className="w-5 text-center text-sm leading-none" aria-hidden="true">
                      {c.flag}
                    </span>
                    {/* Code */}
                    <span
                      className={`w-10 font-mono text-[11px] font-semibold ${
                        isSelected ? 'text-cyan-400' : 'text-slate-400'
                      }`}
                    >
                      {c.code}
                    </span>
                    {/* Name */}
                    <span className="flex-1 truncate">{c.name}</span>
                    {/* Symbol */}
                    <span className="w-6 text-right text-slate-500">{c.symbol}</span>
                    {/* Check mark for selected */}
                    {isSelected && (
                      <span className="text-cyan-400" aria-label="Selected">
                        ✓
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Footer note */}
          <div className="border-t border-white/10 px-3 py-2">
            <p className="text-[10px] text-slate-500">
              All payments processed in INR via Razorpay
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Backward-compatible alias ───────────────────────────────────

export const CurrencyToggle = CurrencySelector;

// ── Hook: useBillingCurrency ────────────────────────────────────

/**
 * Hook to persist and retrieve the billing currency preference.
 * Reads from localStorage on mount, falls back to the provided default.
 */
export function useBillingCurrency(
  defaultCurrency: SupportedCurrency = 'INR',
): [SupportedCurrency, (c: SupportedCurrency) => void] {
  const [currency, setCurrency] = useState<SupportedCurrency>(() => {
    return readSavedCurrency() || defaultCurrency;
  });

  const handleChange = useCallback((next: SupportedCurrency) => {
    setCurrency(next);
    persistCurrency(next);
  }, []);

  return [currency, handleChange];
}
