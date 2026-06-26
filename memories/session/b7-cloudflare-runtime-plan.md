# B7 Cloudflare Runtime Audit & Fix — Execution Plan

## Issues Found

### Issue 1: KV preview_id placeholder
`wrangler.jsonc` line 90: `"preview_id": "preview-kv" /* TODO: replace ... */`
**Fix**: Replace with clear instruction string + update comment.

### Issue 2: D1 database ID missing entirely
`wrangler.jsonc` has no `d1_databases` section, but code (`d1Cache.ts`) references D1_DB.
**Fix**: Add commented-out D1 binding section with setup instructions.

### Issue 3: entry.worker.ts / [[path]].ts ~200 lines duplicated
Routing constants, `isSpaRoute()`, `validateSpaRoute()`, `addSecurityHeaders()`, `initEnv()`, `Env` interface — identical across both files.
**Fix**: Extract to `src/server/cf-runtime-shared.ts`, import in both.

### Issue 4: __vfRuntimeBindings is type-unsafe `Record<string, unknown>`
Every consumer casts via `(globalThis as Record<string, unknown>).__vfRuntimeBindings`.
**Fix**: Create `src/types/vf-runtime-bindings.d.ts` with proper `declare global`.

### Issue 5: In-memory rate limiter per-isolate
Already has KV-backed auth rate limiter in `_middleware.js`. Document KV upgrade path in comment.
**Fix**: Update comment to document how to extend KV to all endpoints.

## Fix Steps

1. **Create type declaration** → `src/types/vf-runtime-bindings.d.ts`
2. **Create shared module** → `src/server/cf-runtime-shared.ts`
3. **Update wrangler.jsonc** → KV preview + D1 docs
4. **Update [[path]].ts** → use shared imports
5. **Update entry.worker.ts** → use shared imports, add queue handler import for [[path]].ts
6. **Type check + build verification**
