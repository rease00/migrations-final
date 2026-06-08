import React, { useCallback, useEffect, useRef } from 'react';
import { useCanvasGating } from '@/shared/hooks/useCanvasGating';

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
};

export type LiveWallpaperMode = 'quality' | 'balanced' | 'saver';

interface LiveWallpaperProps {
  mode: LiveWallpaperMode;
  active?: boolean;
  brandColors?: {
    accent: string;
    accent2: string;
    accent3: string;
  };
}

const MODE_CONFIG: Record<
  LiveWallpaperMode,
  {
    fps: number;
    maxDpr: number;
    minParticles: number;
    maxParticles: number;
    particleAreaFactor: number;
    allowBlend: boolean;
    dynamicGradients: boolean;
    animateParticles: boolean;
  }
> = {
  quality: {
    fps: 24,
    maxDpr: 1.5,
    minParticles: 14,
    maxParticles: 52,
    particleAreaFactor: 52000,
    allowBlend: true,
    dynamicGradients: true,
    animateParticles: true,
  },
  balanced: {
    fps: 12,
    maxDpr: 1.0,
    minParticles: 8,
    maxParticles: 24,
    particleAreaFactor: 90000,
    allowBlend: false,
    dynamicGradients: false,
    animateParticles: true,
  },
  saver: {
    fps: 0,
    maxDpr: 1.0,
    minParticles: 0,
    maxParticles: 0,
    particleAreaFactor: 999999999,
    allowBlend: false,
    dynamicGradients: false,
    animateParticles: false,
  },
};

const clamp = (value: number, min: number, max: number): number => (
  Math.max(min, Math.min(max, value))
);

const createParticle = (width: number, height: number): Particle => ({
  x: Math.random() * Math.max(1, width),
  y: Math.random() * Math.max(1, height),
  vx: (Math.random() - 0.5) * 0.9,
  vy: (Math.random() - 0.5) * 0.9,
  radius: 0.8 + Math.random() * 2.3,
  alpha: 0.14 + Math.random() * 0.3,
});

const getBrandColor = (prop: string, fallback: string): string => {
  if (typeof document === 'undefined') return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(prop).trim();
  return val || fallback;
};

