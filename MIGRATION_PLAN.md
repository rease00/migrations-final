# V-Flow AI — Full Migration Plan

## Target Architecture
- **Frontend**: Remix (React-Router v7) on Cloudflare Workers with SSR + full SEO
- **Backend**: Hono.js on Cloudflare Workers
- **Database**: Turso (libsql) — edge-distributed SQLite with auto-scale replicas
- **Auth**: Firebase Auth (frontend + backend JWT verification)
- **Cache**: Turso `kv_store` table (replaces CF KV)
- **Rate Limiting**: Turso `rate_counters` table atomic UPSERTs (replaces CF Rate Limit bindings)
- **Storage**: Cloudflare R2 (audio files — stays)
- **Queues**: Cloudflare Queues (push delivery — stays; state in Turso `domain_jobs`)

## Cost at 10M Users
| Service | Cost/mo | Auto-scale |
|---------|:-------:|:----------:|
| Workers Paid | ~$92-151 | ✅ Workers Isolates |
| Turso (DB + replicas) | ~$5-10 | ✅ Edge replicas |
| R2 (50GB audio) | ~$20 | ✅ Infinite |
| Queues | Included | ✅ Native |
| Firebase Auth | $0 | ✅ Native |
| **Total** | **~$117-181** | ✅ All layers |

## 8 Execution Groups

### Group A — Foundation Cleanup
**Files:**
- `frontend/middleware.ts` — DELETE (Next.js middleware)
- `frontend/app/layout.tsx` — DELETE (Next.js layout, root.tsx handles this)
- `frontend/firebase.json` — DELETE (Firebase hosting config not needed)
- `frontend/src/shims/next-dynamic.ts` — DELETE
- `frontend/src/shims/next-headers.ts` — DELETE
- `frontend/src/shims/next-image.tsx` — DELETE
- `frontend/src/shims/next-link.tsx` — DELETE
- `frontend/src/shims/next-navigation.ts` — DELETE
- `frontend/src/shims/next-script.tsx` — DELETE
- `frontend/src/shims/next-server.ts` — DELETE
- `frontend/package.json` — Remove `"next": "15.5.18"` from dependencies
- `frontend/vite.config.ts` — Remove shims alias, clean define block

### Group B — Turso Schema Migration
**Files:**
- `shared/schema.ts` — Add `kv_store` table, add `rate_counters` indexes
- `backend/app/db/schema.ts` — Mirror/re-export kv_store
- `backend/drizzle.config.ts` — Verify Turso config
- Run `drizzle-kit generate` + `drizzle-kit push`

### Group C — Backend Auth/Cache to Turso kv_store
**Files:**
- `backend/src/auth.ts` — Replace KV get/put with Turso kv_store select/upsert
- `backend/src/middleware/auth.ts` — Remove KV dependency
- `backend/src/middleware/entitlements.ts` — Verify in-memory cache

### Group D — Rate Limiting to Turso rate_counters
**Files:**
- `backend/src/middleware/rateLimit.ts` — Rewrite to Turso atomic UPSERT
- `backend/src/index.ts` — Remove CF RL binding imports
- `backend/src/types.ts` — Remove TTS_LIMITER, VOICE_CLONE_LIMITER, API_LIMITER types

### Group E — Queue State to Turso domain_jobs
**Files:**
- `backend/src/workers/tts-consumer.ts` — Track job state in Turso domain_jobs
- `backend/src/workers/studio-cleanup.ts` — Verify no KV dependency

### Group F — Frontend Full Remix Routing
**Files:**
- `frontend/app/routes.ts` — Complete route tree with app/*, reader/*, api/*, sitemap, robots
- `frontend/app/routes/app.tsx` — NEW: Authenticated SPA catchall
- `frontend/app/routes/api.tsx` — NEW: API proxy to backend
- `frontend/app/routes/reader.tsx` — NEW: Reader route
- `frontend/app/routes/robots[.]txt.ts` — NEW: robots.txt
- `frontend/app/routes/sitemap[.]xml.ts` — NEW: sitemap.xml
- `frontend/src/App.tsx` — Clean up (remove outer Routes)
- `frontend/app/routes/catchall.tsx` — Update 404 handling

### Group G — Landing SEO Migration
**Files:**
- `frontend/app/routes/landing.tsx` — Full SEO meta per tab variant
- `frontend/app/routes/legal.tsx` — Full SEO meta per slug
- `frontend/app/routes/billing.tsx` — Add meta
- `landing/` — DELETE entire directory after porting

### Group H — Infrastructure Cleanup
**Files:**
- `frontend/wrangler.jsonc` — Remove kv_namespaces, ratelimits, d1_databases
- `backend/wrangler.jsonc` — Remove kv_namespaces, ratelimits, d1_databases
- `backend/src/types.ts` — Remove CACHE, rate limiter types, D1 type
- `backend/src/env.d.ts` — Clean up type references
- Update deploy scripts

## Execution Order

```
Phase 1 (Parallel):
  ├── Group A: Foundation Cleanup
  ├── Group B: Turso Schema
  └── Save Plan

Phase 2 (Parallel, after B completes):
  ├── Group C: Auth/Cache → Turso
  ├── Group D: Rate Limit → Turso
  ├── Group E: Queue State → Turso
  ├── Group F: Remix Routing
  └── Group G: Landing/SEO

Phase 3 (Last):
  └── Group H: Infra Cleanup

Phase 4:
  └── Verification (full feature test)
```
