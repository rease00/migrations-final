# API Documentation Index

**Generated:** 2026-06-10T12:30:00.000Z  
**Total Endpoints:** 52  
**Workers:** 1 (Cloudflare Pages Function — `v-flow-ai`)

## Files Generated

| File | Description |
|------|-------------|
| `openapi.json` | OpenAPI 3.1 spec (import into Swagger UI, Postman, Insomnia) |
| `API_DOCS.md` | Human-readable API documentation |
| `postman-collection.json` | Import into Postman |
| `sequence-diagrams.md` | Mermaid sequence diagrams for key flows |
| `reports/routes.json` | Full route inventory with all endpoints |
| `reports/schemas.json` | All Zod schemas with field-level documentation |
| `artifacts/schemas.ts` | TypeScript types derived from Zod schemas |
| `endpoints/auth.md` | Auth endpoint documentation |
| `endpoints/account.md` | Account endpoint documentation |
| `endpoints/billing.md` | Billing endpoint documentation |
| `endpoints/tts.md` | TTS endpoint documentation |
| `endpoints/studio.md` | Studio endpoint documentation |
| `endpoints/voice-clone.md` | Voice Clone endpoint documentation |
| `endpoints/publishing.md` | Publishing endpoint documentation |
| `endpoints/ai.md` | AI endpoint documentation |
| `endpoints/library.md` | Library endpoint documentation |
| `endpoints/admin.md` | Admin endpoint documentation |
| `endpoints/ops.md` | Ops endpoint documentation |
| `discovery.json` | Phase 0 discovery metadata |

