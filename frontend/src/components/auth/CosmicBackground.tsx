'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { motion, useMotionValue, useSpring } from 'framer-motion';

interface Particle {
  id: number;
  size: number;
  x: number;
  y: number;
  duration: number;
  delay: number;
  opacity: number;
  depth: 'far' | 'mid' | 'near';
}

export function CosmicBackground() {
  const [mounted, setMounted] = useState(false);
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const springX = useSpring(mouseX, { stiffness: 20, damping: 50 });
  const springY = useSpring(mouseY, { stiffness: 20, damping: 50 });

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    if (!mounted) return;
    const handleMouse = (e: MouseEvent) => {
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight / 2;
      mouseX.set((e.clientX - cx) / cx);
      mouseY.set((e.clientY - cy) / cy);
    };
    window.addEventListener('mousemove', handleMouse);
    return () => window.removeEventListener('mousemove', handleMouse);
  }, [mounted, mouseX, mouseY]);

  const particles = useMemo(() => {
    const p: Particle[] = [];
    const depths: Particle['depth'][] = ['far', 'mid', 'near'];
    for (let i = 0; i < 55; i++) {
      const depth = depths[i % 3]!;
      const sizeScale = depth === 'far' ? 0.8 : depth === 'mid' ? 1.5 : 2.5;
      const opacityScale = depth === 'far' ? 0.15 : depth === 'mid' ? 0.3 : 0.5;
      p.push({
        id: i,
        size: (Math.random() * 2 + 1) * sizeScale,
        x: Math.random() * 100,
        y: Math.random() * 100,
        duration: depth === 'far' ? 30 + Math.random() * 20 : depth === 'mid' ? 20 + Math.random() * 15 : 12 + Math.random() * 10,
        delay: Math.random() * 8,
        opacity: Math.random() * opacityScale + 0.05,
        depth,
      });
    }
    return p;
  }, []);

  return (
    <div className="fixed inset-0 -z-10 overflow-hidden" style={{ backgroundColor: '#0f151d' }}>
      <motion.div
        className="absolute inset-0"
        style={{ x: springX, y: springY }}
      >
        <div
          className="absolute inset-0 opacity-80"
          style={{
            background: `
              radial-gradient(ellipse 60% 50% at 15% 20%, rgba(80, 199, 226, 0.15) 0%, transparent 60%),
              radial-gradient(ellipse 50% 45% at 85% 15%, rgba(102, 98, 197, 0.18) 0%, transparent 55%),
              radial-gradient(ellipse 40% 35% at 50% 85%, rgba(199, 135, 55, 0.08) 0%, transparent 50%),
              radial-gradient(ellipse 35% 30% at 30% 60%, rgba(191, 136, 91, 0.06) 0%, transparent 45%)
            `,
          }}
        />

        <div
          className="absolute rounded-full pointer-events-none"
          style={{
            width: '40rem', height: '40rem',
            left: '-12rem', top: 0,
            background: 'radial-gradient(circle, rgba(80, 199, 226, 0.18) 0%, rgba(80, 199, 226, 0.06) 40%, transparent 68%)',
            animation: 'ap-aurora-drift-a 22s ease-in-out infinite',
          }}
        />
        <div
          className="absolute rounded-full pointer-events-none"
          style={{
            width: '46rem', height: '46rem',
            right: '-14rem', top: '4rem',
            background: 'radial-gradient(circle, rgba(102, 98, 197, 0.16) 0%, rgba(102, 98, 197, 0.05) 42%, transparent 68%)',
            animation: 'ap-aurora-drift-b 28s ease-in-out infinite',
          }}
        />
        <div
          className="absolute rounded-full pointer-events-none"
          style={{
            width: '34rem', height: '34rem',
            bottom: '4rem', left: '20%',
            background: 'radial-gradient(circle, rgba(255, 75, 108, 0.12) 0%, rgba(255, 75, 108, 0.03) 42%, transparent 68%)',
            animation: 'ap-aurora-drift-c 18s ease-in-out infinite',
          }}
        />
        <div
          className="absolute rounded-full pointer-events-none"
          style={{
            width: '28rem', height: '28rem',
            top: '40%', right: '10%',
            background: 'radial-gradient(circle, rgba(199, 135, 55, 0.08) 0%, rgba(199, 135, 55, 0.03) 40%, transparent 65%)',
            animation: 'ap-aurora-drift-d 26s ease-in-out infinite',
          }}
        />

        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage: `
              linear-gradient(rgba(148, 163, 184, 0.04) 1px, transparent 1px),
              linear-gradient(90deg, rgba(148, 163, 184, 0.04) 1px, transparent 1px)
            `,
            backgroundSize: '80px 80px',
            WebkitMaskImage: 'radial-gradient(ellipse 80% 60% at 50% 40%, rgba(0,0,0,0.5), transparent 85%)',
            maskImage: 'radial-gradient(ellipse 80% 60% at 50% 40%, rgba(0,0,0,0.5), transparent 85%)',
          }}
        />
      </motion.div>

      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {mounted && particles.map((p) => (
          <div
            key={p.id}
            className="absolute rounded-full"
            style={{
              width: p.size,
              height: p.size,
              left: `${p.x}%`,
              top: `${p.y}%`,
              opacity: p.opacity,
              background: p.depth === 'far'
                ? 'radial-gradient(circle, rgba(148,163,184,0.4), transparent)'
                : p.depth === 'mid'
                  ? 'radial-gradient(circle, rgba(80,199,226,0.5), transparent)'
                  : 'radial-gradient(circle, rgba(255,255,255,0.6), transparent)',
              boxShadow: p.depth === 'near' ? '0 0 6px rgba(80,199,226,0.3)' : 'none',
              animation: `particle-drift-${p.depth} ${p.duration}s ease-in-out ${p.delay}s infinite`,
            }}
          />
        ))}
      </div>

      <style>{`
        @keyframes particle-drift-far {
          0%, 100% { transform: translateY(0) translateX(0); }
          33% { transform: translateY(-12px) translateX(6px); }
          66% { transform: translateY(6px) translateX(-8px); }
        }
        @keyframes particle-drift-mid {
          0%, 100% { transform: translateY(0) translateX(0); }
          40% { transform: translateY(-18px) translateX(10px); }
          75% { transform: translateY(8px) translateX(-12px); }
        }
        @keyframes particle-drift-near {
          0%, 100% { transform: translateY(0) translateX(0) scale(1); }
          50% { transform: translateY(-24px) translateX(14px) scale(1.15); }
        }
      `}</style>

      <div
        className="absolute inset-0 opacity-[0.015] pointer-events-none"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.75' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
          backgroundSize: '180px 180px',
        }}
      />
    </div>
  );
}
