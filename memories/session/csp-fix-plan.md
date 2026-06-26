# CSP Fragmentation Fix Plan

## Changes Needed

### File 1: `frontend/public/_headers`
- Add `'strict-dynamic'` to script-src
- Update connect-src: replace turso.io/cloudflare.com/v-flow-ai.com with `wss: https://challenges.cloudflare.com https://*.googleapis.com https://*.stripe.com`
- Add `https://*.stripe.com` to frame-src
- Update Permissions-Policy to match other files

### File 2: `frontend/functions/_middleware.js`
- Already has `'strict-dynamic'` ✓
- Update connect-src: replace `https://*.cloudflare.com` with explicit `https://challenges.cloudflare.com`
- Add `https://challenges.cloudflare.com` to frame-src

### File 3: `frontend/functions/[[path]].ts`
- Add `https://*.googleapis.com https://*.stripe.com` to connect-src
- Add `https://*.stripe.com` to frame-src

### File 4: `frontend/app/entry.server.tsx`
- Replace broad `https:` in connect-src with `https://challenges.cloudflare.com https://*.googleapis.com https://*.stripe.com`
- Add `https://*.stripe.com` to frame-src

## Verification
1. Type check
2. Lint
3. Build
