# Fix Billing Checkout Return Flow

## Objective
To correct logical, routing, and informational flaws in the billing checkout return flow, ensuring users are sent to the correct page after a Stripe checkout and that the URL and UI state are properly cleaned up.

## Scope & Impact
- **`frontend/src/features/billing/PremiumBillingPage.tsx`**: Update the `BILLING_PATH` constant so authenticated users return to the workspace billing page instead of the public page.
- **`frontend/src/features/billing/PublicBillingPage.tsx`**: Update URL parameter cleanup logic to handle duplicates, and fix the confusing "Sign in to subscribe" call-to-action that appears after a successful checkout.

## Implementation Steps

### 1. Fix `PremiumBillingPage.tsx` Routing
- Change `const BILLING_PATH = '/billing';` to `const BILLING_PATH = '/app/billing';`.
- Update the URL parameter cleanup logic inside the `useEffect` to safely remove `resumeCheckout`, `billing`, `session_id`, and `tab` parameters to ensure a clean URL state.

### 2. Fix `PublicBillingPage.tsx` Information & Logic
- Update the `billingState` extraction logic to correctly handle arrays/duplicate query parameters.
- Add URL cleanup logic (`window.history.replaceState`) to remove `billing`, `session_id`, and `tab` parameters after they have been processed.
- Change the button text/logic inside the `hasCheckoutReturn` block. If `billingState === 'success'`, the primary button should say "Sign in to access workspace" instead of "Sign in to subscribe".
- Remove duplicate "Open billing workspace" buttons if they conflict with the primary sign-in action.

## Verification & Testing
1. Trigger a mock checkout from the workspace and verify the return URL is `/app/billing` (not `/billing`) and that query parameters are instantly removed from the address bar.
2. Trigger a mock checkout from the public page, verify it returns to `/billing`, displays the success message with correct button copy, and cleans the URL.
