/**
 * visualizerService.ts — Singleton service for the OffscreenCanvas Visualizer Worker.
 *
 * Manages worker lifecycle, canvas transfer, and message passing so the
 * Visualizer component can offload rendering to a Web Worker.
 *
 * Usage:
 *   import { visualizerService, supportsOffscreenCanvas } from '@/services/visualizerService';
 *
 *   // On mount
 *   if (supportsOffscreenCanvas()) {
 *     visualizerService.init(canvasRef.current);
 *     visualizerService.resize(canvas.offsetWidth, height);
 *     visualizerService.updateConfig(isPlaying, uiStaticMode);
 *   }
 *
 *   // On audio data
 *   visualizerService.sendAudioFrame(freqData);
 *
 *   // On unmount
 *   visualizerService.destroy();
 */

// ─── OffscreenCanvas Support Check ────────────────────────────────────

/**
 * Returns true if the browser supports OffscreenCanvas (and thus the worker
 * path can be used). Falls back to main-thread canvas rendering otherwise.
 */
export function supportsOffscreenCanvas(): boolean {
  return (
    typeof OffscreenCanvas !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.transferControlToOffscreen === 'function'
  );
}

// ─── Service ──────────────────────────────────────────────────────────

class VisualizerService {
  private worker: Worker | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private initialized = false;
  /** Guards against re-transferring a canvas that has already been transferred. */
  private canvasTransferred = false;

  /**
   * Initialize the worker and transfer canvas control to OffscreenCanvas.
   * Must be called once on mount (or re-init after destroy).
   */
  init(canvas: HTMLCanvasElement): void {
    // Destroy any existing worker/canvas state before re-initializing.
    // This ensures that on React component unmount/remount, a fresh
    // OffscreenCanvas is created for the new <canvas> element rather than
    // re-using a stale reference that would throw on transferControlToOffscreen().
    this.destroy();

    try {
      this.worker = new Worker(
        new URL('@/shared/workers/visualizerWorker.ts', import.meta.url),
        { type: 'module' },
      );
      this.canvas = canvas;

      const offscreen = canvas.transferControlToOffscreen();
      this.worker.postMessage({ type: 'init', canvas: offscreen }, [offscreen]);
      this.initialized = true;
      this.canvasTransferred = true;
    } catch (err) {
      console.error('[VisualizerService] Failed to init OffscreenCanvas worker:', err);
      // Mark as initialized but with no worker — component will detect and fall back
      this.initialized = false;
    }
  }

  /**
   * Update playback and UI config. Called when isPlaying or uiStaticMode changes.
   */
  updateConfig(isPlaying: boolean, uiStaticMode: boolean): void {
    if (!this.worker || !this.initialized) return;
    this.worker.postMessage({
      type: 'config',
      isPlaying,
      uiStaticMode,
    });
  }

  /**
   * Send frequency/amplitude data for bar visualization.
   * Uses Transferable to avoid copying the buffer.
   */
  sendAudioFrame(data: Float32Array): void {
    if (!this.worker || !this.initialized) return;
    this.worker.postMessage(
      { type: 'audioFrame', data },
      [data.buffer],
    );
  }

  /**
   * Set the active state (controlled by canvas gating — visibility).
   * When false, the worker pauses its RAF loop but retains all state.
   * When true, the worker resumes animating if isPlaying is also true.
   */
  setActive(active: boolean): void {
    if (!this.worker || !this.initialized) return;
    this.worker.postMessage({ type: 'setActive', active });
  }

  /**
   * Resize the canvas. Called on window resize or height prop change.
   */
  resize(width: number, height: number): void {
    if (!this.worker || !this.initialized) return;
    this.worker.postMessage({ type: 'resize', width, height });
  }

  /**
   * Stop the animation loop and terminate the worker.
   * Safe to call multiple times.
   */
  destroy(): void {
    if (this.worker) {
      this.worker.postMessage({ type: 'stop' });
      this.worker.terminate();
    }
    this.worker = null;
    this.canvas = null;
    this.initialized = false;
    this.canvasTransferred = false;
  }
}

/** Singleton instance — import this, do not instantiate VisualizerService directly. */
export const visualizerService = new VisualizerService();
