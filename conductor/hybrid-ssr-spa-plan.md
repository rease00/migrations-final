# Hybrid SSR/SPA Architecture & Audit Remediation Plan

## Objective
To implement a hybrid rendering strategy that leverages Server-Side Rendering (SSR) for public/entry pages (Landing, Login, Library Home) to maximize SEO and minimize First Contentful Paint, while retaining a Single Page Application (SPA) architecture for complex, stateful workspace routes. Additionally, this plan will address the remaining high and medium severity findings from the recent Full-Stack Deep Audit.

## Scope & Impact
*   **Performance & SEO**: Landing, Login, and Library Home pages will serve pre-rendered HTML.
*   **State Retention**: Workspace routes (Studio, Admin, Account) will be explicitly excluded from SSR, preserving client-side state and minimizing server load.
*   **Security & Compliance**: Implementing a "fail-closed" rate limiter, enforcing strict Role-Based Access Control (RBAC), and fixing WCAG contrast violations.
*   **Codebase Health**: Resolving duplicate component directories and fixing out-of-sync plan limits.

## Implementation Steps

### Phase 1: Hybrid SSR/SPA Routing Configuration
React Router v7 defaults to SSR when `ssr: true` is configured. We will opt-out specific routes to make them SPA-only.
1.  **Configure SPA Exclusions**: Update the following route files to include a `clientLoader` and `HydrateFallback`:
    *   `frontend/app/routes/workspace-catchall.tsx` (Studio, Voices, etc.)
    *   `frontend/app/routes/account.tsx`
    *   `frontend/app/routes/profile.tsx`
    *   `frontend/app/routes/novel-writing.tsx`
    *   *Implementation Details*:
        ```typescript
        export async function clientLoader() { return null; }
        export function HydrateFallback() { return <div className="vf-app-loader">Loading workspace...</div>; }
        ```
2.  **Verify SSR Inclusions**: Ensure `routes/landing.tsx`, `routes/login.tsx`, and `routes/library.tsx` do *not* have a `HydrateFallback` preventing server rendering.

### Phase 2: Audit Remediation - Security & Truth
1.  **Fail-Closed Rate Limiter**: 
    *   Modify `frontend/src/server/middleware/apiWrapper.ts`.
    *   Change the `catch (err)` block in `checkRateLimit` to return `{ success: false, retryAfter: 60 }` instead of allowing the request to proceed.
2.  **Strict RBAC Enforcement**:
    *   Update `frontend/app/routes/api.v2.admin.ts`.
    *   Instead of simply checking `isAdminUser(db, user.uid)`, verify that the `actor.permissions` array contains the specific permission required for the requested action (e.g., `users.read` for GET `/users`).
3.  **Plan Limit Synchronization**:
    *   Update `PLAN_META` in `frontend/src/server/admin/service.ts` to ensure the `Scale` plan limit is pulled dynamically from `SUBSCRIPTION_PLANS.scale.monthlyVfLimit` (850,000) instead of being hardcoded to 2,000,000.

### Phase 3: Audit Remediation - Architecture & Design
1.  **Component Directory Consolidation**:
    *   Identify any files in `frontend/components/` (if it exists) and move them to `frontend/src/components/`.
    *   Update any broken import aliases.
2.  **WCAG Contrast Fix**:
    *   Update the `cyan` variant in `frontend/src/components/ui/button.tsx` to use dark text (`text-cyan-950` or `text-black`) to ensure AA compliance against the bright cyan background.

## Verification & Testing
1.  **Rendering Verification**: Disable JavaScript in the browser and load the Landing and Library routes; verify content is visible. Load the Studio route and verify only the loading fallback is present.
2.  **Security Verification**: Force a database connection error and verify that API requests to rate-limited endpoints return `429 Too Many Requests`.
3.  **Permissions Verification**: Attempt to access an admin endpoint with a user who has `isAdmin: true` but lacks the specific permission string; verify it returns `403 Forbidden`.
4.  **Automated Tests**: Run the full CI test suite (`npm run test:ci`) to ensure no regressions were introduced.

## Alternatives Considered
*   **Full SPA**: Abandoning SSR completely. Rejected due to poor SEO for the landing and library pages, and slower perceived load times for initial visitors.
*   **Full SSR**: Server-rendering every route. Rejected because the Studio and Workspace routes rely heavily on Web APIs (AudioContext, Canvas for live wallpapers) and complex local state, which makes hydration complex and error-prone.