/**
 * wallpaperWorker.ts — OffscreenCanvas worker for LiveWallpaper.
 * Renders a cosmic nebula scene with animated gradient blobs, layered
 * star fields, constellation connections, floating dust, and occasional
 * shooting stars. Fully offloaded from the main thread.
 */

// ─── Types ────────────────────────────────────────────────────────────

type LiveWallpaperMode = 'quality' | 'balanced' | 'saver';

interface NebulaBlob {
  cx: number; cy: number;
  targetCx: number; targetCy: number;
  radius: number;
  baseRadius: number;
  color: string;
  angle: number;
  speed: number;
}

interface Star {
  x: number; y: number;
  size: number;
  baseAlpha: number;
  twinkleSpeed: number;
  twinklePhase: number;
  layer: number; // 0=far, 1=mid, 2=near
}

interface DustParticle {
  x: number; y: number;
  vx: number; vy: number;
  size: number;
  alpha: number;
}

interface ShootingStar {
  x: number; y: number;
  vx: number; vy: number;
  tail: number;
  life: number;
  maxLife: number;
  alpha: number;
}

// ─── Mode Config ──────────────────────────────────────────────────────

const MODE_CONFIG: Record<LiveWallpaperMode, {
  fps: number;
  starDensity: number;      // stars per megapixel
  nebulaBlobs: number;
  dustCount: number;
  connectionDist: number;   // max px for constellation lines
  shootingStarInterval: number; // ms between spawns
  allowBlend: boolean;
}> = {
  quality: {
    fps: 30,
    starDensity: 220,
    nebulaBlobs: 6,
    dustCount: 35,
    connectionDist: 120,
    shootingStarInterval: 12000,
    allowBlend: true,
  },
  balanced: {
    fps: 15,
    starDensity: 120,
    nebulaBlobs: 4,
    dustCount: 18,
    connectionDist: 0,
    shootingStarInterval: 0,
    allowBlend: false,
  },
  saver: {
    fps: 0,
    starDensity: 60,
    nebulaBlobs: 2,
    dustCount: 0,
    connectionDist: 0,
    shootingStarInterval: 0,
    allowBlend: false,
  },
};

// ─── State ────────────────────────────────────────────────────────────

let canvas: OffscreenCanvas | null = null;
let ctx: OffscreenCanvasRenderingContext2D | null = null;
let mode: LiveWallpaperMode = 'quality';
let active = true;
let isDark = true;
let width = 0;
let height = 0;
let dpr = 1;
let lastFrameMs = 0;
let running = false;
let rafId: number | null = null;
let colors = { accent: '#47d6ca', accent2: '#4f7cff', accent3: '#f3b86b' };
let elapsedTime = 0;

// Scene objects
let stars: Star[] = [];
let nebulaBlobs: NebulaBlob[] = [];
let dustParticles: DustParticle[] = [];
let shootingStars: ShootingStar[] = [];
let timeSinceLastShootingStar = 0;
let frameCount = 0;

// Seeded pseudo-random (deterministic star positions)
let seed = 42;
function seededRandom(): number {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}

// ─── Helpers ──────────────────────────────────────────────────────────

