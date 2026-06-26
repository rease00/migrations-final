import React, { useRef, useCallback, useEffect } from "react";
import { useUiStore } from "@/features/workspace/stores/useUiStore";
import { useShallow } from "zustand/react/shallow";
import { useCanvasGating } from "@/shared/hooks/useCanvasGating";
import { visualizerService, supportsOffscreenCanvas } from "@/services/visualizerService";

interface VisualizerProps {
  audioElement: HTMLAudioElement | null;
  isPlaying: boolean;
  height: number;
}

export const Visualizer: React.FC<VisualizerProps> = ({
  isPlaying,
  height,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { uiStaticMode } = useUiStore(
    useShallow((s) => ({ uiStaticMode: s.uiStaticMode })),
  );
  const rafIdRef = useRef<number | null>(null);
  const phaseRef = useRef(0);
  const runningRef = useRef(false);

  // OffscreenCanvas worker state
  const hasOffscreenRef = useRef(supportsOffscreenCanvas());
  const workerInitedRef = useRef(false);

  // Refs for latest prop/store values (avoid stale closures in callbacks)
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const heightRef = useRef(height);
  heightRef.current = height;
  const staticRef = useRef(uiStaticMode);
  staticRef.current = uiStaticMode;

  // Stable ref for resize handler — ensures the same function reference
  // is used for both addEventListener and removeEventListener.
  const resizeHandlerRef = useRef<(() => void) | null>(null);

  const allWaves = [
    {
      amplitude: 22,
      frequency: 0.015,
      speed: 0.08,
      color: "rgba(56, 232, 208, 0.45)",
    },
    {
      amplitude: 15,
      frequency: 0.025,
      speed: -0.12,
      color: "rgba(79, 124, 255, 0.35)",
    },
    {
      amplitude: 10,
      frequency: 0.035,
      speed: 0.05,
      color: "rgba(255, 183, 107, 0.25)",
    },
    {
      amplitude: 5,
      frequency: 0.05,
      speed: -0.18,
      color: "rgba(236, 72, 153, 0.2)",
    },
  ];

  // ─── Worker initialization ──────────────────────────────────────
  // Called once when gating first activates. Sets up the worker,
  // transfers OffscreenCanvas, and registers the resize listener.

  const initWorker = useCallback(() => {
    if (!hasOffscreenRef.current) return false;
    if (workerInitedRef.current) return true;

    const canvas = canvasRef.current;
    if (!canvas) return false;

    try {
      visualizerService.init(canvas);
      visualizerService.resize(canvas.offsetWidth || 400, heightRef.current);
      visualizerService.updateConfig(isPlayingRef.current, staticRef.current);
      workerInitedRef.current = true;

      // Forward window resize to worker
      const onResize = () => {
        const c = canvasRef.current;
        if (c) {
          visualizerService.resize(c.offsetWidth || 400, heightRef.current);
        }
      };
      window.addEventListener("resize", onResize, { passive: true });
      resizeHandlerRef.current = onResize;
      return true;
    } catch (err) {
      console.error("[Visualizer] Failed to init OffscreenCanvas worker:", err);
      return false;
    }
  }, []);

  // ─── Main-thread stop ───────────────────────────────────────────

  const stopLoop = useCallback(() => {
    runningRef.current = false;
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  // ─── Start loop (called by useCanvasGating onStart) ─────────────

  const startLoop = useCallback(() => {
    // === OffscreenCanvas worker path ===
    if (hasOffscreenRef.current) {
      const inited = initWorker();
      if (inited) {
        visualizerService.setActive(true);
        visualizerService.updateConfig(isPlayingRef.current, staticRef.current);
      }
      return;
    }

    // === Main-thread canvas fallback ===
    const canvas = canvasRef.current;
    if (!canvas || runningRef.current || !isPlayingRef.current) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = (canvas.width = canvas.offsetWidth || 400);
    let localHeight = (canvas.height = heightRef.current || 112);
    runningRef.current = true;

    const draw = () => {
      if (!runningRef.current) return;
      ctx.clearRect(0, 0, width, localHeight);

      // Grid lines
      ctx.strokeStyle = "rgba(255, 255, 255, 0.025)";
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

      if (staticRef.current) {
        ctx.beginPath();
        ctx.strokeStyle = "rgba(56, 232, 208, 0.3)";
        ctx.lineWidth = 1.5;
        ctx.moveTo(0, localHeight / 2);
        ctx.lineTo(width, localHeight / 2);
        ctx.stroke();
        return;
      }

      // Sine wave layers
      const step = 8;
      const playing = isPlayingRef.current;
      const ampMod = playing ? 1.0 : 0.04;

      allWaves.forEach((wave) => {
        ctx.beginPath();
        ctx.lineWidth = 2.2;
        const grad = ctx.createLinearGradient(0, 0, width, 0);
        grad.addColorStop(0, "rgba(79, 124, 255, 0.03)");
        grad.addColorStop(0.5, wave.color);
        grad.addColorStop(1, "rgba(56, 232, 208, 0.03)");
        ctx.strokeStyle = grad;

        let first = true;
        for (let x = 0; x < width; x += step) {
          const falloff = Math.sin((x / width) * Math.PI);
          const y =
            localHeight / 2 +
            Math.sin(x * wave.frequency + phaseRef.current * wave.speed) *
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
        const lastY =
          localHeight / 2 +
          Math.sin(width * wave.frequency + phaseRef.current * wave.speed) *
            wave.amplitude *
            ampMod *
            Math.sin(Math.PI);
        ctx.lineTo(width, lastY);
        ctx.stroke();
      });

      if (playing) {
        phaseRef.current += 1;
        rafIdRef.current = requestAnimationFrame(draw);
      }
    };

    draw();

    const handleResize = () => {
      width = canvas.width = canvas.offsetWidth || 400;
      localHeight = canvas.height = heightRef.current || 112;
      if (!isPlayingRef.current) draw();
    };
    window.addEventListener("resize", handleResize, { passive: true });
    resizeHandlerRef.current = handleResize;
  }, [initWorker]);

  // ─── Stop handler (called by useCanvasGating onStop) ────────────

  const handleStop = useCallback(() => {
    if (hasOffscreenRef.current) {
      visualizerService.setActive(false);
      return;
    }

    // Main-thread fallback
    stopLoop();
    if (resizeHandlerRef.current) {
      window.removeEventListener("resize", resizeHandlerRef.current);
      resizeHandlerRef.current = null;
    }
  }, [stopLoop]);

  // ─── Canvas gating (visibility / reduced-motion / IO) ─────────

  useCanvasGating({
    id: "visualizer",
    canvasRef,
    onStart: startLoop,
    onStop: handleStop,
    maxDpr: 2,
  });

  // ─── Effects: sync prop changes to worker ──────────────────────

  // Sync isPlaying / uiStaticMode to worker
  useEffect(() => {
    if (hasOffscreenRef.current && workerInitedRef.current) {
      visualizerService.updateConfig(isPlaying, uiStaticMode);
    }
  }, [isPlaying, uiStaticMode]);

  // Sync height changes to worker
  useEffect(() => {
    if (hasOffscreenRef.current && workerInitedRef.current && canvasRef.current) {
      visualizerService.resize(canvasRef.current.offsetWidth || 400, height);
    }
  }, [height]);

  // ─── Cleanup on unmount ────────────────────────────────────────

  useEffect(() => {
    return () => {
      if (hasOffscreenRef.current && workerInitedRef.current) {
        if (resizeHandlerRef.current) {
          window.removeEventListener("resize", resizeHandlerRef.current);
          resizeHandlerRef.current = null;
        }
        visualizerService.destroy();
        workerInitedRef.current = false;
      }
    };
  }, []);

  // ─── Render ─────────────────────────────────────────────────────

  return (
    <div className="flex items-center justify-center w-full h-full relative select-none overflow-hidden rounded-2xl bg-[color:var(--vf-surface-soft)]/45">
      <div
        className="absolute inset-0 transition-all duration-1000 ease-in-out pointer-events-none z-0"
        style={{
          background:
            "radial-gradient(circle at center, var(--vf-brand-accent-primary, #38e8d0) 0%, transparent 65%)",
          opacity: isPlaying ? 0.08 : 0.01,
          transform: isPlaying ? "scale(1.15)" : "scale(0.85)",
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
          background:
            "linear-gradient(to top, var(--vf-surface-soft) 0%, transparent 100%)",
          opacity: 0.85,
        }}
      />
    </div>
  );
};
