# Phase 0 Emergency Security — CSP + Security Headers Fix Plan

## Overview
Add/tighten security headers across all three response layers: Worker entry, SSR handler, and Pages middleware.

## Changes

### 1. `frontend/app/entry.server.tsx` — Tighten CSP
- Remove `'unsafe-inline'` from `script-src` (nonce + strict-dynamic is sufficient)
- Remove `https:` and `http:` scheme sources from `script-src` (weakens CSP for older browsers)

### 2. `frontend/functions/_middleware.js` — API CSP + universal headers
- Remove `'unsafe-inline'` and `'unsafe-eval'` from fallback HTML CSP
- Add CSP for non-HTML (API) responses: `default-src 'none'; frame-ancestors 'none'`
- Move Permissions-Policy and Referrer-Policy outside the `contentType === "text/html"` guard so they apply to ALL responses
- Only add headers when missing (already done for most)

### 3. `frontend/app/entry.worker.ts` — Add response security wrapper
- Add `addSecurityHeaders()` function that applies headers to all responses
- Apply to main `handleRequest` response
- Apply to rate-limit error responses
- Apply to OPTIONS preflight responses
