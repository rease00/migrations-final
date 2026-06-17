/**
 * ComputeProvider.tsx — React context provider for client-side compute capabilities.
 *
 * Wraps children and exposes compute capabilities (WebGPU, WebAudio, Web Workers, etc.)
 * so descendant components can make informed decisions about offloading work to the client.
 */

import React, { createContext, useContext, useEffect, useState } from 'react';
import type { ComputeCapabilities } from '@/shared/runtime/computeCapabilities';
import { detectCapabilities, getComputeCapabilities } from '@/shared/runtime/computeCapabilities';

export interface ComputeContextValue {
  /** Synchronously-detected capabilities (available immediately). */
  caps: ComputeCapabilities;
  /** True if WebAudio + Web Worker are both available (safe to offload). */
  canOffload: boolean;
  /** Preferred mixing mode given client capabilities. */
  preferredMixingMode: 'client' | 'server';
  /** Preferred client-side cache location. */
  preferredCacheLocation: 'indexeddb' | 'memory' | 'none';
  /** True once the async WebGPU refinement has resolved. */
  refined: boolean;
}

const ComputeContext = createContext<ComputeContextValue | null>(null);

export function useCompute(): ComputeContextValue {
  const ctx = useContext(ComputeContext);
  if (!ctx) {
    throw new Error('useCompute must be used within a <ComputeProvider>');
  }
  return ctx;
}

export const ComputeProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [value, setValue] = useState<ComputeContextValue>(() => {
    const caps = detectCapabilities();
    return {
      caps,
      canOffload: caps.hasWebWorker && (caps.hasAudioContext || caps.hasOfflineAudioContext),
      preferredMixingMode: caps.hasOfflineAudioContext && caps.hasWebAudio ? 'client' : 'server',
      preferredCacheLocation: caps.hasIndexedDB ? 'indexeddb' : caps.hasCacheAPI ? 'memory' : 'none',
      refined: false,
    };
  });

  useEffect(() => {
    // Refine with async WebGPU adapter info once after mount
    let cancelled = false;
    getComputeCapabilities().then((caps) => {
      if (cancelled) return;
      setValue({
        caps,
        canOffload: caps.hasWebWorker && (caps.hasAudioContext || caps.hasOfflineAudioContext),
        preferredMixingMode: caps.hasOfflineAudioContext && caps.hasWebAudio ? 'client' : 'server',
        preferredCacheLocation: caps.hasIndexedDB ? 'indexeddb' : caps.hasCacheAPI ? 'memory' : 'none',
        refined: true,
      });
    });
    return () => { cancelled = true; };
  }, []);

  return (
    <ComputeContext.Provider value={value}>
      {children}
    </ComputeContext.Provider>
  );
};
