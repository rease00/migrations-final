# Phase 3 — Database & Payment Optimization: Detailed Implementation Plan

> **Generated**: 2026-06-22  
> **Target**: V-Flow AI Production SaaS  
> **Estimated total**: ~8–12 hours (spread across 3 days)  
> **Risk**: Medium (schema changes involve data migration; payment changes affect revenue)

---

## Table of Contents

1. [Item 1: Migrate payloadJson → Typed Columns (Top 10 Tables)](#item-1-migrate-payloadjson--typed-columns)
2. [Item 2: Build Razorpay Subscription Lifecycle Endpoints](#item-2-razorpay-subscription-lifecycle-endpoints)
3. [Item 3: Create Razorpay Database Schema](#item-3-razorpay-database-schema)
4. [Item 4: Delete Stripe Schema](#item-4-delete-stripe-schema)
5. [Execution Order & Dependencies](#execution-order--dependencies)
6. [Rollback Plan](#rollback-plan)

---

## Item 1: Migrate payloadJson → Typed Columns (Top 10 Tables)

### Objective
Extract all queryable fields from `payload_json` JSON blobs into dedicated typed columns across the 10 highest-impact tables, using the SQLite expand-contract pattern.

### Background
Past migrations (0003, 0004) partially added typed columns to `account_profiles`, `account_entitlements`, and `voice_clone_jobs`. These 10 tables still have `payload_json` containing fields that are read via `json_extract()` or parsed in application code. The goal is to type the most-queried fields and establish a double-write pattern (typed columns + payload_json) for backward compat, then eventually drop payload_json.

### Phase 1A: Schema Analysis — What's Currently in payloadJson

#### Table 1: `account_profiles` — payload_json contains `billingProfile`
- **Current typed cols**: `uid`, `user_id`, `display_name`, `email`, `status`, `created_at`, `updated_at`
- **payload_json stores**: `billingProfile` object with `{ razorpayCustomerId?, stripeCustomerId?, introOfferClaimed?, phone?, address?, timezone? }`
- **Priority**: HIGH — queried on every billing request

#### Table 2: `account_entitlements` — payload_json is THE primary store
- **Current typed cols**: `uid`, `plan`, `status`, `monthly_vf_limit`, `monthly_text_limit`, `tts_rpm`, `created_at`, `updated_at`
- **payload_json stores**: `stripeCustomerId`, `razorpayCustomerId`, `subscriptionId`, `earlyAccess`, `paidVfBalance`, `vcPaidBalance`, `vcFreeBalance`, `vcSpendableBalance`, `tokenPackDiscountPercent`, `vcTokenPackDiscountPercent`, `billingCountry`, `currencyMode`, `introOfferApplied`, `updatedAt`
- **Priority**: CRITICAL — all billing operations read/write this via `readAccountEntitlements` / `writeAccountEntitlements`

#### Table 3: `studio_sessions` — payload_json contains session settings
- **Current typed cols**: `id`, `uid`, `type`, `status`, `name`, `created_at`, `updated_at`
- **payload_json stores**: `{ settings: { ... }, audioSettings: { ... }, playbackSettings: { ... }, lastPosition?, metadata? }`
- **Priority**: MEDIUM — read on every studio page load

#### Table 4: `studio_character_presets` — payload_json contains voice settings
- **Current typed cols**: `id`, `uid`, `name`, `voice_id`, `model`, `engine`, `created_at`, `updated_at`
- **payload_json stores**: `{ pitch?, speed?, emphasis?, style?, pauseSettings?, emotion?, voiceParams: { ... } }`
- **Priority**: MEDIUM — applied on every TTS generation

#### Table 5: `voice_clone_jobs` — payload_json contains job params
- **Current typed cols**: `id`, `owner_uid`, `status`, `created_at`, `updated_at`
- **payload_json stores**: `{ audioFileUrl?, audioFileName?, targetSpeakerName?, gender?, cloneModel?, options: { ... }, result: { voiceId?, downloadUrl? }, error? }`
- **Priority**: HIGH — queried by status/job-type in dashboard

#### Table 6: `domain_jobs` — payload_json contains job data
- **Current typed cols**: `id`, `uid`, `type`, `status`, `error_message`, `created_at`, `completed_at`, `updated_at`
- **payload_json stores**: `{ input?: {}, output?: {}, progress?: number, metadata?: {} }`
- **Priority**: MEDIUM — read on admin/job pages

#### Table 7: `billing_operations` — payload_json contains op metadata
- **Current typed cols**: `id`, `uid`, `type`, `status`, `amount`, `description`, `created_at`, `updated_at`
- **payload_json stores**: `{ provider?: "razorpay"|"stripe", operationId?: string, request?: {}, response?: {}, error?: string, refundAmount?: number }`
- **Priority**: MEDIUM — audit trail

#### Table 8: `billing_wallet_transactions` — payload_json contains txn metadata
- **Current typed cols**: `transaction_id`, `uid`, `type`, `amount`, `currency`, `description`, `status`, `stripe_payment_intent_id`, `metadata`, `created_at`, `updated_at`
- **payload_json stores**: `{ kind?, bucket?, reason?, provider?, paymentId?, refundId?, gatewayResponse?, notes? }`
- **Priority**: HIGH — queried for wallet transaction history

#### Table 9: `admin_config` — payload_json contains config metadata
- **Current typed cols**: `config_key`, `value`, `description`, `created_at`, `updated_at`
- **payload_json stores**: `{ type?: string, category?: string, tags?: string[], version?: number }`
- **Priority**: LOW — rarely queried beyond key/value

#### Table 10: `voices` — metadata_json contains voice metadata
- **Current typed cols**: `id`, `user_id`, `name`, `description`, `gender`, `accent`, `audio_sample_url`, `is_cloned`, `engine`, `provider`, `created_at`, `updated_at`
- **metadata_json stores**: `{ age?, language?, tags?: string[], previewUrl?, voiceCharacteristics?: {}, usageCount?, rating? }`
- **Priority**: MEDIUM — read on voice selection screens

### Phase 1B: Migration SQL — Migration 0011 (expand-contract)

**File**: `frontend/drizzle/migrations/0011_payload_json_typed_columns.sql`

```sql
-- Migration 0011: Add typed columns for commonly-queried fields in payload_json
-- Uses expand-contract pattern: ADD typed columns → backfill → (future) drop payload_json
-- 
-- IMPORTANT: All ALTER TABLE ADD COLUMN statements are idempotent thanks to
-- IF NOT EXISTS checks via application code. Since SQLite doesn't support
-- IF NOT EXISTS for ALTER TABLE ADD COLUMN, we catch "duplicate column" errors.

-- ────────────────────────────────────────────────────────────
-- 1. account_profiles — typed columns for billingProfile
-- ────────────────────────────────────────────────────────────
ALTER TABLE `account_profiles` ADD COLUMN `razorpay_customer_id` text;
--> statement-breakpoint
ALTER TABLE `account_profiles` ADD COLUMN `phone` text;
--> statement-breakpoint
ALTER TABLE `account_profiles` ADD COLUMN `country` text;
--> statement-breakpoint
ALTER TABLE `account_profiles` ADD COLUMN `timezone` text;
--> statement-breakpoint

-- ────────────────────────────────────────────────────────────
-- 2. account_entitlements — typed columns for wallet balances & billing refs
-- ────────────────────────────────────────────────────────────
ALTER TABLE `account_entitlements` ADD COLUMN `razorpay_customer_id` text;
--> statement-breakpoint
ALTER TABLE `account_entitlements` ADD COLUMN `razorpay_subscription_id` text;
--> statement-breakpoint
ALTER TABLE `account_entitlements` ADD COLUMN `paid_vf_balance` integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE `account_entitlements` ADD COLUMN `vc_paid_balance` integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE `account_entitlements` ADD COLUMN `vc_free_balance` integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE `account_entitlements` ADD COLUMN `vc_spendable_balance` integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE `account_entitlements` ADD COLUMN `token_pack_discount_percent` integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE `account_entitlements` ADD COLUMN `vc_token_pack_discount_percent` integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE `account_entitlements` ADD COLUMN `early_access` integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE `account_entitlements` ADD COLUMN `billing_country` text;
--> statement-breakpoint
ALTER TABLE `account_entitlements` ADD COLUMN `currency_mode` text;
--> statement-breakpoint
ALTER TABLE `account_entitlements` ADD COLUMN `intro_offer_applied` integer NOT NULL DEFAULT 0;
--> statement-breakpoint

-- ────────────────────────────────────────────────────────────
-- 3. studio_sessions — typed columns for session settings
-- ────────────────────────────────────────────────────────────
ALTER TABLE `studio_sessions` ADD COLUMN `settings_json` text NOT NULL DEFAULT '{}';
--> statement-breakpoint

-- ────────────────────────────────────────────────────────────
-- 4. studio_character_presets — typed columns for voice params
-- ────────────────────────────────────────────────────────────
ALTER TABLE `studio_character_presets` ADD COLUMN `pitch` real;
--> statement-breakpoint
ALTER TABLE `studio_character_presets` ADD COLUMN `speed` real;
--> statement-breakpoint
ALTER TABLE `studio_character_presets` ADD COLUMN `emphasis` text;
--> statement-breakpoint
ALTER TABLE `studio_character_presets` ADD COLUMN `emotion` text;
--> statement-breakpoint
ALTER TABLE `studio_character_presets` ADD COLUMN `voice_params_json` text NOT NULL DEFAULT '{}';
--> statement-breakpoint

-- ────────────────────────────────────────────────────────────
-- 5. voice_clone_jobs — typed columns for commonly-queried job params
-- ────────────────────────────────────────────────────────────
ALTER TABLE `voice_clone_jobs` ADD COLUMN `target_name` text;
--> statement-breakpoint
ALTER TABLE `voice_clone_jobs` ADD COLUMN `gender` text;
--> statement-breakpoint
ALTER TABLE `voice_clone_jobs` ADD COLUMN `clone_model` text;
--> statement-breakpoint
ALTER TABLE `voice_clone_jobs` ADD COLUMN `audio_file_url` text;
--> statement-breakpoint
ALTER TABLE `voice_clone_jobs` ADD COLUMN `result_voice_id` text;
--> statement-breakpoint
ALTER TABLE `voice_clone_jobs` ADD COLUMN `error_message` text;
--> statement-breakpoint
ALTER TABLE `voice_clone_jobs` ADD COLUMN `progress` integer DEFAULT 0;
--> statement-breakpoint

-- ────────────────────────────────────────────────────────────
-- 6. domain_jobs — typed columns for job results
-- ────────────────────────────────────────────────────────────
ALTER TABLE `domain_jobs` ADD COLUMN `progress` integer DEFAULT 0;
--> statement-breakpoint
ALTER TABLE `domain_jobs` ADD COLUMN `input_json` text NOT NULL DEFAULT '{}';
--> statement-breakpoint
ALTER TABLE `domain_jobs` ADD COLUMN `output_json` text NOT NULL DEFAULT '{}';
--> statement-breakpoint

-- ────────────────────────────────────────────────────────────
-- 7. billing_operations — typed columns for provider refs
-- ────────────────────────────────────────────────────────────
ALTER TABLE `billing_operations` ADD COLUMN `provider` text;
--> statement-breakpoint
ALTER TABLE `billing_operations` ADD COLUMN `provider_operation_id` text;
--> statement-breakpoint
ALTER TABLE `billing_operations` ADD COLUMN `error_message` text;
--> statement-breakpoint

-- ────────────────────────────────────────────────────────────
-- 8. billing_wallet_transactions — typed columns for wallet fields
-- ────────────────────────────────────────────────────────────
ALTER TABLE `billing_wallet_transactions` ADD COLUMN `kind` text;
--> statement-breakpoint
ALTER TABLE `billing_wallet_transactions` ADD COLUMN `bucket` text;
--> statement-breakpoint
ALTER TABLE `billing_wallet_transactions` ADD COLUMN `reason` text;
--> statement-breakpoint
ALTER TABLE `billing_wallet_transactions` ADD COLUMN `provider` text NOT NULL DEFAULT 'razorpay';
--> statement-breakpoint
ALTER TABLE `billing_wallet_transactions` ADD COLUMN `provider_payment_id` text;
--> statement-breakpoint
ALTER TABLE `billing_wallet_transactions` ADD COLUMN `provider_refund_id` text;
--> statement-breakpoint

-- ────────────────────────────────────────────────────────────
-- 9. admin_config — typed columns for config metadata
-- ────────────────────────────────────────────────────────────
ALTER TABLE `admin_config` ADD COLUMN `config_type` text;
--> statement-breakpoint
ALTER TABLE `admin_config` ADD COLUMN `config_category` text;
--> statement-breakpoint
ALTER TABLE `admin_config` ADD COLUMN `config_version` integer DEFAULT 1;
--> statement-breakpoint

-- ────────────────────────────────────────────────────────────
-- 10. voices — typed columns for commonly-queried voice metadata
-- ────────────────────────────────────────────────────────────
ALTER TABLE `voices` ADD COLUMN `language` text;
--> statement-breakpoint
ALTER TABLE `voices` ADD COLUMN `age_group` text;
--> statement-breakpoint
ALTER TABLE `voices` ADD COLUMN `usage_count` integer DEFAULT 0;
--> statement-breakpoint
ALTER TABLE `voices` ADD COLUMN `rating` real;
--> statement-breakpoint
ALTER TABLE `voices` ADD COLUMN `tags_json` text NOT NULL DEFAULT '[]';
--> statement-breakpoint

-- ────────────────────────────────────────────────────────────
-- 11. Add indexes for new typed columns
-- ────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS `idx_account_entitlements_plan_status` ON `account_entitlements` (`plan`, `status`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_account_entitlements_razorpay_customer` ON `account_entitlements` (`razorpay_customer_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_voice_clone_jobs_target_name` ON `voice_clone_jobs` (`target_name`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_voice_clone_jobs_gender` ON `voice_clone_jobs` (`gender`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_billing_operations_provider` ON `billing_operations` (`provider`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_billing_wallet_transactions_kind` ON `billing_wallet_transactions` (`kind`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_billing_wallet_transactions_provider` ON `billing_wallet_transactions` (`provider`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_voices_language` ON `voices` (`language`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_voices_age_group` ON `voices` (`age_group`);
--> statement-breakpoint
```

### Phase 1C: Backfill Script

**File**: `frontend/scripts/backfill-payload-json-columns.mjs`

```javascript
/**
 * Backfill script: populates new typed columns from existing payload_json data.
 *
 * Run AFTER migration 0011 has been applied.
 *
 * Usage: node scripts/backfill-payload-json-columns.mjs
 *
 * This script reads each table's payload_json, extracts known fields,
 * and UPDATEs the corresponding typed column. Uses batched transactions
 * (100 rows per batch) to avoid overwhelming the DB.
 */

import { createClient } from "@libsql/client";
import { config } from "dotenv";
config({ path: ".env.local" });

const TURSO_DB_URL = process.env.TURSO_DB_URL;
const TURSO_DB_TOKEN = process.env.TURSO_DB_TOKEN;

if (!TURSO_DB_URL || !TURSO_DB_TOKEN) {
  console.error("Missing TURSO_DB_URL or TURSO_DB_TOKEN in .env.local");
  process.exit(1);
}

const db = createClient({ url: TURSO_DB_URL, authToken: TURSO_DB_TOKEN });
const BATCH_SIZE = 100;

async function backfillTable({ table, idCol, jsonCol, mappings, timestampCol }) {
  console.log(`\n📦 Backfilling ${table}...`);
  let offset = 0;
  let totalUpdated = 0;

  while (true) {
    const rows = await db.execute({
      sql: `SELECT ${idCol}, ${jsonCol}${timestampCol ? `, ${timestampCol}` : ""} FROM ${table} LIMIT ? OFFSET ?`,
      args: [BATCH_SIZE, offset],
    });

    if (rows.rows.length === 0) break;

    for (const row of rows.rows) {
      const idVal = row[idCol];
      let payload;
      try {
        payload = JSON.parse(row[jsonCol]);
      } catch {
        continue; // skip rows with invalid JSON
      }
      if (!payload || Object.keys(payload).length === 0) continue;

      const setClauses = [];
      const setArgs = [];

      for (const [jsonPath, colName] of Object.entries(mappings)) {
        const val = getNestedValue(payload, jsonPath);
        if (val !== undefined && val !== null) {
          setClauses.push(`"${colName}" = ?`);
          setArgs.push(val);
        }
      }

      if (setClauses.length === 0) continue;

      if (timestampCol) {
        setClauses.push(`"${timestampCol}" = ?`);
        setArgs.push(new Date().toISOString());
      }

      setArgs.push(idVal);
      await db.execute({
        sql: `UPDATE ${table} SET ${setClauses.join(", ")} WHERE ${idCol} = ?`,
        args: setArgs,
      });
      totalUpdated++;
    }

    offset += BATCH_SIZE;
    console.log(`  → Processed ${offset} rows, updated ${totalUpdated} so far`);
  }

  console.log(`  ✅ ${table}: ${totalUpdated} rows updated`);
}

function getNestedValue(obj, path) {
  return path.split(".").reduce((acc, part) => (acc ? acc[part] : undefined), obj);
}

async function main() {
  console.log("🚀 Starting payload_json backfill migration...\n");

  // 1. account_profiles: billingProfile fields
  await backfillTable({
    table: "account_profiles",
    idCol: "uid",
    jsonCol: "payload_json",
    timestampCol: "updated_at",
    mappings: {
      "billingProfile.razorpayCustomerId": "razorpay_customer_id",
      "billingProfile.phone": "phone",
      "billingProfile.country": "country",
      "billingProfile.timezone": "timezone",
    },
  });

  // 2. account_entitlements: wallet + billing refs
  await backfillTable({
    table: "account_entitlements",
    idCol: "uid",
    jsonCol: "payload_json",
    timestampCol: "updated_at",
    mappings: {
      "razorpayCustomerId": "razorpay_customer_id",
      "subscriptionId": "razorpay_subscription_id",
      "paidVfBalance": "paid_vf_balance",
      "vcPaidBalance": "vc_paid_balance",
      "vcFreeBalance": "vc_free_balance",
      "vcSpendableBalance": "vc_spendable_balance",
      "tokenPackDiscountPercent": "token_pack_discount_percent",
      "vcTokenPackDiscountPercent": "vc_token_pack_discount_percent",
      "earlyAccess": "early_access",
      "billingCountry": "billing_country",
      "currencyMode": "currency_mode",
      "introOfferApplied": "intro_offer_applied",
    },
  });

  // 3. studio_sessions: settings_json
  await backfillTable({
    table: "studio_sessions",
    idCol: "id",
    jsonCol: "payload_json",
    timestampCol: "updated_at",
    mappings: {
      "settings": "settings_json",
    },
  });

  // 4. studio_character_presets: voice params
  await backfillTable({
    table: "studio_character_presets",
    idCol: "id",
    jsonCol: "payload_json",
    timestampCol: "updated_at",
    mappings: {
      "pitch": "pitch",
      "speed": "speed",
      "emphasis": "emphasis",
      "emotion": "emotion",
      "voiceParams": "voice_params_json",
    },
  });

  // 5. voice_clone_jobs: job params
  await backfillTable({
    table: "voice_clone_jobs",
    idCol: "id",
    jsonCol: "payload_json",
    timestampCol: "updated_at",
    mappings: {
      "targetSpeakerName": "target_name",
      "gender": "gender",
      "cloneModel": "clone_model",
      "audioFileUrl": "audio_file_url",
      "result.voiceId": "result_voice_id",
      "error": "error_message",
      "progress": "progress",
    },
  });

  // 6. domain_jobs: input/output
  await backfillTable({
    table: "domain_jobs",
    idCol: "id",
    jsonCol: "payload_json",
    timestampCol: "updated_at",
    mappings: {
      "progress": "progress",
      "input": "input_json",
      "output": "output_json",
    },
  });

  // 7. billing_operations: provider refs
  await backfillTable({
    table: "billing_operations",
    idCol: "id",
    jsonCol: "payload_json",
    timestampCol: "updated_at",
    mappings: {
      "provider": "provider",
      "operationId": "provider_operation_id",
      "error": "error_message",
    },
  });

  // 8. billing_wallet_transactions: wallet fields
  await backfillTable({
    table: "billing_wallet_transactions",
    idCol: "transaction_id",
    jsonCol: "payload_json",
    timestampCol: "updated_at",
    mappings: {
      "kind": "kind",
      "bucket": "bucket",
      "reason": "reason",
      "provider": "provider",
      "paymentId": "provider_payment_id",
      "refundId": "provider_refund_id",
    },
  });

  // 9. admin_config: config metadata
  await backfillTable({
    table: "admin_config",
    idCol: "config_key",
    jsonCol: "payload_json",
    timestampCol: "updated_at",
    mappings: {
      "type": "config_type",
      "category": "config_category",
      "version": "config_version",
    },
  });

  // 10. voices: metadata_json → typed columns
  await backfillTable({
    table: "voices",
    idCol: "id",
    jsonCol: "metadata_json",
    timestampCol: "updated_at",
    mappings: {
      "language": "language",
      "age": "age_group",
      "usageCount": "usage_count",
      "rating": "rating",
      "tags": "tags_json",
    },
  });

  console.log("\n🎉 Backfill complete!");
  await db.close();
}

main().catch((err) => {
  console.error("Backfill failed:", err);
  process.exit(1);
});
```

### Phase 1D: Drizzle Schema Updates

**File**: `frontend/src/shared/schema.ts`

For each of the 10 tables, add the new typed column definitions. Here's the pattern for the most critical ones:

#### accountProfiles — add typed columns
```typescript
export const accountProfiles = sqliteTable("account_profiles", {
  uid: text("uid").primaryKey().notNull().references(() => users.uid, { onDelete: "cascade" }),
  userId: text("user_id"),
  displayName: text("display_name"),
  email: text("email"),
  status: text("status").default("pending"),
  // NEW typed columns (extracted from payload_json.billingProfile)
  razorpayCustomerId: text("razorpay_customer_id"),
  phone: text("phone"),
  country: text("country"),
  timezone: text("timezone"),
  // Legacy — kept for backward compat during migration
  payloadJson: text("payload_json").notNull().default("{}"),
  createdAt: timestamp("created_at"),
  updatedAt: timestamp("updated_at").notNull(),
});
```

#### accountEntitlements — add typed columns
```typescript
export const accountEntitlements = sqliteTable("account_entitlements", {
  uid: text("uid").primaryKey().notNull().references(() => users.uid, { onDelete: "cascade" }),
  plan: text("plan").default("free"),
  status: text("status").default("active"),
  monthlyVfLimit: integer("monthly_vf_limit").default(0),
  monthlyTextLimit: integer("monthly_text_limit").default(100000),
  ttsRpm: integer("tts_rpm").default(15),
  // NEW typed columns (extracted from payload_json)
  razorpayCustomerId: text("razorpay_customer_id"),
  razorpaySubscriptionId: text("razorpay_subscription_id"),
  paidVfBalance: integer("paid_vf_balance").default(0).notNull(),
  vcPaidBalance: integer("vc_paid_balance").default(0).notNull(),
  vcFreeBalance: integer("vc_free_balance").default(0).notNull(),
  vcSpendableBalance: integer("vc_spendable_balance").default(0).notNull(),
  tokenPackDiscountPercent: integer("token_pack_discount_percent").default(0).notNull(),
  vcTokenPackDiscountPercent: integer("vc_token_pack_discount_percent").default(0).notNull(),
  earlyAccess: integer("early_access", { mode: "boolean" }).default(false),
  billingCountry: text("billing_country"),
  currencyMode: text("currency_mode"),
  introOfferApplied: integer("intro_offer_applied", { mode: "boolean" }).default(false),
  // Legacy
  payloadJson: text("payload_json").notNull().default("{}"),
  createdAt: timestamp("created_at"),
  updatedAt: timestamp("updated_at").notNull(),
});
```

#### voiceCloneJobs — add typed columns
```typescript
export const voiceCloneJobs = sqliteTable("voice_clone_jobs", {
  id: text("id").primaryKey().notNull(),
  ownerUid: text("owner_uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
  status: text("status").notNull().default("queued"),
  // NEW typed columns
  targetName: text("target_name"),
  gender: text("gender"),
  cloneModel: text("clone_model"),
  audioFileUrl: text("audio_file_url"),
  resultVoiceId: text("result_voice_id"),
  errorMessage: text("error_message"),
  progress: integer("progress").default(0),
  // Legacy
  payloadJson: text("payload_json").notNull().default("{}"),
  createdAt: timestamp("created_at").notNull(),
  updatedAt: timestamp("updated_at").notNull(),
}, /* indexes */);
```

*(Similar schema changes for remaining 7 tables — see full schema.ts additions in the code implementation)*

### Phase 1E: Double-Write Migration in Application Code

**Strategy**: For each table, update ALL write paths to write BOTH typed columns and payload_json. Update read paths to prefer typed columns.

#### Key files to modify:

| File | Change |
|------|--------|
| `billingHelpers.ts` — `readAccountEntitlements()` | Prefer typed columns; fall back to payload_json |
| `billingHelpers.ts` — `writeAccountEntitlements()` | Write BOTH typed columns and payload_json |
| `billingHelpers.ts` — `atomicUpdateEntitlementsBalance()` | Migrate from json_set on payload_json to direct column updates |
| `account/service.ts` — `readPersistedProfileRecord()` | Prefer typed columns |
| `account/service.ts` — `writePersistedProfileRecord()` | Write BOTH typed columns and payload_json |
| All `writeBillingRecord()` callers | Write typed columns directly for billing operations |

### Files to modify (Item 1)
| File | Change |
|------|--------|
| `frontend/src/shared/schema.ts` | Add typed columns to all 10 tables |
| `frontend/drizzle/migrations/0011_payload_json_typed_columns.sql` | NEW — migration SQL |
| `frontend/scripts/backfill-payload-json-columns.mjs` | NEW — backfill script |
| `frontend/app/routes/helpers/billingHelpers.ts` | Update readAccountEntitlements, writeAccountEntitlements, atomicUpdateEntitlementsBalance |
| `frontend/app/routes/helpers/billingWebhook.ts` | Update webhook handlers to use typed columns |

### Commands to run
```bash
# 1. Apply migration
cd frontend
npx drizzle-kit push

# 2. Run backfill
node scripts/backfill-payload-json-columns.mjs

# 3. Verify backfill
npx tsx scripts/verify-backfill.mjs
```

### Verification steps
1. Run migration — check `drizzle_migrations` table for entry 0011
2. Run backfill — check console for row counts matching table row counts
3. Query random rows from each table, verify typed columns match payload_json values:
   ```sql
   SELECT uid, plan, paid_vf_balance, json_extract(payload_json, '$.paidVfBalance') FROM account_entitlements LIMIT 5;
   ```
4. Run `npm run typecheck` — verify no Drizzle type errors
5. Test billing flow end-to-end: checkout → subscription → wallet top-up → TTS generation

### Risk level
**Medium** — Schema changes are additive (no drops), so rollback is `ALTER TABLE ... DROP COLUMN` or just leave columns unused. Backfill is non-destructive. Primary risk: incomplete backfill for rows with non-standard payload_json structure.

### Estimated time
**120–180 minutes** (2-3 hours)
- Schema changes + migration: 30 min
- Backfill script creation + execution: 45 min
- Application code updates (10 tables × double-write patterns): 60 min
- Verification + fixes: 30 min

---

## Item 2: Build Razorpay Subscription Lifecycle Endpoints

### Objective
Wire the existing Razorpay helper functions (`createRazorpaySubscription`, `cancelRazorpaySubscription`, `pauseRazorpaySubscription`, `resumeRazorpaySubscription`, `getRazorpaySubscription`) to REST endpoints in the billing routes, replacing Stripe-based subscription management.

### Current State
The `razorpayHelpers.ts` file already contains all 5 subscription management functions. The `billingHelpers.ts` already has `ensureRazorpayCustomer`, `summarizeRazorpaySubscription`, `razorpayReq`. However, `api.v2.billing.ts` still uses Stripe for all subscription operations (cancel, resume, account-summary). The `/razorpay/create-order` endpoint exists but only creates orders, not subscriptions.

### Phase 2A: New Subscription Endpoints

**File**: `frontend/app/routes/api.v2.billing.ts`

Add 5 new subscription endpoints in the `action` handler, after the existing `// J. /razorpay/create-order` block.

#### Endpoint 1: `POST /api/v2/billing/razorpay/subscription/create`

```typescript
// K. /razorpay/subscription/create
if (normalizedPath.endsWith("/v2/billing/razorpay/subscription/create")) {
  const body = await parseJsonBody(request, z.object({
    planKey: z.string().min(1).max(50),
    couponCode: z.string().max(50).optional(),
    totalCount: z.number().int().positive().optional().default(24),
    customerNotify: z.boolean().optional().default(true),
  }));
  
  const planKey = normalizePlanKey(body.planKey);
  if (planKey === "free") {
    return respondError("Cannot subscribe to free plan.", 400, undefined, ErrorCode.VALIDATION_ERROR);
  }
  
  const plan = BILLING_PLAN_ROWS.find((r) => r.key === planKey);
  if (!plan) {
    return respondError("Unknown billing plan.", 400, undefined, ErrorCode.VALIDATION_ERROR);
  }

  // 1. Ensure Razorpay customer exists
  const customerId = await ensureRazorpayCustomer(
    db,
    { uid: user.uid, email: user.email },
    ctx.env as Record<string, string | undefined>
  );

  // 2. Create subscription via Razorpay
  const subscription = await createRazorpaySubscription(
    planKey,
    user.uid,
    ctx.env as Record<string, string | undefined>,
    {
      totalCount: body.totalCount,
      customerNotify: body.customerNotify,
      couponCode: body.couponCode,
    }
  );

  // 3. Store in account_entitlements (BOTH typed columns + payload_json)
  const now = currentIso();
  const current = await readAccountEntitlements(db, user.uid);
  const updatedEntitlements = {
    ...current,
    uid: user.uid,
    plan: planKey,
    status: asString(subscription.status) || "active",
    razorpayCustomerId: customerId,
    subscriptionId: asString(subscription.id),
    earlyAccess: getPlanConfig(planKey).earlyAccess,
    updatedAt: now,
  };
  await writeAccountEntitlements(db, user.uid, updatedEntitlements, now);

  return respond({
    provider: BILLING_PROVIDER_RAZORPAY,
    kind: "redirect",
    subscriptionId: asString(subscription.id),
    shortUrl: asString(subscription.short_url),
    status: asString(subscription.status),
    planKey,
    planName: plan.name,
    customerId,
  });
}
```

#### Endpoint 2: `POST /api/v2/billing/razorpay/subscription/cancel`

```typescript
// L. /razorpay/subscription/cancel
if (normalizedPath.endsWith("/v2/billing/razorpay/subscription/cancel")) {
  const body = await parseJsonBody(request, z.object({
    immediate: z.boolean().optional().default(false),
  }).optional().default({ immediate: false }));

  const entitlements = await readAccountEntitlements(db, user.uid);
  const subscriptionId = asString(entitlements.subscriptionId || entitlements.razorpaySubscriptionId);
  if (!subscriptionId) {
    return respondError("No active subscription found.", 400, undefined, ErrorCode.NOT_FOUND);
  }

  const result = await cancelRazorpaySubscription(
    subscriptionId,
    body.immediate,
    ctx.env as Record<string, string | undefined>
  );

  const now = currentIso();
  const current = await readAccountEntitlements(db, user.uid);
  await writeAccountEntitlements(db, user.uid, {
    ...current,
    uid: user.uid,
    plan: asString(current.plan) || "free",
    status: body.immediate ? "cancelled" : "active", // active until cycle end
    updatedAt: now,
  }, now);

  return respond({
    provider: BILLING_PROVIDER_RAZORPAY,
    message: body.immediate
      ? "Subscription cancelled immediately."
      : "Subscription will cancel at end of billing cycle.",
    subscriptionId,
    status: asString(result.status),
  });
}
```

#### Endpoint 3: `POST /api/v2/billing/razorpay/subscription/pause`

```typescript
// M. /razorpay/subscription/pause
if (normalizedPath.endsWith("/v2/billing/razorpay/subscription/pause")) {
  const entitlements = await readAccountEntitlements(db, user.uid);
  const subscriptionId = asString(entitlements.subscriptionId || entitlements.razorpaySubscriptionId);
  if (!subscriptionId) {
    return respondError("No active subscription found.", 400, undefined, ErrorCode.NOT_FOUND);
  }

  const result = await pauseRazorpaySubscription(
    subscriptionId,
    ctx.env as Record<string, string | undefined>
  );

  const now = currentIso();
  const current = await readAccountEntitlements(db, user.uid);
  await writeAccountEntitlements(db, user.uid, {
    ...current,
    uid: user.uid,
    status: "paused",
    updatedAt: now,
  }, now);

  return respond({
    provider: BILLING_PROVIDER_RAZORPAY,
    message: "Subscription paused at cycle end.",
    subscriptionId,
    status: asString(result.status),
  });
}
```

#### Endpoint 4: `POST /api/v2/billing/razorpay/subscription/resume`

```typescript
// N. /razorpay/subscription/resume
if (normalizedPath.endsWith("/v2/billing/razorpay/subscription/resume")) {
  const entitlements = await readAccountEntitlements(db, user.uid);
  const subscriptionId = asString(entitlements.subscriptionId || entitlements.razorpaySubscriptionId);
  if (!subscriptionId) {
    return respondError("No paused subscription found.", 400, undefined, ErrorCode.NOT_FOUND);
  }

  const result = await resumeRazorpaySubscription(
    subscriptionId,
    ctx.env as Record<string, string | undefined>
  );

  const now = currentIso();
  const current = await readAccountEntitlements(db, user.uid);
  const planKey = normalizePlanKey(asString(current.plan));
  await writeAccountEntitlements(db, user.uid, {
    ...current,
    uid: user.uid,
    status: "active",
    updatedAt: now,
  }, now);

  return respond({
    provider: BILLING_PROVIDER_RAZORPAY,
    message: "Subscription resumed.",
    subscriptionId,
    status: asString(result.status),
  });
}
```

#### Endpoint 5: `GET /api/v2/billing/razorpay/subscription/status`

```typescript
// O. /razorpay/subscription/status (in the loader section)
// Add to the loader's path matching block:
if (normalizedPath.endsWith("/v2/billing/razorpay/subscription/status")) {
  const entitlements = await readAccountEntitlements(db, user.uid);
  const subscriptionId = asString(entitlements.subscriptionId || entitlements.razorpaySubscriptionId);
  
  if (!subscriptionId) {
    return respond({
      provider: BILLING_PROVIDER_RAZORPAY,
      hasSubscription: false,
      subscription: null,
    });
  }

  const subscription = await getRazorpaySubscription(
    subscriptionId,
    ctx.env as Record<string, string | undefined>
  );

  return respond({
    provider: BILLING_PROVIDER_RAZORPAY,
    hasSubscription: true,
    subscription: summarizeRazorpaySubscription(subscription),
    plan: {
      key: normalizePlanKey(entitlements.plan),
      status: asString(entitlements.status) || "active",
    },
  });
}
```

### Phase 2B: Update account-summary to use Razorpay

The existing `account-summary` endpoint in the `loader` (section A, lines 95-198 of `api.v2.billing.ts`) currently uses Stripe to fetch invoices and subscription details. This needs to be updated to support Razorpay as the primary provider.

#### Changes to `api.v2.billing.ts` loader:

```typescript
// In the account-summary loader (around line 85-198):
// Replace Stripe-based invoice/subscription fetching with Razorpay-based:

// Detect active provider from environment
const razorpayReady = Boolean(
  (ctx.env as Record<string, unknown>).RAZORPAY_KEY_ID
);
const stripeReady = Boolean(
  (ctx.env as Record<string, unknown>).STRIPE_SECRET_KEY
);
const activeProvider = razorpayReady ? BILLING_PROVIDER_RAZORPAY : (stripeReady ? BILLING_PROVIDER_STRIPE : null);

// ... then in the subscription/invoice section:
if (razorpayReady) {
  // Use Razorpay
  const [subResult, invoicesResult] = await Promise.all([
    subscriptionId
      ? getRazorpaySubscription(subscriptionId, ctx.env as Record<string, string | undefined>)
      : Promise.resolve(null),
    subscriptionId
      ? getSubscriptionInvoices(subscriptionId, ctx.env as Record<string, string | undefined>)
      : Promise.resolve({ items: [] }),
  ]);
  subscription = subResult;
  invoices = (invoicesResult?.items || []).map(/* ... */);
  paymentMethod = null; // Razorpay doesn't expose stored payment methods via API
} else if (stripeReady) {
  // Fall back to Stripe (existing code)
}
```

### Phase 2C: Update Client-Side API Calls

**File**: `frontend/src/services/accountService.ts`

Add client-side functions for the new Razorpay subscription endpoints:

```typescript
// ── Razorpay Subscription API ──────────────────────────────────────

export interface RazorpayCreateSubscriptionResponse {
  provider: string;
  kind: string;
  subscriptionId: string;
  shortUrl: string;
  status: string;
  planKey: string;
  planName: string;
  customerId: string;
}

export interface RazorpaySubscriptionActionResult {
  provider: string;
  message: string;
  subscriptionId: string;
  status: string;
}

export interface RazorpaySubscriptionStatus {
  provider: string;
  hasSubscription: boolean;
  subscription: Record<string, unknown> | null;
  plan?: { key: string; status: string };
}

export const createRazorpaySubscription = async (
  planKey: string,
  options?: { couponCode?: string; totalCount?: number },
  baseUrl?: string,
): Promise<RazorpayCreateSubscriptionResponse> => {
  const payload = await readJsonOrThrow<Record<string, any>>(await authFetch(
    `${toBaseUrl(baseUrl)}/billing/razorpay/subscription/create`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ planKey, ...options }),
    },
    { requireAuth: true },
  ));
  return payload as RazorpayCreateSubscriptionResponse;
};

export const cancelRazorpaySubscription = async (
  immediate?: boolean,
  baseUrl?: string,
): Promise<RazorpaySubscriptionActionResult> => {
  const payload = await readJsonOrThrow<Record<string, any>>(await authFetch(
    `${toBaseUrl(baseUrl)}/billing/razorpay/subscription/cancel`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ immediate: immediate ?? false }),
    },
    { requireAuth: true },
  ));
  return payload as RazorpaySubscriptionActionResult;
};

export const pauseRazorpaySubscription = async (
  baseUrl?: string,
): Promise<RazorpaySubscriptionActionResult> => {
  const payload = await readJsonOrThrow<Record<string, any>>(await authFetch(
    `${toBaseUrl(baseUrl)}/billing/razorpay/subscription/pause`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' } },
    { requireAuth: true },
  ));
  return payload as RazorpaySubscriptionActionResult;
};

export const resumeRazorpaySubscription = async (
  baseUrl?: string,
): Promise<RazorpaySubscriptionActionResult> => {
  const payload = await readJsonOrThrow<Record<string, any>>(await authFetch(
    `${toBaseUrl(baseUrl)}/billing/razorpay/subscription/resume`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' } },
    { requireAuth: true },
  ));
  return payload as RazorpaySubscriptionActionResult;
};

export const fetchRazorpaySubscriptionStatus = async (
  baseUrl?: string,
): Promise<RazorpaySubscriptionStatus> => {
  const payload = await readJsonOrThrow<Record<string, any>>(await authFetch(
    `${toBaseUrl(baseUrl)}/billing/razorpay/subscription/status`,
    undefined,
    { requireAuth: true },
  ));
  return payload as RazorpaySubscriptionStatus;
};
```

**File**: `frontend/src/features/billing/hooks/useBillingActions.ts`

Add Razorpay subscription action hooks:

```typescript
// Add to existing hook:
export const useRazorpaySubscriptionActions = (baseUrl?: string) => {
  const createSubscription = useCallback(async (
    planKey: string,
    options?: { couponCode?: string; totalCount?: number },
  ) => {
    assertBillingCheckoutAvailable();
    return billingApi.createRazorpaySubscription(planKey, options, baseUrl);
  }, [baseUrl]);

  const cancelSubscription = useCallback(async (immediate?: boolean) => {
    return billingApi.cancelRazorpaySubscription(immediate, baseUrl);
  }, [baseUrl]);

  const pauseSubscription = useCallback(async () => {
    return billingApi.pauseRazorpaySubscription(baseUrl);
  }, [baseUrl]);

  const resumeSubscription = useCallback(async () => {
    return billingApi.resumeRazorpaySubscription(baseUrl);
  }, [baseUrl]);

  return { createSubscription, cancelSubscription, pauseSubscription, resumeSubscription };
};
```

### Phase 2D: Wire BillingSurface to Razorpay Endpoints

**File**: `frontend/src/features/billing/surface/BillingSurface.tsx`

Update the billing surface to use Razorpay subscription endpoints (instead of Stripe) when `RAZORPAY_TEST_MODE` is active. Specifically:
- Plan checkout button → call `POST /razorpay/subscription/create` → open Razorpay checkout with `short_url`
- Cancel subscription button → call `POST /razorpay/subscription/cancel`
- Resume subscription button → call `POST /razorpay/subscription/resume`
- Subscription status display → call `GET /razorpay/subscription/status`

### Files to modify (Item 2)
| File | Change |
|------|--------|
| `frontend/app/routes/api.v2.billing.ts` | Add 5 new endpoints (K-O), update account-summary loader for Razorpay |
| `frontend/src/services/accountService.ts` | Add client-side API functions for 5 new endpoints |
| `frontend/src/features/billing/hooks/useBillingActions.ts` | Add Razorpay subscription action hooks |
| `frontend/src/features/billing/surface/BillingSurface.tsx` | Wire UI to Razorpay subscription endpoints |

### Commands to run
```bash
cd frontend
npm run typecheck    # Verify no type errors
npm run lint         # Verify lint
```

### Verification steps
1. **Unit test**: Mock Razorpay API calls, verify each endpoint returns correct response shape
2. **Integration**: Start dev server, navigate to `/app/account?tab=billing`, verify subscription displays correctly when RAZORPAY_KEY_ID is set
3. **Create subscription flow**: Click "Subscribe" for a plan, verify redirect to Razorpay checkout
4. **Cancel flow**: Cancel a subscription, verify status changes in account summary
5. **E2E**: Full flow: create subscription → verify entitlements update → cancel → verify status

### Risk level
**Medium** — New endpoints don't affect existing Stripe flows (kept as fallback). Risk: Razorpay API key not configured, incorrect response shape, missing subscription ID mapping between Razorpay ↔ internal.

### Estimated time
**180–240 minutes** (3-4 hours)
- Endpoint implementation (5 endpoints): 90 min
- account-summary Razorpay support: 30 min
- Client-side API functions: 30 min
- UI wiring: 30 min
- Testing + debugging: 60 min

---

## Item 3: Create Razorpay Database Schema

### Objective
Add three new Drizzle tables (`billing_razorpay_customers`, `billing_subscriptions`, `billing_invoices`) and migrate the existing `billing_webhook_events` table to be provider-agnostic.

### Phase 3A: Drizzle Schema Definitions

**File**: `frontend/src/shared/schema.ts`

#### Table: `billing_razorpay_customers`

```typescript
// Razorpay customer records linked to V-Flow users
export const billingRazorpayCustomers = sqliteTable(
  "billing_razorpay_customers",
  {
    customerId: text("customer_id").primaryKey(), // Razorpay customer_id (cust_xxxx)
    uid: text("uid")
      .notNull()
      .references(() => users.uid, { onDelete: "cascade" }),
    email: text("email"),
    name: text("name"),
    contact: text("contact"),
    status: text("status").default("active"),
    gstin: text("gstin"),
    metadata: text("metadata").default("{}"),
    payloadJson: text("payload_json").notNull().default("{}"),
    createdAt: timestamp("created_at"),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (t) => ({
    uidIdx: index("idx_brc_uid").on(t.uid),
    statusIdx: index("idx_brc_status").on(t.status),
  }),
);
```

#### Table: `billing_subscriptions`

```typescript
// Multi-provider subscription records (Razorpay primary, Stripe legacy)
export const billingSubscriptions = sqliteTable(
  "billing_subscriptions",
  {
    id: text("id").primaryKey(), // subscription ID (sub_xxxx or internal)
    uid: text("uid")
      .notNull()
      .references(() => users.uid, { onDelete: "cascade" }),
    provider: text("provider").notNull().default("razorpay"), // 'razorpay' | 'stripe'
    providerSubscriptionId: text("provider_subscription_id").notNull(), // Razorpay/Stripe subscription ID
    planKey: text("plan_key").notNull(),
    status: text("status").notNull().default("created"), // 'created' | 'active' | 'paused' | 'cancelled' | 'completed' | 'expired'
    currentPeriodStart: timestamp("current_period_start"),
    currentPeriodEnd: timestamp("current_period_end"),
    trialStart: timestamp("trial_start"),
    trialEnd: timestamp("trial_end"),
    totalCount: integer("total_count").default(24),
    paidCount: integer("paid_count").default(0),
    remainingCount: integer("remaining_count").default(24),
    cancelAtPeriodEnd: integer("cancel_at_period_end", { mode: "boolean" }).default(false),
    shortUrl: text("short_url"),
    metadata: text("metadata").default("{}"),
    payloadJson: text("payload_json").notNull().default("{}"),
    createdAt: timestamp("created_at").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (t) => ({
    uidIdx: index("idx_bs_uid").on(t.uid),
    providerIdx: index("idx_bs_provider").on(t.provider),
    providerSubIdx: index("idx_bs_provider_subscription").on(t.provider, t.providerSubscriptionId),
    statusIdx: index("idx_bs_status").on(t.status),
    uidStatusIdx: index("idx_bs_uid_status").on(t.uid, t.status),
    planKeyIdx: index("idx_bs_plan_key").on(t.planKey),
  }),
);
```

#### Table: `billing_invoices`

```typescript
// Multi-provider invoice records
export const billingInvoices = sqliteTable(
  "billing_invoices",
  {
    id: text("id").primaryKey(), // internal invoice ID
    uid: text("uid")
      .notNull()
      .references(() => users.uid, { onDelete: "cascade" }),
    provider: text("provider").notNull().default("razorpay"),
    providerInvoiceId: text("provider_invoice_id").notNull(), // Razorpay inv_xxxx or Stripe in_xxxx
    subscriptionId: text("subscription_id"),
    orderId: text("order_id"),
    amount: integer("amount").notNull(), // in paise
    amountPaid: integer("amount_paid").default(0),
    amountRemaining: integer("amount_remaining").default(0),
    currency: text("currency").notNull().default("INR"),
    status: text("status").notNull().default("issued"), // 'issued' | 'paid' | 'cancelled' | 'refunded' | 'expired'
    description: text("description"),
    periodStart: timestamp("period_start"),
    periodEnd: timestamp("period_end"),
    paidAt: timestamp("paid_at"),
    hostedUrl: text("hosted_url"),
    invoicePdf: text("invoice_pdf"),
    metadata: text("metadata").default("{}"),
    payloadJson: text("payload_json").notNull().default("{}"),
    createdAt: timestamp("created_at").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (t) => ({
    uidIdx: index("idx_bi_uid").on(t.uid),
    providerIdx: index("idx_bi_provider").on(t.provider),
    providerInvoiceIdx: index("idx_bi_provider_invoice").on(t.provider, t.providerInvoiceId),
    statusIdx: index("idx_bi_status").on(t.status),
    uidCreatedIdx: index("idx_bi_uid_created").on(t.uid, t.createdAt),
    subscriptionIdx: index("idx_bi_subscription_id").on(t.subscriptionId),
  }),
);
```

#### Migration: `billing_webhook_events` → provider-agnostic

**Current schema**:
```typescript
export const billingWebhookEvents = sqliteTable("billing_webhook_events", {
  id: text("id").primaryKey(),
  stripeEventId: text("stripe_event_id"),
  type: text("type").notNull(),
  status: text("status").notNull().default("received"),
  payloadJson: text("payload_json").notNull().default("{}"),
  processedAt: timestamp("processed_at"),
  createdAt: timestamp("created_at").notNull(),
});
```

**New schema**:
```typescript
export const billingWebhookEvents = sqliteTable("billing_webhook_events", {
  id: text("id").primaryKey(),
  eventId: text("event_id"),         // Renamed from stripe_event_id — now provider-agnostic
  provider: text("provider").notNull().default("razorpay"), // 'razorpay' | 'stripe'
  type: text("type").notNull(),
  status: text("status").notNull().default("received"),
  payloadJson: text("payload_json").notNull().default("{}"),
  processedAt: timestamp("processed_at"),
  createdAt: timestamp("created_at").notNull(),
}, (t) => ({
  eventIdx: index("idx_bwe_event_id").on(t.eventId),
  providerIdx: index("idx_bwe_provider").on(t.provider),
  typeIdx: index("idx_bwe_type").on(t.type),
  statusIdx: index("idx_bwe_status").on(t.status),
}));
```

### Phase 3B: Migration SQL — Migration 0012

**File**: `frontend/drizzle/migrations/0012_razorpay_schema.sql`

```sql
-- Migration 0012: Razorpay database schema
-- Adds billing_razorpay_customers, billing_subscriptions, billing_invoices tables
-- Migrates billing_webhook_events to be provider-agnostic

-- ────────────────────────────────────────────────────────────
-- 1. billing_razorpay_customers — Razorpay customer records
-- ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS `billing_razorpay_customers` (
  `customer_id` text PRIMARY KEY NOT NULL,
  `uid` text NOT NULL REFERENCES `user_profiles`(`uid`) ON DELETE CASCADE,
  `email` text,
  `name` text,
  `contact` text,
  `status` text DEFAULT 'active',
  `gstin` text,
  `metadata` text DEFAULT '{}',
  `payload_json` text NOT NULL DEFAULT '{}',
  `created_at` integer,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_brc_uid` ON `billing_razorpay_customers` (`uid`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_brc_status` ON `billing_razorpay_customers` (`status`);

-- ────────────────────────────────────────────────────────────
-- 2. billing_subscriptions — Multi-provider subscription records
-- ────────────────────────────────────────────────────────────
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `billing_subscriptions` (
  `id` text PRIMARY KEY NOT NULL,
  `uid` text NOT NULL REFERENCES `user_profiles`(`uid`) ON DELETE CASCADE,
  `provider` text NOT NULL DEFAULT 'razorpay',
  `provider_subscription_id` text NOT NULL,
  `plan_key` text NOT NULL,
  `status` text NOT NULL DEFAULT 'created',
  `current_period_start` integer,
  `current_period_end` integer,
  `trial_start` integer,
  `trial_end` integer,
  `total_count` integer DEFAULT 24,
  `paid_count` integer DEFAULT 0,
  `remaining_count` integer DEFAULT 24,
  `cancel_at_period_end` integer DEFAULT false,
  `short_url` text,
  `metadata` text DEFAULT '{}',
  `payload_json` text NOT NULL DEFAULT '{}',
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bs_uid` ON `billing_subscriptions` (`uid`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bs_provider` ON `billing_subscriptions` (`provider`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bs_provider_subscription` ON `billing_subscriptions` (`provider`, `provider_subscription_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bs_status` ON `billing_subscriptions` (`status`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bs_uid_status` ON `billing_subscriptions` (`uid`, `status`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bs_plan_key` ON `billing_subscriptions` (`plan_key`);

-- ────────────────────────────────────────────────────────────
-- 3. billing_invoices — Multi-provider invoice records
-- ────────────────────────────────────────────────────────────
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `billing_invoices` (
  `id` text PRIMARY KEY NOT NULL,
  `uid` text NOT NULL REFERENCES `user_profiles`(`uid`) ON DELETE CASCADE,
  `provider` text NOT NULL DEFAULT 'razorpay',
  `provider_invoice_id` text NOT NULL,
  `subscription_id` text,
  `order_id` text,
  `amount` integer NOT NULL,
  `amount_paid` integer DEFAULT 0,
  `amount_remaining` integer DEFAULT 0,
  `currency` text NOT NULL DEFAULT 'INR',
  `status` text NOT NULL DEFAULT 'issued',
  `description` text,
  `period_start` integer,
  `period_end` integer,
  `paid_at` integer,
  `hosted_url` text,
  `invoice_pdf` text,
  `metadata` text DEFAULT '{}',
  `payload_json` text NOT NULL DEFAULT '{}',
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bi_uid` ON `billing_invoices` (`uid`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bi_provider` ON `billing_invoices` (`provider`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bi_provider_invoice` ON `billing_invoices` (`provider`, `provider_invoice_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bi_status` ON `billing_invoices` (`status`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bi_uid_created` ON `billing_invoices` (`uid`, `created_at`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bi_subscription_id` ON `billing_invoices` (`subscription_id`);

-- ────────────────────────────────────────────────────────────
-- 4. Migrate billing_webhook_events — add provider column + rename stripe_event_id → event_id
-- ────────────────────────────────────────────────────────────
-- Step 1: Add new columns
--> statement-breakpoint
ALTER TABLE `billing_webhook_events` ADD COLUMN `event_id` text;
--> statement-breakpoint
ALTER TABLE `billing_webhook_events` ADD COLUMN `provider` text NOT NULL DEFAULT 'razorpay';

-- Step 2: Backfill event_id from stripe_event_id for existing Stripe records
--> statement-breakpoint
UPDATE `billing_webhook_events` SET `event_id` = `stripe_event_id`, `provider` = 'stripe' WHERE `stripe_event_id` IS NOT NULL AND `stripe_event_id` != '';

-- Step 3: Create new indexes
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bwe_event_id` ON `billing_webhook_events` (`event_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bwe_provider` ON `billing_webhook_events` (`provider`);
```

### Phase 3C: Webhook Handler Updates

**File**: `frontend/app/routes/helpers/razorpayWebhook.ts`

Update the webhook handler to write to `billing_webhook_events` using the new provider-agnostic schema:

```typescript
// In handleRazorpayWebhook, replace the dedup INSERT:
const now = currentIso();
// Use provider-agnostic columns
const dedupResult = await execute(
  db,
  `INSERT INTO billing_webhook_events (id, event_id, provider, type, payload_json, created_at)
   VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`,
  [eventId, eventId, 'razorpay', eventType, rawBody, now]
);
```

**File**: `frontend/app/routes/helpers/billingWebhook.ts` (Stripe webhook)

Update the Stripe webhook handler similarly:

```typescript
// In the Stripe webhook handler, update the INSERT:
const dedupResult = await execute(
  db,
  `INSERT INTO billing_webhook_events (id, event_id, provider, type, payload_json, created_at)
   VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`,
  [eventId, eventId, 'stripe', eventType, rawBody, now]
);
```

### Files to modify (Item 3)
| File | Change |
|------|--------|
| `frontend/src/shared/schema.ts` | Add `billingRazorpayCustomers`, `billingSubscriptions`, `billingInvoices`; update `billingWebhookEvents` |
| `frontend/drizzle/migrations/0012_razorpay_schema.sql` | NEW — migration SQL |
| `frontend/app/routes/helpers/razorpayWebhook.ts` | Update to use provider-agnostic columns |
| `frontend/app/routes/helpers/billingWebhook.ts` | Update to use provider-agnostic columns |
| `frontend/app/routes/helpers/billingHelpers.ts` | Update `BILLING_TABLES` if needed + add subscription write helpers |
| `frontend/app/routes/api.v2.billing.ts` | Add webhook insert using new columns |

### Commands to run
```bash
cd frontend
npx drizzle-kit push    # Apply migration
npm run typecheck       # Verify schema types
```

### Verification steps
1. Run migration — verify all 3 new tables exist in Turso
2. Verify `billing_webhook_events` has `event_id` and `provider` columns
3. Verify existing Stripe webhook events got backfilled (event_id → stripe_event_id, provider → 'stripe')
4. Test webhook handler with Razorpay test webhook event
5. Run `SELECT * FROM billing_razorpay_customers LIMIT 5` — should be empty initially (populated on first subscription)

### Risk level
**Low-Medium** — New tables don't affect existing data. Webhook event migration only adds columns (no drops). Risk: existing webhook dedup logic uses `id` field which may conflict if Stripe and Razorpay both send events — mitigated by `provider` column in index.

### Estimated time
**60–90 minutes** (1-1.5 hours)
- Schema definitions in Drizzle: 30 min
- Migration SQL: 20 min
- Webhook handler updates: 20 min
- Verification: 20 min

---

## Item 4: Delete Stripe Schema

### Objective
Remove all Stripe-specific database artifacts after confirming Razorpay is fully operational:
- Drop `billing_stripe_customers` table
- Drop old `billing_webhook_events` columns (`stripe_event_id`) — actually just leave them since SQLite DROP COLUMN is limited
- Drop `stripe_payment_intent_id` column from `billing_wallet_transactions`
- Clean up Stripe-specific imports, constants, and code

### Phase 4A: Pre-Checks

**Before dropping anything**, verify:
1. ✅ All active subscriptions have been migrated to Razorpay (or expired)
2. ✅ No pending Stripe invoices exist
3. ✅ `billing_webhook_events` has no recent Stripe events (last 7 days)
4. ✅ `billing_stripe_customers` has no active subscriptions
5. ✅ Razorpay subscription creation/cancel/resume endpoints work in production

### Phase 4B: Migration SQL — Migration 0013

**File**: `frontend/drizzle/migrations/0013_remove_stripe_schema.sql`

```sql
-- Migration 0013: Remove Stripe schema artifacts
-- WARNING: This migration is DESTRUCTIVE. RUN ONLY AFTER:
-- 1. All subscriptions migrated to Razorpay
-- 2. No pending Stripe invoices
-- 3. Razorpay is confirmed working in production

-- ────────────────────────────────────────────────────────────
-- 1. Drop billing_stripe_customers table
-- ────────────────────────────────────────────────────────────
-- Turso/libsql supports DROP TABLE. Data loss is permanent.
DROP TABLE IF EXISTS `billing_stripe_customers`;

-- ────────────────────────────────────────────────────────────
-- 2. Remove stripe_payment_intent_id from billing_wallet_transactions
-- ────────────────────────────────────────────────────────────
-- Since SQLite < 3.35.0 doesn't support ALTER TABLE DROP COLUMN,
-- and we need to keep forward compat, we use the recreate approach:
-- Step A: Create new table without the column
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `billing_wallet_transactions_new` (
  `transaction_id` text PRIMARY KEY NOT NULL,
  `uid` text NOT NULL REFERENCES `user_profiles`(`uid`) ON DELETE CASCADE,
  `type` text NOT NULL,
  `amount` integer NOT NULL,
  `currency` text NOT NULL DEFAULT 'INR',
  `description` text,
  `status` text NOT NULL DEFAULT 'completed',
  `kind` text,
  `bucket` text,
  `reason` text,
  `provider` text NOT NULL DEFAULT 'razorpay',
  `provider_payment_id` text,
  `provider_refund_id` text,
  `metadata` text DEFAULT '{}',
  `payload_json` text NOT NULL DEFAULT '{}',
  `created_at` integer,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint
-- Step B: Copy data (excluding stripe_payment_intent_id)
INSERT INTO `billing_wallet_transactions_new` (
  `transaction_id`, `uid`, `type`, `amount`, `currency`, `description`,
  `status`, `kind`, `bucket`, `reason`, `provider`, `provider_payment_id`,
  `provider_refund_id`, `metadata`, `payload_json`, `created_at`, `updated_at`
)
SELECT
  `transaction_id`, `uid`, `type`, `amount`, `currency`, `description`,
  `status`, `kind`, `bucket`, `reason`, COALESCE(`provider`, 'razorpay'),
  `provider_payment_id`, `provider_refund_id`, `metadata`, `payload_json`,
  `created_at`, `updated_at`
FROM `billing_wallet_transactions`;
--> statement-breakpoint
-- Step C: Drop old table
DROP TABLE IF EXISTS `billing_wallet_transactions`;
--> statement-breakpoint
-- Step D: Rename new table to original name
ALTER TABLE `billing_wallet_transactions_new` RENAME TO `billing_wallet_transactions`;
--> statement-breakpoint
-- Step E: Recreate indexes
CREATE INDEX IF NOT EXISTS `idx_bwt_uid` ON `billing_wallet_transactions` (`uid`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bwt_status` ON `billing_wallet_transactions` (`status`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bwt_uid_created` ON `billing_wallet_transactions` (`uid`, `created_at`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bwt_kind` ON `billing_wallet_transactions` (`kind`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bwt_provider` ON `billing_wallet_transactions` (`provider`);

-- ────────────────────────────────────────────────────────────
-- 3. Clean up billing_webhook_events — drop stripe_event_id column
-- ────────────────────────────────────────────────────────────
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `billing_webhook_events_new` (
  `id` text PRIMARY KEY NOT NULL,
  `event_id` text,
  `provider` text NOT NULL DEFAULT 'razorpay',
  `type` text NOT NULL,
  `status` text NOT NULL DEFAULT 'received',
  `payload_json` text NOT NULL DEFAULT '{}',
  `processed_at` integer,
  `created_at` integer NOT NULL
);
--> statement-breakpoint
INSERT INTO `billing_webhook_events_new` (
  `id`, `event_id`, `provider`, `type`, `status`, `payload_json`, `processed_at`, `created_at`
)
SELECT
  `id`, COALESCE(`event_id`, `stripe_event_id`), `provider`, `type`, `status`,
  `payload_json`, `processed_at`, `created_at`
FROM `billing_webhook_events`;
--> statement-breakpoint
DROP TABLE IF EXISTS `billing_webhook_events`;
--> statement-breakpoint
ALTER TABLE `billing_webhook_events_new` RENAME TO `billing_webhook_events`;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bwe_event_id` ON `billing_webhook_events` (`event_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bwe_provider` ON `billing_webhook_events` (`provider`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bwe_type` ON `billing_webhook_events` (`type`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_bwe_status` ON `billing_webhook_events` (`status`);
```

### Phase 4C: Code Cleanup

**File**: `frontend/src/shared/schema.ts`

1. Remove `billingStripeCustomers` table definition
2. Remove `stripePaymentIntentId` column from `billingWalletTransactions`

**File**: `frontend/app/routes/helpers/billingHelpers.ts`

1. Remove Stripe constants: `STRIPE_API_BASE`, `BILLING_PROVIDER_STRIPE`
2. Remove Stripe functions: `stripeKey`, `stripeWebhookSecret`, `encodeStripeForm`, `stripeReq`, `ensureStripeCustomer`, `verifyStripeSignature`
3. Remove Stripe summarizers: `summarizeSubscription`, `summarizePaymentMethod`
4. Remove `billing_stripe_customers` from `BILLING_TABLES`

**File**: `frontend/app/routes/api.v2.billing.ts`

1. Remove Stripe imports from `billingHelpers`: `stripeReq`, `ensureStripeCustomer`, `summarizeSubscription`, `summarizePaymentMethod`, `BILLING_PROVIDER_STRIPE`
2. Update `account-summary` loader to use Razorpay only (remove Stripe fallback)
3. Remove Stripe-specific endpoints: `checkout-session`, `portal-session`, `subscription/cancel`, `subscription/resume`, Stripe webhooks
4. Update `token-pack/checkout-session` and `vc-token-pack/checkout-session` to use Razorpay orders

**File**: `frontend/app/routes/helpers/billingWebhook.ts`

- Delete this file entirely (Stripe webhooks handled elsewhere)

**File**: `frontend/src/services/accountService.ts`

1. Remove `cancelBillingSubscription` and `resumeBillingSubscription` (replaced by Razorpay versions)
2. Update `createCheckoutSession` to use Razorpay
3. Update `fetchAccountBillingSummary` response type

**File**: `frontend/src/features/billing/surface/BillingSurface.tsx`

1. Remove `RAZORPAY_TEST_MODE` (Razorpay IS the mode now)
2. Update all billing actions to use Razorpay endpoints

### Files to modify (Item 4)
| File | Change |
|------|--------|
| `frontend/src/shared/schema.ts` | Remove `billingStripeCustomers`, remove `stripePaymentIntentId` from `billingWalletTransactions` |
| `frontend/drizzle/migrations/0013_remove_stripe_schema.sql` | NEW — destructive migration |
| `frontend/app/routes/helpers/billingHelpers.ts` | Remove all Stripe constants, functions, summarizers |
| `frontend/app/routes/api.v2.billing.ts` | Remove Stripe endpoints, imports, fallback |
| `frontend/app/routes/helpers/billingWebhook.ts` | DELETE (or gut to a stub) |
| `frontend/src/services/accountService.ts` | Remove Stripe client functions, update types |
| `frontend/src/features/billing/hooks/useBillingActions.ts` | Remove RAZORPAY_TEST_MODE, use Razorpay always |
| `frontend/src/features/billing/surface/BillingSurface.tsx` | Remove test mode, wire to Razorpay |

### Commands to run
```bash
cd frontend
npm run typecheck    # Verify no Stripe reference remains
npm run lint         # Verify lint
npm run build        # Verify build passes
# Run migration (destructive — only in production after verification)
npx drizzle-kit push
```

### Verification steps
1. Run `npm run typecheck` — zero errors
2. Run `npm run lint` — zero warnings
3. Run `npm run build` — builds successfully
4. In browser: navigate to billing page → verify subscription displays correctly
5. Test Razorpay checkout flow end-to-end
6. Verify `billing_stripe_customers` table no longer exists in Turso
7. Verify `stripe_payment_intent_id` column no longer exists in `billing_wallet_transactions`
8. Search for any remaining `stripeReq`, `stripeCustomerId`, `BILLING_PROVIDER_STRIPE` references → zero results

### Risk level
**HIGH** — This is a destructive migration that drops tables and columns. Data loss is permanent. **Must only run after verifying Razorpay is fully functional in production.**

### Estimated time
**90–120 minutes** (1.5-2 hours)
- Schema cleanup: 30 min
- Code cleanup (imports, functions, endpoints): 45 min
- Migration creation + execution: 15 min
- Verification + e2e testing: 30 min

---

## Execution Order & Dependencies

```
Day 1: Schema Foundation
├── Item 3: Create Razorpay Schema (no deps) ← START HERE
├── Item 1A+B: Migration SQL for payloadJson typed columns (no deps)
└── Apply migrations 0011 + 0012

Day 2: Backfill & Subscription Endpoints
├── Item 1C+D+E: Backfill script + app code updates (depends on Day 1)
└── Item 2A+B: Razorpay subscription endpoints (depends on Item 3)

Day 3: Client Wiring & Cleanup
├── Item 2C+D: Client-side API + UI wiring (depends on Day 2)
├── Verification: Full Razorpay subscription flow E2E
└── Item 4: Delete Stripe schema (depends on E2E verification ✅)
```

### Dependency Graph
```mermaid
graph TD
    A[Item 3: Razorpay Schema] --> B[Apply Migrations 0011+0012];
    A --> C[Item 2A: Subscription Endpoints];
    D[Item 1A+B: Migration SQL] --> B;
    B --> E[Item 1C: Backfill Script];
    E --> F[Item 1D+E: App Code Updates];
    C --> G[Item 2C: Client API Functions];
    G --> H[Item 2D: UI Wiring];
    H --> I{E2E Verification};
    I -->|PASS| J[Item 4: Delete Stripe];
    I -->|FAIL| K[Fix Issues];
    K --> G;
```

---

## Rollback Plan

### For Schema Changes (Items 1, 3)
- **Expand phase only**: No data loss. New columns/tables can be left unused.
- If migration must be rolled back: revert schema.ts, re-run `drizzle-kit push` with reverted schema. New columns remain in DB (harmless) but are ignored.

### For Subscription Endpoints (Item 2)
- Keep Stripe endpoints as fallback. The `activeProvider` detection (`razorpayReady ? razorpay : stripe`) allows:
  - Unset `RAZORPAY_KEY_ID` → falls back to Stripe immediately
  - Revert code changes to `api.v2.billing.ts` → Stripe endpoints remain intact

### For Stripe Deletion (Item 4) — CRITICAL
- **Before running the destructive migration:**
  - Take a full database backup: `node scripts/backup-turso.mjs` (use Turso's snapshot/export)
  - Ensure all subscription data is captured in `billing_subscriptions` table
  - Set `ROLLBACK_FLAG=true` environment variable to gate the migration
- **To rollback after running:**
  - Restore from backup
  - Revert schema.ts and code changes
  - Verify all Stripe tables and columns are restored
  - Set `ROLLBACK_FLAG=false`

### Emergency Rollback Script

**File**: `frontend/scripts/rollback-phase3.mjs`

```javascript
/**
 * Emergency rollback for Phase 3 destructive operations.
 * Run ONLY if Item 4 (Delete Stripe Schema) causes production issues.
 *
 * Prerequisites: Turso backup taken before running Item 4.
 *
 * Usage: node scripts/rollback-phase3.mjs <backup-path>
 */
import { createClient } from "@libsql/client";
// ... reads backup SQL, restores billing_stripe_customers table
// ... restores stripe_payment_intent_id column to billing_wallet_transactions
// ... restores stripe_event_id column to billing_webhook_events
```

---

## Summary

| Item | Description | Files Changed | Risk | Time |
|------|-------------|---------------|------|------|
| 1 | payloadJson → typed columns (10 tables) | 5+ | Medium | 2-3h |
| 2 | Razorpay subscription lifecycle endpoints | 4 | Medium | 3-4h |
| 3 | Razorpay DB schema (3 new tables + webhook migration) | 5 | Low-Med | 1-1.5h |
| 4 | Delete Stripe schema | 8 | HIGH | 1.5-2h |
| **Total** | | **~22 files** | | **8-12h** |

**Key Decisions:**
1. Use expand-contract pattern for ALL payload_json migrations — never DROP COLUMN in the same migration
2. Keep Stripe as fallback until Item 4 (allows progressive rollout)
3. Double-write pattern: write BOTH typed columns AND payload_json until contract phase
4. Recreate-table approach for columns that need DROP (since SQLite DROP COLUMN support varies by version)
