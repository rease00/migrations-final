# Auth & Security UX Fix Plan

## Fix 1: Dev auto-provision guard (api.auth.ts)
- Add `ENABLE_DEV_AUTO_PROVISION` env var guard alongside NODE_ENV check

## Fix 2: Login email persistence as opt-in
- RouteLoginScreen.tsx: Add rememberEmail state, conditional localStorage vs sessionStorage
- FuturisticAuthScreen.tsx: Thread rememberEmail props
- AuthPanel.tsx: Add checkbox UI near email input

## Fix 3: Same-origin Bearer token check (tokenPolicy.ts)
- Add requestInfo to AuthHeaderInput
- Only set Bearer header for cross-origin requests
