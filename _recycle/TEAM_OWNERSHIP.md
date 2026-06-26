# TEAM_OWNERSHIP.md — V-Flow AI Code Ownership & Team Division

> **Purpose:** Defines clear code ownership boundaries so every developer knows exactly what they own, what they don't, and who to talk to for cross-cutting changes.
>
> **Last updated:** 2026-06-21

---

## How to Use This File

- **New developer joins?** Assign them an ownership area and point them to this file.
- **PR assignment?** Route to the primary owner's area. If it touches multiple areas, tag all affected owners.
- **Refactoring?** Check if your change crosses ownership boundaries — coordinate with the other owner.
- **Code review?** Primary owner reviews changes in their area. Secondary owner reviews if primary is out.

---

## 👥 Ownership Map

### Legend

| Badge | Meaning |
|-------|---------|
| **P** | Platform / Infra |
| **B** | Backend API |
| **BS** | Backend Services |
| **FS** | Frontend Studio |
| **FP** | Frontend Public |
| **UI** | UI / Design System |
| **QA** | Test / Quality |
| **👑** | Primary Owner |
| **🔧** | Secondary Owner |

---

### 1. 🏗️ Platform & Infrastructure — Owner: Platform Dev

| # | Area | Files | 👑 | 🔧 |
|---|------|-------|----|-----|
| 1.1 | **Build Config** | `vite.config.ts`, `react-router.config.ts`, `postcss.config.cjs` | Platform | Backend |
| 1.2 | **Deployment** | `wrangler.jsonc`, `functions/[[path]].ts`, `functions/_middleware.js` | Platform | Backend |
| 1.3 | **TypeScript Config** | `tsconfig*.json`, `cloudflare-env.d.ts`, `vite-env.d.ts` | Platform | All |
| 1.4 | **CI/CD** | `.github/`, `scripts/deploy*`, `scripts/run-*.mjs` | Platform | QA |
| 1.5 | **Package Management** | `package.json` (root + frontend), `dependencies` | Platform | All |
| 1.6 | **Dev Tooling** | `scripts/dev.mjs`, `scripts/doctor-*.mjs`, `scripts/run-with-flags.mjs` | Platform | Backend |

**Key files:**
- `frontend/vite.config.ts`, `frontend/react-router.config.ts`
- `frontend/wrangler.jsonc`, `frontend/tsconfig*.json`
- `frontend/functions/[[path]].ts`
- `package.json`, `frontend/package.json`

---

### 2. 🔧 Backend API — Owner: Backend Dev

| # | Area | Files | 👑 | 🔧 |
|---|------|-------|----|-----|
| 2.1 | **API Routes** | `app/routes/api.*.ts`, `app/routes/api.webhook.*.ts` | Backend | BS |
| 2.2 | **Database** | `src/shared/db/*`, `drizzle/` (migrations) | Backend | QA |
| 2.3 | **Auth** | `src/server/auth/`, `src/features/auth/` (backend half) | Backend | FP |
| 2.4 | **Validation** | `src/server/validation/`, Zod schemas in routes | Backend | All |
| 2.5 | **Server Middleware** | `src/server/middleware/`, rate limiting, CSP, CORS | Backend | Platform |
| 2.6 | **Server Utilities** | `src/server/utils/`, `src/server/services/` | Backend | BS |

**Key files:**
- `app/routes/api.v2.*.ts`, `app/routes/api.auth.ts`
- `src/shared/db/client.ts`, `src/shared/db/queries.ts`, `src/shared/db/types.ts`
- `src/server/middleware/*`, `src/server/validation/*`

---

### 3. ⚙️ Backend Services — Owner: Services Dev

| # | Area | Files | 👑 | 🔧 |
|---|------|-------|----|-----|
| 3.1 | **TTS Pipeline** | `src/server/tts/*`, `src/features/studio/` (TTS parts) | BS | FS |
| 3.2 | **Vertex AI / ML** | `src/server/vertex/*`, `src/server/vertexTextService.ts` | BS | Backend |
| 3.3 | **Billing** | `src/server/razorpay/*`, billing webhooks, subscription logic | BS | Backend |
| 3.4 | **Queue & Workers** | `src/server/workers/*`, `src/server/jobs/*`, `functions/queue.ts` | BS | Platform |
| 3.5 | **R2 Storage** | `src/shared/r2DataLayer.ts`, `src/shared/r2Keys.ts` | BS | Backend |
| 3.6 | **Email** | `src/server/email/*` | BS | Backend |

**Key files:**
- `src/server/tts/*`, `src/server/vertex/*`
- `src/server/razorpay/*`
- `src/server/workers/tts-consumer.ts`
- `src/shared/r2DataLayer.ts`

---

### 4. 🎨 Frontend Studio — Owner: Studio Dev

| # | Area | Files | 👑 | 🔧 |
|---|------|-------|----|-----|
| 4.1 | **Studio Core** | `src/features/studio/*`, workspace-studio route | FS | BS |
| 4.2 | **Voices** | `src/features/voices/*`, workspace-voices route | FS | Backend |
| 4.3 | **Characters** | `src/features/characters/*` | FS | Backend |
| 4.4 | **Workspace Shell** | `src/features/app-chrome/*`, `src/features/workspace/*` | FS | FP |
| 4.5 | **State Management** | All Zustand stores in `src/features/*/store*` or `src/shared/state/` | FS | All |
| 4.6 | **Audio Player** | `src/components/AudioPlayer.tsx`, `src/components/AudioControls.tsx` | FS | UI |
| 4.7 | **Billing UI** | `src/features/billing/*`, workspace-billing route | FS | BS |
| 4.8 | **Settings** | `src/features/settings/*`, workspace-settings route | FS | Backend |

