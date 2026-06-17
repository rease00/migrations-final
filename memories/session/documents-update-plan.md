# Document Templates Update Plan

## Files to modify
1. `invoiceDocument.ts` — Add international payments footer line
2. `consentDocument.ts` — Add GDPR global compliance paragraph
3. `render-samples.mjs` — Match TS templates (80+ languages, USD pricing, global footer)

## Already correct (verified)
- `brandLayout.ts` — Dynamic `new Date().getFullYear()` already used ✅
- `welcomeDocument.ts` — Already says "80+ languages" ✅
- `invoiceDocument.ts` — `fmtCurrency` already handles any currency via Intl + fallback ✅

## Changes
1. **invoiceDocument.ts**: Add "International payments accepted in USD, EUR, GBP, INR" line after HQ
2. **consentDocument.ts**: Add GDPR territorial scope paragraph under compliance banner
3. **render-samples.mjs**: Update invoice footer, update welcome doc steps 2-4 + feature grid to match TS version, keep USD pricing for global demonstration

## Verify
- `npx tsc --noEmit --project tsconfig.vite.json | findstr "documents/"`
