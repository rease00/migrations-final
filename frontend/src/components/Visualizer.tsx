import React from 'react';

interface VisualizerProps {
  audioElement: HTMLAudioElement | null;
  isPlaying: boolean;
  height: number;
}

export const Visualizer: React.FC<VisualizerProps> = ({ isPlaying, height }) => {
  return (
    <div className="flex items-center justify-center w-full h-full relative px-4 sm:px-6 select-none overflow-hidden rounded-2xl bg-[color:var(--vf-surface-soft)]/45">
      {/* Oscilloscope Grid Gridlines */}
      <div 
        className="absolute inset-0 opacity-40 pointer-events-none mix-blend-overlay z-0" 
        style={{
          backgroundImage: `
            linear-gradient(to right, var(--vf-border) 1px, transparent 1px),
            linear-gradient(to bottom, var(--vf-border) 1px, transparent 1px)
          `,
          backgroundSize: '14px 14px',
        }}
      />

      {/* Futuristic Radial Glowing Halo behind bars */}
      <div 
        className="absolute inset-0 transition-all duration-1000 ease-in-out pointer-events-none z-0"
        style={{
          background: 'radial-gradient(circle at center, var(--vf-brand-accent-primary, #38e8d0) 0%, transparent 65%)',
          opacity: isPlaying ? 0.08 : 0.01,
          transform: isPlaying ? 'scale(1.15)' : 'scale(0.85)',
        }}
      />

      <style>{`
        @keyframes vf-bar-bounce {
          0% {
            transform: scaleY(0.08);
          }
          100% {
            transform: scaleY(1.0);
          }
        }
        .vf-visualizer-bar {
          transform-origin: bottom;
          transition: transform 0.28s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.28s ease, box-shadow 0.28s ease;
        }
        .vf-visualizer-bar-active {
          animation: vf-bar-bounce var(--vf-bar-duration) cubic-bezier(0.4, 0, 0.2, 1) infinite alternate;
          animation-delay: var(--vf-bar-delay);
        }
      `}</style>

      {/* Bars Container */}
      <div
        className="flex items-end gap-[2.5px] w-full max-w-[400px] mx-auto z-10"
        style={{ height: `${Math.max(48, height - 20)}px` }}
      >
        {Array.from({ length: 38 }).map((_, i) => {
          // Organic, responsive resting wave using sinusoidal pattern
          const restingHeight = 10 + Math.sin(i * 0.25) * 16 + Math.cos(i * 0.5) * 10;
          
          // Micro-animation delays and duration offsets
          const delay = `${-(i * 0.085) % 1.5}s`;
          const duration = `${0.45 + (Math.sin(i * 0.55) + 1.25) * 0.3}s`;

          // Dynamic multi-accent gradient sweep
          const gradient = `linear-gradient(to top, var(--vf-brand-accent-secondary, #4f7cff) 0%, var(--vf-brand-accent-primary, #38e8d0) 50%, var(--vf-brand-accent-tertiary, #ffb76b) 100%)`;

          return (
            <div
              key={i}
              className={`flex-1 min-w-[2.5px] max-w-[5px] rounded-full vf-visualizer-bar ${
                isPlaying ? 'vf-visualizer-bar-active' : ''
              }`}
              style={{
                height: isPlaying ? '100%' : `${restingHeight}%`,
                background: gradient,
                opacity: isPlaying ? 0.9 : 0.25,
                boxShadow: isPlaying
                  ? '0 0 6px var(--vf-accent-primary-glow), 0 0 12px var(--vf-accent-secondary-glow)'
                  : 'none',
                '--vf-bar-delay': delay,
                '--vf-bar-duration': duration,
              } as React.CSSProperties}
            />
          );
        })}
      </div>

      {/* Symmetrical Reflective Floor Gradient Overlay */}
      <div
        className="absolute bottom-0 left-0 right-0 pointer-events-none h-[22px] z-20 mix-blend-multiply"
        style={{
          background: 'linear-gradient(to top, var(--vf-surface-soft) 0%, transparent 100%)',
          opacity: 0.85,
        }}
      />
    </div>
  );
};