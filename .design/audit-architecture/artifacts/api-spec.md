# V-Flow AI API Specification (OpenAPI-style)

**Base URL:** `https://vflowai.com/api`  
**Auth:** Cookie-based session (better-auth) for most endpoints. Google OAuth or email/password for sign-in.

---

## Auth Endpoints

### `POST /api/auth/sign-in/email`
Sign in with email and password.

**Request:**
```json
{ "email": "user@example.com", "password": "securePass123" }
```
**Response 200:**
```json
{ "user": { "id": "...", "email": "...", "name": "..." }, "session": { "token": "..." } }
```
**Errors:** 401 (invalid credentials), 429 (rate limited)

### `POST /api/auth/sign-up/email`
Create a new account with email and password.

**Request:**
```json
{ "name": "John Doe", "email": "user@example.com", "password": "SecurePass123" }
```
**Response 201:**
```json
{ "user": { "id": "...", "email": "...", "name": "..." }, "session": { "token": "..." } }
```
**Errors:** 400 (validation), 409 (email exists), 429

### `POST /api/auth/sign-in/google`
Initiate or handle Google OAuth callback.

**Response 302:** Redirect to Google OAuth consent screen  
**Errors:** 400 (missing state parameter)

### `POST /api/auth/sign-out`
Invalidate current session.

**Auth:** Required  
**Response 200:** `{ "success": true }`

### `GET /api/auth/me`
Get the currently authenticated user and profile.

**Auth:** Required  
**Response 200:**
```json
{ "user": { "id": "...", "email": "...", "name": "...", "role": "user" }, "profile": { "displayName": "...", "bio": "..." } }
```
**Errors:** 401

---

## Novel Endpoints

### `GET /api/novels`
List novels for the authenticated user.

**Auth:** Required  
**Query:** `?cursor=abc&limit=20&status=published&categoryId=xyz`  
**Response 200:**
```json
{ "data": [{ "id": "...", "title": "...", "status": "draft", "chapterCount": 5, "wordCount": 15000, "createdAt": 1718000000 }], "nextCursor": "def", "hasMore": true }
```

### `POST /api/novels`
Create a new novel.

**Auth:** Required  
**Rate Limit:** Standard  
**Request:** `{ "title": "...", "description": "...", "categoryId": "...", "language": "en", "tags": "fiction, fantasy" }`  
**Response 201:** `{ "id": "...", "title": "...", "status": "draft" }`

### `GET /api/novels/:id`
Get novel details including chapters summary.

**Auth:** Required  
**Response 200:** `{ "id": "...", "title": "...", "chapters": [...], "wordCount": 15000 }`

### `PUT /api/novels/:id`
Update novel metadata.

**Auth:** Required  
**Response 200:** `{ "id": "...", "title": "...", "updatedAt": 1718000000 }`

### `DELETE /api/novels/:id`
Soft-delete a novel.

**Auth:** Required  
**Response 200:** `{ "success": true }`

### `POST /api/novels/:id/publish`
Publish a novel (makes it publicly visible).

**Auth:** Required  
**Response 200:** `{ "id": "...", "status": "published", "publishedAt": 1718000000 }`

### `GET /api/novels/:id/chapters`
List all chapters for a novel, ordered by chapter number.

**Auth:** Required  
**Response 200:** `{ "data": [{ "id": "...", "title": "Chapter 1", "chapterNumber": 1, "wordCount": 3000 }] }`

---

## Chapter Endpoints

### `POST /api/chapters`
Create a new chapter in a novel.

**Auth:** Required  
**Request:** `{ "novelId": "...", "title": "Chapter 1", "content": "Once upon a time...", "chapterNumber": 1 }`  
**Response 201:** `{ "id": "...", "chapterNumber": 1 }`

### `GET /api/chapters/:id`
Get chapter content.

**Auth:** Required  
**Response 200:** `{ "id": "...", "title": "Chapter 1", "content": "...", "wordCount": 3000 }`

