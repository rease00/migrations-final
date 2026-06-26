# F5-Accessibility Fix Plan

## Issue 1: Focus management on route transitions (WCAG 2.4.3)
- **LandingLayout.tsx**: Add `useEffect` focusing `#main-content` on pathname change
- **MainApp.tsx**: Add focus management on route change to main content
- **LandingShell.tsx**: Add focus management on route change

## Issue 2: Input/Textarea/Select use `focus:` not `focus-visible:`
- **Input.tsx**: Replace `focus:` with `focus-visible:` throughout
- **Textarea.tsx**: Same
- **Select.tsx**: Same

## Issue 3: Custom focus traps → Radix Dialog
- **BillingModal.tsx**: Wrap in Radix Dialog for built-in focus management
- **VoiceCloneModal.tsx**: Same

## Issue 4: CookieConsent no Escape key
- **CookieConsent.tsx**: Add document-level Escape handler (already has onKeyDown on div)

## Issue 5: `aria-expanded` toggles missing `aria-controls`
- **MarketingLandingV2.tsx**: Add `aria-controls` to mobile nav toggle
- **WorkspaceHeader.tsx** (lines 110, 287): Add `aria-controls`
- **LandingLayout.tsx**: Add `aria-controls` to mobile nav toggle
- **VoiceTrainingSection.tsx**: Add `aria-controls`
- **DiagnosticsPanel.tsx** (lines 44, 91): Add `aria-controls`
- **HoloCircle.tsx**: Add `aria-controls`
- **NotificationUI.tsx** (line 252): Add `aria-controls`

## Issue 6: BottomTabBar broken ARIA pattern
- **BottomTabBar.tsx**: Replace incorrect tablist/tab roles with proper nav links pattern

## Issue 7: notification center `<li>` with click handler
- **NotificationCenter.tsx**: Replace `<li>` onClick with `<button>` element
