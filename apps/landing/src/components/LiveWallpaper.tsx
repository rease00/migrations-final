import React, { useCallback, useEffect, useRef } from 'react';
import { useCanvasGating } from '@/shared/hooks/useCanvasGating';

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
    allowBlend: boolean;
  }
> = {
  quality: { fps: 30, maxDpr: 1.5, allowBlend: true },
  balanced: { fps: 15, maxDpr: 1.0, allowBlend: false },
  saver: { fps: 0, maxDpr: 1.0, allowBlend: false },
};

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
      accent: getBrandColor('--vf-brand-accent-primary', '#38e8d0'),
      accent2: getBrandColor('--vf-brand-accent-secondary', '#4f7cff'),
      accent3: getBrandColor('--vf-brand-accent-tertiary', '#ffb76b'),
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
        accent: getBrandColor('--vf-brand-accent-primary', '#38e8d0'),
        accent2: getBrandColor('--vf-brand-accent-secondary', '#4f7cff'),
        accent3: getBrandColor('--vf-brand-accent-tertiary', '#ffb76b'),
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

      // ─── Scene state (main-thread fallback) ─────────────────────
      interface Star { x: number; y: number; size: number; baseAlpha: number; twinkleSpeed: number; twinklePhase: number; layer: number; }
      interface NebulaBlob { cx: number; cy: number; targetCx: number; targetCy: number; radius: number; baseRadius: number; color: string; angle: number; speed: number; }
      interface DustP { x: number; y: number; vx: number; vy: number; size: number; alpha: number; }
      interface ShootS { x: number; y: number; vx: number; vy: number; tail: number; life: number; maxLife: number; alpha: number; }

      let sceneStars: Star[] = [];
      let sceneBlobs: NebulaBlob[] = [];
      let sceneDust: DustP[] = [];
      let sceneShooting: ShootS[] = [];
      let sceneTime = 0;
      let sceneFrameCount = 0;
      let lastShootingSpawn = 0;

      const seededRandom = (s: number) => { let seed2 = s; seed2 = (seed2 * 16807) % 2147483647; return (seed2 - 1) / 2147483646; };
      const fbm = (t: number, freq: number = 1) => Math.sin(t * freq * 0.7) * 0.5 + Math.sin(t * freq * 1.3 + 1.2) * 0.3 + Math.sin(t * freq * 2.1 + 3.7) * 0.2;

      const initFallbackScene = () => {
        const area = width * height;
        const starCount = Math.min(Math.round((area * 220) / 1_000_000), 800);
        sceneStars = [];
        let s = 42 + Math.round(width) + Math.round(height);
        for (let i = 0; i < starCount; i++) {
          const layer = Math.floor(seededRandom(s) * 3); s = (s * 16807) % 2147483647;
          const sizeScale = [0.4, 0.8, 1.6][layer]!;
          sceneStars.push({ x: seededRandom(s) * width, y: seededRandom(s + 1000) * height, size: (0.5 + seededRandom(s + 2000) * 1.5) * sizeScale, baseAlpha: 0.2 + seededRandom(s + 3000) * (layer === 2 ? 0.5 : 0.3), twinkleSpeed: 0.5 + seededRandom(s + 4000) * 2.5, twinklePhase: seededRandom(s + 5000) * Math.PI * 2, layer });
          s = (s * 16807) % 2147483647;
        }

        const c = getColors();
        const colorSet = [c.accent, c.accent2, c.accent3, c.accent, c.accent2, '#9f7aea'];
        sceneBlobs = [];
        for (let i = 0; i < 6; i++) {
          const isLarge = i < 3;
          sceneBlobs.push({
            cx: width * (0.1 + seededRandom(s) * 0.8), cy: height * (0.1 + seededRandom(s + 100) * 0.8),
            targetCx: 0, targetCy: 0,
            radius: isLarge ? Math.max(width, height) * (0.35 + seededRandom(s + 200) * 0.25) : Math.max(width, height) * (0.15 + seededRandom(s + 300) * 0.15),
            baseRadius: 0, color: colorSet[i % colorSet.length]!, angle: seededRandom(s + 400) * Math.PI * 2, speed: 0.15 + seededRandom(s + 500) * 0.2,
          });
          s = (s * 16807) % 2147483647;
        }
        for (const b of sceneBlobs) { b.targetCx = b.cx; b.targetCy = b.cy; b.baseRadius = b.radius; }

        sceneDust = [];
        for (let i = 0; i < 35; i++) {
          sceneDust.push({ x: Math.random() * width, y: Math.random() * height, vx: (Math.random() - 0.5) * 0.15, vy: (Math.random() - 0.5) * 0.15 - 0.05, size: 1.5 + Math.random() * 3, alpha: 0.04 + Math.random() * 0.1 });
        }
        sceneShooting = [];
        lastShootingSpawn = 0;
      };

      const drawFallbackFrame = (timestampMs: number, animate: boolean, dtSeconds: number = 0) => {
        const dark = isDarkThemeFn();
        const cols = getColorsFn();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        sceneFrameCount++;

        // Background
        const baseGrad = ctx.createLinearGradient(0, 0, width * 0.7, height);
        if (dark) {
          baseGrad.addColorStop(0, '#0a0e14'); baseGrad.addColorStop(0.35, '#0a0e14'); baseGrad.addColorStop(0.7, '#0a0e14'); baseGrad.addColorStop(1, '#0a0e14');
        } else {
          baseGrad.addColorStop(0, '#f0f4fa'); baseGrad.addColorStop(0.35, '#eaf1f8'); baseGrad.addColorStop(0.7, '#e5edf5'); baseGrad.addColorStop(1, '#ecf2f8');
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = baseGrad;
        ctx.fillRect(0, 0, width, height);

        if (animate) sceneTime += dtSeconds;

        // Nebula blobs
        for (const blob of sceneBlobs) {
          if (animate) {
            const noiseX = fbm(sceneTime * blob.speed + blob.angle, 0.3);
            const noiseY = fbm(sceneTime * blob.speed * 0.7 + blob.angle + 1.5, 0.3);
            blob.cx += (blob.targetCx + noiseX * width * 0.08 - blob.cx) * 0.005;
            blob.cy += (blob.targetCy + noiseY * height * 0.08 - blob.cy) * 0.005;
            blob.radius = blob.baseRadius * (1 + 0.08 * fbm(sceneTime * blob.speed * 0.5 + blob.angle, 0.4));
            if (sceneFrameCount % 120 === Math.round(blob.angle * 10) % 120) {
              blob.targetCx = width * (0.1 + 0.8 * (0.5 + 0.5 * fbm(sceneTime * 0.02 + blob.angle, 0.15)));
              blob.targetCy = height * (0.1 + 0.8 * (0.5 + 0.5 * fbm(sceneTime * 0.015 + blob.angle + 1.2, 0.15)));
            }
          }
          const grad = ctx.createRadialGradient(blob.cx, blob.cy, 0, blob.cx, blob.cy, blob.radius);
          const alpha = dark ? 0.09 : 0.06;
          grad.addColorStop(0, rgbaFromHex(blob.color, alpha));
          grad.addColorStop(0.5, rgbaFromHex(blob.color, alpha * 0.4));
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalCompositeOperation = config.allowBlend ? 'lighter' : 'source-over';
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, width, height);
        }
        ctx.globalCompositeOperation = 'source-over';

        // Stars
        for (const star of sceneStars) {
          const twinkle = animate ? 0.4 + 0.6 * Math.sin(sceneTime * star.twinkleSpeed + star.twinklePhase) : 1;
          const alpha = star.baseAlpha * twinkle;
          if (alpha < 0.01) continue;
          ctx.beginPath();
          ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
          ctx.fillStyle = dark ? `rgba(220, 235, 255, ${alpha.toFixed(3)})` : `rgba(15, 60, 90, ${(alpha * 0.5).toFixed(3)})`;
          ctx.fill();
          if (star.layer === 2 && alpha > 0.3) {
            ctx.beginPath(); ctx.arc(star.x, star.y, star.size * 3, 0, Math.PI * 2);
            ctx.fillStyle = dark ? `rgba(180, 220, 255, ${(alpha * 0.08).toFixed(3)})` : `rgba(15, 60, 90, ${(alpha * 0.04).toFixed(3)})`;
            ctx.fill();
          }
        }

        // Dust
        for (const p of sceneDust) {
          if (animate) {
            p.x += p.vx * dtSeconds * 60; p.y += p.vy * dtSeconds * 60;
            p.alpha = 0.04 + 0.08 * (0.5 + 0.5 * Math.sin(sceneTime * 0.3 + p.x * 0.01));
            if (p.x < -10) p.x = width + 10; if (p.x > width + 10) p.x = -10;
            if (p.y < -10) p.y = height + 10; if (p.y > height + 10) p.y = -10;
          }
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fillStyle = dark ? `rgba(180, 200, 255, ${p.alpha.toFixed(3)})` : `rgba(60, 100, 140, ${(p.alpha * 0.5).toFixed(3)})`;
          ctx.fill();
        }

        // Shooting stars
        if (animate) {
          lastShootingSpawn += dtSeconds * 1000;
          if (lastShootingSpawn > 12000 && sceneShooting.length < 3) {
            lastShootingSpawn = 0;
            const angle = -Math.PI * (0.1 + Math.random() * 0.3);
            const speed = 4 + Math.random() * 6;
            sceneShooting.push({ x: Math.random() * width * 1.2 - width * 0.1, y: Math.random() * height * 0.3, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, tail: 60 + Math.random() * 80, life: 0, maxLife: 40 + Math.random() * 30, alpha: 1 });
          }
        }
        for (let i = sceneShooting.length - 1; i >= 0; i--) {
          const s = sceneShooting[i]!;
          if (animate) { s.x += s.vx * dtSeconds * 60; s.y += s.vy * dtSeconds * 60; s.life += dtSeconds * 60; s.alpha = Math.max(0, 1 - s.life / s.maxLife); }
          if (s.life >= s.maxLife || s.x > width + 50 || s.y > height + 50 || s.alpha <= 0) { sceneShooting.splice(i, 1); continue; }
          const tailLen = s.tail * s.alpha;
          const g = ctx.createLinearGradient(s.x - s.vx * tailLen / 60, s.y - s.vy * tailLen / 60, s.x, s.y);
          g.addColorStop(0, 'rgba(255,255,255,0)');
          g.addColorStop(0.3, dark ? `rgba(200, 220, 255, ${(s.alpha * 0.6).toFixed(3)})` : `rgba(80, 120, 180, ${(s.alpha * 0.3).toFixed(3)})`);
          g.addColorStop(1, dark ? `rgba(255,255,255,${(s.alpha * 0.9).toFixed(3)})` : `rgba(60,100,160,${(s.alpha * 0.5).toFixed(3)})`);
          ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * tailLen / 60, s.y - s.vy * tailLen / 60);
          ctx.strokeStyle = g; ctx.lineWidth = 1.2 + s.alpha * 0.8; ctx.lineCap = 'round'; ctx.stroke();
          ctx.beginPath(); ctx.arc(s.x, s.y, 1.5 * s.alpha, 0, Math.PI * 2);
          ctx.fillStyle = dark ? `rgba(255,255,255,${(s.alpha * 0.9).toFixed(3)})` : `rgba(100,140,200,${(s.alpha * 0.5).toFixed(3)})`; ctx.fill();
          ctx.beginPath(); ctx.arc(s.x, s.y, 4 * s.alpha, 0, Math.PI * 2);
          ctx.fillStyle = dark ? `rgba(180,200,255,${(s.alpha * 0.15).toFixed(3)})` : `rgba(80,120,180,${(s.alpha * 0.08).toFixed(3)})`; ctx.fill();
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
          drawFallbackFrame(timestampMs, false);
          return;
        }
        const elapsed = timestampMs - lastFrameMs;
        if (elapsed >= frameIntervalMs) {
          const dt = Math.min(0.06, Math.max(0.001, elapsed / 1000));
          lastFrameMs = timestampMs;
          drawFallbackFrame(timestampMs, true, dt);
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
      initFallbackScene();
      drawFallbackFrame(performance.now(), false);
      startLoop();

      const onResize = () => {
        syncCanvasSize();
        initFallbackScene();
        drawFallbackFrame(performance.now(), false);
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
    <div className="vf-live-wallpaper vf-live-canvas-wallpaper" aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 0 }}>
      <canvas ref={canvasRef} className="vf-live-canvas-wallpaper__canvas" />
      <div className="vf-live-canvas-wallpaper__veil" />
    </div>
  );
};
