# Purge VN + Reader/Library Dead Code

## Plan

### Direct operations (me)
1. Delete `server/library/` directory
2. Delete reader route files (`workspace-reader.tsx`, `workspace-reader-v2.tsx`)
3. Delete `vnTokenService.ts`
4. Edit `routes.ts` — remove reader routes
5. Edit `shared/api/routes.ts` — remove `vnTokenPackCheckoutSession` + `readerLegalAck`

### Sub-agent 1: Schema + shared catalog + types cleanup
- `shared/schema.ts` — remove vn_balance from wallets, remove 5 library/reader tables
- `frontend/src/types.ts` — remove VN-specific types (VnTransaction, VnTransactionType, etc.)
- `frontend/src/shared/billing/catalog.ts` — remove VN catalog rows/keys/types

### Sub-agent 2: Server billing + account VN removal
- `billing/service.ts` — remove VnTokenPackKey import/function/webhook handling
- `account/service.ts` (server) — remove vnBalance
- `api.v2.billing.ts` — remove vn-token-pack route handling

### Sub-agent 3: Client VN stripping
- `accountService.ts` — remove VnTokenPackKey type, startVnTokenPackCheckout, union refs
- `WalletView.tsx` — strip VN tab and transaction history
- `AuthorDashboard.tsx` — strip VN balance/transactions
- `useProfileStore.ts` — strip vnBalance
