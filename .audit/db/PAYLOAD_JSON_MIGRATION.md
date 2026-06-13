# Payload JSON → Typed Columns Migration Plan

> Created: 2026-06-11 | Phase 5a

## Overview

The schema at `shared/schema.ts` uses `payloadJson: text('payload_json')` columns extensively as a catch-all JSON data store. Some tables have been partially migrated with typed columns alongside `payloadJson`; others remain fully dependent on `payloadJson`.

**Total `payloadJson` columns found: 23**

---

## Inventory

### Group A: Typed Columns Exist + payloadJson Retained (Partially Migrated)

These tables have typed columns for queried fields but still fall back to `payloadJson` for less-common data. **Migration status: HYBRID — new writes should use typed columns.**

| Table | Typed Columns | Still Writing payloadJson? | Priority |
|-------|--------------|---------------------------|----------|
| `account_profiles` | uid, userId, displayName, email, status | **YES** — multiple writes in `api.v2.account.ts` | HIGH |
| `account_entitlements` | uid, plan, status, monthlyVfLimit, monthlyTextLimit, ttsRpm | **YES** — writes in `api.v2.billing.ts`, `billing/service.ts`, `account/service.ts` | HIGH |
| `admin_records` | recordId, collection | **YES** — writes in `api.v2.admin.ts` | MED |
| `admin_rbac_assignments` | uid, role, permissions, grantedBy | **YES** — writes in `api.v2.admin.ts` | MED |
| `admin_config` | configKey, value, description | **YES** — writes in `api.v2.admin.ts` | MED |
| `admin_audit_events` | eventId, sequence, ts, actorUid, action, resourceType, subjectUid | **YES** — writes in `api.v2.admin.ts` | LOW |
| `billing_stripe_customers` | customerId, uid, email, name, status, paymentMethodId, metadata | **YES** — writes in `billing/service.ts` | MED |
| `billing_coupons` | code, type, value, maxRedemptions, currentRedemptions, status | **YES** — writes in `api.v2.admin.ts`, `api.v2.billing.ts` | LOW |
| `billing_coupon_redemptions` | redemptionId, uid, couponCode, creditedVf, channel, status, metadata | **YES** — writes in `billing/service.ts` | LOW |
| `billing_wallet_transactions` | transactionId, uid, type, amount, currency, description, status, stripePaymentIntentId, metadata | **YES** — writes in `billing/service.ts` | LOW |
| `billing_operations` | id, uid, type, status, amount, description | **YES** — writes in `billing/service.ts` | LOW |
| `billing_webhook_events` | id, stripeEventId, type, status, processedAt | **YES** — writes in `billing/service.ts` | LOW |
| `studio_sessions` | id, uid, type, status, name | **YES** — writes in `api.v2.studio.ts` | LOW |
| `studio_character_presets` | id, uid, name, voiceId, model, engine | **YES** — writes in `api.v2.studio.ts` | LOW |
| `library_books_cache` | id, source, fetchedAt, ttlSeconds | Potentially | LOW |
| `library_reader_sessions` | sessionId, uid, bookId | Potentially | LOW |
| `voice_clone_jobs` | id, ownerUid, status | **YES** — writes in `api.v2.voiceClone.ts` | LOW |
| `domain_jobs` | id, uid, type, status, errorMessage | **YES** — writes in `workers/tts-consumer.ts` | LOW |
| `published_imports` | id, uid, source, status, errorMessage | Potentially | LOW |

### Group B: No Typed Columns for JSON Data (Fully Dependent on payloadJson)

These tables MUST be migrated to typed columns to eliminate the jsonTable anti-pattern.

| Table | Existing Columns | Migration Priority | Notes |
|-------|-----------------|-------------------|-------|
| `account_notification_inbox` | notificationId (PK), uid, payloadJson | **MEDIUM** | Comment says "Redesigned: payloadJson contains standard notifications" — needs typed columns for noticeType, title, body, priority |
| `account_support_messages` | messageId (PK), conversationId, uid, payloadJson | **MEDIUM** | Support messages stored entirely in payloadJson — needs typed columns for fromType, text, createdAt |
| `account_characters` | uid, charId (composite PK), payloadJson | **LOW** | Character data in payloadJson |
| `library_reader_progress` | uid, bookId (composite PK), payloadJson | **MEDIUM** | Reader progress in payloadJson — needs typed columns for position, percentage, lastReadAt |
| `audio_novel_jobs` | id (PK), uid, payloadJson, status, batchJobId | **LOW** | Job payload in payloadJson |
| `agreements` | agreement_id (PK), uid, payload_json, created_at | **LOW** | Dynamic DDL (created via raw SQL) — should be added to schema |
| `admin_records` | recordId, collection (composite PK), payloadJson | **MEDIUM** | Generic KV store; consider replacing with typed admin tables |

---

## Migration Strategy

### Phase 1: Stop payloadJson Writes (Group A — HIGH priority)
For tables that already have typed columns, stop writing to `payloadJson` and use typed columns instead. Retain `payloadJson` reads for backward compatibility until data is backfilled.

### Phase 2: Add Typed Columns (Group B)
For Group B tables, define typed columns in `shared/schema.ts` and create a Drizzle migration.

### Phase 3: Backfill Data
SQL to copy `json_extract(payload_json, '$.field')` values into typed columns.

### Phase 4: Drop payloadJson Columns
After all code paths are migrated, remove `payloadJson` columns and `default()` values.

---

## Code Locations Still Writing to payloadJson

### account_profiles (`accountProfiles`)
| File | Lines | Action |
|------|-------|--------|
| `frontend/app/routes/api.v2.account.ts` | 310, 328, 333, 1106-1107, 1178-1179 | STOP — write to `users` typed columns instead |
| `frontend/src/server/account/service.ts` | 436, 441 | STOP — write to `users` typed columns instead |

### account_entitlements (`accountEntitlements`)
| File | Lines | Action |
|------|-------|--------|
| `frontend/app/routes/api.v2.billing.ts` | 218, 224, 276, 282, 1043 | STOP — write typed columns (plan, status, monthlyVfLimit, etc.) |
| `frontend/src/server/billing/service.ts` | 226, 232, 277, 284, 306, 313, 767, 773, 792, 810 | STOP — write typed columns |
| `frontend/src/server/account/service.ts` | 521+ | STOP — write typed columns |

### Generic upsert helper (`api.v2.billing.ts` lines 270-330)
The `upsertBillingTable` helper writes `payloadJson` generically for any billing table. This needs to be refactored to write typed columns per table.

### admin_records / admin_rbac_assignments / admin_config / admin_audit_events
| File | Lines | Action |
|------|-------|--------|
| `frontend/app/routes/api.v2.admin.ts` | 142, 146, 247, 257, 675, 687, 738, 742, 762, 766 | STOP — use typed columns |

### voice_clone_jobs
| File | Lines | Action |
|------|-------|--------|
| `frontend/app/routes/api.v2.voiceClone.ts` | 64, 71 | STOP — use typed columns (id, ownerUid, status) |

### studio_sessions / studio_character_presets
| File | Lines | Action |
|------|-------|--------|
| `frontend/app/routes/api.v2.studio.ts` | 735, 742 | STOP — use typed columns |

### domain_jobs / audio_novel_jobs
| File | Lines | Action |
|------|-------|--------|
| `frontend/src/server/workers/tts-consumer.ts` | 44, 229, 233 | STOP — use typed columns |
| `frontend/src/server/services/vf-service.ts` | 28, 33 | STOP — use typed columns |
