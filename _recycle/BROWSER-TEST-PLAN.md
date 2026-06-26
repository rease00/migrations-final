# V-Flow AI — Full Browser & Backend Test Plan
## 5 Parallel Sub-Agent Comprehensive Audit

---

## Objective
Systematically test every interactive element in the V-Flow AI frontend, verify each one hits the correct backend endpoint, and report bugs, wrong behavior, performance issues, and improvement suggestions.

## Test Infrastructure
| Setting | Value |
|---------|-------|
| Dev server URL | `http://127.0.0.1:3101` |
| Auth credentials | `admin1@vflowai.com` / `rease1999` |
| Viewports | Mobile 375×812, Tablet 768×1024, Desktop 1280×800 |
| Backend | Cloudflare Pages Functions (Pages project) |
| Database | Turso/libsql (shared DB) |
| Auth | better-auth with libsql adapter |
| Storage | 4 R2 buckets, KV namespace, Queue |

## All Routes (Pages + API)

### Frontend Routes
| Route | Page | Auth Required |
|-------|------|--------------|
| `/` | Landing page (SSR) | No |
| `/app/login` | Login | No |
| `/app/signup` | Signup | No |
| `/app/reset-password` | Password Reset | No |
| `/app/onboarding` | Onboarding wizard | Yes (first login) |
| `/app/dashboard` | Workspace dashboard | Yes |
| `/app/workspace/studio` | TTS Studio | Yes |
| `/app/workspace/voices` | Voice Library | Yes |
| `/app/workspace/runs` | Generation History | Yes |
| `/app/workspace/characters` | Character Management | Yes |
| `/app/workspace/billing` | Billing/Plans | Yes |
| `/app/workspace/settings` | Workspace Settings | Yes |
| `/app/workspace/admin` | Admin Console | Yes (admin role) |
| `/app/account` | Account Profile | Yes |
| `/app/profile` | User Profile | Yes |
| `/app/billing` | Billing | Yes |
| `/legal` | Legal docs | No |
| `/offline` | Offline page | No |

### API Routes (Backend Endpoints)
| Route | Method | Purpose |
|-------|--------|---------|
| `/api/auth/*` | All | Auth endpoints (better-auth) |
| `/api/v2/bootstrap` | GET | App initialization data |
| `/api/v2/account` | GET/PUT | Account management |
| `/api/v2/characters` | GET/POST/PUT/DELETE | Character CRUD |
| `/api/v2/tts` | POST | Text-to-speech generation |
| `/api/v2/voice-clone` | POST | Voice cloning |
| `/api/v2/billing` | GET/POST | Billing operations |
| `/api/v2/ai` | POST | AI tools (assistant, translation) |
| `/api/v2/analytics` | GET | Usage analytics |
| `/api/v2/ops` | GET/POST | Operations |
| `/api/v2/ops/frontend-errors` | POST | Error reporting |
| `/api/webhook/stripe` | POST | Stripe webhook |

---

## Sub-Agent Allocation

### Sub-Agent 1: Landing & Unauthenticated Surface
**Focus:** Public pages, auth flow, demo widget, legal pages

**Test scenarios:**
1. Landing page `/` — hero CTA buttons, scroll behavior, responsive layout
2. TTS Demo Widget — text input, voice/language selectors, generate/stop buttons, character counter, audio playback controls
3. Pricing Comparison section — plan cards, feature comparisons, "Get Started" CTAs
4. Login `/app/login` — email/password form, Google OAuth button, reset password link, form validation errors, loading states, disabled states
5. Signup `/app/signup` — registration form, password strength indicator, terms acceptance
6. Password reset `/app/reset-password` — email input, submit button, success/error states
7. Legal `/legal` — content rendering, navigation
8. Offline `/offline` — displays correctly when offline
9. 404 handling — navigating to non-existent route
10. Auth redirect — visiting protected route while unauthenticated redirects to login
11. Robots.txt, Sitemap.xml — served correctly

