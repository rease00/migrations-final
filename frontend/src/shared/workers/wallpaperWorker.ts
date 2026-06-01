/**
 * wallpaperWorker.ts — OffscreenCanvas worker for LiveWallpaper.
 * Offloads heavy 2D canvas rendering and animation from the main thread.
 */

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
};

type LiveWallpaperMode = 'quality' | 'balanced' | 'saver';

const MODE_CONFIG: Record<
  LiveWallpaperMode,
  {
    fps: number;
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
    minParticles: 14,
    maxParticles: 52,
    particleAreaFactor: 52000,
    allowBlend: true,
    dynamicGradients: true,
    animateParticles: true,
  },
  balanced: {
    fps: 12,
    minParticles: 8,
    maxParticles: 24,
    particleAreaFactor: 90000,
    allowBlend: false,
    dynamicGradients: false,
    animateParticles: true,
  },
  saver: {
    fps: 0,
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

let canvas: OffscreenCanvas | null = null;
let ctx: OffscreenCanvasRenderingContext2D | null = null;
let mode: LiveWallpaperMode = 'quality';
let active = true;
let isDark = true;
let width = 0;
let height = 0;
let dpr = 1;
let particles: Particle[] = [];
let lastFrameMs = 0;
let running = false;
let rafId: number | null = null;
let colors = { accent: '#47d6ca', accent2: '#4f7cff', accent3: '#f3b86b' };

const rgbaFromHex = (hex: string, alpha: number): string => {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const syncParticleCount = () => {
  const config = MODE_CONFIG[mode];
  const targetCount = clamp(
    Math.round((width * height) / config.particleAreaFactor),
    config.minParticles,
    config.maxParticles
  );
  while (particles.length < targetCount) {
    particles.push(createParticle(width, height));
  }
  if (particles.length > targetCount) {
    particles.length = targetCount;
  }
};

const drawFrame = (timestampMs: number, animate: boolean, dtSeconds: number = 0) => {
  if (!ctx || !width || !height) return;
  const config = MODE_CONFIG[mode];
  const phase = timestampMs * 0.0002;
  
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  let baseGradient: CanvasGradient;
  let auroraA: CanvasGradient;
  let auroraB: CanvasGradient;
  let auroraC: CanvasGradient;

  // Dynamic Gradients
  baseGradient = ctx.createLinearGradient(0, 0, width, height);
  if (isDark) {
    baseGradient.addColorStop(0, '#070b10');
    baseGradient.addColorStop(0.48, '#0a0f16');
    baseGradient.addColorStop(1, '#0d1219');
  } else {
    baseGradient.addColorStop(0, '#f0fafa');
    baseGradient.addColorStop(0.45, '#eaf3fc');
    baseGradient.addColorStop(1, '#e3ecf5');
  }

  auroraA = ctx.createRadialGradient(
    width * (0.2 + Math.sin(phase * 1.2) * 0.08),
    height * (0.15 + Math.cos(phase * 1.1) * 0.06),
    0,
    width * 0.3,
    height * 0.25,
    Math.max(width, height) * 0.9
  );
  auroraB = ctx.createRadialGradient(
    width * (0.82 + Math.cos(phase * 0.9) * 0.07),
    height * (0.78 + Math.sin(phase * 1.05) * 0.08),
    0,
    width * 0.8,
    height * 0.7,
    Math.max(width, height) * 0.85
  );
  auroraC = ctx.createRadialGradient(
    width * (0.45 + Math.sin(phase * 0.8) * 0.1),
    height * (0.85 + Math.cos(phase * 1.3) * 0.05),
    0,
    width * 0.5,
    height * 0.75,
    Math.max(width, height) * 0.75
  );

  const darkAlpha = 0.14;
  const lightAlpha = 0.17;
  auroraA.addColorStop(0, isDark ? rgbaFromHex(colors.accent, darkAlpha) : rgbaFromHex(colors.accent, lightAlpha));
  auroraA.addColorStop(1, 'rgba(0,0,0,0)');
  auroraB.addColorStop(0, isDark ? rgbaFromHex(colors.accent2, darkAlpha * 0.85) : rgbaFromHex(colors.accent2, lightAlpha * 0.85));
  auroraB.addColorStop(1, 'rgba(0,0,0,0)');
  auroraC.addColorStop(0, isDark ? rgbaFromHex(colors.accent3, darkAlpha * 0.72) : rgbaFromHex(colors.accent3, lightAlpha * 0.72));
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

  ctx.globalCompositeOperation = 'source-over';
  for (const particle of particles) {
    if (animate && config.animateParticles) {
      particle.x += particle.vx * dtSeconds * 26;
      particle.y += particle.vy * dtSeconds * 26;
      if (particle.x < -6) particle.x = width + 6;
      if (particle.x > width + 6) particle.x = -6;
      if (particle.y < -6) particle.y = height + 6;
      if (particle.y > height + 6) particle.y = -6;
    }
    const opacity = isDark ? particle.alpha * 0.85 : particle.alpha;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
    ctx.fillStyle = isDark
      ? `rgba(148, 226, 255, ${opacity.toFixed(3)})`
      : `rgba(15, 118, 110, ${opacity.toFixed(3)})`;
    ctx.fill();
  }
};

const frameLoop = (timestampMs: number) => {
  if (!running || !active) return;
  const config = MODE_CONFIG[mode];
  const frameIntervalMs = config.fps > 0 ? (1000 / config.fps) : Number.POSITIVE_INFINITY;
  
  const elapsed = timestampMs - lastFrameMs;
  if (elapsed >= frameIntervalMs) {
    const dt = Math.min(0.06, Math.max(0.001, elapsed / 1000));
    lastFrameMs = timestampMs;
    drawFrame(timestampMs, true, dt);
  }
  rafId = requestAnimationFrame(frameLoop);
};

console.log('[Worker] Wallpaper engine initialized (OffscreenCanvas)');
self.onmessage = (e: MessageEvent) => {
  const { type, payload } = e.data;

  switch (type) {
    case 'init':
      canvas = payload.canvas;
      ctx = canvas!.getContext('2d');
      break;
    case 'resize':
      width = payload.width;
      height = payload.height;
      dpr = payload.dpr;
      if (canvas) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }
      syncParticleCount();
      drawFrame(performance.now(), false);
      break;
    case 'update':
      mode = payload.mode ?? mode;
      active = payload.active ?? active;
      isDark = payload.isDark ?? isDark;
      if (payload.colors) {
        colors = payload.colors;
      }
      if (active && !running && MODE_CONFIG[mode].fps > 0) {
        running = true;
        lastFrameMs = performance.now();
        rafId = requestAnimationFrame(frameLoop);
      } else if (!active && running) {
        running = false;
        if (rafId) cancelAnimationFrame(rafId);
      }
      break;
  }
};
