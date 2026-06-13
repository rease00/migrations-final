# Landing Visual Fixes Plan — 2026-06-12

## Architecture Understanding
- **Live page**: `PublicLandingPage.tsx` → `MarketingLandingV2.tsx` + `MarketingLandingV2.css`
- **V2 CSS barrel**: `landing-css-parts/_01-tokens.css` through `_16-responsive.css`
- **Legacy path** (not active): `MarketingLanding.tsx` → `LandingShell.tsx` + `MarketingLanding.css`
- **LandingLayout.tsx**: Used for app shell routes (`/`, `/landing`, `/billing`, `/legal`) via `<Outlet/>`

## Issues Found

### CRITICAL
1. **Hero clipping** (`_05-navigation.css`): `.lp-hero { max-height: 500px; overflow: hidden; }` — clips proof strip, stage, and CTA buttons on mobile and short viewports
2. **LandingLayout Sign In button**: White text on `#38e8d0` (teal) = 2.1:1 contrast ratio — FAILS WCAG AA (needs 4.5:1)
3. **LandingLayout footer contrast**: `text-vf-text-muted` (#5f6f84) on `bg-vf-bg` (#f4f7fb) = ~4.2:1 — FAILS WCAG AA for normal text

### MODERATE
4. **Legacy feature cards cursor**: `MarketingLanding.css` `.lp-feature-card { cursor: default; }` — but `<a>` tags in `LandingOverviewView.tsx` need `cursor: pointer`
5. **Legacy feature cards missing text-decoration: none**: Old `MarketingLanding.css` doesn't set this for anchor-tag feature cards
6. **LandingLayout footer missing elevated bg**: Uses same `bg-vf-bg` as main content — no visual separation
7. **LandingLayout header backdrop**: Uses `bg-vf-bg/80` — should be more opaque for readability on dark landing

### MINOR
8. **Mobile nav drawer**: No slide animation — appears/disappears abruptly
9. **LandingLayout skip link contrast**: `bg-vf-accent` text-white = same 2.1:1 ratio issue

## Fixes To Apply
