# Monorepo Restructure Plan

## Current State
- `frontend/` — Mixed landing (SSR) + studio (SPA), one big app
- `shared/` — Schema, types, plans

## Target
- `apps/landing/` — SSR, SEO-optimized (/, /landing, /legal, /billing, /app/login)
- `apps/studio/` — SPA, static (app/* routes)
- `packages/shared/` — Shared types, schema, configs

## Route Separation
### Landing routes
- `/`, `/landing`, `/landing/:tab` — landing page
- `/billing` — billing page
- `/legal`, `/legal/:slug` — legal pages
- `/offline` — offline page
- `/app/login` — login page
- `/robots.txt`, `/sitemap.xml` — static assets
- `/api/auth/*` — auth API
- `/api/v2/billing/*` — billing API
- Wildcard redirect

### Studio routes
- `/app/*` — all app-shell layout + auth-guard routes:
  - onboarding, user-id-setup, profile, account
  - workspace-studio, workspace-billing, workspace-voices
  - workspace-admin, workspace-settings, workspace-runs
  - workspace-reader, workspace-reader-v2, workspace-catchall
- `/api/v2/tts/*`, `/api/v2/publishing/*`, `/api/v2/ai/*`
- `/api/v2/ops/*`, `/api/v2/admin/*`, `/api/v2/voice-clone/*`

## Shared Code
- `packages/shared/` — schema.ts, types.ts, plans.ts (moved from shared/)
- `src/ui/` — shared UI components
- `src/lib/` — shared utilities
