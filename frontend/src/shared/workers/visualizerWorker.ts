/**
 * visualizerWorker.ts — OffscreenCanvas Worker for audio waveform visualizer.
 * Offloads canvas rendering (sine waves, grid, frequency bars, glow effects)
 * from the main thread to a Web Worker, freeing ~1-3ms/frame.
 *
 * Supports:
 * - Procedural sine wave layers (matching original main-thread Visualizer)
 * - Optional frequency/amplitude bar overlay via audioFrame messages
 * - Grid lines, gradient fills, phase animation
 * - Render stats reporting (fps, dropped frames)
 *
 * Protocol (main → worker):
 *   { type: 'init', canvas: OffscreenCanvas }
 *   { type: 'config', isPlaying: boolean, uiStaticMode: boolean }
 *   { type: 'audioFrame', data: Float32Array }
 *   { type: 'resize', width: number, height: number }
 *   { type: 'start' }
 *   { type: 'stop' }
 *
 * Protocol (worker → main):
 *   { type: 'stats', payload: { fps: number, droppedFrames: number } }
 */

// ─── Wave Configuration ───────────────────────────────────────────────

interface WaveConfig {
  amplitude: number;
  frequency: number;
  speed: number;
  color: string;
}

const ALL_WAVES: WaveConfig[] = [
  { amplitude: 22, frequency: 0.015, speed: 0.08, color: 'rgba(56, 232, 208, 0.45)' },
  { amplitude: 15, frequency: 0.025, speed: -0.12, color: 'rgba(79, 124, 255, 0.35)' },
  { amplitude: 10, frequency: 0.035, speed: 0.05, color: 'rgba(255, 183, 107, 0.25)' },
  { amplitude: 5, frequency: 0.05, speed: -0.18, color: 'rgba(236, 72, 153, 0.2)' },
];

// ─── State ────────────────────────────────────────────────────────────

let canvas: OffscreenCanvas | null = null;
let ctx: OffscreenCanvasRenderingContext2D | null = null;
let isPlaying = false;
let uiStaticMode = false;
let active = false;
let width = 400;
let height = 112;
let phase = 0;
let animationId: number | null = null;
let running = false;
let audioData: Float32Array | null = null;

// Stats tracking
let frameCount = 0;
let lastStatsTime = 0;
let droppedFrames = 0;
let lastFrameTime = 0;

// ─── Message Handler ──────────────────────────────────────────────────

self.onmessage = function (e: MessageEvent) {
  const msg = e.data;

  switch (msg.type) {
    case 'init':
      canvas = msg.canvas;
      ctx = canvas!.getContext('2d');
      break;

    case 'config':
      isPlaying = msg.isPlaying ?? isPlaying;
      uiStaticMode = msg.uiStaticMode ?? uiStaticMode;
      // Start loop if we should be animating and aren't
      if (active && isPlaying && !running) {
        startLoop();
      }
      // Stop loop if playing stopped but active
      if (!isPlaying && running) {
        stopLoop();
        drawFrame(); // one static frame after stopping
      }
      break;

    case 'setActive':
      active = msg.active;
      if (active && isPlaying && !running) {
        startLoop();
      } else if (!active && running) {
        stopLoop();
      }
      break;

    case 'audioFrame':
      // Transfer-received Float32Array from the buffer
      audioData = msg.data;
      break;

    case 'resize':
      width = msg.width;
      height = msg.height;
      if (canvas) {
        canvas.width = width;
        canvas.height = height;
      }
      // Redraw immediately if not animating
      if (!running && ctx) {
        drawFrame();
      }
      break;

    case 'start':
      if (!running) startLoop();
      break;

    case 'stop':
      stopLoop();
      break;
  }
};

// ─── Animation Loop ───────────────────────────────────────────────────

function startLoop(): void {
  if (running || !ctx || !canvas) return;
  running = true;
  lastFrameTime = performance.now();
  lastStatsTime = lastFrameTime;
  frameCount = 0;
  droppedFrames = 0;
  animationId = requestAnimationFrame(draw);
}

