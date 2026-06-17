/**
 * computeCapabilities.ts — Client-side compute capability detection and feature gating.
 *
 * Detects what the user's browser/device can do and assigns a compute grade.
 * All sync checks run once, cached globally. WebGPU detection is async.
 */

export interface ComputeCapabilities {
  // Audio processing
  hasAudioContext: boolean;
  hasOfflineAudioContext: boolean;
  hasAudioWorklet: boolean;
  hasWebAudio: boolean;

  // Workers
  hasWebWorker: boolean;
  hasSharedWorker: boolean;
  hasServiceWorker: boolean;

  // Graphics/GPU
  hasWebGL: boolean;
  hasWebGL2: boolean;
  hasWebGPU: boolean;
  hasOffscreenCanvas: boolean;
  hasCanvas2D: boolean;

  // Storage
  hasIndexedDB: boolean;
  hasCacheAPI: boolean;

  // Performance tier
  gpuTier: 'high-end' | 'balanced' | 'low-end' | 'unsupported';
  memoryTier: 'high' | 'medium' | 'low' | 'unknown';
  cpuCores: number;

  // Overall compute grade
  computeGrade: 'excellent' | 'good' | 'limited' | 'minimal';
}

// ── Cached result ──────────────────────────────────────────────────────────

let cachedSync: ComputeCapabilities | null = null;
let cachedAsync: Promise<ComputeCapabilities> | null = null;

// ── Helpers ─────────────────────────────────────────────────────────────────

function inWindow(): boolean {
  return typeof window !== 'undefined' && typeof navigator !== 'undefined';
}

function hasConstructor(name: string): boolean {
  return typeof (window as any)[name] === 'function';
}

// ── Sync detection (runs once, caches result) ───────────────────────────────

export function detectCapabilities(): ComputeCapabilities {
  if (cachedSync) return cachedSync;

  const hasWindow = inWindow();
  const nav = hasWindow ? navigator : null;

  // Audio
  const hasAudioContext = hasWindow && hasConstructor('AudioContext');
  const hasOfflineAudioContext = hasWindow && hasConstructor('OfflineAudioContext');
  const hasAudioWorklet = hasWindow && typeof (window as any).AudioWorklet !== 'undefined';

  // Workers
  const hasWebWorker = hasWindow && typeof Worker !== 'undefined';
  const hasSharedWorker = hasWindow && typeof SharedWorker !== 'undefined';
  const hasServiceWorker = hasWindow && 'serviceWorker' in (nav ?? {});

  // Graphics / GPU
  const hasWebGL = (() => {
    if (!hasWindow) return false;
    try {
      const c = document.createElement('canvas');
      return !!(c.getContext('webgl') || c.getContext('experimental-webgl'));
    } catch { return false; }
  })();
  const hasWebGL2 = (() => {
    if (!hasWindow) return false;
    try {
      const c = document.createElement('canvas');
      return !!c.getContext('webgl2');
    } catch { return false; }
  })();
  const hasWebGPU = hasWindow && 'gpu' in (nav ?? {});
  const hasOffscreenCanvas = hasWindow && typeof OffscreenCanvas !== 'undefined';
  const hasCanvas2D = hasWindow && hasConstructor('CanvasRenderingContext2D');

  // Storage
  const hasIndexedDB = hasWindow && typeof indexedDB !== 'undefined';
  const hasCacheAPI = hasWindow && typeof caches !== 'undefined';

  // ── GPU tier ──────────────────────────────────────────────────────────
  // Start with unsupported; will be overridden if WebGPU or WebGL2 detect.
  let gpuTier: ComputeCapabilities['gpuTier'] = 'unsupported';
  if (hasWebGPU) gpuTier = 'balanced'; // upgraded to high-end/balanced after async check
  else if (hasWebGL2) gpuTier = 'balanced';
  else if (hasWebGL) gpuTier = 'low-end';

  // ── Memory tier ───────────────────────────────────────────────────────
  let memoryTier: ComputeCapabilities['memoryTier'] = 'unknown';
  if (hasWindow && (nav as any).deviceMemory) {
    const mem = (nav as any).deviceMemory as number;
    if (mem >= 8) memoryTier = 'high';
    else if (mem >= 4) memoryTier = 'medium';
    else memoryTier = 'low';
  }

  // ── CPU cores ─────────────────────────────────────────────────────────
  let cpuCores = 0;
  if (nav?.hardwareConcurrency) {
    cpuCores = nav.hardwareConcurrency;
  }

  // ── Compute grade ─────────────────────────────────────────────────────
  let computeGrade: ComputeCapabilities['computeGrade'] = 'minimal';
  if (hasWindow) {
    const score =
      (hasWebGPU ? 40 : hasWebGL2 ? 20 : hasWebGL ? 5 : 0) +
      (hasAudioWorklet ? 15 : hasAudioContext ? 10 : 0) +
      (hasWebWorker ? 10 : 0) +
      Math.min(cpuCores * 3, 15) +
      (memoryTier === 'high' ? 20 : memoryTier === 'medium' ? 10 : 0);

    if (score >= 70) computeGrade = 'excellent';
    else if (score >= 40) computeGrade = 'good';
    else if (score >= 15) computeGrade = 'limited';
    else computeGrade = 'minimal';
  }

  const caps: ComputeCapabilities = {
    hasAudioContext,
    hasOfflineAudioContext,
    hasAudioWorklet,
    hasWebAudio: hasAudioContext || hasOfflineAudioContext,
    hasWebWorker,
    hasSharedWorker,
    hasServiceWorker,
    hasWebGL,
    hasWebGL2,
    hasWebGPU,
    hasOffscreenCanvas,
    hasCanvas2D,
    hasIndexedDB,
    hasCacheAPI,
    gpuTier,
    memoryTier,
    cpuCores,
    computeGrade,
  };

  cachedSync = caps;
  return caps;
}

