# Agent-B: Execution Plan

## Findings

1. **Pricing section** (`#pricing`): Already rendering (NOT commented out). `PLAN_HIGHLIGHTS` has only 3 plans (Launcher, Creator, Pro) while `plans.ts` defines 6 plans (Free, Launcher, Starter, Creator, Pro, Scale). Need to expand and align data.

2. **AI Director**: Both `before` and `after` in `landingData.ts` already have 4 speakers (Maya, Dev, Zara, Kai). Already aligned — no change needed.

3. **#pricing nav link**: Already points to `#pricing` and the section has that id. Works correctly.

4. **Footer pricing link**: Already has `#pricing` anchor.

## Changes to make

### File: `MarketingLandingV2.tsx`
- Update `PLAN_HIGHLIGHTS` to include all 6 plans from `plans.ts` with correct prices:
  - Free: ₹0, 10K VF
  - Launcher: ₹139, 50K VF (featured)
  - Starter: ₹450, 75K VF
  - Creator: ₹1,499, 225K VF
  - Pro: ₹2,999, 500K VF
  - Scale: ₹4,500, 850K VF

## Steps
1. Edit `PLAN_HIGHLIGHTS` in `MarketingLandingV2.tsx`
2. Verify with typecheck
