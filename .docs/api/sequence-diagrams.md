# API Sequence Diagrams

> Generated: 2026-06-10T12:30:00.000Z  
> Mermaid sequence diagrams for key API flows.

---

## Auth — Sign In Flow

```mermaid
sequenceDiagram
  actor User
  participant Pages as Cloudflare Pages
  participant Auth as better-auth
  participant DB as Turso (libsql)
  User->>Pages: POST /api/auth/sign-in/email
  Pages->>Auth: validate credentials
  Auth->>DB: verify email + password
  DB-->>Auth: user record
  Auth-->>Pages: JWT token + session
  Pages-->>User: 200 { user, session }
```

---

## Account — Bootstrap Flow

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

---

## TTS — Create Synthesis Job

```mermaid
sequenceDiagram
  actor Client
  participant Worker as Cloudflare Worker
  participant Auth as better-auth
  participant DB as Turso (libsql)
  participant Vertex as Vertex AI (Gemini TTS)
  Client->>Worker: POST /api/v2/tts/v2/jobs
  Worker->>Auth: validate JWT
  Auth-->>Worker: userId
  Worker->>Worker: validate input (max 50K chars)
  Worker->>DB: deduct VF balance
  DB-->>Worker: updated balance
  Worker->>Vertex: POST gemini-2.5-flash-tts:generateContent
  Note over Vertex: Returns audio content or safety block
  Vertex-->>Worker: audioContent (base64)
  Worker->>DB: cache job result (kvStore)
  Worker->>DB: record token usage
  Worker-->>Client: 200 { jobId, status, audioBase64 }
  alt Safety Filter Blocked
    Vertex-->>Worker: finishReason: SAFETY
    Worker-->>Client: 422 { code: "policy_blocked" }
  end
  alt Insufficient Balance
    Worker-->>Client: 402 { error: "Insufficient VF balance" }
  end
```

---

## Billing — Checkout Session

```mermaid
sequenceDiagram
  actor Client
  participant Worker as Cloudflare Worker
  participant Stripe
  participant DB as Turso (libsql)
  Client->>Worker: POST /api/v2/billing/checkout-session
  Worker->>Worker: verify JWT
  Worker->>DB: ensure/read Stripe customer
  DB-->>Worker: customerId
  Worker->>Stripe: POST /v1/checkout/sessions
  Stripe-->>Worker: { id, url }
  Worker-->>Client: 200 { provider, redirectUrl, sessionId }
  Client->>Stripe: redirect to Stripe Checkout
  Stripe-->>Client: payment completed
  Stripe->>Worker: POST /api/v2/billing/webhook
  Note over Stripe,Worker: checkout.session.completed
  Worker->>DB: update entitlements (plan, limits)
  Worker->>DB: update user_profiles (plan, ttsRpm)
  Worker-->>Stripe: 200 { ok: true }
```

---

## Voice Clone — Create Job

```mermaid
sequenceDiagram
  actor Client
  participant Worker as Cloudflare Worker
  participant DB as Turso (libsql)
  participant R2 as Cloudflare R2
  Client->>Worker: POST /api/v2/voice-clone/jobs
  Worker->>Worker: verify JWT
  Worker->>Worker: validate Zod (VoiceCloneJobSchema)
  Worker->>Worker: decode base64 reference audio
  Worker->>R2: PUT voice-clone/{jobId}/input.wav
  R2-->>Worker: upload success
  Worker->>R2: generate signed URL
  R2-->>Worker: signed URL
  Worker->>DB: INSERT voice_clone_jobs
  DB-->>Worker: job record
  Worker-->>Client: 200 { jobId, status: "queued" }
```

---

## Publishing — Import Content

```mermaid
sequenceDiagram
  actor Client
  participant Worker as Cloudflare Worker
  participant DB as Turso (libsql)
  participant Vertex as Vertex AI (Gemini)
  Client->>Worker: POST /api/v2/publishing/import
  Worker->>Worker: verify JWT
  Worker->>Worker: determine import type (text/pdf/image)
  alt Text Import
    Worker->>DB: INSERT published_imports
  else PDF Import
    Worker->>Worker: extract PDF text layer
    alt Low density (likely scanned)
      Worker->>Vertex: POST gemini-2.5-flash:generateContent (extract text)
      Vertex-->>Worker: extracted text
    end
  else Image Import (OCR)
    Worker->>Vertex: POST gemini-2.5-flash:generateContent (multimodal extract)
    Vertex-->>Worker: extracted text
  end
  Worker->>Worker: split text into chapters
  DB-->>Worker: import saved
  Worker-->>Client: 200 { importId, chapters[] }
```

---

## Admin — Dashboard Summary

```mermaid
sequenceDiagram
  actor Admin
  participant Worker as Cloudflare Worker
  participant DB as Turso (libsql)
  Admin->>Worker: GET /api/v2/admin/dashboard/summary
  Worker->>Worker: verify JWT + RBAC
  alt No admin permissions
    Worker-->>Admin: 403 Access denied
  end
  Worker->>DB: COUNT users, coupons, audit events
  Worker->>DB: SELECT support conversations
  Worker->>DB: SELECT transactions (order desc)
  Worker->>DB: SELECT voice_clone_jobs (status)
  Worker->>DB: SELECT audio_novel_jobs (status)
  DB-->>Worker: aggregated data
  Worker->>Worker: compute revenue totals, failure counts, support backlog
  Worker-->>Admin: 200 { summary }
```

---

## Ops — Health Check

```mermaid
sequenceDiagram
  actor Client
  participant Worker as Cloudflare Worker
  Client->>Worker: GET /api/v2/ops/health
  Note over Worker: bypassAuth: true
  Worker-->>Client: 200 { ok, service, runtime, checkedAt }
```

---

## Library — Book Search

```mermaid
sequenceDiagram
  actor Client
  participant Worker as Cloudflare Worker
  participant DB as Turso (libsql)
  participant Gutendex as Gutendex API
  Client->>Worker: GET /api/v2/library/books?q=shakespeare
  Worker->>Worker: verify JWT
  Worker->>DB: check library_books_cache for query
  alt Cache hit
    DB-->>Worker: cached results
  else Cache miss
    Worker->>Gutendex: GET /books?search=shakespeare
    Gutendex-->>Worker: book results
    Worker->>DB: cache results
  end
  Worker-->>Client: 200 { books[] }
```
