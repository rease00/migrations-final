/**
 * webGpuUtils.ts — Utilities for WebGPU hardware acceleration detection and configuration.
 */

export interface WebGpuInfo {
  supported: boolean;
  adapterName: string | null;
  architecture: string | null;
  tier: 'high-end' | 'balanced' | 'low-end' | 'unsupported';
}

/**
 * Detects WebGPU support and basic adapter capabilities.
 */
export async function getWebGpuInfo(): Promise<WebGpuInfo> {
  const result: WebGpuInfo = {
    supported: false,
    adapterName: null,
    architecture: null,
    tier: 'unsupported',
  };

  if (typeof navigator === 'undefined' || !('gpu' in navigator)) {
    return result;
  }

  try {
    const adapter = await (navigator as any).gpu.requestAdapter();
    if (!adapter) return result;

    const info = await adapter.requestAdapterInfo();
    result.supported = true;
    result.adapterName = info.device || info.description || 'Generic WebGPU Adapter';
    result.architecture = info.architecture || 'Unknown';

    // Simple tiering based on common hardware patterns
    const name = (result.adapterName || '').toLowerCase();
    if (name.includes('nvidia') || name.includes('rtx') || name.includes('m1') || name.includes('m2') || name.includes('m3')) {
      result.tier = 'high-end';
    } else if (name.includes('amd') || name.includes('radeon')) {
      result.tier = 'balanced';
    } else {
      result.tier = 'low-end';
    }

    return result;
  } catch (e) {
    // kept for prod error visibility
    console.warn("WebGPU detection failed:", e);
    return result;
  }
}

/**
 * Returns a recommended wallpaper mode based on WebGPU capabilities.
 */
export async function getRecommendedWallpaperMode(): Promise<'quality' | 'balanced' | 'saver'> {
  const info = await getWebGpuInfo();
  if (!info.supported) return 'balanced';
  if (info.tier === 'high-end') return 'quality';
  if (info.tier === 'low-end') return 'saver';
  return 'balanced';
}