**Backend verification:**
- Auth endpoints (`/api/auth/*`) — login, signup, reset, session validation
- Sitemap/robots generation — returns valid XML

**Bug types to find:**
- Form validation gaps (missing required field checks, type mismatches)
- OAuth error handling (popup blocked, OAuth failure → no error shown)
- Double-submit on auth forms (click register twice → two API calls)
- Demo widget: audio resource leaks, paste event not sanitized, character count cap missing
- Pricing: broken plan links, mismatched pricing data
- Layout breakage at all 3 viewports

---

### Sub-Agent 2: Studio Workspace — TTS Generation
**Focus:** Primary workspace feature — text-to-speech engine

**Test scenarios:**
1. Studio `/app/workspace/studio` — full workspace layout renders
2. Text input area — character count, multiline paste, keyboard shortcuts, 8000-char hard cap
3. Voice selector — voice list population, preview play/stop, search/filter, locked voice icons
4. Engine selector — switch between engines during/idle, engine-specific settings shown/hidden
5. Generate button — loading spinner, disabled during generation, re-enable after completion/error
6. Audio playback — play/pause/stop, progress bar, volume slider, speed control
7. Generation history — list of past generations, replay audio, delete entries, pagination
8. Settings panel — slider controls with localStorage persistence, reset to defaults
9. Character assignment — speaker map, character selection per voice
10. AI Assistant — AI text generation, insertion into input area, translation tool
11. Right/V2 panel — additional settings, model configuration

**Backend verification:**
- `/api/v2/tts` POST — request/response shape, streaming audio, error responses
- `/api/v2/characters` — character list loaded on workspace mount
- `/api/v2/ai` POST — AI assistant and translation endpoints
- `/api/v2/account` — user preferences saved/loaded
- `/api/v2/bootstrap` — initial data load

**Bug types to find:**
- Race condition: switch engine WHILE generation is running
- Stale queue entries: generation completes after navigating away → still updates store
- Slider not persisting across page refresh
- Audio object URL memory leak (URL.createObjectURL never revoked)
- IndexedDB cache unbounded growth (no eviction)
- Play/pause state desync between UI and actual `<audio>` element
- Volume not remembered on next visit
- Generate button re-enables on API error (stuck spinner)
- 8000-char cap not enforced or no visual feedback
- Voice preview keeps playing after navigating away
- Character draft lost on page navigation

---

### Sub-Agent 3: Voices, Characters, Account & Settings
**Focus:** Voice library, character management, user profile/account, workspace settings

**Test scenarios:**
1. Voice Library `/app/workspace/voices` — grid/list toggle, voice cards, filter by language/accent/gender, search
2. Voice preview — click play icon, hear sample, pause, navigate away (does it stop?)
3. Voice details modal — metadata display, tags, demo audio
4. Characters `/app/workspace/characters` — CRUD operations
   - Create: name, voice assignment, description, avatar upload
   - Edit: update fields, change voice
   - Delete: confirmation dialog, cancel deletion
   - List: pagination, search, sort
5. Account `/app/account` — profile display, avatar change, display name edit
6. Profile `/app/profile` — user info, credits display, plan tier
7. Workspace Settings `/app/workspace/settings` — theme toggle (dark/light), font scale slider, motion level (off/reduced/default), static mode toggle
8. Account deletion flow — confirmation, data removal
9. Session management — active sessions list, revoke session

**Backend verification:**
- `/api/v2/characters` GET/POST/PUT/DELETE — full CRUD
- `/api/v2/account` GET/PUT — account data read/update
- `/api/v2/bootstrap` — voice list loaded
- Voice clone endpoint `/api/v2/voice-clone` — if accessible

**Bug types to find:**
- XSS in user-supplied values (display name, character name, description)
- Delete confirmation missing (one-click delete)
- Voice preview keeps playing when navigating away
- Theme not persisting on page load (flash of wrong theme)
- Font scale causes layout overflow at higher values
- Motion level not enforced (animations still play when set to "off")
- Static mode CSS not fully applied
- Character creation fails silently (no error toast)
- Avatar upload: no file type validation, no size limit
- Settings not saved before navigating away

