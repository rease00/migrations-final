/**
 * PackGrid — Responsive grid layout for pack cards.
 *
 * Single horizontal row with scroll-snap and arrow navigation.
 */

import type { PackCardData } from '../center/BillingCenter.types';
import type { SupportedCurrency } from '@/shared/billing/currency';
import { PackCard } from './PackCard';
import { ScrollableCarousel } from '../components/ScrollableCarousel';

// ── Types ───────────────────────────────────────────────────────

export interface PackGridProps {
  packs: PackCardData[];
  currency: SupportedCurrency;
  selectedKey?: string;
  onSelect: (key: string) => void;
}

// ── Component ───────────────────────────────────────────────────

export function PackGrid({ packs, currency, selectedKey, onSelect }: PackGridProps) {
  return (
    <ScrollableCarousel containerClassName="bc-pack-grid" label="Credit packs">
      {packs.map((pack) => (
        <div key={pack.key} className="bc-pack-grid__item">
          <PackCard
            pack={pack}
            currency={currency}
            onSelect={onSelect}
            isSelected={selectedKey === pack.key}
          />
        </div>
      ))}
    </ScrollableCarousel>
  );
}