const rgbaFromHex = (hex: string, alpha: number): string => {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

/** Multi-sine pseudo-noise for organic motion */
const fbm = (t: number, freq: number = 1): number =>
  Math.sin(t * freq * 0.7) * 0.5 +
  Math.sin(t * freq * 1.3 + 1.2) * 0.3 +
  Math.sin(t * freq * 2.1 + 3.7) * 0.2;

/** Ease a value toward target */
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

// ─── Scene Setup ──────────────────────────────────────────────────────

const generateStars = () => {
  const config = MODE_CONFIG[mode];
  const area = width * height;
  const count = Math.min(Math.round((area * config.starDensity) / 1_000_000), 800);
  stars = [];

  // Reset seed for deterministic stars
  seed = 42 + Math.round(width) + Math.round(height);

  for (let i = 0; i < count; i++) {
    const layer = Math.floor(seededRandom() * 3); // 0=far, 1=mid, 2=near
    const sizeScale = [0.4, 0.8, 1.6][layer]!;
    stars.push({
      x: seededRandom() * width,
      y: seededRandom() * height,
      size: (0.5 + seededRandom() * 1.5) * sizeScale,
      baseAlpha: 0.2 + seededRandom() * (layer === 2 ? 0.5 : 0.3),
      twinkleSpeed: 0.5 + seededRandom() * 2.5,
      twinklePhase: seededRandom() * Math.PI * 2,
      layer,
    });
  }
};

const generateNebulaBlobs = () => {
  const config = MODE_CONFIG[mode];
  const blobs: NebulaBlob[] = [];

  const colorSet = [
    colors.accent,
    colors.accent2,
    colors.accent3,
    colors.accent,
    colors.accent2,
    '#9f7aea',
  ];

  for (let i = 0; i < config.nebulaBlobs; i++) {
    const isLarge = i < 3;
    blobs.push({
      cx: width * (0.1 + seededRandom() * 0.8),
      cy: height * (0.1 + seededRandom() * 0.8),
      targetCx: 0, targetCy: 0, // set in update
      radius: isLarge ? Math.max(width, height) * (0.35 + seededRandom() * 0.25) : Math.max(width, height) * (0.15 + seededRandom() * 0.15),
      baseRadius: 0,
      color: colorSet[i % colorSet.length]!,
      angle: seededRandom() * Math.PI * 2,
      speed: 0.15 + seededRandom() * 0.2,
    });
  }

  // Set target positions
  for (const b of blobs) {
    b.targetCx = b.cx;
    b.targetCy = b.cy;
    b.baseRadius = b.radius;
  }

  nebulaBlobs = blobs;
};

const generateDust = () => {
  const config = MODE_CONFIG[mode];
  dustParticles = [];
  for (let i = 0; i < config.dustCount; i++) {
    dustParticles.push({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.15,
      vy: (Math.random() - 0.5) * 0.15 - 0.05,
      size: 1.5 + Math.random() * 3,
      alpha: 0.04 + Math.random() * 0.1,
    });
  }
};

const initScene = () => {
  seed = 42;
  generateStars();
  generateNebulaBlobs();
  generateDust();
  shootingStars = [];
  timeSinceLastShootingStar = 0;
};

// ─── Rendering ────────────────────────────────────────────────────────

const drawStars = (animate: boolean) => {
  if (!ctx) return;
  for (const star of stars) {
    const twinkle = animate
      ? 0.4 + 0.6 * Math.sin(elapsedTime * star.twinkleSpeed + star.twinklePhase)
      : 1;
    const alpha = star.baseAlpha * twinkle;
    if (alpha < 0.01) continue;

    ctx.beginPath();
    ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
    ctx.fillStyle = isDark
      ? `rgba(220, 235, 255, ${alpha.toFixed(3)})`
      : `rgba(15, 60, 90, ${(alpha * 0.5).toFixed(3)})`;
    ctx.fill();

    // Subtle glow on brighter stars
    if (star.layer === 2 && alpha > 0.3) {
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.size * 3, 0, Math.PI * 2);
      ctx.fillStyle = isDark
        ? `rgba(180, 220, 255, ${(alpha * 0.08).toFixed(3)})`
        : `rgba(15, 60, 90, ${(alpha * 0.04).toFixed(3)})`;
      ctx.fill();
    }
  }
};

const drawConstellations = (animate: boolean) => {
  if (!ctx || MODE_CONFIG[mode].connectionDist <= 0) return;

  // Only connect stars in the same layer, within threshold
  const maxDist = MODE_CONFIG[mode].connectionDist;
  const nearStars = stars.filter(s => s.layer >= 1 && s.baseAlpha > 0.25);
  const maxConnections = Math.min(nearStars.length, 50);

  for (let i = 0; i < maxConnections; i++) {
    const a = nearStars[i]!;
    for (let j = i + 1; j < maxConnections; j++) {
      const b = nearStars[j]!;
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > maxDist) continue;

      const alpha = (1 - dist / maxDist) * 0.06;
      if (alpha < 0.005) continue;

      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = isDark
        ? `rgba(148, 200, 255, ${alpha.toFixed(3)})`
        : `rgba(15, 80, 120, ${(alpha * 0.5).toFixed(3)})`;
      ctx.lineWidth = 0.4;
      ctx.stroke();
    }
  }
};