---

### Sub-Agent 4: Billing, Admin Console & Runs History
**Focus:** Payment flows, admin panel, generation history/list

**Test scenarios:**
1. Billing `/app/workspace/billing` — plan cards, current plan display, feature comparison
2. Buy/subscribe button — click on different plans, loading state, success/error/failure
3. Coupon/refund code input — valid code applies discount, invalid code shows error, loading state during validation
4. Razorpay checkout — SDK loads, payment completes, payment fails, payment modal closed prematurely
5. Invoice/receipt viewing — past invoices list, download/PDF generation
6. Plan upgrade/downgrade — switching between tiers
7. Generation History `/app/workspace/runs` — list of past TTS generations, replay audio, delete
8. Admin Console `/app/workspace/admin` — user management (list/search users, ban/unban, reset password, adjust credits)
9. Route guard — non-admin user navigating to `/app/workspace/admin` redirects with toast
10. Admin: search debounce, results update correctly

**Backend verification:**
- `/api/v2/billing` GET/POST — plan data, subscribe, coupon validation
- `/api/webhook/stripe` — webhook handling (simulate events)
- `/api/v2/ops` — admin operations
- `/api/v2/tts` — generation history retrieval
- `/api/v2/account` — billing state

**Bug types to find:**
- Double-click on Buy button → multiple checkout intents (double charge risk)
- Coupon code loading state not shown (no spinner)
- Razorpay SDK fails to load → no fallback UI
- Checkout lock (`consumeBillingCheckoutIntent`) not called on payment failure → user stuck
- Admin route guard bypass (direct URL navigation bypasses role check)
- Admin input fields: XSS, SQL injection vectors
- Admin search: no debounce, fires API on every keystroke
- Runs history: audio replay broken after cache eviction
- Runs history: delete crash if audio is currently playing
- Plan comparison: mismatched feature list or pricing
- Invoice: PDF download fails silently
- No confirmation dialog on destructive admin actions (ban, delete)

---

### Sub-Agent 5: API Error Handling, Mobile & Edge Cases
**Focus:** API error paths, mobile responsiveness, layout edge cases, performance

**Test scenarios:**
1. **API Error Paths** — simulate network failures, 500 errors, 429 rate limits, 401 expired sessions:
   - Each API call should show a meaningful error toast
   - Rate limiting: spam any endpoint 101+ times in 60s → 429 response
   - Auth token expiry: wait for session expiry → API returns 401 → redirect to login
   - Offline behavior: disconnect network, attempt API call → offline message
2. **Mobile Responsiveness** — 375×812 viewport on every page:
   - Bottom nav visible and functional
   - Mobile nav drawer opens/closes correctly
   - Right panel collapses on mobile
   - Text doesn't overflow viewport
   - All CTAs/focus elements are tappable (min 44×44px)
   - Horizontal scrollbars don't appear
3. **Tablet Responsiveness** — 768×1024 viewport:
   - Layout adapts (no desktop crammed into tablet)
   - Sidebar rail hidden
   - Content grid reflows correctly
4. **Dark/Light Mode** — toggle theme, verify all pages render correctly in both modes
5. **Font Scale** — set font scale to 2x, verify no overflow or broken layout
6. **Motion Level** — set to "off", verify all animations disabled
7. **Accessibility** — keyboard navigation (Tab through all interactive elements), focus rings visible, aria labels present
8. **Loading States** — Skeleton loaders show on route transitions, data loading
9. **Empty States** — no data scenarios (no voices, no characters, no runs) show proper empty state UI
10. **Edge Cases:**
    - Multiple tabs open simultaneously → state sync issues
    - Browser back/forward navigation → URL matches state
    - Very long text in forms → overflow behavior
    - Special characters in names (emoji, unicode, XSS payloads)
    - Rapid clicks on any interactive element

