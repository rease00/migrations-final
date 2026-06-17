/**
 * KV Accessor — Global CACHE Binding
 *
 * Provides access to the Cloudflare KV CACHE namespace from anywhere in
 * the application, even when `env` isn't passed through the call chain.
 *
 * Reads from `globalThis.__vfRuntimeBindings.CACHE`, which is populated
 * by `initEnv()` in `entry.worker.ts` during cold start.
 *
 * If KV isn't available (e.g. test runner, dev without binding), returns
 * `undefined` — callers MUST handle this gracefully (fall through to DB).
 */

import type { KVBinder } from './cacheService';

/** Access CACHE binding from global runtime bindings (when env isn't passed). */
export function getKv(): KVBinder | undefined {
  const g = globalThis as unknown as {
    __vfRuntimeBindings?: Record<string, unknown>;
  };
  return g.__vfRuntimeBindings?.CACHE as KVBinder | undefined;
}
