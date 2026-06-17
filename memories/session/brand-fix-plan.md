# Brand Fix & Currency Global Fix Plan

## Files to change
1. `frontend/src/server/documents/invoiceDocument.ts` - Update footer for global availability
2. `frontend/scripts/render-samples.mjs` - Update invoice sample data to USD, update footer template
3. Re-render: `node frontend/scripts/render-samples.mjs` → regenerates docs/samples/*.html

## Verification
- `npx tsc --noEmit --pretty 2>&1 | findstr "documents"`
