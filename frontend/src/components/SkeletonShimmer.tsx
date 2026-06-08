/**
 * Backwards-compatibility shim for SkeletonShimmer.
 *
 * Previously this file defined a custom component that injected
 * `@keyframes vf-shimmer` via a runtime `<style>` tag — an anti-pattern that
 * prevented tree-shaking and inflated the bundle.
 *
 * The new design uses the standard `<Skeleton>` primitive from `@/ui/Skeleton`,
 * which leverages Tailwind's built-in `animate-pulse` and CSS variable tokens.
 *
 * This shim maps the old `type` prop to the new `variant` system so that
 * existing call sites keep working without changes.
 */

import React from 'react';
import { Skeleton } from '@/ui/Skeleton';

interface SkeletonShimmerProps {
  type?: 'card' | 'list' | 'text' | 'voice-card';
  count?: number;
}

/**
 * @deprecated Use `<Skeleton variant="..." />` from `@/ui/Skeleton` directly.
 * This shim is kept for backwards compatibility and will be removed in a
 * future release once all call sites have been migrated.
 */
export const SkeletonShimmer: React.FC<SkeletonShimmerProps> = ({ type = 'card', count = 3 }) => {
  // Map old types to layout patterns
  if (type === 'voice-card') {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 w-full">
        {Array.from({ length: count }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-[color:var(--vf-border)]/40 p-4 bg-[color:var(--vf-surface)]/30 backdrop-blur-md flex flex-col gap-3.5 select-none"
            style={{ height: '144px' }}
          >
            <div className="flex items-center gap-3">
              <Skeleton variant="circle" className="h-10 w-10 shrink-0" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3 w-1/3" />
                <Skeleton className="h-2 w-1/2 opacity-70" />
              </div>
            </div>
            <div className="space-y-1.5 mt-2">
              <Skeleton className="h-2 w-5/6" />
              <Skeleton className="h-2 w-4/6" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (type === 'card') {
    return (
      <div className="grid gap-4 w-full">
        {Array.from({ length: count }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-[color:var(--vf-border)]/40 p-4 bg-[color:var(--vf-surface)]/30 backdrop-blur-md flex flex-col gap-3 select-none"
          >
            <div className="flex items-center gap-3">
              <Skeleton variant="rect" className="h-16 w-16" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-3/4 opacity-70" />
              </div>
            </div>
            <div className="space-y-1.5 mt-2">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-5/6" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (type === 'list') {
    return (
      <div className="space-y-2 w-full">
        {Array.from({ length: count }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-lg border border-[color:var(--vf-border)]/40 p-3 bg-[color:var(--vf-surface)]/30 backdrop-blur-md flex items-center gap-3 select-none"
          >
            <Skeleton variant="circle" className="h-8 w-8 shrink-0" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-3 w-1/3" />
              <Skeleton className="h-2 w-2/3 opacity-70" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  // 'text' default
  return (
    <div className="space-y-2 w-full">
      {Array.from({ length: count }).map((_, idx) => (
        <Skeleton key={idx} className="h-3 w-full" />
      ))}
    </div>
  );
};
