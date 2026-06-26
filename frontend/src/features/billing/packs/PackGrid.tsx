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
  return (
    <div className="bc-pack-grid">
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
    </div>
  );
}
