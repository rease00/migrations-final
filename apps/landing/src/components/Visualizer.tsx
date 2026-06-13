import React, { useRef, useCallback } from 'react';
import { useUiStore } from '@/features/workspace/stores/useUiStore';
import { useCanvasGating } from '@/shared/hooks/useCanvasGating';

interface VisualizerProps {
  audioElement: HTMLAudioElement | null;
  isPlaying: boolean;
  height: number;
}

export const Visualizer: React.FC<VisualizerProps> = ({ isPlaying, height }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { uiMotionLevel } = useUiStore();
  const rafIdRef = useRef<number | null>(null);
  const phaseRef = useRef(0);
  const runningRef = useRef(false);

  const allWaves = [
    { amplitude: 22, frequency: 0.015, speed: 0.08, color: 'rgba(56, 232, 208, 0.45)' },
    { amplitude: 15, frequency: 0.025, speed: -0.12, color: 'rgba(79, 124, 255, 0.35)' },
    { amplitude: 10, frequency: 0.035, speed: 0.05, color: 'rgba(255, 183, 107, 0.25)' },
    { amplitude: 5,  frequency: 0.05,  speed: -0.18, color: 'rgba(236, 72, 153, 0.2)' },
  ];

  const waves = uiMotionLevel === 'off'
    ? []
    : uiMotionLevel === 'balanced'
    ? allWaves.slice(0, 2)
    : allWaves;

  const stopLoop = useCallback(() => {
    runningRef.current = false;
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const startLoop = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || runningRef.current || !isPlaying) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = canvas.width = canvas.offsetWidth || 400;
    let localHeight = canvas.height = height || 112;
    runningRef.current = true;

    const draw = () => {
      if (!runningRef.current) return;
      ctx.clearRect(0, 0, width, localHeight);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
      ctx.lineWidth = 1;
      const gridSize = 14;
      ctx.beginPath();
      for (let x = 0; x < width; x += gridSize) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, localHeight);
      }
      for (let y = 0; y < localHeight; y += gridSize) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      if (uiMotionLevel === 'off') {
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(56, 232, 208, 0.3)';
        ctx.lineWidth = 1.5;
        ctx.moveTo(0, localHeight / 2);
        ctx.lineTo(width, localHeight / 2);
        ctx.stroke();
        return;
      }

      const step = uiMotionLevel === 'balanced' ? 12 : 8;
      waves.forEach((wave) => {
        ctx.beginPath();
        ctx.lineWidth = 2.2;
        const grad = ctx.createLinearGradient(0, 0, width, 0);
        grad.addColorStop(0, 'rgba(79, 124, 255, 0.03)');
        grad.addColorStop(0.5, wave.color);
        grad.addColorStop(1, 'rgba(56, 232, 208, 0.03)');
        ctx.strokeStyle = grad;

        const ampMod = isPlaying ? 1.0 : 0.04;
        let first = true;
        for (let x = 0; x < width; x += step) {
          const falloff = Math.sin((x / width) * Math.PI);
          const y = (localHeight / 2) +
            Math.sin(x * wave.frequency + phaseRef.current * wave.speed) * wave.amplitude * ampMod * falloff;
          if (first) { ctx.moveTo(x, y); first = false; }
          else { ctx.lineTo(x, y); }
        }
        const lastY = (localHeight / 2) +
          Math.sin(width * wave.frequency + phaseRef.current * wave.speed) * wave.amplitude * ampMod * Math.sin(Math.PI);
        ctx.lineTo(width, lastY);
        ctx.stroke();
      });

      if (isPlaying) {
        phaseRef.current += 1;
        rafIdRef.current = requestAnimationFrame(draw);
      }
    };

    draw();

    const handleResize = () => {
      width = canvas.width = canvas.offsetWidth || 400;
      localHeight = canvas.height = height || 112;
      if (!isPlaying) draw();
    };
    window.addEventListener('resize', handleResize, { passive: true });
    (canvas as any).__resizeHandler = handleResize;
  }, [isPlaying, height, uiMotionLevel, waves]);

  const handleStop = useCallback(() => {
    const canvas = canvasRef.current;
    stopLoop();
    if (canvas && (canvas as any).__resizeHandler) {
      window.removeEventListener('resize', (canvas as any).__resizeHandler);
      delete (canvas as any).__resizeHandler;
    }
  }, [stopLoop]);

  useCanvasGating({
    id: 'visualizer',
    canvasRef,
    onStart: startLoop,
    onStop: handleStop,
    maxDpr: 2,
  });

  return (
    <div className="flex items-center justify-center w-full h-full relative select-none overflow-hidden rounded-2xl bg-[color:var(--vf-surface-soft)]/45">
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
