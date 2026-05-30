import React, { useEffect, useRef } from 'react';
import { useUiStore } from '@/features/workspace/stores/useUiStore';

interface VisualizerProps {
  audioElement: HTMLAudioElement | null;
  isPlaying: boolean;
  height: number;
}

export const Visualizer: React.FC<VisualizerProps> = ({ isPlaying, height }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { uiMotionLevel } = useUiStore();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = canvas.width = canvas.offsetWidth || 400;
    let localHeight = canvas.height = height || 112;
    let rafId: number | null = null;
    let phase = 0;

    // Define 4 waves with different configurations
    const allWaves = [
      { amplitude: 22, frequency: 0.015, speed: 0.08, color: 'rgba(56, 232, 208, 0.45)' }, // Aurora / Prime accent (Teal)
      { amplitude: 15, frequency: 0.025, speed: -0.12, color: 'rgba(79, 124, 255, 0.35)' }, // Secondary (Indigo)
      { amplitude: 10, frequency: 0.035, speed: 0.05, color: 'rgba(255, 183, 107, 0.25)' }, // Tertiary (Orange)
      { amplitude: 5,  frequency: 0.05,  speed: -0.18, color: 'rgba(236, 72, 153, 0.2)' }   // Pink splash
    ];

    // Filter waves based on performance mode
    const waves = uiMotionLevel === 'off' 
      ? [] 
      : uiMotionLevel === 'balanced' 
      ? allWaves.slice(0, 2) 
      : allWaves;

    const draw = () => {
      ctx.clearRect(0, 0, width, localHeight);

      // Batched Grid Painting (Huge GPU optimization!)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
      ctx.lineWidth = 1;
      const gridSize = 14;

      ctx.beginPath();
      // Add all vertical lines to the path first
      for (let x = 0; x < width; x += gridSize) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, localHeight);
      }
      // Add all horizontal lines to the path
      for (let y = 0; y < localHeight; y += gridSize) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      // Trigger a single draw call on the GPU instead of 60+ individual stroke calls!
      ctx.stroke();

      // In Eco Mode, just draw a clean solid line in the center and stop
      if (uiMotionLevel === 'off') {
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(56, 232, 208, 0.3)';
        ctx.lineWidth = 1.5;
        ctx.moveTo(0, localHeight / 2);
        ctx.lineTo(width, localHeight / 2);
        ctx.stroke();
        return; // Suspend animation loop completely!
      }

      // Draw waves
      const step = uiMotionLevel === 'balanced' ? 12 : 8; // Step by 8px or 12px for high subsampling performance!
      waves.forEach((wave) => {
        ctx.beginPath();
        ctx.lineWidth = 2.2;

        // Custom linear gradient for each ribbon stroke
        const grad = ctx.createLinearGradient(0, 0, width, 0);
        grad.addColorStop(0, 'rgba(79, 124, 255, 0.03)');
        grad.addColorStop(0.5, wave.color);
        grad.addColorStop(1, 'rgba(56, 232, 208, 0.03)');
        ctx.strokeStyle = grad;

        // Amplify or damp based on isPlaying status
        const ampMod = isPlaying ? 1.0 : 0.04;
        
        let first = true;
        for (let x = 0; x < width; x += step) {
          const falloff = Math.sin((x / width) * Math.PI);
          const y = (localHeight / 2) + 
            Math.sin(x * wave.frequency + phase * wave.speed) * wave.amplitude * ampMod * falloff;
          
          if (first) {
            ctx.moveTo(x, y);
            first = false;
          } else {
            ctx.lineTo(x, y);
          }
        }
        
        // Make sure it goes all the way to the end edge
        const lastY = (localHeight / 2) + 
          Math.sin(width * wave.frequency + phase * wave.speed) * wave.amplitude * ampMod * Math.sin(Math.PI);
        ctx.lineTo(width, lastY);
        
        ctx.stroke();
      });

      // Update phase and schedule next frame only if playing
      if (isPlaying) {
        phase += 1;
        rafId = requestAnimationFrame(draw);
      }
      // If NOT playing, we do not schedule requestAnimationFrame, leaving the loop suspended!
    };

    draw();

    const handleResize = () => {
      width = canvas.width = canvas.offsetWidth || 400;
      localHeight = canvas.height = height || 112;
      // Trigger a single draw to re-render in new size while suspended
      if (!isPlaying) {
        draw();
      }
    };

    window.addEventListener('resize', handleResize, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
    };
  }, [isPlaying, height, uiMotionLevel]);

  return (
    <div className="flex items-center justify-center w-full h-full relative select-none overflow-hidden rounded-2xl bg-[color:var(--vf-surface-soft)]/45">
      {/* Dynamic Halo Backdrop */}
      <div 
        className="absolute inset-0 transition-all duration-1000 ease-in-out pointer-events-none z-0"
        style={{
          background: 'radial-gradient(circle at center, var(--vf-brand-accent-primary, #38e8d0) 0%, transparent 65%)',
          opacity: isPlaying ? 0.08 : 0.01,
          transform: isPlaying ? 'scale(1.15)' : 'scale(0.85)',
        }}
      />

      <canvas 
        ref={canvasRef} 
        className="w-full h-full block z-10" 
        style={{ height: `${height}px` }}
      />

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