### `PUT /api/chapters/:id`
Update chapter content.

**Auth:** Required  
**Response 200:** `{ "id": "...", "updatedAt": 1718000000 }`

### `DELETE /api/chapters/:id`
Soft-delete a chapter.

**Auth:** Required  
**Response 200:** `{ "success": true }`

---

## TTS Endpoints

### `POST /api/tts/generate`
Submit a TTS generation job. ⚡ **Rate Limited: 15 RPM**

**Auth:** Required  
**Rate Limit:** TTS_LIMITER  
**Request:** `{ "text": "Text to convert to speech...", "novelId": "...", "chapterId": "...", "voiceCloneId": "...", "language": "en" }`  
**Response 202:** `{ "jobId": "...", "status": "queued", "estimatedSeconds": 15 }`  
**Errors:** 429 (rate limit exceeded, Retry-After: 60)

### `GET /api/tts/jobs`
List TTS jobs for the authenticated user.

**Auth:** Required  
**Query:** `?cursor=abc&limit=20&status=completed`  
**Response 200:** `{ "data": [{ "id": "...", "status": "completed", "characterCount": 500, "createdAt": 1718000000 }], "nextCursor": "def" }`

### `GET /api/tts/jobs/:id`
Get TTS job status.

**Auth:** Required  
**Response 200:** `{ "id": "...", "status": "processing", "progress": 60, "gcpRegion": "us-central1" }`

### `GET /api/tts/audio`
List audio files.

**Auth:** Required  
**Query:** `?cursor=abc&limit=20&novelId=xyz`  
**Response 200:** `{ "data": [{ "id": "...", "duration": 120, "format": "mp3", "expiresAt": 1718600000, "status": "active" }] }`

### `GET /api/tts/audio/:id/url`
Get a presigned download URL for audio file (15-minute expiry).

**Auth:** Required  
**Response 200:** `{ "url": "https://r2.cloudflarestorage.com/...", "expiresAt": 1718000900 }`

### `DELETE /api/tts/audio/:id`
Mark audio as deleted (immediate soft-delete, actual R2 deletion at next cron run).

**Auth:** Required  
**Response 200:** `{ "success": true }`

---

## Voice Clone Endpoints

### `POST /api/voice-clones`
Create a new voice clone. ⚡ **Rate Limited: 15 RPM**

**Auth:** Required  
**Rate Limit:** VOICE_CLONE_LIMITER  
**Request:** `{ "name": "My Voice", "description": "Natural speaking voice", "gender": "male", "accent": "american" }`  
**Response 201:** `{ "id": "...", "name": "My Voice", "status": "processing" }`

### `GET /api/voice-clones`
List user's voice clones.

**Auth:** Required  
**Response 200:** `{ "data": [{ "id": "...", "name": "My Voice", "status": "active", "sampleCount": 3 }] }`

### `GET /api/voice-clones/:id`
Get voice clone details + samples.

**Auth:** Required  
**Response 200:** `{ "id": "...", "name": "...", "status": "active", "samples": [{ "id": "...", "duration": 30 }] }`

### `PUT /api/voice-clones/:id`
Update voice clone metadata.

**Auth:** Required  
**Response 200:** `{ "id": "...", "name": "...", "updatedAt": 1718000000 }`

### `DELETE /api/voice-clones/:id`
Soft-delete voice clone.

**Auth:** Required  
**Response 200:** `{ "success": true }`

### `POST /api/voice-clones/:id/samples`
Upload a voice sample audio file. ⚡ **Rate Limited: 15 RPM**

**Auth:** Required  
**Request:** `multipart/form-data` with `audio` file field  
**Response 201:** `{ "id": "...", "duration": 30 }`

### `DELETE /api/voice-clones/:id/samples/:sampleId`
Delete a voice sample.

**Auth:** Required  
**Response 200:** `{ "success": true }`

---

## Billing Endpoints

### `GET /api/subscriptions`
Get current subscription + wallet info.

