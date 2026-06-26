# Accessibility Audit & Fix Plan

## Files to Edit

1. **MarketingLandingV2.tsx** — Focus trap on mobile nav, carousel aria-roledescription, footer role, audio state announcements
2. **PricingComparison.tsx** — Add scope="col" to th elements, change td to th scope="row" for feature column
3. **TtsDemoWidget.tsx** — Add aria-live="polite" region for status changes
4. **WaitlistSignup.tsx** — Add aria-live around messages, associate error with input, focus management
5. **LandingLayout.tsx** — Focus trap on mobile nav
6. **LandingCallToAction.tsx** — No changes needed (already accessible)
7. **LandingTestimonials.tsx** — No changes needed (already accessible)
8. **LandingShell.tsx** — No changes needed (already accessible)

## Verification Steps
1. TypeScript check
2. Lint check
3. Browser verification