function stopLoop(): void {
  running = false;
  if (animationId !== null) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }
}

function draw(time: number): void {
  if (!running) return;

  // Track dropped frames (expected ~16.67ms between frames at 60fps)
  const elapsed = time - lastFrameTime;
  if (elapsed > 20) {
    droppedFrames += Math.max(0, Math.floor(elapsed / 16.67) - 1);
  }
  lastFrameTime = time;

  // Schedule next frame
  animationId = requestAnimationFrame(draw);
  frameCount++;

  // Report stats every 60 frames
  if (frameCount % 60 === 0) {
    const fps = Math.round(frameCount / ((time - lastStatsTime) / 1000));
    (self as any).postMessage({
      type: 'stats',
      payload: { fps, droppedFrames },
    });
    lastStatsTime = time;
  }

  drawFrame();
}

// ─── Drawing ──────────────────────────────────────────────────────────

function drawFrame(): void {
  if (!ctx || !canvas) return;

  const w = canvas.width;
  const h = canvas.height;
  if (w === 0 || h === 0) return;

  // 1. Clear
  ctx.clearRect(0, 0, w, h);

  // 2. Grid lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
  ctx.lineWidth = 1;
  const gridSize = 14;
  ctx.beginPath();
  for (let x = 0; x < w; x += gridSize) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = 0; y < h; y += gridSize) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  // 3. Static mode — just a center line
  if (uiStaticMode) {
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(56, 232, 208, 0.3)';
    ctx.lineWidth = 1.5;
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
    return;
  }

  // 4. Sine wave layers
  const step = 8;
  const ampMod = isPlaying ? 1.0 : 0.04;
  const waves = isPlaying ? ALL_WAVES : ALL_WAVES.slice(0, 1); // Single subtle wave when not playing

  for (const wave of waves) {
    ctx.beginPath();
    ctx.lineWidth = 2.2;
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, 'rgba(79, 124, 255, 0.03)');
    grad.addColorStop(0.5, wave.color);
    grad.addColorStop(1, 'rgba(56, 232, 208, 0.03)');
    ctx.strokeStyle = grad;

    let first = true;
    for (let x = 0; x < w; x += step) {
      const falloff = Math.sin((x / w) * Math.PI);
      const y =
        h / 2 +
        Math.sin(x * wave.frequency + phase * wave.speed) *
          wave.amplitude *
          ampMod *
          falloff;
      if (first) {
        ctx.moveTo(x, y);
        first = false;
      } else {
        ctx.lineTo(x, y);
      }
    }
    // Extend path to right edge at center (matching original behavior)
    const lastY =
      h / 2 +
      Math.sin(w * wave.frequency + phase * wave.speed) *
        wave.amplitude *
        ampMod *
        Math.sin(Math.PI); // Math.sin(Math.PI) = 0 → lastY = h/2
    ctx.lineTo(w, lastY);
    ctx.stroke();
  }

  // 5. Frequency bars (if audio data available)
  if (audioData) {
    const barCount = Math.min(audioData.length, 64);
    const barWidth = w / barCount;

    // Dim the bars slightly when not actively playing
    const barAlpha = isPlaying ? 1.0 : 0.3;

    for (let i = 0; i < barCount; i++) {
      const amplitude = Math.abs(audioData[i] ?? 0);
      const barHeight = amplitude * h * 0.8;
      const x = i * barWidth;
      const y = (h - barHeight) / 2;

      const gradient = ctx.createLinearGradient(0, y, 0, y + barHeight);
      gradient.addColorStop(0, `rgba(147, 51, 234, ${(0.8 * barAlpha).toFixed(3)})`);
      gradient.addColorStop(1, `rgba(59, 130, 246, ${(0.4 * barAlpha).toFixed(3)})`);
      ctx.fillStyle = gradient;
      ctx.fillRect(x + 1, y, Math.max(barWidth - 2, 1), barHeight);
    }
  }

  // 6. Increment phase for next frame
  if (isPlaying) {
    phase += 1;
  }
}