const drawNebulaBlobs = (animate: boolean) => {
  if (!ctx) return;

  for (const blob of nebulaBlobs) {
    if (animate) {
      // Organic wandering using multi-sine noise
      const noiseX = fbm(elapsedTime * blob.speed + blob.angle, 0.3);
      const noiseY = fbm(elapsedTime * blob.speed * 0.7 + blob.angle + 1.5, 0.3);
      blob.cx = lerp(blob.cx, blob.targetCx + noiseX * width * 0.08, 0.005);
      blob.cy = lerp(blob.cy, blob.targetCy + noiseY * height * 0.08, 0.005);
      blob.radius = blob.baseRadius * (1 + 0.08 * fbm(elapsedTime * blob.speed * 0.5 + blob.angle, 0.4));

      // Occasionally drift targets for long-form movement
      if (frameCount % 120 === Math.round(blob.angle * 10) % 120) {
        blob.targetCx = width * (0.1 + (0.8 * (0.5 + 0.5 * fbm(elapsedTime * 0.02 + blob.angle, 0.15))));
        blob.targetCy = height * (0.1 + (0.8 * (0.5 + 0.5 * fbm(elapsedTime * 0.015 + blob.angle + 1.2, 0.15))));
      }
    }

    const grad = ctx.createRadialGradient(blob.cx, blob.cy, 0, blob.cx, blob.cy, blob.radius);
    const alpha = isDark ? 0.09 : 0.06;
    grad.addColorStop(0, rgbaFromHex(blob.color, alpha));
    grad.addColorStop(0.5, rgbaFromHex(blob.color, alpha * 0.4));
    grad.addColorStop(1, 'rgba(0,0,0,0)');

    ctx.globalCompositeOperation = MODE_CONFIG[mode].allowBlend ? 'lighter' : 'source-over';
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.globalCompositeOperation = 'source-over';
};

const drawDust = (animate: boolean, dt: number) => {
  if (!ctx) return;

  for (const p of dustParticles) {
    if (animate) {
      p.x += p.vx * dt * 60;
      p.y += p.vy * dt * 60;
      p.alpha = 0.04 + 0.08 * (0.5 + 0.5 * Math.sin(elapsedTime * 0.3 + p.x * 0.01));

      if (p.x < -10) p.x = width + 10;
      if (p.x > width + 10) p.x = -10;
      if (p.y < -10) p.y = height + 10;
      if (p.y > height + 10) p.y = -10;
    }

    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fillStyle = isDark
      ? `rgba(180, 200, 255, ${p.alpha.toFixed(3)})`
      : `rgba(60, 100, 140, ${(p.alpha * 0.5).toFixed(3)})`;
    ctx.fill();
  }
};

const drawShootingStars = (animate: boolean, dt: number) => {
  if (!ctx) return;

  // Spawn new shooting stars
  if (animate && MODE_CONFIG[mode].shootingStarInterval > 0) {
    timeSinceLastShootingStar += dt * 1000;
    if (timeSinceLastShootingStar > MODE_CONFIG[mode].shootingStarInterval && shootingStars.length < 3) {
      timeSinceLastShootingStar = 0;
      const angle = -Math.PI * (0.1 + Math.random() * 0.3); // mostly leftward / downward
      const speed = 4 + Math.random() * 6;
      shootingStars.push({
        x: Math.random() * width * 1.2 - width * 0.1,
        y: Math.random() * height * 0.3,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        tail: 60 + Math.random() * 80,
        life: 0,
        maxLife: 40 + Math.random() * 30,
        alpha: 1,
      });
    }
  }

  // Update & draw
  for (let i = shootingStars.length - 1; i >= 0; i--) {
    const s = shootingStars[i]!;
    if (animate) {
      s.x += s.vx * dt * 60;
      s.y += s.vy * dt * 60;
      s.life += dt * 60;
      s.alpha = Math.max(0, 1 - s.life / s.maxLife);
    }

    if (s.life >= s.maxLife || s.x > width + 50 || s.y > height + 50 || s.alpha <= 0) {
      shootingStars.splice(i, 1);
      continue;
    }

    // Tail trail (gradient line)
    const tailLen = s.tail * s.alpha;
    const tailX = s.x - s.vx * tailLen / 60;
    const tailY = s.y - s.vy * tailLen / 60;

    const grad = ctx.createLinearGradient(tailX, tailY, s.x, s.y);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.3, isDark
      ? `rgba(200, 220, 255, ${(s.alpha * 0.6).toFixed(3)})`
      : `rgba(80, 120, 180, ${(s.alpha * 0.3).toFixed(3)})`);
    grad.addColorStop(1, isDark
      ? `rgba(255, 255, 255, ${(s.alpha * 0.9).toFixed(3)})`
      : `rgba(60, 100, 160, ${(s.alpha * 0.5).toFixed(3)})`);

    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(tailX, tailY);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.2 + s.alpha * 0.8;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Bright head
    ctx.beginPath();
    ctx.arc(s.x, s.y, 1.5 * s.alpha, 0, Math.PI * 2);
    ctx.fillStyle = isDark
      ? `rgba(255, 255, 255, ${(s.alpha * 0.9).toFixed(3)})`
      : `rgba(100, 140, 200, ${(s.alpha * 0.5).toFixed(3)})`;
    ctx.fill();

    // Glow around head
    ctx.beginPath();
    ctx.arc(s.x, s.y, 4 * s.alpha, 0, Math.PI * 2);
    ctx.fillStyle = isDark
      ? `rgba(180, 200, 255, ${(s.alpha * 0.15).toFixed(3)})`
      : `rgba(80, 120, 180, ${(s.alpha * 0.08).toFixed(3)})`;
    ctx.fill();
  }
};

