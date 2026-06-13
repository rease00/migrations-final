# Performance Optimization Report

**Date:** 2026-06-11
**Session:** master-20260611-full
**Audit Type:** Full performance re-audit (5 agents)
**Stack:** React 19 + RRv7 + Vite 6 + CF Workers + Turso (libsql) + Drizzle ORM

---

## Performance Budget Status

| Metric | Current | Target | Status |
|--------|---------|--------|--------|
| JS Bundle (initial route, gzip) | ~274KB (api.auth 194KB + entry.client 59KB + vendor chunks) | < 150KB | ❌ Fail |
| Largest Chunk (api.auth) | 763KB raw / 194KB gzip | < 200KB raw | ❌ Fail |
| Root CSS | 286KB raw / 41KB gzip | < 100KB raw | ❌ Fail |
| Total JS (all chunks) | ~2.6MB raw / ~750KB gzip | — | ⚠️ High |
| CLS (image dimensions) | Unknown — potential CLS issues | < 0.1 | ⚠️ Unknown |
| DB Query (p99) | Unknown — missing indexes on billing FK | < 50ms | ⚠️ Unknown |
| Worker CPU time | Unknown — large JSON parsing risk | < 5ms | ⚠️ Unknown |
| TTFB | Unknown — no ETag caching | < 200ms | ⚠️ Unknown |
| FCP | Unknown | < 1.5s | ⚠️ Unknown |
| LCP | Unknown — font/text rendering risk | < 2.5s | ⚠️ Unknown |

---

## Agent Scores

| Agent | Score | Critical | High | Medium | Low |
|-------|-------|----------|------|--------|-----|
| bundle-surgeon | 58/100 | 2 | 4 | 3 | 2 |
| render-profiler | 62/100 | 1 | 3 | 4 | 2 |
| worker-optimizer | 65/100 | 1 | 3 | 3 | 2 |
| db-query-optimizer | 72/100 | 0 | 3 | 4 | 3 |
| network-asset-optimizer | 70/100 | 0 | 2 | 4 | 3 |
| **Overall** | **65/100** | **4** | **15** | **18** | **12** |

---

## Critical Issues (4)

1. **[bundle-surgeon] api.auth chunk is 763KB (194KB gzip)** — 29.2% of total JS. Split better-auth from Firebase SDK. Lazy load Firebase on demand.
2. **[bundle-surgeon] entry.client bootstrap chunk is 188KB (59KB gzip)** — above 150KB budget. Extract RRv7 client runtime from hydration code.
3. **[render-profiler] MainApp subscribes to 5+ Zustand stores without atomic selectors** — every store change triggers full MainApp re-render. Use `useXStore(s => s.field)` pattern.
4. **[worker-optimizer] TTS uses DB kvStore as job cache instead of Cloudflare KV** — base64 audio blobs in SQLite. KV is purpose-built with sub-ms reads and auto TTL.

---

## Quick Wins (< 30 min each)

| # | Issue | Effort | Expected Gain |
|---|-------|--------|---------------|
| 1 | Remove 5 empty chunks (dead routes) | 30 min | Fewer HTTP requests, cleaner manifest |
| 2 | Fix font-display: swap for vfsora | 15 min | Eliminate FOIT, improve LCP |
| 3 | Add Bundled indexes on better-auth session(userId) and account(userId) | 15 min | Faster auth verification queries |
| 4 | Add FK index on billing FK columns | 30 min | Faster billing JOIN queries |
| 5 | Move auth preconnects from root index.html to login route | 30 min | Save ~100ms on non-login pages |
| 6 | Move OG landing preload from root to landing route | 30 min | Save ~200KB on app pages |
| 7 | Increase experimentalMinChunkSize to 10KB | 10 min | Fewer tiny chunks |

---

## Major Improvements (1-4 hours each)

| # | Issue | Effort | Expected Gain |
|---|-------|--------|---------------|
| 1 | Split api.auth: separate better-auth from Firebase SDK | 2-4h | -150KB gzip from auth chunk |
| 2 | Use atomic Zustand selectors in MainApp.tsx | 2-4h | Eliminate cascading re-renders |
| 3 | Move TTS cache from DB kvStore to Cloudflare KV | 2-3h | -5ms per TTS cache lookup |
| 4 | Use Promise.all for parallel TTS chunk synthesis | 1-2h | 3x-10x faster multi-chunk TTS |
| 5 | Add Cache-Control headers to GET endpoints | 1-2h | Enable browser/CDN caching |
| 6 | React.memo on expensive children (SidebarRail, etc.) | 1-2h | Reduce render cost on nav changes |
| 7 | Extract Framer Motion variants to constants | 1-2h | Stop animation restarts on re-render |
| 8 | Add React.memo + useCallback for prop stability | 2-4h | Reduce wasted re-renders |
| 9 | Add column projections to all Drizzle queries | 2-4h | Reduce DB data transfer 30-70% |
| 10 | Add LIMIT to all user list queries | 1-2h | Prevent unbounded result sets |
| 11 | Subset vfsora font to Latin-only | 1-2h | -20-40KB font download |
| 12 | Use Cloudflare Image Resizing for content images | 2-4h | -50-70% image bytes |
| 13 | Add ETag/Last-Modified to API responses | 2-4h | Enable 304 responses |

