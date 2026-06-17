# Plan: Add Global Social Proof + Trust Signals to Landing Page

## Files to Create
1. `frontend/src/features/landing/LandingTestimonials.css` — Dark-themed CSS for testimonials section
2. `frontend/src/features/landing/components/LandingTestimonials.tsx` — Testimonials carousel component
3. `frontend/src/features/landing/components/LandingTrustBadges.tsx` — Trust badges strip component

## Files to Modify
4. `frontend/src/features/landing/MarketingLandingV2.css` — Add CSS import for LandingTestimonials.css
5. `frontend/src/features/landing/MarketingLandingV2.tsx` — Integrate both components + update pricing text

## Execution Order (Parallel where possible)

### Wave 1 (Parallel - Create new files):
- **A**: Create `LandingTestimonials.tsx` — Full testimonials carousel with grid, auto-rotation, stats row
- **B**: Create `LandingTrustBadges.tsx` — Trust badges strip
- **C**: Create `LandingTestimonials.css` — Matching dark theme styles using existing design tokens

### Wave 2 (Sequential - Integrate):
- **D**: Add CSS import to `MarketingLandingV2.css`
- **E**: Update `MarketingLandingV2.tsx`:
  - Import both components
  - Add Testimonials section between "How it works" and "PRICING (hidden)" / FAQ
  - Add Trust Badges between Features and Demos
  - Update ₹129 mention to global pricing

## Verification
- Run `npm run typecheck` 
- Run `npm run lint`
- Browser-verify on dev server

## Design Consistency
- Use same card styles: `--lp-bg-card` bg, `--lp-border` border, `--lp-radius` border-radius
- Use same typography: `--lp-font-serif` for headings, `--lp-font-sans` for body
- Use brand colors: `--lp-accent` (#38e8d0 teal), accent2, accent3
- Use purple accent (#43358D, #6E5CFB, #FF4AA6) for testimonial cards
- Follow existing section patterns (lp-eyebrow, lp-section-head, lp-section-title, lp-section-sub)