const drawBackground = () => {
  if (!ctx) return;

  const baseGrad = ctx.createLinearGradient(0, 0, width * 0.7, height);
  if (isDark) {
    baseGrad.addColorStop(0, '#060a12');
    baseGrad.addColorStop(0.35, '#0a0f1a');
    baseGrad.addColorStop(0.7, '#0c1420');
    baseGrad.addColorStop(1, '#080e18');
  } else {
    baseGrad.addColorStop(0, '#f0f4fa');
    baseGrad.addColorStop(0.35, '#eaf1f8');
    baseGrad.addColorStop(0.7, '#e5edf5');
    baseGrad.addColorStop(1, '#ecf2f8');
  }

  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);
};

// ─── Main Frame ───────────────────────────────────────────────────────

const drawFrame = (timestampMs: number, animate: boolean, dtSeconds: number = 0) => {
  if (!ctx || !width || !height) return;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  frameCount++;

  // 1. Background
  drawBackground();

  // 2. Nebula clouds (behind stars)
  drawNebulaBlobs(animate);

  // 3. Stars (far layer behind constellations)
  drawStars(animate);

  // 4. Constellation connections
  drawConstellations(animate);

  // 5. Floating dust
  drawDust(animate, dtSeconds);

  // 6. Shooting stars (foreground)
  drawShootingStars(animate, dtSeconds);
};

// ─── Animation Loop ───────────────────────────────────────────────────

const frameLoop = (timestampMs: number) => {
  if (!running || !active) return;
  const config = MODE_CONFIG[mode];
  const frameIntervalMs = config.fps > 0 ? (1000 / config.fps) : Number.POSITIVE_INFINITY;

  const elapsed = timestampMs - lastFrameMs;
  if (elapsed >= frameIntervalMs) {
    const dt = Math.min(0.06, Math.max(0.001, elapsed / 1000));
    lastFrameMs = timestampMs;
    elapsedTime += dt;
    drawFrame(timestampMs, true, dt);
  }
  rafId = requestAnimationFrame(frameLoop);
};

// ─── Message Handler ──────────────────────────────────────────────────

self.onmessage = (e: MessageEvent) => {
  const { type, payload } = e.data;

  switch (type) {
    case 'init':
      canvas = payload.canvas;
      ctx = canvas!.getContext('2d');
      break;

    case 'resize': {
      width = payload.width;
      height = payload.height;
      dpr = payload.dpr;
      if (canvas) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }
      initScene();
      drawFrame(performance.now(), false);
      break;
    }

    case 'update': {
      const prevMode = mode;
      mode = payload.mode ?? mode;
      active = payload.active ?? active;
      isDark = payload.isDark ?? isDark;
      if (payload.colors) {
        colors = payload.colors;
      }

      // Rebuild scene if mode changed (density changes)
      if (mode !== prevMode && canvas) {
        initScene();
        drawFrame(performance.now(), false);
      }

      if (active && !running && MODE_CONFIG[mode].fps > 0) {
        running = true;
        lastFrameMs = performance.now();
        elapsedTime = 0;
        rafId = requestAnimationFrame(frameLoop);
      } else if (!active && running) {
        running = false;
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      }
      break;
    }
  }
};
