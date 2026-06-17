# Contributing to V-Flow AI

> **Last updated:** 2026-06-15

---

## Code Style

- **ESLint**: Run `npm run lint` before committing. The config at `frontend/eslint.config.js` enforces consistent style.
- **Formatter**: We use Prettier (integrated via ESLint). Ensure your editor formats on save.
- **TypeScript**: Strict mode is enabled. Run `npm run typecheck` to verify.

## Import Conventions

| Prefix | Maps to | Example |
|---|---|---|
| `@/` | `src/` | `import { Button } from '@/ui'` |
| `@services/` | `src/services/` or `src/features/*/services/` | `import { ttsService } from '@services/tts'` |

- Use **named exports** for functions/types, **default exports** for route components.
- Barrel files (`index.ts`) are preferred for UI primitives in `src/ui/`.

## Component Patterns

### UI Primitives (`src/ui/`)

All Radix-based UI primitives live in `src/ui/` and are re-exported from `src/ui/index.ts`:

```typescript
// src/ui/index.ts (barrel)
export { Button } from './Button';
export { Dialog } from './Dialog';
// ...
```

Consume via: `import { Button, Dialog } from '@/ui'`.

### Feature Modules (`src/features/`)

Each feature (auth, billing, studio, etc.) has its own directory under `src/features/`:

```
src/features/billing/
├── components/       # Feature-specific components
├── hooks/            # Feature-specific hooks
├── services/         # API calls & data fetching
└── index.ts          # Public API
```

### Server Code (`src/server/`)

Server-only code (DB access, TTS, AI services) lives in `src/server/`. Never import server code from client components.

## State Management

- **Zustand** with per-slice stores (not a monolithic store).
- Stores are colocated with their feature module.
- Use immer middleware for complex nested state.

## Testing

| Tool | Scope | Command |
|---|---|---|
| **Vitest** | Unit tests, component tests | `npm run test:ci` |
| **Playwright** | E2E smoke tests | `npm run e2e:smoke` |
| **Lighthouse** | Performance audits | `npm run perf:lighthouse` |

### Writing Tests

- Place test files next to the module they test: `store.ts` → `store.test.ts`.
- Use `@testing-library/react` for component tests.
- Use `@testing-library/user-event` for simulating user interactions.

## Pull Request Workflow

1. **Branch**: Create a feature branch from `main`.
2. **Develop**: Make changes, keeping commits atomic.
3. **Verify locally**:
   ```bash
   npm run typecheck    # TypeScript strict check
   npm run lint         # ESLint
   npm run test:ci      # Vitest
   npm run build        # Production build
   ```
4. **Open a PR** against `main` with a clear title and description.
5. **CI checks** (defined in CI config) run automatically:
   - Phase 1: Build verification + typecheck + audit
   - Phase 2: + lint + test
   - Phase 3: + e2e smoke + lighthouse perf
6. **Review**: At least one approval required.
7. **Merge**: Squash-merge into `main`.

## Environment Variables

- Copy `frontend/.env.example` to `frontend/.env.local` and fill in values.
- Never commit `.env.local` or any file containing real secrets.
- Use `wrangler secret put <NAME>` for production secrets.

## Need Help?

- Check `AGENTS.md` for agentic coding tool configuration.
- Check `ARCHITECTURE.md` for system design details.
- File an issue for bugs or feature requests.
