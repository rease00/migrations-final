# Admin Endpoints

**Base Path:** `/api/v2/admin`
**Handler:** `api.v2.admin.ts`
**Worker:** Cloudflare Pages Function (React Router v7)

## Overview

Admin operations: platform analytics, user management, audit logging, support oversight. All endpoints require admin (super_admin, support, or billing_admin) RBAC permissions.

## Rate Limits

| Limiter | Rate | Scope |
|---------|------|-------|
| ADMIN_LIMITER | 30 req/min | Per-admin |

## Endpoints

| Method | Path | Auth | Role | Description |
|--------|------|------|------|-------------|
| GET | `/api/v2/admin` | Bearer JWT | Admin | Domain check / status |
| GET | `/api/v2/admin/dashboard/summary` | Bearer JWT | Admin | Platform dashboard summary |
| GET | `/api/v2/admin/users` | Bearer JWT | Admin | List all users (paginated) |
| GET | `/api/v2/admin/users/{uid}` | Bearer JWT | Admin | Get user details |
| POST | `/api/v2/admin/users/{uid}` | Bearer JWT | Admin | Update user (ban, role) |
| GET | `/api/v2/admin/audit-log` | Bearer JWT | Admin | View audit events |
| GET | `/api/v2/admin/support` | Bearer JWT | Admin/Support | View support conversations |

## RBAC Permissions

| Role | Permissions |
|------|-------------|
| super_admin | ALL permissions (users.read/write, billing, analytics, audit, rbac, support, etc.) |
| support | users.read, support.read/reply, audit.read |
| billing_admin | billing.read/write, coupons.read/write, users.read |

## Sequence Diagram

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
  Worker->>DB: SELECT transactions
  Worker->>DB: SELECT voice_clone_jobs
  Worker->>DB: SELECT audio_novel_jobs
  DB-->>Worker: aggregated data
  Worker->>Worker: compute revenue, failures, backlog
  Worker-->>Admin: 200 { summary }
```