**Key files:**
- `src/features/studio/*`, `src/features/voices/*`
- `app/routes/workspace-studio.tsx`, `app/routes/workspace-voices.tsx`
- `src/components/AudioPlayer.tsx`

---

### 5. 🌐 Frontend Public — Owner: Public Dev

| # | Area | Files | 👑 | 🔧 |
|---|------|-------|----|-----|
| 5.1 | **Landing Pages** | `src/features/landing/*`, landing route | FP | UI |
| 5.2 | **Auth UI** | `src/features/auth/*` (frontend), login route | FP | Backend |
| 5.3 | **Onboarding** | `src/features/onboarding/*`, onboarding route | FP | FS |
| 5.4 | **Legal & Compliance** | `src/features/legal/*`, legal route, cookie consent | FP | UI |
| 5.5 | **SSR Entry** | `app/entry.server.tsx`, `app/entry.client.tsx`, `app/root.tsx` | FP | Platform |
| 5.6 | **SEO** | `app/routes/sitemap*.ts`, `app/routes/robots*.ts`, meta tags | FP | Platform |
| 5.7 | **Analytics** | `src/shared/analytics.ts`, `src/shared/consent/` | FP | Platform |

**Key files:**
- `app/entry.server.tsx`, `app/entry.client.tsx`, `app/root.tsx`
- `src/features/landing/*`, `src/features/auth/*`
- `app/routes/login.tsx`, `app/routes/landing.tsx`

---

### 6. 🎯 UI / Design System — Owner: UI Dev

| # | Area | Files | 👑 | 🔧 |
|---|------|-------|----|-----|
| 6.1 | **UI Primitives** | `src/ui/*` (Button, Input, Dialog, Select, Tabs, etc.) | UI | All |
| 6.2 | **Global Styles** | `app/globals.css`, `index.css` | UI | FP |
| 6.3 | **Design Tokens** | Colors, spacing, typography, shadows in Tailwind | UI | All |
| 6.4 | **Animations** | `src/shared/ui/motion.ts`, framer-motion patterns | UI | FS |
| 6.5 | **Layout Components** | `src/components/ui/*`, `src/shared/components/*` | UI | FS |

**Key files:**
- `src/ui/index.ts`, `src/ui/Button.tsx`, `src/ui/Dialog.tsx`, etc.
- `app/globals.css`

---

### 7. ✅ Test / Quality — Owner: QA Dev

| # | Area | Files | 👑 | 🔧 |
|---|------|-------|----|-----|
| 7.1 | **Unit Tests** | `frontend/tests/*.test.ts*` (individual area tests) | QA | Per-area |
| 7.2 | **E2E Tests** | `frontend/tests/smoke/*`, `playwright.config.ts` | QA | Platform |
| 7.3 | **Test Config** | `vitest.config.ts`, `vitest.setup.ts` | QA | Platform |
| 7.4 | **A11y Tests** | `frontend/tests/a11y.test.tsx`, `frontend/tests/keyboard-nav.test.tsx` | QA | UI |

**Key files:**
- `frontend/tests/`, `frontend/vitest.config.ts`
- `frontend/playwright.config.ts`

---

## 📋 Cross-Cutting Concerns (Shared Ownership)

| Concern | Lead Coordinator | Affected Areas |
|---------|-----------------|----------------|
| **TypeScript strictness** | Platform Dev | All |
| **API contract changes** | Backend Dev → notify all frontend devs | Backend + FS + FP |
| **Database migrations** | Backend Dev → notify services dev | Backend + BS |
| **New UI component** | UI Dev → publish to `src/ui/` | UI → All |
| **Environment variables** | Platform Dev | All |
| **Package upgrades** | Platform Dev → verify with each area lead | All |
| **Security review** | Backend Dev + Platform Dev | All |
| **Performance budgets** | Platform Dev + QA | All |
| **Accessibility** | UI Dev + QA | All |
| **Build breaks** | Platform Dev (unblocking) → area owner (fixing) | All |

---

## 🔄 Pull Request Routing

| PR changes primarily touch | Assign reviewer(s) |
|---------------------------|-------------------|
| `src/ui/*` or `globals.css` | UI Dev |
| `app/routes/api.*.ts`, `src/server/*`, `src/shared/db/*` | Backend Dev |
| `src/server/tts/*`, `src/server/vertex/*`, `src/server/razorpay/*` | Services Dev |
| `src/features/studio/*`, `src/features/voices/*` | Studio Dev |
| `src/features/landing/*`, `app/entry.*.tsx`, `app/root.tsx` | Public Dev |
| `vite.config.ts`, `wrangler.jsonc`, `tsconfig*.json` | Platform Dev |
| `frontend/tests/*` | QA Dev |
| **Multiple areas** | All affected owners + Platform Dev as tiebreaker |

---

## 🚀 Quick Start for New Developers

> **"I own Area X — what do I need to know?"**

1. Read this file to see your exact file globs
2. Run `npm run dev` to start the dev server
3. Run `npm run typecheck` before committing
4. Run `npm run test:ci` for the affected test files
5. If your change crosses into another area, tag the owner for review
6. Use `npm run with:flags -- <cmd>` if you hit heap OOM

---

## 📝 Maintenance

- Update this file when:
  - A new feature area is created
  - Files are moved/renamed across areas
  - A new developer joins or ownership changes
  - A new cross-cutting concern is identified
- Keep ownership granularity at the directory level — don't list every file
- Review quarterly to ensure accuracy