## Quick Reference

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/auth/me` | Bearer JWT | Get current user |
| POST | `/api/auth/*` | Optional | better-auth operations |
| POST | `/api/dev/session` | None | Dev session (dev only) |
| **Account** | | | |
| GET | `/api/v2/account/bootstrap` | Bearer JWT | Bootstrap account |
| GET | `/api/v2/account/profile` | Bearer JWT | Get profile |
| POST | `/api/v2/account/profile` | Bearer JWT | Update profile |
| POST | `/api/v2/account/profile/bootstrap` | Bearer JWT | Bootstrap profile |
| GET | `/api/v2/account/entitlements` | Bearer JWT | Get entitlements |
| GET | `/api/v2/account/generation-history` | Bearer JWT | List history |
| POST | `/api/v2/account/generation-history` | Bearer JWT | Add entry |
| DELETE | `/api/v2/account/generation-history` | Bearer JWT | Clear history |
| GET | `/api/v2/account/notifications` | Bearer JWT | List notifications |
| GET | `/api/v2/account/notification-preferences` | Bearer JWT | Get preferences |
| GET | `/api/v2/account/characters` | Bearer JWT | List characters |
| GET | `/api/v2/account/reader/legal-ack` | Bearer JWT | Legal acknowledgment |
| GET | `/api/v2/account/kyc` | Bearer JWT | KYC status |
| GET | `/api/v2/account/support/conversations/me` | Bearer JWT | My conversations |
| POST | `/api/v2/account/support/messages` | Bearer JWT | Send message |
| POST | `/api/v2/account/support/conversations/:id/still-unresolved` | Bearer JWT | Escalate |
| **Billing** | | | |
| GET | `/api/v2/billing/account-summary` | Bearer JWT | Billing summary |
| POST | `/api/v2/billing/webhook` | None | Stripe webhook |
| POST | `/api/v2/billing/checkout-session` | Bearer JWT | Create checkout |
| POST | `/api/v2/billing/portal-session` | Bearer JWT | Billing portal |
| POST | `/api/v2/billing/subscription/cancel` | Bearer JWT | Cancel subscription |
| POST | `/api/v2/billing/subscription/resume` | Bearer JWT | Resume subscription |
| POST | `/api/v2/billing/coupons/redeem` | Bearer JWT | Redeem coupon |
| POST | `/api/v2/billing/wallet/vc/convert` | Bearer JWT | Convert wallet |
| **TTS** | | | |
| POST | `/api/v2/tts/v2/jobs` | Bearer JWT | Create TTS job |
| GET | `/api/v2/tts/v2/jobs/{jobId}` | Bearer JWT | Get job status |
| GET | `/api/v2/tts/v2/jobs/{jobId}/result/audio` | Bearer JWT | Download audio |
| GET | `/api/v2/tts/v2/jobs/{jobId}/chunks/{chunkIndex}/audio` | Bearer JWT | Download chunk |
| POST | `/api/v2/tts/v2/jobs/{jobId}/cancel` | Bearer JWT | Cancel job |
| POST | `/api/v2/tts/v2/sessions` | Bearer JWT | Create session |
| POST | `/api/v2/tts/v2/sessions/{sessionKey}/cancel` | Bearer JWT | Cancel session |
| **Studio** | | | |
| GET | `/api/v2/studio/tts/engines/status` | Bearer JWT | Engine health |
| POST | `/api/v2/studio/tts/synthesize` | Bearer JWT | Synthesize audio |
| POST | `/api/v2/studio/modernize` | Bearer JWT | Modernize text |
| POST | `/api/v2/studio/export/drive` | Bearer JWT | Export to Drive |
| POST | `/api/v2/studio/novel/generate` | Bearer JWT | Generate novel |
| GET | `/api/v2/studio/tts/novel/jobs/{jobId}` | Bearer JWT | Novel job status |
| **AI** | | | |
| POST | `/api/v2/ai/generate-text` | Bearer JWT | Generate text |
| POST | `/api/v2/ai/generate-script` | Bearer JWT | Generate script |
| POST | `/api/v2/ai/modernize` | Bearer JWT | Modernize text |
| **Voice Clone** | | | |
| GET | `/api/v2/voice-clone` | Bearer JWT | Provider status |
| GET | `/api/v2/voice-clone/jobs` | Bearer JWT | List jobs |
| GET | `/api/v2/voice-clone/jobs/{jobId}` | Bearer JWT | Get job |
| POST | `/api/v2/voice-clone/jobs` | Bearer JWT | Create job |
| DELETE | `/api/v2/voice-clone/jobs/{jobId}` | Bearer JWT | Delete job |
| **Publishing** | | | |
| GET | `/api/v2/publishing/books` | Bearer JWT | List books |
| POST | `/api/v2/publishing/books` | Bearer JWT | Create book |
| GET | `/api/v2/publishing/books/{bookId}` | Bearer JWT | Get book |
| PUT | `/api/v2/publishing/books/{bookId}` | Bearer JWT | Update book |
| DELETE | `/api/v2/publishing/books/{bookId}` | Bearer JWT | Delete book |
| POST | `/api/v2/publishing/import` | Bearer JWT | Import content |
| **Library** | | | |
| GET | `/api/v2/library/books` | Bearer JWT | Search/browse books |
| POST | `/api/v2/library/progress` | Bearer JWT | Update reader progress |
| GET | `/api/v2/library/progress/{bookId}` | Bearer JWT | Get reader progress |
| POST | `/api/v2/library/sessions` | Bearer JWT | Create/update session |
| POST | `/api/v2/library/preferences` | Bearer JWT | Update preferences |
| **Admin** | | | |
| GET | `/api/v2/admin` | Admin RBAC | Domain check |
| GET | `/api/v2/admin/dashboard/summary` | Admin RBAC | Dashboard |
| GET | `/api/v2/admin/users` | Admin RBAC | List users |
| GET | `/api/v2/admin/users/{uid}` | Admin RBAC | Get user |
| POST | `/api/v2/admin/users/{uid}` | Admin RBAC | Update user |
| GET | `/api/v2/admin/audit-log` | Admin RBAC | Audit events |
| GET | `/api/v2/admin/support` | Admin RBAC | Support conversations |
| **Ops** | | | |
| GET | `/api/v2/ops/health` | None | Health check |
| GET | `/api/v2/ops/contracts` | None | Contract inventory |
