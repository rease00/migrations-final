// CF Workers–compatible Cloudflare context accessor.
//
// Background
// ──────────
// The legacy OpenNext/Next.js shim for accessing the per-request CF bindings
// (`env.DB`, `env.R2`, etc.) is not part of the React Router v7 + Cloudflare
// Workers stack, and the shim package is being removed from package.json
// (see Phase 2 subagent 6).
//
// This module provides the same `getCloudflareContext({ async: true })`
// shape that the rest of the server code already uses, but routes the lookup
// through globals that the worker entry can populate directly:
//
//   • `globalThis.__cfEnv`           — preferred (set by functions/[[path]].ts)
//   • `globalThis.__vfRuntimeBindings.cloudflare.env` — existing r2.ts pattern
//   • `(env as { ... })`             — fallback to process.env-sourced values
//
// If no runtime bindings are available (e.g. unit tests, dev without a CF
// emulator), the helper returns an empty env and the caller falls back to
// its non-CF persistence path (Firestore / Drizzle / in-memory map).

type RuntimeBindings = {
  cloudflare?: {
    env?: Record<string, unknown> | null;
    ctx?: { waitUntil?: (promise: Promise<unknown>) => void } | null;
    cf?: Record<string, unknown> | null;
  };
  env?: Record<string, unknown> | null;
};

type CloudflareEnvContext = {
  env: Record<string, unknown>;
  ctx?: { waitUntil?: (promise: Promise<unknown>) => void } | null;
  cf?: Record<string, unknown> | null;
};

const getGlobalRuntimeBindings = (): RuntimeBindings | null => {
  const bindings = (globalThis as Record<string, unknown>).__vfRuntimeBindings;
  if (!bindings || typeof bindings !== 'object') return null;
  return bindings as RuntimeBindings;
};

const getGlobalCfEnv = (): Record<string, unknown> | null => {
  const explicit = (globalThis as Record<string, unknown>).__cfEnv;
  if (explicit && typeof explicit === 'object') {
    return explicit as Record<string, unknown>;
  }
  return getGlobalRuntimeBindings()?.cloudflare?.env ?? null;
};

const readProcessEnvFallback = (): Record<string, unknown> => {
  // Cloudflare Workers with `nodejs_compat` populate `process.env` with
  // string-serialised bindings via `functions/[[path]].ts#initEnv`. We do not
  // expose binding objects (D1, R2, KV) through process.env — those are
  // only reachable via `globalThis.__cfEnv` or the load context.
  if (typeof process === 'undefined' || !process.env) return {};
  return process.env as unknown as Record<string, unknown>;
};

export const getCloudflareContext = async (
  _options?: { async?: boolean },
): Promise<CloudflareEnvContext> => {
  // 1. Prefer the explicit global the worker entry sets.
  const explicit = getGlobalCfEnv();
  if (explicit) {
    const runtime = getGlobalRuntimeBindings();
    return {
      env: explicit,
      ctx: runtime?.cloudflare?.ctx ?? null,
      cf: runtime?.cloudflare?.cf ?? null,
    };
  }

  // 2. Fall back to process.env when only string bindings are available.
  //    This still works for the non-binding env vars (NODE_ENV, secrets,
  //    feature flags), but `env.DB` will be undefined.
  const fallback = readProcessEnvFallback();
  return { env: fallback };
};

export const getCloudflareEnv = async (): Promise<Record<string, unknown> | null> => {
  const { env } = await getCloudflareContext({ async: true });
  return env && typeof env === 'object' ? (env as Record<string, unknown>) : null;
};
