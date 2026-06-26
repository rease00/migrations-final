# TypeScript Fix Plan — 2026-06-23

## Files to fix (9 files, ~13 error groups):

1. **entry.server.tsx:130** — Wrap `process.env.NODE_ENV` with `String()`
2. **entry.worker.ts:99** — Wrap `process.env.NODE_ENV` with `String()`
3. **entry.worker.ts:349** — Cast `handleRequest` context arg as any
4. **api.auth.ts:89,92** — Cast `body` as `Record<string, unknown> | null`
5. **api.auth.ts:296** — Cast `data` from `res.json()` as `{ success: boolean }`
6. **api.v2.account.ts (multiple)** — Cast `user` to `any` to match `ServerAuthedUserContext`
7. **api.v2.account.ts:67** — Export `readPersistedGenerationHistory` from service.ts
8. **api.v2.admin.ts:445** — Import `PlanKey` type and cast `SUBSCRIPTION_PLANS[index]`
9. **api.v2.admin.ts:595-613, 1233-1236** — Cast `getUserEntitlements` result to `Record<string, any>`
10. **api.v2.admin.ts:967,978** — Fix `payloadJson` vs `payload_json` typing mismatch
