# Library Endpoints

**Base Path:** `/api/v2/library`
**Handler:** `api.v2.library.ts`
**Worker:** Cloudflare Pages Function (React Router v7)

## Overview

Book library: browse/search books, manage reader progress, reading sessions, and preferences. Integrates with Gutendex API for public domain books.

## Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/v2/library/books` | Bearer JWT | Search/browse books |
| POST | `/api/v2/library/progress` | Bearer JWT | Update reader reading progress |
| GET | `/api/v2/library/progress/{bookId}` | Bearer JWT | Get reader progress for a book |
| POST | `/api/v2/library/sessions` | Bearer JWT | Create/update reading session |
| POST | `/api/v2/library/preferences` | Bearer JWT | Update reader preferences |

## Sequence Diagram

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
