# Billing Architecture Redesign

## Objective
To restructure the billing and checkout experience to follow standard SaaS best practices, separating the storefront from the user's account management settings.

## Background & Motivation
Currently, the `BillingSection.tsx` (Account settings) contains a massive storefront, rendering all plans and token packs inside the user's profile view. This creates confusion between managing an active subscription and upgrading/purchasing new credits. A standard SaaS application maintains a dedicated "Pricing/Checkout" page (storefront) and a separate "Billing/Subscription" page (account management). 

## Scope & Impact
- **`frontend/src/features/account/components/sections/BillingSection.tsx`**: Will be stripped of the storefront catalog. It will be streamlined to only display the current active plan, invoices, payment methods, and account actions (including Cancel Subscription).
- **`frontend/src/features/billing/PremiumBillingPage.tsx`**: Will serve as the centralized storefront. It will be updated to include the missing Voice Clone (VC) and Novels Hub (VN) token packs alongside the existing plans and VF credit packs.

## Implementation Steps

### Phase 1: Clean Up Account Billing (`BillingSection.tsx`)
1. Remove the "Checkout Center" UI (the dynamic segmented source switcher for "Audio Studio" vs "Novels Hub").
2. Remove the grids that render `BILLING_PLAN_ROWS`, `BILLING_TOKEN_PACK_ROWS`, `BILLING_VC_PACK_ROWS`, and `BILLING_VN_PACK_ROWS`.
3. Retain the "Current Plan" summary, Invoices, and Payment Method sections.
4. Add a prominent "Upgrade Plan / Buy Credits" Call-to-Action button that redirects the user to the dedicated storefront (`/app/billing`).
5. Ensure the "Cancel Subscription" functionality (via `setIsCancelDialogOpen`) is clearly visible and accessible within the active plan summary.

### Phase 2: Centralize Storefront (`PremiumBillingPage.tsx`)
1. Update imports to pull in `BILLING_VC_PACK_ROWS` and `BILLING_VN_PACK_ROWS` from `catalog.ts`.
2. Ensure the checkout action hooks (`runVcCheckout` and `runVnCheckout`) are properly wired up.
3. Render dedicated UI sections below the VF Credit Packs for:
   - **Voice Clone Slots**: Displaying VC packs.
   - **Novels Hub Tokens**: Displaying VN packs.

## Verification & Testing
1. Navigate to Account > Billing and verify that the storefront is gone and the "Cancel Subscription" button is available.
2. Click the "Upgrade" button and ensure it routes to the main Checkout Center.
3. Open the Checkout Center via the sidebar ("Coins" icon) and verify that all 4 catalogs (Plans, VF Credits, VC Slots, VN Tokens) are available and can trigger their respective checkout flows.