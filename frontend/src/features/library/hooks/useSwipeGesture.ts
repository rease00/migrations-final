import { useRef, useCallback, type TouchEvent } from "react";

interface SwipeHandlers {
  onTouchStart: (e: TouchEvent) => void;
  onTouchMove: (e: TouchEvent) => void;
  onTouchEnd: (e: TouchEvent) => void;
}

interface UseSwipeGestureOptions {
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  onSwipeUp?: () => void;
  onSwipeDown?: () => void;
  threshold?: number;
  disabled?: boolean;
}

export function useSwipeGesture({
  onSwipeLeft,
  onSwipeRight,
  onSwipeUp,
  onSwipeDown,
  threshold = 50,
  disabled = false,
}: UseSwipeGestureOptions): SwipeHandlers {
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const onTouchStart = useCallback(
    (e: TouchEvent) => {
      if (disabled) return;
      const touch = e.touches[0];
      if (!touch) return;
      touchStart.current = { x: touch.clientX, y: touch.clientY };
    },
    [disabled],
  );

  const onTouchMove = useCallback((_e: TouchEvent) => {
    // Intentionally empty — we only need start and end positions
  }, []);

  const onTouchEnd = useCallback(
    (e: TouchEvent) => {
      if (disabled || !touchStart.current) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - touchStart.current.x;
      const dy = touch.clientY - touchStart.current.y;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      touchStart.current = null;

      // Only trigger if horizontal or vertical movement exceeds threshold
      if (absDx < threshold && absDy < threshold) return;

      // Determine dominant direction
      if (absDx > absDy) {
        if (dx < -threshold) onSwipeLeft?.();
        else if (dx > threshold) onSwipeRight?.();
      } else {
        if (dy < -threshold) onSwipeUp?.();
        else if (dy > threshold) onSwipeDown?.();
      }
    },
    [disabled, threshold, onSwipeLeft, onSwipeRight, onSwipeUp, onSwipeDown],
  );

  return { onTouchStart, onTouchMove, onTouchEnd };
}
