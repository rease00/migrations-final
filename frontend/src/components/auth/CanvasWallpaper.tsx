import React, { useEffect, useRef, useCallback } from 'react';
import { useCanvasGating } from '@/shared/hooks/useCanvasGating';

export function CanvasWallpaper() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animIdRef = useRef<number | null>(null);
  const particlesRef = useRef<{ x: number; y: number; vx: number; vy: number; size: number; alpha: number }[]>([]);
  const runningRef = useRef(false);
  const lastFrameTimeRef = useRef(0);

  const startAnim = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || runningRef.current) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    runningRef.current = true;

    const colors = ['#46e7c7', '#4f7cff', '#7c6aff'];

    const draw = (timestamp: number) => {
      if (!runningRef.current) return;
      if (timestamp - lastFrameTimeRef.current < 42) {
        animIdRef.current = requestAnimationFrame(draw);
        return;
      }
      lastFrameTimeRef.current = timestamp;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < particlesRef.current.length; i++) {
        const p = particlesRef.current[i]!;
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0) p.x = canvas.width;
        if (p.x > canvas.width) p.x = 0;
        if (p.y < 0) p.y = canvas.height;
        if (p.y > canvas.height) p.y = 0;

        const hue = colors[i % 3]!;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = `${hue}${Math.round(p.alpha * 200).toString(16).padStart(2, '0')}`;
        ctx.fill();

        for (let j = i + 1; j < particlesRef.current.length; j++) {
          const p2 = particlesRef.current[j]!;
          const dx = p.x - p2.x;
          const dy = p.y - p2.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 120) {
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.strokeStyle = `${colors[(i + j) % 3]!}${Math.round((1 - dist / 120) * 0.12 * 255).toString(16).padStart(2, '0')}`;
            ctx.lineWidth = 0.5;
            ctx.stroke();
          }
        }
      }
      animIdRef.current = requestAnimationFrame(draw);
    };

    draw(performance.now());
  }, []);

  const stopAnim = useCallback(() => {
    runningRef.current = false;
    if (animIdRef.current !== null) {
      cancelAnimationFrame(animIdRef.current);
      animIdRef.current = null;
    }
  }, []);

  useCanvasGating({
    id: 'canvas-wallpaper',
    canvasRef,
    onStart: startAnim,
    onStop: stopAnim,
    maxDpr: 2,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
    };

    const initParticles = () => {
      resize();
      particlesRef.current = [];
      for (let i = 0; i < 60; i++) {
        particlesRef.current.push({
          x: Math.random() * canvas.width,
          y: Math.random() * canvas.height,
          vx: (Math.random() - 0.5) * 0.35,
          vy: (Math.random() - 0.5) * 0.35,
          size: Math.random() * 2 + 1,
          alpha: Math.random() * 0.4 + 0.1,
        });
      }
    };

    initParticles();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  return (
    <div className="vf-live-wallpaper vf-wall" aria-hidden="true">
      <canvas ref={canvasRef} className="vf-live-canvas-wallpaper__canvas vf-wall-canvas" aria-hidden="true" />
      <div className="vf-wall-grain" />
    </div>
  );
}
