# F7-CSS-Styling — Execution Plan

## Issues Found

### 1. Dead CSS — 4 files never imported (884 lines total)
| File | Lines | Status |
|------|-------|--------|
| `_17-tts-demo.css` | 226 | Not imported. Component `TtsDemoWidget` also dead |
| `_18-pricing-comparison.css` | 568 | Not imported. Component `PricingComparison` also dead |
| `_19-stats.css` | 71 | Not imported. No component reference found |
| `_20-micro-cta.css` | 19 | Not imported. No component reference found |

### 2. !important declarations — 20 total
- **tokens.css** (4): `@media print` block — `background: white !important` (×2), `color: #000 !important` (×2). Print styles NEED !important to override, but can use higher specificity.
- **LandingTestimonials.css** (5): `@media (prefers-reduced-motion: reduce)` — `transition: none !important` (×5). Refactor to higher specificity.
- **_16-responsive.css** (11): `@media (prefers-reduced-motion: reduce)` — `animation: none !important` (×9), `opacity: 1 !important` (×2), `display: none !important` (×1). Refactor to higher specificity.

### 3. PostCSS config — missing autoprefixer and cssnano
Only `tailwindcss()` is configured.

### 4. Hardcoded hex colors
Some colors in landing CSS bypass token system. Notable:
- `#6E5CFB` (×4 in LandingTestimonials.css) — should use `--lp-accent2`
- `#0a0e14` (×4 in pricing, comparison, tts-demo) — should use `--vf-color-text-inverse` or keep as design choice
- `#fff` (×12 across files) — universal, acceptable
- `#34d399`, `#fbbf24`, `#6b7280`, `#43358D` — design-specific, acceptable

### 5. Mixed breakpoints
- `min-width` (mobile-first): 640px, 768px, 900px, 1024px
- `max-width` (desktop-first): 399px, 767px
- Not a critical issue — both serve different purposes (tiny screen exceptions)

## Execution Steps
1. Delete 4 dead CSS files
2. Fix !important in tokens.css (@media print) — use higher specificity
3. Fix !important in LandingTestimonials.css — use higher specificity
4. Fix !important in _16-responsive.css — use higher specificity
5. Add autoprefixer + cssnano to PostCSS
6. Fix hardcoded hex colors where appropriate
7. Verify build
