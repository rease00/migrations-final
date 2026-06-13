# Phase 3 — Turnstile Bot Protection Implementation Plan

## Files to modify:

1. **`frontend/app/entry.server.tsx`** — Update CSP: add explicit `https://challenges.cloudflare.com` allowlisting for `frame-src`, `connect-src`, `img-src`

2. **`frontend/app/root.tsx`** — Add nonce to loader data, include Turnstile `<script>` tag with nonce in `<head>`

3. **`frontend/app/entry.worker.ts`** — Update fallback CSP with Turnstile allowlists

4. **`frontend/src/components/auth/AuthPanel.tsx`** — Add Turnstile widget div after password field, before submit button

5. **`frontend/src/app/routes/RouteLoginScreen.tsx`** — Add `turnstileToken` state, pass to auth store

6. **`frontend/src/features/auth/stores/useAuthStore.ts`** — Accept `turnstileToken` in signIn/signUp methods, pass in body

7. **`frontend/app/routes/api.auth.ts`** — Server-side Turnstile verification in `action` handler

8. **`frontend/wrangler.jsonc`** — Add `TURNSTILE_SITE_KEY` to vars
