import React from 'react';

interface SkeletonShimmerProps {
  type?: 'card' | 'list' | 'text' | 'voice-card';
  count?: number;
}

export const SkeletonShimmer: React.FC<SkeletonShimmerProps> = ({ type = 'card', count = 3 }) => {
  return (
    <>
      <style>{`
        @keyframes vf-shimmer {
          0% {
            background-position: -200% 0;
          }
          100% {
            background-position: 200% 0;
          }
        }
        .vf-shimmer-bg {
          background: linear-gradient(
            90deg,
            var(--vf-surface-soft, rgba(30, 41, 59, 0.45)) 25%,
            color-mix(in srgb, var(--vf-brand-accent-primary, #38e8d0) 6%, var(--vf-surface-soft, rgba(30, 41, 59, 0.45))) 37%,
            var(--vf-surface-soft, rgba(30, 41, 59, 0.45)) 63%
          );
          background-size: 200% 100%;
          animation: vf-shimmer 1.8s ease-in-out infinite;
        }
      `}</style>
      
      {type === 'voice-card' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 w-full">
          {Array.from({ length: count }).map((_, idx) => (
            <div 
              key={idx} 
              className="rounded-2xl border border-[color:var(--vf-border)]/40 p-4 bg-[color:var(--vf-surface)]/30 backdrop-blur-md flex flex-col gap-3.5 relative overflow-hidden select-none"
              style={{ height: '144px' }}
            >
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full vf-shimmer-bg shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-1/3 rounded vf-shimmer-bg" />
                  <div className="h-2 w-1/2 rounded vf-shimmer-bg opacity-70" />
                </div>
              </div>
              <div className="space-y-1.5 mt-2">
                <div className="h-2 w-5/6 rounded vf-shimmer-bg" />
                <div className="h-2 w-4/6 rounded vf-shimmer-bg" />
              </div>
            </div>
          ))}
        </div>
      )}

      {type === 'card' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 w-full">
          {Array.from({ length: count }).map((_, idx) => (
            <div 
              key={idx} 
              className="rounded-2xl border border-[color:var(--vf-border)]/40 p-4 bg-[color:var(--vf-surface)]/30 backdrop-blur-md flex flex-col gap-3 relative overflow-hidden select-none"
              style={{ height: '180px' }}
            >
              <div className="h-24 w-full rounded-xl vf-shimmer-bg" />
              <div className="space-y-2 mt-1">
                <div className="h-3 w-1/2 rounded vf-shimmer-bg" />
                <div className="h-2.5 w-1/3 rounded vf-shimmer-bg" />
              </div>
            </div>
          ))}
        </div>
      )}

      {type === 'list' && (
        <div className="space-y-3.5 w-full">
          {Array.from({ length: count }).map((_, idx) => (
            <div 
              key={idx} 
              className="rounded-xl border border-[color:var(--vf-border)]/30 p-3.5 bg-[color:var(--vf-surface)]/20 backdrop-blur-sm flex items-center justify-between gap-4 relative overflow-hidden"
            >
              <div className="flex items-center gap-3 flex-1">
                <div className="h-8 w-8 rounded-lg vf-shimmer-bg shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-2.5 w-1/4 rounded vf-shimmer-bg" />
                  <div className="h-2 w-1/3 rounded vf-shimmer-bg opacity-70" />
                </div>
              </div>
              <div className="h-6 w-16 rounded-lg vf-shimmer-bg shrink-0" />
            </div>
          ))}
        </div>
      )}

      {type === 'text' && (
        <div className="space-y-2.5 w-full">
          {Array.from({ length: count }).map((_, idx) => (
            <div key={idx} className="h-2.5 rounded vf-shimmer-bg" style={{ width: idx % 2 === 0 ? '90%' : '75%' }} />
          ))}
        </div>
      )}
    </>
  );
};