**Backend verification:**
- Error response shape consistency (`{ success: false, error: string, code: number }`)
- Content-Type header checking in fetch responses
- File upload endpoints validate type/size
- All API routes return proper CORS headers
- Rate limiting headers present (X-RateLimit-*)

**Bug types to find:**
- Inconsistent error response shapes (some return `{ error }`, others `{ message }`, others `{ detail }`)
- 429 responses not handled gracefully in the UI
- Auth token expiry doesn't trigger re-login redirect
- File upload accepts arbitrary file types (security issue)
- Mobile bottom nav active state not synced after keyboard shortcut navigation
- Sidebar visible on tablet (wastes screen space)
- Content overflow on mobile (horizontal scrollbar)
- Theme flash on load (wrong theme briefly shown before JS runs)
- Skeleton loaders not present during data fetching
- Empty states missing (blank screen instead of empty state component)
- Toast notifications overlap or stack incorrectly

---

## Sub-Agent Execution Order

```
Wave 1 (parallel):
  SA-1: Landing & Auth
  SA-2: Studio TTS
  SA-3: Voices, Characters, Settings
  SA-4: Billing, Admin, Runs
  SA-5: API Errors, Mobile, Edge Cases

Wave 2 (if needed):
  Execute fix sub-agents based on SA-1..5 findings
```

## Each Sub-Agent Output Format

Each sub-agent must return a structured report:

```json
{
  "agentId": "SA-1",
  "focus": "Landing & Unauthenticated Surface",
  "pagesTested": ["/", "/app/login", "/app/signup", ...],
  "elementsTested": [
    {
      "name": "Login submit button",
      "selector": "button[type='submit']",
      "behavior": "double-click guard",
      "status": "PASS" | "FAIL" | "WARN",
      "bug": "Can be clicked twice before first response → 2 API calls",
      "backendEndpoint": "POST /api/auth/login",
      "severity": "HIGH",
      "suggestion": "Add isLoading guard to disable button during request"
    }
  ],
  "bugsFound": [
    {
      "title": "Login button allows double-submit",
      "file": "frontend/src/components/auth/RouteLoginScreen.tsx",
      "line": 78,
      "description": "...",
      "severity": "HIGH",
      "type": "race-condition",
      "suggestion": "..."
    }
  ],
  "improvements": [
    {
      "title": "Add auto-focus to first form field",
      "area": "UX",
      "description": "..."
    }
  ],
  "testCoverage": "85% of interactive elements tested",
  "summary": "..."
}
```

## Success Criteria

1. Every frontend route loads without console errors
2. Every interactive element responds and triggers the correct API call
3. No double-submit, race conditions, or state desync bugs
4. All API error paths show user-facing messages
5. Mobile/tablet layouts have no overflow or broken elements
6. Theme/accessibility settings persist correctly
7. Admin route guards prevent unauthorized access
8. Empty states show helpful UI (not blank or broken)
9. Rate limiting returns proper 429 responses
10. Upload validation rejects invalid file types

---

## How to Execute

1. Start dev server: `npm run dev` (in frontend/)
2. Open DevTools → Network tab, Console tab
3. Run each sub-agent's test scenarios in order
4. For each bug found, record: element, expected behavior, actual behavior, backend call, severity
5. For each improvement suggestion, note: area, description, effort estimate
6. Compile final synthesis report from all 5 sub-agent outputs

---

## Priority Definitions

| Priority | Criteria | Examples |
|----------|----------|----------|
| 🔴 Critical | Financial loss, data loss, security vulnerability | Double-charge, XSS, SQL injection, auth bypass |
| 🟡 High | Broken core feature, poor UX on primary flow | Generation fails silently, audio won't play, layout unusable |
| 🟢 Medium | Minor functionality gap, non-critical visual bug | Missing empty state, inconsistent error messages, slow/unoptimized |
| 🔵 Low | Polish, cosmetic, nice-to-have | Animation jank, missing tooltip, keyboard shortcut enhancement |