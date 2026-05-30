import React from 'react';

interface VisualizerProps {
  audioElement: HTMLAudioElement | null;
  isPlaying: boolean;
  height: number;
}

export const Visualizer: React.FC<VisualizerProps> = ({ isPlaying, height }) => {
  return (
    <div className="flex items-center justify-center w-full h-full relative px-4 sm:px-6 select-none">
      <style>{`
        @keyframes vf-bar-bounce {
          0% {
            transform: scaleY(0.12);
          }
          100% {
            transform: scaleY(1.0);
          }
        }
        .vf-visualizer-bar {
          transform-origin: bottom;
          transition: transform 0.35s ease, opacity 0.35s ease, box-shadow 0.35s ease;
        }
        .vf-visualizer-bar-active {
          animation: vf-bar-bounce var(--vf-bar-duration) ease-in-out infinite alternate;
          animation-delay: var(--vf-bar-delay);
        }
      `}</style>
      <div
        className="flex items-end gap-[3px] w-full max-w-[360px] mx-auto"
        style={{ height: `${Math.max(48, height - 16)}px` }}
      >
        {Array.from({ length: 32 }).map((_, i) => {
          // Smoother sine curve for resting heights
          const restingHeight = 12 + Math.sin(i * 0.35) * 18 + Math.cos(i * 0.7) * 8;
          
          // Generate delay and duration for animation
          const delay = `${-(i * 0.11) % 1.8}s`;
          const duration = `${0.5 + (Math.sin(i * 0.65) + 1.3) * 0.35}s`;

          // Aurora gradient colors
          const gradient = `linear-gradient(to top, var(--vf-brand-accent-secondary, #4f7cff) 0%, var(--vf-brand-accent-primary, #38e8d0) 55%, var(--vf-brand-accent-tertiary, #ffb76b) 100%)`;

          return (
            <div
              key={i}
              className={`flex-1 min-w-[3px] max-w-[6px] rounded-full vf-visualizer-bar ${
                isPlaying ? 'vf-visualizer-bar-active' : ''
              }`}
              style={{
                height: isPlaying ? '100%' : `${restingHeight}%`,
                background: gradient,
                opacity: isPlaying ? 0.85 : 0.3,
                boxShadow: isPlaying
                  ? '0 0 6px rgba(56, 232, 208, 0.35), 0 0 12px rgba(79, 124, 255, 0.2)'
                  : 'none',
                '--vf-bar-delay': delay,
                '--vf-bar-duration': duration,
              } as React.CSSProperties}
            />
          );
        })}
      </div>
      {/* Subtle reflection */}
      <div
        className="absolute bottom-0 left-0 right-0 pointer-events-none"
        style={{
          height: '20px',
          background: 'linear-gradient(to top, rgba(10, 17, 40, 0.9) 0%, transparent 100%)',
        }}
      />
    </div>
  );
};