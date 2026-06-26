# V-Flow AI API Documentation

**Generated:** 2026-06-10T12:30:00.000Z  
**Total Endpoints:** 52  
**Base URL:** `https://v-flow-ai.workers.dev`  
**Stack:** Cloudflare Workers + Drizzle ORM + libsql (Turso) + better-auth + Zod + Vertex AI + Stripe

---

## Table of Contents

1. [Getting Started](#getting-started)
2. [Authentication](#authentication)
3. [Rate Limiting](#rate-limiting)
4. [Error Format](#error-format)
5. [Endpoints by Resource](#endpoints-by-resource)
   - [Auth](#auth)
   - [Account](#account)
   - [Billing](#billing)
   - [TTS](#tts)
   - [Studio](#studio)
   - [AI](#ai)
   - [Voice Clone](#voice-clone)
   - [Publishing](#publishing)
   - [Library](#library)
   - [Admin](#admin)
   - [Ops](#ops)

---

## Getting Started

### Base URLs

| Environment | URL |
|-------------|-----|
| Production | `https://v-flow-ai.workers.dev` |
| Local Dev | `http://localhost:5173` |

### Headers

All authenticated endpoints require:
```
Authorization: Bearer <jwt_token>
Content-Type: application/json
```

### Pagination

Endpoints returning lists support `?limit=N` query parameter:
- Default: varies (30-100 depending on resource)
- Max: varies (200-300 depending on resource)

---

## Authentication

Auth is handled by **better-auth** with JWT Bearer tokens.

### `GET /api/auth/me`
Returns the currently authenticated user's profile.

**Response:**
```json
{
  "ok": true,
  "user": {
    "uid": "string",
    "email": "string",
    "displayName": "string",
    "photoURL": "string",
    "isAdmin": false,
    "role": "string",
    "status": "string",
    "plan": "string"
  }
}
```

### `POST /api/auth/*`
Catch-all for better-auth operations:
- `POST /api/auth/sign-up/email` — Register
- `POST /api/auth/sign-in/email` — Login
- `POST /api/auth/sign-out` — Logout
- `POST /api/auth/session` — Get session

---

## Rate Limiting

| Limiter | Rate | Scope |
|---------|------|-------|
| **TTS_LIMITER** | 10 requests/min | Per-user |
| **VOICE_CLONE_LIMITER** | 15 requests/min | Per-user |
| **API_LIMITER** | 60 requests/min | Global |
| **ADMIN_LIMITER** | 30 requests/min | Per-admin |

---

## Error Format

All errors follow this shape:
```json
{
  "error": "Human-readable error message",
  "ok": false
}
```

Common HTTP status codes:
| Code | Meaning |
|------|---------|
| 400 | Validation error |
| 401 | Missing or invalid auth |
| 402 | Insufficient balance |
| 403 | Forbidden / RBAC denied |
| 404 | Resource not found |
| 413 | Payload too large |
| 422 | Safety filter blocked |
| 429 | Rate limited |
| 500 | Internal server error |
| 503 | Service unavailable |

---

## Endpoints by Resource

### Auth

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/auth/me` | Bearer JWT | Get current user |
| POST | `/api/auth/*` | Optional | better-auth operations |

---

### Account

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/v2/account/bootstrap` | Bearer JWT | Bootstrap account |
| GET | `/api/v2/account/profile` | Bearer JWT | Get profile |
| POST | `/api/v2/account/profile` | Bearer JWT | Update profile |
| POST | `/api/v2/account/profile/bootstrap` | Bearer JWT | Bootstrap profile |
| GET | `/api/v2/account/entitlements` | Bearer JWT | Get plan/limits/wallet |
| GET | `/api/v2/account/generation-history` | Bearer JWT | List history |
| POST | `/api/v2/account/generation-history` | Bearer JWT | Add history entry |
| DELETE | `/api/v2/account/generation-history` | Bearer JWT | Clear history |
| GET | `/api/v2/account/notifications` | Bearer JWT | List notifications |
| GET | `/api/v2/account/notification-preferences` | Bearer JWT | Get preferences |
| GET | `/api/v2/account/characters` | Bearer JWT | List AI characters |
| GET | `/api/v2/account/reader/legal-ack` | Bearer JWT | Legal acknowledgment |
| GET | `/api/v2/account/kyc` | Bearer JWT | KYC status |
| GET | `/api/v2/account/support/conversations/me` | Bearer JWT | My conversations |
| POST | `/api/v2/account/support/messages` | Bearer JWT | Send message |
| POST | `/api/v2/account/support/conversations/:id/still-unresolved` | Bearer JWT | Escalate |

#### `POST /api/v2/account/profile` — Update Profile

**Request:**
```json
{
  "userId": "mycooluser",
  "displayName": "John Doe",
  "billingProfile": {
    "companyName": "Acme Inc",
    "billingEmail": "billing@acme.com"
  }
}
```

**Response:**
```json
{
  "ok": true,
  "profile": {
    "uid": "...",
    "userId": "mycooluser",
    "displayName": "John Doe",
    "status": "active"
  }
}
```

**Error Codes:**
| Status | Condition |
|--------|-----------|
| 400 | Invalid userId (must be 4-24 lowercase alphanumeric) |
| 400 | userId already taken |
| 403 | Admin accounts cannot set userId |

---

### Billing

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/v2/billing/account-summary` | Bearer JWT | Billing summary |
| POST | `/api/v2/billing/webhook` | None (sig verified) | Stripe webhook |
| POST | `/api/v2/billing/checkout-session` | Bearer JWT | Create checkout |
| POST | `/api/v2/billing/portal-session` | Bearer JWT | Billing portal |
| POST | `/api/v2/billing/subscription/cancel` | Bearer JWT | Cancel subscription |
| POST | `/api/v2/billing/subscription/resume` | Bearer JWT | Resume subscription |
| POST | `/api/v2/billing/coupons/redeem` | Bearer JWT | Redeem coupon |
| POST | `/api/v2/billing/wallet/vc/convert` | Bearer JWT | Convert wallet |

#### `POST /api/v2/billing/checkout-session`

**Request:**
```json
{
  "planKey": "starter",
  "cycle": "monthly",
  "successUrl": "https://vflowai.com/billing/success",
  "cancelUrl": "https://vflowai.com/billing"
}
```

**Response:**
```json
{
  "provider": "stripe",
  "kind": "redirect",
  "redirectUrl": "https://checkout.stripe.com/...",
  "sessionId": "cs_..."
}
```

#### `POST /api/v2/billing/webhook`

Handles Stripe event types:
- `checkout.session.completed`
- `customer.subscription.updated`
- `customer.subscription.deleted`
- `charge.refunded`
- `charge.dispute.created`

---

### TTS

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/v2/tts/v2/jobs` | Bearer JWT | Create TTS job |
| GET | `/api/v2/tts/v2/jobs/{jobId}` | Bearer JWT | Get job status |
| GET | `/api/v2/tts/v2/jobs/{jobId}/result/audio` | Bearer JWT | Download audio |
| GET | `/api/v2/tts/v2/jobs/{jobId}/chunks/{chunkIndex}/audio` | Bearer JWT | Download chunk |
| POST | `/api/v2/tts/v2/jobs/{jobId}/cancel` | Bearer JWT | Cancel job |
| POST | `/api/v2/tts/v2/sessions` | Bearer JWT | Create session |
| POST | `/api/v2/tts/v2/sessions/{sessionKey}/cancel` | Bearer JWT | Cancel session |

#### `POST /api/v2/tts/v2/jobs` — Create TTS Job

**Request:**
```json
{
  "text": "Hello world, this is a TTS test.",
  "voice": "Kore",
  "language": "en-US",
  "engine": "VECTOR",
  "speed": 1.0
}
```

**Response (completed synchronously):**
```json
{
  "ok": true,
  "jobId": "uuid",
  "status": "completed",
  "result": {
    "audioBase64": "...",
    "mediaType": "audio/wav"
  }
}
```

**Response (failure — safety filter):**
```json
{
  "ok": false,
  "status": "failed",
  "code": "policy_blocked",
  "finishReason": "SAFETY",
  "warning": "Google's safety filter blocked this content."
}
```

---

### Studio

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/v2/studio/tts/engines/status` | Bearer JWT | Engine health |
| POST | `/api/v2/studio/tts/synthesize` | Bearer JWT | Synthesize audio |
| POST | `/api/v2/studio/modernize` | Bearer JWT | Modernize text |
| POST | `/api/v2/studio/export/drive` | Bearer JWT | Export to Drive |
| POST | `/api/v2/studio/novel/generate` | Bearer JWT | Generate novel |
| GET | `/api/v2/studio/tts/novel/jobs/{jobId}` | Bearer JWT | Novel job status |

---

### AI

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/v2/ai/generate-text` | Bearer JWT | Generate text (Gemini) |
| POST | `/api/v2/ai/generate-script` | Bearer JWT | Generate narration script |
| POST | `/api/v2/ai/modernize` | Bearer JWT | Modernize text |

#### `POST /api/v2/ai/generate-text`

**Request:**
```json
{
  "prompt": "Write a short story about AI",
  "context": "Set in 2050",
  "temperature": 0.7
}
```

---

### Voice Clone

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/v2/voice-clone` | Bearer JWT | Provider status |
| GET | `/api/v2/voice-clone/jobs` | Bearer JWT | List jobs |
| GET | `/api/v2/voice-clone/jobs/{jobId}` | Bearer JWT | Get job |
| POST | `/api/v2/voice-clone/jobs` | Bearer JWT | Create job |
| DELETE | `/api/v2/voice-clone/jobs/{jobId}` | Bearer JWT | Delete job |

#### `POST /api/v2/voice-clone/jobs`

**Request:**
```json
{
  "name": "My Voice Model",
  "refAudioBase64": "<base64-encoded-wav>",
  "refAudioContentType": "audio/wav",
  "description": "My voice for narration",
  "consent": true
}
```

---

### Publishing

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/v2/publishing/books` | Bearer JWT | List books |
| POST | `/api/v2/publishing/books` | Bearer JWT | Create book |
| GET | `/api/v2/publishing/books/{bookId}` | Bearer JWT | Get book |
| PUT | `/api/v2/publishing/books/{bookId}` | Bearer JWT | Update book |
| DELETE | `/api/v2/publishing/books/{bookId}` | Bearer JWT | Delete book |
| POST | `/api/v2/publishing/import` | Bearer JWT | Import content |

---

### Admin

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/v2/admin` | Admin RBAC | Domain check |
| GET | `/api/v2/admin/dashboard/summary` | analytics.read | Dashboard |
| GET | `/api/v2/admin/users` | users.read | List users |
| GET | `/api/v2/admin/users/{uid}` | users.read | Get user |
| POST | `/api/v2/admin/users/{uid}` | users.write | Update user |
| GET | `/api/v2/admin/audit-log` | audit.read | Audit events |
| GET | `/api/v2/admin/support` | support.read | Support conversations |

---

### Ops

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/v2/ops/health` | None | Health check |
| GET | `/api/v2/ops/contracts` | None | Contract inventory |

---

## Zod Schema Reference

### ProfileUpdateSchema
Used by: `POST /api/v2/account/profile`

```typescript
z.object({
  userId: SafeString.optional(),
  displayName: SafeString.optional(),
  email: z.string().email().optional(),
  billingProfile: z.object({ ... }).partial().optional(),
  forceUserId: z.boolean().optional(),
})
```

### CheckoutSessionSchema
Used by: `POST /api/v2/billing/checkout-session`

```typescript
z.object({
  planKey: z.enum(['free', 'launcher', 'starter', 'creator', 'pro', 'scale']),
  cycle: z.enum(['monthly', 'annual']).default('monthly'),
  successUrl: z.string().url().optional(),
  cancelUrl: z.string().url().optional(),
  couponCode: SafeString.max(50).optional(),
})
```

### VoiceCloneJobSchema
Used by: `POST /api/v2/voice-clone/jobs`

```typescript
z.object({
  name: NonEmptyString.max(100),
  refAudioBase64: SafeString.max(50000000),
  refAudioContentType: z.enum([...]).default('audio/mpeg'),
  description: SafeString.max(500).optional(),
  consent: z.literal(true),
})
```

*(See full schema definitions in `.docs/api/reports/schemas.json`)*

---

## ⚠️ Warnings

1. **30+ endpoints lack Zod validation schemas** — they use ad-hoc `asString/asNumber` coercion instead of typed Zod parsing.
2. **Many endpoints have undocumented contracts** — request/response shapes must be inferred from handler code.
3. **Studio, Library, Publishing, AI, and Admin endpoints** mostly lack formal schema validation.
