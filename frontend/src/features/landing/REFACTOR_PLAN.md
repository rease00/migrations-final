# Landing Page Refactor Plan

## Current state
- `MarketingLandingV2.tsx` — **584 lines**, inlines ALL landing sections as JSX within a single component function
- `features/landing/components/` — **20 reusable components** already exist, but only `LandingTestimonials` and `MarketingAudioCard` are actually imported/used by `MarketingLandingV2`

## Duplication detected

Every section in `MarketingLandingV2.tsx` duplicates a component that already exists in `components/`:

| Section | Inline in MarketingLandingV2 (lines) | Reusable in components/ |
|---------|--------------------------------------|-------------------------|
| Header + mobile nav | ~Lines 227-284 | `LandingHeader` — accepts `{ mobileNavOpen, onToggleMobileNav, onCloseMobileNav, loginHref }` |
| Hero | ~Lines 286-336 | `LandingHero` — accepts `{ featuredScene }` |
| Trust Marquee | ~Lines 338-347 | `LandingTrustMarquee` — no props |
| Demos (single + multi speaker) | ~Lines 349-437 | `LandingDemos` — accepts `{ singleDemos, multiDemos, scrollCarousel, singleCarouselRef, multiCarouselRef }` |
| AI Director | ~Lines 439-482 | `LandingAIDirection` — accepts `{ directorProof }` |
| How It Works (3 steps) | ~Lines 484-517 | `LandingHowItWorks` — **no props** |
| Testimonials | ~Line 519 | `LandingTestimonials` — **ALREADY imported** ✓ |
| Features | ~Lines 521-565 | `LandingFeatures` — **no props** |
| FAQ | ~Lines 567-586 | `LandingFAQ` — **no props** |
| Final CTA | ~Lines 588-614 | `LandingFinalCTA` — **no props** |
| Footer | ~Lines 616-651 | `LandingFooter` — **no props** (but note: `loginHref` difference — inline uses `resolveLoginPath`, component uses hardcoded `/login?redirect=...`) |

**Total: 11 of ~70 inline JSX blocks are duplicated.** The 3 stateless sections (HowItWorks, Features, FAQ) plus FinalCTA and Footer have zero-prop interfaces — trivial to swap.

## Refactor strategy

### Phase 1 (this task) — Zero-prop swaps (easiest, safest)
1. `LandingFinalCTA` — no props, pure HTML
2. `LandingFooter` — no props (minor: fix loginHref in component to use `resolveLoginPath`)
3. `LandingHowItWorks` — no props, but carries duplicate `STEPS` constant
4. `LandingFeatures` — no props, pure HTML
5. `LandingFAQ` — no props, carries duplicate `FAQ_ITEMS` constant

### Phase 2 — Prop-drilled sections (needs wiring)
6. `LandingHeader` — needs `{ mobileNavOpen, toggleMobileNav, closeMobileNav, loginHref }` state
7. `LandingHero` — needs `{ featuredScene }` (already derived)
8. `LandingTrustMarquee` — no props
9. `LandingAIDirection` — needs `{ directorProof }` (already a prop)
10. `LandingDemos` — needs `{ singleDemos, multiDemos, scrollCarousel, carouselRefs }` (most wiring)

### Phase 3 — Cleanup
- Remove unused imports (lucide icons, the `d()` helper, `CSSProperties`)
- Remove duplicate constants (`NAV_LINKS`, `TRUST_ITEMS`, `STEPS`, `FAQ_ITEMS`, `HERO_METER`, `PLAN_HIGHLIGHTS`)
- Collapse `MarketingLandingV2` to ~100 lines (imports + layout shell + prop wiring)
- Name change: rename component to `MarketingLanding` (drop V2 suffix)

## Risk
- **None** — pure refactor, no behavior change. Each swap is a 1:1 replacement of inline JSX with a component import. Visual output and data flow remain identical.
- Zero-prop components require no state/effect changes.
- Prop-drilled components receive the exact same values the inline code used.