// ── Async detection (refines GPU tier from WebGPU adapter info) ─────────────

export async function getComputeCapabilities(): Promise<ComputeCapabilities> {
  if (cachedAsync) return cachedAsync;

  cachedAsync = (async () => {
    const caps = detectCapabilities();

    // Refine GPU tier via WebGPU adapter info if available
    if (caps.hasWebGPU && typeof navigator !== 'undefined' && 'gpu' in navigator) {
      try {
        const adapter = await (navigator as any).gpu.requestAdapter();
        if (adapter) {
          const info = await adapter.requestAdapterInfo();
          const name = (info.device || info.description || '').toLowerCase();

          if (
            name.includes('nvidia') ||
            name.includes('rtx') ||
            name.includes('quadro') ||
            name.includes('m1') ||
            name.includes('m2') ||
            name.includes('m3') ||
            name.includes('m4') ||
            name.includes('apple gpu')
          ) {
            caps.gpuTier = 'high-end';
          } else if (
            name.includes('amd') ||
            name.includes('radeon') ||
            name.includes('intel')
          ) {
            caps.gpuTier = 'balanced';
          }

          // Recompute grade with refined GPU tier
          const score =
            (caps.gpuTier === 'high-end' ? 40 : caps.gpuTier === 'balanced' ? 20 : 5) +
            (caps.hasAudioWorklet ? 15 : caps.hasAudioContext ? 10 : 0) +
            (caps.hasWebWorker ? 10 : 0) +
            Math.min(caps.cpuCores * 3, 15) +
            (caps.memoryTier === 'high' ? 20 : caps.memoryTier === 'medium' ? 10 : 0);

          if (score >= 70) caps.computeGrade = 'excellent';
          else if (score >= 40) caps.computeGrade = 'good';
          else if (score >= 15) caps.computeGrade = 'limited';
          else caps.computeGrade = 'minimal';
        }
      } catch {
        // keep the sync-detected tier; WebGPU detection is best-effort
      }
    }

    return caps;
  })();

  return cachedAsync;
}

// ── Convenience helpers ─────────────────────────────────────────────────────

/** True if the client can offload audio processing to a Web Worker. */
export function canOffloadAudio(): boolean {
  const c = detectCapabilities();
  return c.hasWebWorker && (c.hasAudioContext || c.hasOfflineAudioContext);
}

/** Preferred mixing mode based on client capabilities. */
export function preferredMixingMode(): 'client' | 'server' {
  const c = detectCapabilities();
  if (c.hasOfflineAudioContext && c.hasWebAudio) return 'client';
  return 'server';
}

/** Preferred client-side cache location. */
export function preferredCacheLocation(): 'indexeddb' | 'memory' | 'none' {
  const c = detectCapabilities();
  if (c.hasIndexedDB) return 'indexeddb';
  if (c.hasCacheAPI) return 'memory';
  return 'none';
}
