/**
 * ScrollableCarousel — Shared carousel wrapper for plan/pack grids.
 *
 * Adds left/right arrow buttons that appear when content overflows.
 * Clicking an arrow scrolls the container by one card width.
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface ScrollableCarouselProps {
  children: ReactNode;
  /** Class name for the inner scroll container (e.g. bc-pricing-grid, bc-pack-grid) */
  containerClassName?: string;
  /** Unique aria-label for the carousel region */
  label?: string;
}

export function ScrollableCarousel({
  children,
  containerClassName,
  label = 'Scrollable plans',
}: ScrollableCarouselProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const tolerance = 4;
    setCanScrollLeft(el.scrollLeft > tolerance);
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - tolerance);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    updateScrollState();
    el.addEventListener('scroll', updateScrollState, { passive: true });
    const ro = new ResizeObserver(updateScrollState);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', updateScrollState);
      ro.disconnect();
    };
  }, [updateScrollState]);

  const scrollByCard = useCallback((direction: 'left' | 'right') => {
    const el = scrollRef.current;
    if (!el) return;
    const firstChild = el.children[0] as HTMLElement | undefined;
    if (!firstChild) return;
    const cardWidth = firstChild.offsetWidth;
    const gap = parseInt(getComputedStyle(el).gap, 10) || 16;
    const scrollAmount = cardWidth + gap;
    el.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth',
    });
  }, []);

  return (
    <div className="bc-carousel" role="region" aria-label={label}>
      <button
        type="button"
        className={`bc-carousel__arrow bc-carousel__arrow--left${canScrollLeft ? ' is-visible' : ''}`}
        onClick={() => scrollByCard('left')}
        aria-label="Scroll left"
        tabIndex={canScrollLeft ? 0 : -1}
      >
        <ChevronLeft size={20} />
      </button>

      <div ref={scrollRef} className={containerClassName}>
        {children}
      </div>

      <button
        type="button"
        className={`bc-carousel__arrow bc-carousel__arrow--right${canScrollRight ? ' is-visible' : ''}`}
        onClick={() => scrollByCard('right')}
        aria-label="Scroll right"
        tabIndex={canScrollRight ? 0 : -1}
      >
        <ChevronRight size={20} />
      </button>
    </div>
  );
}
