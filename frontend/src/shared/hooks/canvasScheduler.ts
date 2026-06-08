/**
 * canvasScheduler.ts — Ensures at most 1 canvas RAF loop runs at a time.
 * Each canvas registers with an ID; when a new canvas starts, the previous one is paused.
 */

let activeId: string | null = null;
let pauseCallback: (() => void) | null = null;

export function registerCanvas(id: string, onPause: () => void): { acquired: boolean } {
  if (activeId && activeId !== id && pauseCallback) {
    pauseCallback();
  }
  activeId = id;
  pauseCallback = onPause;
  return { acquired: true };
}

export function releaseCanvas(id: string): void {
  if (activeId === id) {
    activeId = null;
    pauseCallback = null;
  }
}

export function getActiveCanvas(): string | null {
  return activeId;
}
