/**
 * PackGrid — Responsive grid layout for pack cards.
 *
 * Desktop: 3–5 columns (auto-adapts to pack count).
 * Tablet:  2 columns.
 * Mobile:  Horizontal scroll with snap.
 */

import type { PackCardData } from '../center/BillingCenter.types';
import type { SupportedCurrency } from '@/shared/billing/currency';
import { PackCard } from './PackCard';

// ── Types ───────────────────────────────────────────────────────

export interface PackGridProps {
  packs: PackCardData[];
  currency: SupportedCurrency;
  selectedKey?: string;
  onSelect: (key: string) => void;
}

// ── Component ───────────────────────────────────────────────────

export function PackGrid({ packs, currency, selectedKey, onSelect }: PackGridProps) {
  const colCount = packs.length <= 3 ? 'lg:grid-cols-3' : packs.length <= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-5';

  return (
    <div className="w-full">
      {/* Desktop / Tablet: CSS Grid */}
      <div className={`hidden gap-4 sm:grid sm:grid-cols-2 ${colCount}`}>
        {packs.map((pack) => (
          <PackCard
            key={pack.key}
            pack={pack}
            currency={currency}
            onSelect={onSelect}
            isSelected={selectedKey === pack.key}
          />
        ))}
      </div>

      {/* Mobile: Horizontal scroll with snap */}
      <div className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-4 sm:hidden">
        {packs.map((pack) => (
          <div
            key={pack.key}
            className="min-w-[260px] max-w-[300px] shrink-0 snap-center"
          >
            <PackCard
              pack={pack}
              currency={currency}
              onSelect={onSelect}
              isSelected={selectedKey === pack.key}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