**Auth:** Required  
**Response 200:** `{ "subscription": { "plan": "creator", "status": "active", "periodEnd": 1718600000 }, "wallet": { "balance": 5000, "lifetimeCredits": 15000 } }`

### `POST /api/subscriptions/create`
Create or upgrade a subscription.

**Auth:** Required  
**Request:** `{ "plan": "pro", "paymentMethodId": "pm_..." }`  
**Response 200:** `{ "subscription": { "plan": "pro", "status": "active" } }`

### `POST /api/subscriptions/cancel`
Cancel active subscription (remains active until period end).

**Auth:** Required  
**Response 200:** `{ "subscription": { "plan": "pro", "status": "canceled", "canceledAt": 1718000000, "periodEnd": 1718600000 } }`

### `POST /api/billing/webhook/stripe`
Stripe webhook handler (signed payload).

**Auth:** Not required (signature verified via Stripe webhook secret)  
**Headers:** `stripe-signature: t=...`  
**Response 200:** `{ "received": true }`

### `GET /api/billing/invoices`
List billing invoices.

**Auth:** Required  
**Query:** `?cursor=abc&limit=20&status=paid`  
**Response 200:** `{ "data": [{ "id": "...", "amount": 1500, "status": "paid", "receiptUrl": "..." }] }`

---

## Admin Endpoints

### `GET /api/admin/users`
List all users (paginated). **Role:** admin

**Auth:** Required  
**Query:** `?cursor=abc&limit=20&role=user&search=joh&banned=false`  
**Response 200:** `{ "data": [{ "id": "...", "email": "...", "name": "...", "role": "user", "banned": false }] }`

### `GET /api/admin/users/:id`
Get full user details.

**Auth:** Required  
**Role:** admin  
**Response 200:** `{ "user": { ... }, "subscription": { ... }, "usage": { "ttsJobs": 45, "audioFiles": 12 } }`

### `PATCH /api/admin/users/:id`
Update user (ban, role change, etc).

**Auth:** Required  
**Role:** admin  
**Request:** `{ "banned": true, "banReason": "TOS violation" }`  
**Response 200:** `{ "user": { ... } }`

### `GET /api/admin/analytics`
Get platform analytics summary.

**Auth:** Required  
**Role:** admin  
**Response 200:** `{ "totalUsers": 1234, "totalNovels": 567, "totalTTSJobs": 8901, "storageUsedGB": 45.2, "mrrCents": 299900 }`

### `GET /api/admin/system/health`
System health check.

**Auth:** Required  
**Role:** admin  
**Response 200:** `{ "status": "healthy", "turso": "connected", "r2": "accessible", "kv": "accessible", "uptime": 172800 }`

---

## Categories

### `GET /api/categories`
List all categories (public, no auth required).

**Response 200:** `{ "data": [{ "id": "...", "name": "Fantasy", "slug": "fantasy", "novelCount": 42 }] }`

### `POST /api/categories`
Create a new category. **Role:** admin

**Auth:** Required  
**Request:** `{ "name": "Science Fiction", "slug": "science-fiction", "description": "Sci-fi novels" }`  
**Response 201:** `{ "id": "...", "name": "Science Fiction" }`

## Health

### `GET /api/health`
Basic health check (no auth).

**Response 200:** `{ "status": "ok", "timestamp": 1718000000 }`

---

## Rate Limit Headers

All responses include:
- `X-RateLimit-Limit`: Maximum requests per window
- `X-RateLimit-Remaining`: Requests remaining in current window
- `X-RateLimit-Reset`: Unix timestamp when window resets
- `Retry-After`: Seconds to wait (only on 429 responses)

## Error Response Format

All errors follow this envelope:
```json
{
  "error": {
    "code": "BAD_REQUEST | UNAUTHORIZED | FORBIDDEN | NOT_FOUND | CONFLICT | RATE_LIMITED | INTERNAL_ERROR",
    "message": "Human-readable error description",
    "details": {}
  }
}
```
