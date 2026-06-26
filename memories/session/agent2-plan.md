# Agent 2: Queue Auth & CSP Cleanup — Plan

## Files to modify:
1. `frontend/functions/queue.ts` — Update auth pattern to match requested implementation
2. `frontend/app/entry.server.tsx` — Remove `*.stripe.com` from CSP (actual stripe.com CSP source)
3. `frontend/public/_headers` — Remove `*.stripe.com` from CSP (build-time header injection)

## Files checked (no change needed):
- `frontend/functions/[[path]].ts` — No stripe.com / no http: in CSP
- `frontend/functions/_middleware.js` — No stripe.com / no http: in CSP
- `frontend/app/entry.worker.ts` — No stripe.com / no http: in CSP

## Verification:
- `npx tsc --noEmit --project tsconfig.vite.json` from frontend/
