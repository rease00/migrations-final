# Auth Endpoints

**Base Path:** `/api/auth`
**Handler:** `api.auth.ts` (better-auth)
**Worker:** Cloudflare Pages Function (React Router v7)

## Overview

Authentication is handled by **better-auth** with email/password and Google OAuth. Session tokens are managed via cookies (JWT-based).

## Endpoints

| Method | Path | Auth | Rate Limit | Description |
|--------|------|------|------------|-------------|
| GET | `/api/auth/me` | Bearer JWT | Standard | Get current user profile |
| POST | `/api/auth/sign-in/email` | None | AUTH_LIMITER (10/min) | Sign in with email/password |
| POST | `/api/auth/sign-up/email` | None | AUTH_LIMITER (10/min) | Sign up with email/password |
| POST | `/api/auth/sign-in/google` | None | AUTH_LIMITER (10/min) | Google OAuth sign-in |
| POST | `/api/auth/sign-out` | Session | Standard | Sign out |
| POST | `/api/auth/forgot-password` | None | AUTH_LIMITER (10/min) | Request password reset |
| POST | `/api/auth/reset-password` | None | AUTH_LIMITER (10/min) | Reset password with token |
| POST | `/api/auth/*` | None | AUTH_LIMITER (10/min) | Catch-all better-auth handler |

## `GET /api/auth/me`

Get the authenticated user's profile.

**Auth:** Bearer JWT (session cookie)
**Rate Limit:** Standard

**Response 200:**
```json
{
  "ok": true,
  "user": {
    "uid": "string",
    "email": "user@example.com",
    "displayName": "John Doe",
    "photoURL": "https://...",
    "isAdmin": false,
    "role": "user",
    "status": "active",
    "plan": "free"
  }
}
```

**Response 401:**
```json
{ "ok": false, "error": "Not authenticated" }
```

## `POST /api/auth/sign-in/email`

**Request:**
```json
{
  "email": "user@example.com",
  "password": "securePassword123"
}
```

**Response 200:**
```json
{
  "user": { "id": "...", "email": "...", "name": "..." },
  "session": { "token": "..." }
}
```

## `POST /api/auth/sign-up/email`

**Request:**
```json
{
  "name": "John Doe",
  "email": "user@example.com",
  "password": "SecurePass123!"
}
```

**Response 201:**
```json
{
  "user": { "id": "...", "email": "...", "name": "..." },
  "session": { "token": "..." }
}
```

## Error Codes

| Status | Code | Description |
|--------|------|-------------|
| 400 | BAD_REQUEST | Invalid email format or weak password |
| 401 | UNAUTHORIZED | Invalid credentials |
| 409 | CONFLICT | Email already registered |
| 429 | RATE_LIMITED | Too many auth attempts (10/min) |

## Sequence Diagram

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