const rgbaFromHex = (hex: string, alpha: number): string => {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

export const LiveWallpaper: React.FC<LiveWallpaperProps> = ({ mode, active = true, brandColors }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const workerRef = useRef<Worker | null>(null);

  const isDarkTheme = useCallback(() => document.body.classList.contains('theme-dark'), []);

  const getColors = useCallback(() => {
    if (brandColors) return brandColors;
    return {
      accent: getBrandColor('--vf-brand-accent-primary', '#47d6ca'),
      accent2: getBrandColor('--vf-brand-accent-secondary', '#4f7cff'),
      accent3: getBrandColor('--vf-brand-accent-tertiary', '#f3b86b'),
    };
  }, [brandColors]);

  const activeRef = useRef(active);
  activeRef.current = active;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const startFnRef = useRef<() => void>(() => {});
  const stopFnRef = useRef<() => void>(() => {});

  const onStart = useCallback(() => startFnRef.current(), []);
  const onStop = useCallback(() => stopFnRef.current(), []);

  useCanvasGating({
    id: mode === 'saver' ? 'live-wallpaper-saver' : 'live-wallpaper',
    canvasRef,
    onStart,
    onStop,
    maxDpr: MODE_CONFIG[mode].maxDpr,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const isDarkThemeFn = () => document.body.classList.contains('theme-dark');
    const getColorsFn = () => {
      if (brandColors) return brandColors;
      return {
        accent: getBrandColor('--vf-brand-accent-primary', '#47d6ca'),
        accent2: getBrandColor('--vf-brand-accent-secondary', '#4f7cff'),
        accent3: getBrandColor('--vf-brand-accent-tertiary', '#f3b86b'),
      };
    };

    let useWorker = false;

    if (typeof canvas.transferControlToOffscreen === 'function') {
      let worker = (canvas as any).__worker;
      if (!worker && !(canvas as any).__transferred) {
        try {
          worker = new Worker(new URL('../shared/workers/wallpaperWorker.ts', import.meta.url), { type: 'module' });
          const offscreen = canvas.transferControlToOffscreen();
          (canvas as any).__transferred = true;
          worker.postMessage({ type: 'init', payload: { canvas: offscreen } }, [offscreen]);
          (canvas as any).__worker = worker;
        } catch (err) {
          console.error('Failed to transfer control to offscreen canvas:', err);
        }
      }

      if (worker) {
        workerRef.current = worker;
        useWorker = true;

        const syncSize = () => {
          const dpr = Math.min(2, Math.min(MODE_CONFIG[mode].maxDpr, window.devicePixelRatio || 1));
          worker.postMessage({
            type: 'resize',
            payload: {
              width: window.innerWidth,
              height: window.innerHeight,
              dpr,
            }
          });
        };

        const updateState = () => {
          const colors = getColorsFn();
          worker.postMessage({
            type: 'update',
            payload: {
              mode,
              active,
              isDark: isDarkThemeFn(),
              colors,
            }
          });
        };

        syncSize();
        updateState();

        const onResize = () => syncSize();

        const bodyClassObserver = new MutationObserver(() => updateState());
        bodyClassObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });

        const brandObserver = new MutationObserver(() => updateState());
        brandObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'data-vf-brand-theme'] });

        window.addEventListener('resize', onResize, { passive: true });

        startFnRef.current = () => {
          worker.postMessage({
            type: 'update',
            payload: { active: activeRef.current && modeRef.current !== 'saver' },
          });
        };

        stopFnRef.current = () => {
          worker.postMessage({ type: 'update', payload: { active: false } });
        };

        return () => {
          if (canvas && !document.body.contains(canvas)) {
            worker.terminate();
            (canvas as any).__worker = null;
          }
          window.removeEventListener('resize', onResize);
          bodyClassObserver.disconnect();
          brandObserver.disconnect();
        };
      }
    }

    if (!useWorker) {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const config = MODE_CONFIG[mode];
      const frameIntervalMs = config.fps > 0 ? (1000 / config.fps) : Number.POSITIVE_INFINITY;

      let width = 1;
      let height = 1;
      let dpr = 1;
      let rafId: number | null = null;
      let running = false;
      let lastFrameMs = 0;

      const syncParticleAndDraw = (timestampMs: number, animate: boolean, dtSeconds: number = 0) => {
        const phase = timestampMs * 0.0002;
        const dark = isDarkThemeFn();
        const colors = getColorsFn();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const baseGradient = ctx.createLinearGradient(0, 0, width, height);
        if (dark) {
          baseGradient.addColorStop(0, '#070b10');
          baseGradient.addColorStop(0.48, '#0a0f16');
          baseGradient.addColorStop(1, '#0d1219');
        } else {
          baseGradient.addColorStop(0, '#f0fafa');
          baseGradient.addColorStop(0.45, '#eaf3fc');
          baseGradient.addColorStop(1, '#e3ecf5');
        }

        const auroraA = ctx.createRadialGradient(
          width * (0.2 + Math.sin(phase * 1.2) * 0.08),
          height * (0.15 + Math.cos(phase * 1.1) * 0.06),
          0,
          width * 0.3,
          height * 0.25,
          Math.max(width, height) * 0.9
        );
        const auroraB = ctx.createRadialGradient(
          width * (0.82 + Math.cos(phase * 0.9) * 0.07),
          height * (0.78 + Math.sin(phase * 1.05) * 0.08),
          0,
          width * 0.8,
          height * 0.7,
          Math.max(width, height) * 0.85
        );
        const auroraC = ctx.createRadialGradient(
          width * (0.45 + Math.sin(phase * 0.8) * 0.1),
          height * (0.85 + Math.cos(phase * 1.3) * 0.05),
          0,
          width * 0.5,
          height * 0.75,
          Math.max(width, height) * 0.75
        );

        const darkAlpha = 0.14;
        const lightAlpha = 0.17;
        auroraA.addColorStop(0, dark ? rgbaFromHex(colors.accent, darkAlpha) : rgbaFromHex(colors.accent, lightAlpha));
        auroraA.addColorStop(1, 'rgba(0,0,0,0)');
        auroraB.addColorStop(0, dark ? rgbaFromHex(colors.accent2, darkAlpha * 0.85) : rgbaFromHex(colors.accent2, lightAlpha * 0.85));
        auroraB.addColorStop(1, 'rgba(0,0,0,0)');
        auroraC.addColorStop(0, dark ? rgbaFromHex(colors.accent3, darkAlpha * 0.72) : rgbaFromHex(colors.accent3, lightAlpha * 0.72));
        auroraC.addColorStop(1, 'rgba(0,0,0,0)');

        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = baseGradient;
        ctx.fillRect(0, 0, width, height);
        ctx.globalCompositeOperation = config.allowBlend ? 'lighter' : 'source-over';
        ctx.fillStyle = auroraA;
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = auroraB;
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = auroraC;
        ctx.fillRect(0, 0, width, height);

        const particleCount = clamp(
          Math.round((width * height) / config.particleAreaFactor),
          config.minParticles,
          config.maxParticles
        );

        ctx.globalCompositeOperation = 'source-over';
        for (let i = 0; i < particleCount; i++) {
          const seed = i * 7919;
          const px = ((seed * 13 + 17) % 10000) / 10000 * width;
          const py = ((seed * 29 + 37) % 10000) / 10000 * height;
          const pr = 0.8 + ((seed * 41 + 53) % 1000) / 1000 * 2.3;
          const pa = 0.14 + ((seed * 59 + 71) % 1000) / 1000 * 0.3;

          let drawX = px;
          let drawY = py;
          if (animate && config.animateParticles) {
            const vx = (((seed * 11) % 1000) / 1000 - 0.5) * 0.9;
            const vy = (((seed * 23) % 1000) / 1000 - 0.5) * 0.9;
            drawX = ((px + vx * dtSeconds * 26 * 100) % (width + 12)) - 6;
            drawY = ((py + vy * dtSeconds * 26 * 100) % (height + 12)) - 6;
            if (drawX < -6) drawX += width + 12;
            if (drawX > width + 6) drawX -= width + 12;
            if (drawY < -6) drawY += height + 12;
            if (drawY > height + 6) drawY -= height + 12;
          }
          const opacity = dark ? pa * 0.85 : pa;
          ctx.beginPath();
          ctx.arc(drawX, drawY, pr, 0, Math.PI * 2);
          ctx.fillStyle = dark
            ? `rgba(148, 226, 255, ${opacity.toFixed(3)})`
            : `rgba(15, 118, 110, ${opacity.toFixed(3)})`;
          ctx.fill();
        }
      };

      const stopLoop = () => {
        running = false;
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      };

      const frameLoop = (timestampMs: number) => {
        if (!running) return;
        if (config.fps <= 0 || modeRef.current === 'saver' || !activeRef.current) {
          stopLoop();
          syncParticleAndDraw(timestampMs, false);
          return;
        }
        const elapsed = timestampMs - lastFrameMs;
        if (elapsed >= frameIntervalMs) {
          const dt = Math.min(0.06, Math.max(0.001, elapsed / 1000));
          lastFrameMs = timestampMs;
          syncParticleAndDraw(timestampMs, true, dt);
        }
        rafId = requestAnimationFrame(frameLoop);
      };

      const startLoop = () => {
        if (running) return;
        running = true;
        lastFrameMs = performance.now();
        rafId = requestAnimationFrame(frameLoop);
      };

      const syncCanvasSize = () => {
        dpr = Math.min(2, Math.min(config.maxDpr, Math.max(1, window.devicePixelRatio || 1)));
        width = Math.max(1, Math.floor(window.innerWidth));
        height = Math.max(1, Math.floor(window.innerHeight));
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
      };

      syncCanvasSize();
      syncParticleAndDraw(performance.now(), false);
      startLoop();

      const onResize = () => {
        syncCanvasSize();
        syncParticleAndDraw(performance.now(), false);
        startLoop();
      };

      window.addEventListener('resize', onResize, { passive: true });

      startFnRef.current = () => {
        startLoop();
      };

      stopFnRef.current = () => {
        stopLoop();
      };

      return () => {
        stopLoop();
        window.removeEventListener('resize', onResize);
      };
    }

    return () => {};
  }, [mode, active, brandColors, isDarkTheme, getColors]);

  return (
    <div className="vf-live-wallpaper vf-live-canvas-wallpaper" aria-hidden="true">
      <canvas ref={canvasRef} className="vf-live-canvas-wallpaper__canvas" />
    </div>
  );
};