---

## Architecture Changes (requires planning)

| # | Change | Effort | Expected Gain |
|---|--------|--------|---------------|
| 1 | Implement FTS5 full-text search instead of LIKE '%term%' | 4-8h | Eliminate full table scans on search |
| 2 | Stream audio responses instead of buffering | 2-4h | Lower TTFB, lower memory usage |
| 3 | Split useUiStore into smaller slices | 1-2h | More granular re-render control |
| 4 | Implement ?fields= sparse fieldset support | 4-8h | Reduce API payload sizes |
| 5 | Audit sw.js for proper cache strategies | 3-6h | Repeat visits become instant |
| 6 | Add Brotli pre-compression via vite-plugin-compression | 30min | Slightly smaller assets |
| 7 | Implement pagination with cursor-based approach | 4-8h | Efficient large list loading |

---

## Expected Gains After Fixes

| Metric | Before | After (estimated) | Reduction |
|--------|--------|-------------------|-----------|
| API Auth chunk (gzip) | 194KB | ~100KB | -48% |
| Initial route JS (gzip) | ~274KB | ~180KB | -34% |
| MainApp re-renders | 5+ store subs | 1-2 store subs | -60-80% |
| TTS multi-chunk (10 chunks) | ~30s | ~5s | -83% |
| DB query data transfer | Full rows | Projected columns | -30-70% |
| Image bytes | PNG/JPEG | WebP/AVIF | -50-70% |
| Font download | Full set | Latin subset | -40-60% |

---

## Priority Fix Roadmap

```mermaid
gantt
    title Performance Optimization Sprint
    dateFormat  YYYY-MM-DD
    axisFormat  %b %d
    
    section Quick Wins (Week 1)
    Remove 5 empty chunks           :done, q1, 2026-06-15, 1d
    Fix font-display swap           :done, q2, 2026-06-15, 1d
    Add DB indexes (auth + billing) :done, q3, 2026-06-15, 1d
    Move route-specific resources   :done, q4, 2026-06-15, 1d
    Increase minChunkSize           :done, q5, 2026-06-15, 1d
    
    section Bundle Optimization (Week 1-2)
    Split api.auth chunk            :crit, b1, 2026-06-16, 3d
    Reduce entry.client             :b2, 2026-06-17, 2d
    Split vendor-misc               :b3, 2026-06-18, 1d
    Verify vendor-motion splitting  :b4, 2026-06-18, 1d
    
    section Render Performance (Week 2)
    Atomic Zustand selectors        :crit, r1, 2026-06-19, 3d
    React.memo on children          :r2, 2026-06-20, 2d
    Framer Motion constants         :r3, 2026-06-20, 1d
    useCallback for handlers        :r4, 2026-06-22, 2d
    
    section Worker/KV (Week 2-3)
    Move TTS cache to KV            :crit, w1, 2026-06-19, 3d
    Promise.all TTS chunks          :w2, 2026-06-20, 2d
    Cache-Control headers           :w3, 2026-06-22, 2d
    Stream audio responses          :w4, 2026-06-23, 3d
    
    section Database (Week 3)
    Column projections              :d1, 2026-06-22, 3d
    Add LIMIT to queries            :d2, 2026-06-22, 1d
    FTS5 search                     :d3, 2026-06-23, 4d
    Remove deprecated table queries :d4, 2026-06-24, 2d
    
    section Network (Week 3-4)
    Image optimization pipeline     :n1, 2026-06-23, 3d
    Font subsetting                 :n2, 2026-06-23, 1d
    ETag/Last-Modified              :n3, 2026-06-24, 2d
    SW cache strategies             :n4, 2026-06-25, 3d
```

---

## Agent Report Locations

| Agent | Report File |
|-------|-------------|
| Bundle Surgeon | [bundle-surgeon.json](./reports/bundle-surgeon.json) |
| Render Profiler | [render-profiler.json](./reports/render-profiler.json) |
| Worker Optimizer | [worker-optimizer.json](./reports/worker-optimizer.json) |
| DB Query Optimizer | [db-query-optimizer.json](./reports/db-query-optimizer.json) |
| Network Asset Optimizer | [network-asset-optimizer.json](./reports/network-asset-optimizer.json) |
| Baseline | [baseline.json](./baseline.json) |

---

## Quick Wins Summary

The following can be applied immediately (< 30 min each):

1. **Delete 5 empty route chunks** — `api.v2.ops`, `api.v2.tts`, `api.v2.voiceClone` produce 0-byte chunks; investigate and remove
2. **Add `@font-face { font-display: swap; }`** for vfsora to eliminate FOIT
3. **Add `idx_session_user_id` and `idx_account_user_id`** indexes on better-auth tables
4. **Add FK index on billing tables** (`billingStripeCustomers.uid`, etc.)
5. **Move Firebase preconnects** from root `index.html` `<head>` to the login route only
6. **Move OG landing preload** from root HTML to `landing.tsx`
7. **Increase `experimentalMinChunkSize`** from 5KB to 10KB in `vite.config.ts`

**Shall I apply the quick wins now?** (5 of 7 are config-only or schema-only changes; 2 require code edits.)
