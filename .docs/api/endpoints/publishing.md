# Publishing Endpoints

**Base Path:** `/api/v2/publishing`
**Handler:** `api.v2.publishing.ts`
**Worker:** Cloudflare Pages Function (React Router v7)

## Overview

Book publishing workflow: import content (text, PDF, image with OCR), create and manage published books and chapters.

## Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/v2/publishing/books` | Bearer JWT | List published books |
| POST | `/api/v2/publishing/books` | Bearer JWT | Create published book |
| GET | `/api/v2/publishing/books/{bookId}` | Bearer JWT | Get book details |
| PUT | `/api/v2/publishing/books/{bookId}` | Bearer JWT | Update book |
| DELETE | `/api/v2/publishing/books/{bookId}` | Bearer JWT | Delete book |
| POST | `/api/v2/publishing/import` | Bearer JWT | Import content (text/pdf/image) |

## Zod Schemas

| Schema | Used By | File |
|--------|---------|------|
| `PublishBookSchema` | POST `/api/v2/publishing/books` | `requestSchemas.ts` |
| `PublishImportSchema` | POST `/api/v2/publishing/import` | `requestSchemas.ts` |

## Sequence Diagram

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
      Worker->>Vertex: POST gemini-2.5-flash:generateContent
      Vertex-->>Worker: extracted text
    end
  else Image Import (OCR)
    Worker->>Vertex: POST gemini-2.5-flash:generateContent
    Vertex-->>Worker: extracted text
  end
  Worker->>Worker: split text into chapters
  DB-->>Worker: import saved
  Worker-->>Client: 200 { importId, chapters[] }
```
