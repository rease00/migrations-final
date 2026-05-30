# Separate Novel and Studio Billing Plans

## Objective
Separate the billing interfaces so that the Landing Page (`/billing`) and Studio App (`/app/billing`) only display Studio plans (Subscriptions, VF Credits, VC Packs), while the Novel App displays its own specific plans (VN Packs) on a dedicated route.

## Key Files & Context
- `frontend/src/features/billing/PublicBillingPage.tsx`: Current landing page billing component.
- `frontend/src/features/billing/PremiumBillingPage.tsx`: Current Studio app billing component.
- `frontend/src/features/novel/components/NovelBillingPage.tsx`: New component to be created for Novel plans.
- `frontend/src/App.tsx`: App routing configuration.
- `frontend/src/app/routes/NovelBillingRoutePage.tsx`: New route wrapper.
- `frontend/src/app/library/NovelAppPage.tsx`: The main Novel application page where a link to billing will be added.

## Implementation Steps

1. **Remove Novel Plans from Studio/Landing Pages:**
   - Edit `PublicBillingPage.tsx` to remove the "Novels Hub — VN Token Packs" section and remove unused `BILLING_VN_PACK_ROWS` imports.
   - Edit `PremiumBillingPage.tsx` to remove the "VN Packs (Novels Tokens)" section and the `runVnCheckout` method.

2. **Create Novel Billing Component:**
   - Create `frontend/src/features/novel/components/NovelBillingPage.tsx`.
   - Implement the UI to display the `BILLING_VN_PACK_ROWS`.
   - Setup `useBillingActions` within this component to provide the `startVnTokenPackCheckout` capability.
   - Include success/error handlers and loading states similar to the main billing page.

3. **Configure Novel Billing Route:**
   - Create `frontend/src/app/routes/NovelBillingRoutePage.tsx` that lazily imports and renders the new `NovelBillingPage`.
   - Add `<Route path="library/billing" element={<NovelBillingRoutePage />} />` to `frontend/src/App.tsx`.
   - Ensure the Next.js `frontend/app/(app)/app/` directory (if applicable) mirrors this route.

4. **Add Navigation to Novel App:**
   - Edit `frontend/src/app/library/NovelAppPage.tsx` to include a "Tokens / Billing" button in the top navigation header that routes the user to `/app/library/billing`.

## Verification & Testing
- Visit `/billing` (Landing) and verify VN packs are hidden.
- Visit `/app/billing` (Studio) and verify VN packs are hidden.
- Open the Novel App (`/app/library`), click the new billing link in the header.
- Verify that `/app/library/billing` correctly displays the VN token packs and the Stripe checkout flow initializes properly.