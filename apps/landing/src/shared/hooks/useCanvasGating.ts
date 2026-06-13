import { useEffect, useRef, useCallback } from 'react';
import { registerCanvas, releaseCanvas } from './canvasScheduler';

interface UseCanvasGatingOptions {
  /** Unique ID for this canvas instance (used by scheduler) */
  id: string;
  /** Canvas element ref */
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  /** Called when the canvas should start animating */
  onStart: () => void;
  /** Called when the canvas should stop animating */
  onStop: () => void;
  /** Maximum device pixel ratio cap (default: 2) */
  maxDpr?: number;
  /** IO threshold (default: 0) */
  threshold?: number;
}

/**
 * Hooks up IntersectionObserver + visibilitychange + prefers-reduced-motion + DPR cap
 * + mutual exclusion scheduler so at most 1 canvas RAF loop runs at a time.
 */
export function useCanvasGating({
  id,
  canvasRef,
  onStart,
  onStop,
  maxDpr = 2,
  threshold = 0,
}: UseCanvasGatingOptions) {
  const runningRef = useRef(false);
  const prefersReducedRef = useRef(false);
  const isVisibleRef = useRef(false);
  const isHiddenRef = useRef(typeof document !== 'undefined' ? document.hidden : true);
  const acquiredRef = useRef(false);

  const canAnimate = useCallback(() => {
    return !prefersReducedRef.current && !isHiddenRef.current && isVisibleRef.current;
  }, []);

  const tryStart = useCallback(() => {
    if (runningRef.current || !canAnimate()) return;
    const result = registerCanvas(id, () => {
      runningRef.current = false;
      onStop();
    });
    if (result.acquired) {
      acquiredRef.current = true;
      runningRef.current = true;
      onStart();
    }
  }, [id, onStart, onStop, canAnimate]);

  const tryStop = useCallback(() => {
    if (!runningRef.current) return;
    runningRef.current = false;
    releaseCanvas(id);
    acquiredRef.current = false;
    onStop();
  }, [id, onStop]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // prefers-reduced-motion
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    prefersReducedRef.current = mq.matches;

    const handleReducedMotion = (e: MediaQueryListEvent) => {
      prefersReducedRef.current = e.matches;
      if (e.matches) tryStop();
      else tryStart();
    };
    mq.addEventListener('change', handleReducedMotion);

    // visibilitychange
    const handleVisibility = () => {
      isHiddenRef.current = document.hidden;
      if (document.hidden) tryStop();
      else tryStart();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    // IntersectionObserver
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        isVisibleRef.current = entry.isIntersecting;
        if (entry.isIntersecting) tryStart();
        else tryStop();
      },
      { threshold }
    );
    observer.observe(canvas);

    // Initial state
    isVisibleRef.current = true;

    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
      mq.removeEventListener('change', handleReducedMotion);
      tryStop();
    };
  }, [id, canvasRef, maxDpr, threshold, tryStart, tryStop]);

  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, maxDpr) : 1;
  return { cappedDpr: dpr };
}
