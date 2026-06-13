# Account Endpoints

**Base Path:** `/api/v2/account`
**Handler:** `api.v2.account.ts`
**Worker:** Cloudflare Pages Function (React Router v7)

## Overview

Account management: profile, entitlements, wallet, notifications, support, characters, KYC, and reader legal acknowledgments.

## Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/v2/account/bootstrap` | Bearer JWT | Bootstrap account (profile + wallet + compliance) |
| GET | `/api/v2/account/profile` | Bearer JWT | Get user profile |
| POST | `/api/v2/account/profile` | Bearer JWT | Update profile |
| POST | `/api/v2/account/profile/bootstrap` | Bearer JWT | Bootstrap profile with auto-generated userId |
| GET | `/api/v2/account/entitlements` | Bearer JWT | Get plan limits, wallet balances, usage |
| GET | `/api/v2/account/generation-history` | Bearer JWT | List generation history |
| POST | `/api/v2/account/generation-history` | Bearer JWT | Add entry to generation history |
| DELETE | `/api/v2/account/generation-history` | Bearer JWT | Clear generation history |
| GET | `/api/v2/account/notifications` | Bearer JWT | List notification inbox |
| GET | `/api/v2/account/notification-preferences` | Bearer JWT | Get notification preferences |
| GET | `/api/v2/account/characters` | Bearer JWT | List AI characters |
| GET | `/api/v2/account/reader/legal-ack` | Bearer JWT | Get legal acknowledgment status |
| GET | `/api/v2/account/kyc` | Bearer JWT | Get KYC status |
| GET | `/api/v2/account/support/conversations/me` | Bearer JWT | List support conversations |
| POST | `/api/v2/account/support/messages` | Bearer JWT | Send support message |

## Zod Schemas

| Schema | Used By | File |
|--------|---------|------|
| `ProfileUpdateSchema` | POST `/api/v2/account/profile` | `requestSchemas.ts` |
| `ProfileBootstrapSchema` | POST `/api/v2/account/profile/bootstrap` | `requestSchemas.ts` |
| `AccountDeleteSchema` | POST `/api/v2/account/delete` | `requestSchemas.ts` |
| `KycSubmitSchema` | POST `/api/v2/account/kyc` | `requestSchemas.ts` |
| `NotificationPreferencesSchema` | POST `/api/v2/account/notification-preferences` | `requestSchemas.ts` |
| `SupportMessageSchema` | POST `/api/v2/account/support/messages` | `requestSchemas.ts` |

## Sequence Diagram

```mermaid
sequenceDiagram
  actor Client
  participant Worker as Cloudflare Worker
  participant DB as Turso (libsql)
  Client->>Worker: GET /api/v2/account/bootstrap
  Worker->>Worker: verify JWT (better-auth)
  Worker->>DB: SELECT user_profiles, wallets, reader_legal_ack
  DB-->>Worker: user profile, wallet, legal ack
  Worker-->>Client: 200 { user, compliance, wallet, routes, replatform }
```
