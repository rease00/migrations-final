import { useEffect, useRef } from 'react';

const NEBULA_COLORS = [
  [56, 232, 208], [79, 124, 255], [243, 184, 107],
];
const MIN_FRAME_MS = 33;
const rand = (min: number, max: number) => Math.random() * (max - min) + min;

interface Star { x: number; y: number; size: number; phase: number; speed: number; alpha: number; }
interface Nebula { cx: number; cy: number; r: number; phase: number; speed: number; }
interface Dust { x: number; y: number; vx: number; vy: number; size: number; alpha: number; phase: number; }
interface Shoot { x: number; y: number; vx: number; vy: number; life: number; maxLife: number; }

export function CanvasWallpaper() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let running = true;
    let rafId = 0;
    let lastFrame = 0;
    let time = 0;
    let stars: Star[] = [];
    let nebulaList: Nebula[] = [];
    let dust: Dust[] = [];
    let shooting: Shoot[] = [];
    let shootTimer = 0;

    const resize = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.floor(innerWidth * dpr);
      canvas.height = Math.floor(innerHeight * dpr);
      canvas.style.width = `${innerWidth}px`;
      canvas.style.height = `${innerHeight}px`;
    };

    const init = () => {
      resize();
      time = 0;
      shootTimer = 0;
      const w = innerWidth, h = innerHeight, maxDim = Math.max(w, h);

      stars = [];
      for (let i = 0; i < 350; i++) {
        stars.push({ x: rand(0, w), y: rand(0, h), size: rand(0.3, 1.4), phase: rand(0, Math.PI * 2), speed: rand(0.3, 2), alpha: rand(0.1, 0.4) });
      }
      nebulaList = [];
      for (let i = 0; i < 3; i++) {
        nebulaList.push({ cx: rand(w * 0.15, w * 0.85), cy: rand(h * 0.15, h * 0.85), r: maxDim * rand(0.12, 0.18), phase: rand(0, Math.PI * 2), speed: rand(0.12, 0.22) });
      }
      dust = [];
      for (let i = 0; i < 30; i++) {
        dust.push({ x: rand(0, w), y: rand(0, h), vx: rand(-0.1, 0.1), vy: rand(-0.1, 0.03), size: rand(0.8, 2), alpha: rand(0.06, 0.14), phase: rand(0, Math.PI * 2) });
      }
      shooting = [];
    };

    const draw = (now: number) => {
      if (!running) return;
      if (!lastFrame) lastFrame = now;
      const elapsed = now - lastFrame;
      if (elapsed < MIN_FRAME_MS) { rafId = requestAnimationFrame(draw); return; }
      const dt = Math.min(elapsed / 1000, 0.05);
      lastFrame = now;
      time += dt;

      const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Background
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.35, 0, w * 0.5, h * 0.4, Math.max(w, h) * 0.8);
      bg.addColorStop(0, '#0f1a2e');
      bg.addColorStop(0.35, '#0a111e');
      bg.addColorStop(0.7, '#070c16');
      bg.addColorStop(1, '#050912');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Nebula
      ctx.globalCompositeOperation = 'lighter';
      for (const n of nebulaList) {
        const tx = w * (0.15 + 0.7 * (0.5 + 0.5 * Math.sin(time * n.speed * 0.3 + n.phase)));
        const ty = h * (0.15 + 0.7 * (0.5 + 0.5 * Math.cos(time * n.speed * 0.25 + n.phase * 1.3)));
        n.cx += (tx - n.cx) * 0.003;
        n.cy += (ty - n.cy) * 0.003;
        const c = NEBULA_COLORS[nebulaList.indexOf(n) % 3]!;
        const g = ctx.createRadialGradient(n.cx, n.cy, 0, n.cx, n.cy, n.r);
        g.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},0.38)`);
        g.addColorStop(0.25, `rgba(${c[0]},${c[1]},${c[2]},0.11)`);
        g.addColorStop(0.6, `rgba(${c[0]},${c[1]},${c[2]},0.02)`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.globalCompositeOperation = 'source-over';

      // Stars
      for (const star of stars) {
        const a = star.alpha * (0.3 + 0.7 * Math.sin(time * star.speed + star.phase));
        if (a < 0.02) continue;
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(220,230,250,${a.toFixed(3)})`;
        ctx.fill();
      }

      // Dust
      for (const d of dust) {
        d.x += d.vx * dt * 60;
        d.y += d.vy * dt * 60;
        d.alpha = 0.08 + 0.14 * (0.5 + 0.5 * Math.sin(time * 0.5 + d.phase));
        if (d.x < -10) d.x = w + 10;
        if (d.x > w + 10) d.x = -10;
        if (d.y < -10) d.y = h + 10;
        if (d.y > h + 10) d.y = -10;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(200,220,245,${(d.alpha * 0.5).toFixed(3)})`;
        ctx.fill();
      }

      // Shooting stars
      shootTimer += dt * 1000;
      if (shootTimer > 8000 && shooting.length < 2) {
        shootTimer = 0;
        const angle = -Math.PI * (0.1 + Math.random() * 0.2);
        const speed = 4 + Math.random() * 6;
        shooting.push({ x: Math.random() * w * 1.1 - w * 0.05, y: Math.random() * h * 0.2, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 0, maxLife: 25 + Math.random() * 20 });
      }
      for (let i = shooting.length - 1; i >= 0; i--) {
        const sh = shooting[i]!;
        sh.x += sh.vx * dt * 60;
        sh.y += sh.vy * dt * 60;
        sh.life += dt * 60;
        const alpha = Math.max(0, 1 - sh.life / sh.maxLife);
        if (alpha <= 0) { shooting.splice(i, 1); continue; }
        const tail = 60 * alpha;
        ctx.beginPath();
        ctx.moveTo(sh.x, sh.y);
        ctx.lineTo(sh.x - sh.vx * tail / 12, sh.y - sh.vy * tail / 12);
        const g = ctx.createLinearGradient(sh.x, sh.y, sh.x - sh.vx * tail / 12, sh.y - sh.vy * tail / 12);
        g.addColorStop(0, `rgba(255,255,255,${alpha.toFixed(2)})`);
        g.addColorStop(0.5, `rgba(200,220,255,${(alpha * 0.4).toFixed(2)})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 1 + alpha;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      rafId = requestAnimationFrame(draw);
    };

    init();
    rafId = requestAnimationFrame(draw);

    const onResize = () => {
      const d = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.floor(innerWidth * d);
      canvas.height = Math.floor(innerHeight * d);
      canvas.style.width = `${innerWidth}px`;
      canvas.style.height = `${innerHeight}px`;
    };
    addEventListener('resize', onResize, { passive: true });

    return () => {
      running = false;
      cancelAnimationFrame(rafId);
      removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <div className="vf-live-wallpaper vf-wall" aria-hidden="true">
      <canvas ref={canvasRef} className="vf-wall-canvas" aria-hidden="true" />
    </div>
  );
}
