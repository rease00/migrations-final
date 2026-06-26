# Phase 1 — Production Safety: Detailed Fix Implementation Plan

> **Status:** Planning Complete · **Estimated total:** ~14 hours  
> **Risk:** 🔴 3 High · 🟡 4 Medium · 🟢 1 Low  
> **Dependencies:** Items 6 & 8 must be done together (consolidation + env fix)

---

## Day 1 — Foundation (MUST be done first)

These items have no external dependencies and fix the most critical production gaps.

---

### Item 1: Set Sentry DSN  🟢 Low · 30 min

**Objective:** Enable Sentry error tracking by providing a valid DSN at both build-time (client) and runtime (server).

#### Files to modify

| File | Change |
|------|--------|
| `frontend/.env.production` | **Create** — add `VITE_SENTRY_DSN=https://xxx@xxx.ingest.us.sentry.io/xxx` |
| `frontend/.env.example` | Uncomment `VITE_SENTRY_DSN` line with a placeholder |
| `frontend/app/entry.server.tsx` | Change `process.env.VITE_SENTRY_DSN` → `process.env.SENTRY_DSN` for consistency with Cloudflare env type |

#### Exact code changes

**1a. Create `frontend/.env.production`:**
```bash
# Build-time only: Vite substitutes VITE_SENTRY_DSN into client bundle.
# Server runtime uses SENTRY_DSN from Cloudflare env (set as Pages secret).
VITE_SENTRY_DSN=https://your-dsn@your-project.ingest.us.sentry.io/your-project
```

**1b. In `frontend/app/entry.server.tsx`, line 27:**
```diff
- dsn: process.env.VITE_SENTRY_DSN || "",
+ dsn: process.env.SENTRY_DSN || "",
```

Also add `SENTRY_DSN` to the `getEnvOrThrow`/`getEnv` pattern if desired, but the direct `process.env` fallback is safe because `initEnv()` in `[[path]].ts` copies all Cloudflare bindings (including secrets) to `process.env`.

**1c. In `frontend/.env.example`, lines 145-146:**
```diff
- # SENTRY_DSN=
- # VITE_SENTRY_DSN=
+ VITE_SENTRY_DSN=https://your-dsn@your-project.ingest.us.sentry.io/your-project
```

#### Commands to run

```bash
# 1. Build-time var in .env.production (already done by creating the file)
# 2. Set SENTRY_DSN as Cloudflare Pages secret
cd frontend && npx wrangler pages secret put SENTRY_DSN --project-name v-flow-ai
# Paste the DSN value at the prompt (e.g. https://xxx@xxx.ingest.us.sentry.io/xxx)

# 3. Verify the secret is set
npx wrangler pages secret list --project-name v-flow-ai | grep SENTRY_DSN

# 4. For production: also set via GitHub Actions
# gh secret set SENTRY_DSN --repo your-org/vflowai --body "https://xxx@xxx.ingest.us.sentry.io/xxx"
```

#### Verification steps

1. **Client-side:** Build the project → inspect `build/client/assets/*.js` for the string `SENTRY_DSN` — should contain the resolved DSN URL
2. **Server-side:** Deploy to preview → trigger a test error → check Sentry dashboard for the error event
3. **Local dev:** `echo "VITE_SENTRY_DSN=https://xxx@xxx.ingest.us.sentry.io/xxx" > .env` → `npm run dev` → check browser console for `Sentry initialized`
4. **Verify `enabled` flag:** Both `entry.client.tsx` and `entry.server.tsx` use `enabled: !!VITE_SENTRY_DSN` — confirm Sentry only initializes when DSN is present

**Risk:** Low. Sentry gracefully degrades when DSN is empty (already has `enabled: !!` check).

---

### Item 2: Add Uptime Monitoring  🟢 Low · 20 min

**Objective:** Configure external uptime monitoring to detect when the application is unreachable.

#### Files to modify

None — this is purely an external service setup.

#### Setup steps

**Option A — BetterStack (recommended, free tier: 10 monitors):**
1. Sign up at https://betterstack.com/
2. Set up a monitor:
   - **URL:** `https://v-flow-ai.pages.dev` (or custom domain)
   - **Check interval:** 1 minute
   - **Regions:** US East, US West, EU West, Asia South (4 regions on free tier)
   - **Alert contacts:** Email + Slack webhook
3. Set up a status page at `status.vflowai.com` (CNAME to BetterStack)
4. Add SSL certificate expiry monitoring (free)

**Option B — UptimeRobot (free tier: 50 monitors, 5 min checks):**
1. Sign up at https://uptimerobot.com/
2. Add monitors for:
   - `https://v-flow-ai.pages.dev` (main site)
   - `https://v-flow-ai.pages.dev/api/health` (API health endpoint)
   - `https://v-flow-ai.pages.dev/robots.txt` (static asset check)

#### Verification steps

1. After setup, deliberately trigger a 500 error → confirm alert is received
2. Check monitoring dashboard shows green for all checks
3. Verify status page is publicly accessible

**Risk:** Low. No code changes. Only costs time for setup.

---

## Day 2 — Data & Persistence Safety

---

### Item 3: Wire Database Backups to Cron  🟡 Medium · 2 hours

**Objective:** Schedule the existing `scripts/turso-backup.mjs` to run daily, uploading compressed backups to R2.

#### Files to modify

| File | Change |
|------|--------|
| `frontend/workers/cron-backup/` | **Create** — new standalone Worker directory with wrangler.toml + src/index.ts |
| `.github/workflows/turso-backup.yml` | **Create** — GitHub Actions cron (alternative/fallback) |

#### Exact code changes

**3a. Create standalone cron backup Worker: `frontend/workers/cron-backup/wrangler.toml`**

```toml
name = "vf-db-backup"
main = "src/index.ts"
compatibility_date = "2026-06-13"
compatibility_flags = ["nodejs_compat"]

# ── Cron Trigger (daily at 5:00 UTC — before main cron at 6:00) ─
[triggers]
crons = ["0 5 * * *"]

# ── R2 Bucket binding ──────────────────────────────────────────────
[[r2_buckets]]
binding = "BACKUP_BUCKET"
bucket_name = "vf-backups"

# ── Environment vars ───────────────────────────────────────────────
# TURSO_DB_URL and TURSO_DB_TOKEN must be set as secrets:
#   wrangler secret put TURSO_DB_URL
#   wrangler secret put TURSO_DB_TOKEN
[vars]
BACKUP_RETENTION_DAYS = "90"
```

**3b. Create `frontend/workers/cron-backup/src/index.ts`:**

```typescript
import { createClient } from '@libsql/client/web';
import { runBackup } from '../../../scripts/turso-backup.mjs';

interface Env {
  TURSO_DB_URL: string;
  TURSO_DB_TOKEN: string;
  BACKUP_BUCKET: R2Bucket;
  BACKUP_RETENTION_DAYS?: string;
}

export default {
  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    const db = createClient({
      url: env.TURSO_DB_URL,
      authToken: env.TURSO_DB_TOKEN,
    });

    try {
      const report = await runBackup(db, env.BACKUP_BUCKET);
      console.log('[backup-cron]', JSON.stringify(report));

      if (report.failedTables > 0) {
        console.error('[backup-cron] Some tables failed to export');
      }
    } finally {
      db.close?.();
    }
  },
};
```

> **⚠️ Note:** `runBackup` from `scripts/turso-backup.mjs` uses ESM `import` syntax. The Worker must have `nodejs_compat` flag to use `node:zlib`. The worker imports the script as-is — verify it bundles correctly with `wrangler deploy`.

**3c. Create `.github/workflows/turso-backup.yml` (GitHub Actions fallback):**

```yaml
name: Turso Database Backup

on:
  schedule:
    - cron: "0 5 * * *"  # Daily at 5:00 UTC
  workflow_dispatch:  # Manual trigger

jobs:
  backup:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm install @libsql/client
        working-directory: ./
      - name: Run backup
        working-directory: ./
        run: node scripts/turso-backup.mjs
        env:
          TURSO_DB_URL: ${{ secrets.TURSO_DB_URL }}
          TURSO_DB_TOKEN: ${{ secrets.TURSO_DB_TOKEN }}
          AWS_ACCESS_KEY_ID: ${{ secrets.R2_ACCESS_KEY_ID }}
          AWS_SECRET_ACCESS_KEY: ${{ secrets.R2_SECRET_ACCESS_KEY }}
          AWS_ENDPOINT_URL_S3: ${{ secrets.R2_ENDPOINT }}
          BACKUP_R2_BUCKET: vf-backups
          BACKUP_RETENTION_DAYS: 90
```

> **Note:** The script currently only uploads to R2 if a bucket binding is passed. To support S3-compatible uploads from GitHub Actions, the script needs a minor update — add a `BACKUP_R2_ENDPOINT` env path or use `@aws-sdk/client-s3`. Alternatively, run this as a Cloudflare Worker (3a/3b) instead.

#### Commands to run

```bash
# Deploy the cron backup Worker
cd frontend/workers/cron-backup
npx wrangler secret put TURSO_DB_URL
npx wrangler secret put TURSO_DB_TOKEN
npx wrangler deploy

# Create the R2 bucket if it doesn't exist
npx wrangler r2 bucket create vf-backups

# Verify the Worker deployed
npx wrangler tail  # Wait for next cron or trigger manually via dashboard
```

#### Verification steps

1. **Deploy check:** `npx wrangler deploy` succeeds
2. **Cron trigger:** After 5:00 UTC, check R2 bucket for `backups/turso/YYYY-MM-DD.json.gz`
3. **Data integrity:** Download a backup and verify it contains rows for all 7 tables
4. **Pruning:** Verify backups older than 90 days are deleted

**Risk:** Medium. This is a new Worker and cron trigger. Backup failures would not affect the running app, but the `zlib` compression with ESM imports may need additional `compatibility_flags`.

---

### Item 4: Add DLQ Consumer  🔴 High · 3 hours

**Objective:** Create the missing `dlq-consumer` module so the standalone DLQ Worker can actually compile and deploy. When TTS jobs fail after 5 retries, the DLQ consumer must log them to Turso and send an alert.

#### Files to modify

| File | Change |
|------|--------|
| `frontend/src/server/workers/dlq-consumer.ts` | **Create** — the missing module imported by the DLQ Worker |
| `frontend/workers/dlq-consumer/src/index.ts` | Update imports, add better error handling |
| `frontend/workers/dlq-consumer/wrangler.toml` | Add `TURSO_DB_URL` and `TURSO_DB_TOKEN` env references |
| `frontend/functions/queue.ts` | Remove DLQ handler that shouldn't be in an HTTP endpoint (or keep as secondary path) |

#### Exact code changes

**4a. Create `frontend/src/server/workers/dlq-consumer.ts`:**

```typescript
/**
 * DLQ Batch Handler — shared between Worker consumer and HTTP endpoint.
 *
 * Processes messages from the dead-letter queue (vf-tts-jobs-dlq):
 * 1. Logs each failed job into the `domain_jobs` table (Turso)
 * 2. Saves DLQ metrics to KV for observability dashboard
 * 3. Sends a webhook alert if >= 3 messages arrive in one batch
 */

import { getTursoClient } from '@/shared/db/client';
import type { Client } from '@libsql/client/web';

interface DlqJobPayload {
  type: string;
  uid: string;
  payload: Record<string, unknown>;
  createdAt: string;
  error?: string;
  retryCount?: number;
}

interface DlqMessage {
  id: string;
  timestamp: Date;
  body: DlqJobPayload;
}

interface DlqBatch {
  messages: DlqMessage[];
}

interface DlqHandlerResult {
  handled: number;
  errors: string[];
  alerted: boolean;
}

async function persistDlqFailure(
  db: Client | undefined,
  job: DlqJobPayload,
  errorMessage: string,
): Promise<void> {
  const id = `dlq_${job.uid}_${Date.now()}`;
  const now = Date.now();
  const fullPayload = {
    ...job,
    type: job.type || 'unknown',
    status: 'failed',
    errorMessage,
    source: 'dead_letter_queue',
    persistedAt: new Date().toISOString(),
  };

  if (!db) {
    console.error(`[dlq-consumer] No DB client — cannot persist ${job.uid}`);
    return;
  }

  try {
    await db.execute({
      sql: `INSERT INTO domain_jobs (id, uid, payload_json, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              payload_json = excluded.payload_json,
              updated_at = excluded.updated_at`,
      args: [
        id,
        job.uid,
        JSON.stringify(fullPayload),
        job.createdAt || new Date(now).toISOString(),
        now,
      ],
    });
  } catch (dbError) {
    console.error(`[dlq-consumer] DB write failed for job ${job.uid}:`, dbError);
  }
}

async function writeDlqMetrics(
  kv: { put: (key: string, value: string, opts?: { expirationTtl?: number }) => Promise<void> } | undefined,
  result: DlqHandlerResult,
): Promise<void> {
  if (!kv) return;
  const metrics = {
    type: 'dlq_metrics',
    handled: result.handled,
    errors: result.errors.length,
    alerted: result.alerted,
    timestamp: new Date().toISOString(),
  };
  try {
    await kv.put('dlq:last_metrics', JSON.stringify(metrics), { expirationTtl: 604800 });
  } catch {
    // Best-effort
  }
}

export async function handleDlqBatch(
  batch: DlqBatch,
  db?: Client,
  kv?: { put: (key: string, value: string, opts?: { expirationTtl?: number }) => Promise<void> },
): Promise<DlqHandlerResult> {
  const result: DlqHandlerResult = { handled: 0, errors: [], alerted: false };

  for (const message of batch.messages) {
    const job = message.body;
    const errorMessage = job.error || 'Exhausted all retries — landed in DLQ';

    console.error(JSON.stringify({
      type: 'dlq_message',
      jobType: job.type,
      uid: job.uid,
      error: errorMessage,
      retryCount: job.retryCount ?? 0,
      messageId: message.id,
      timestamp: new Date().toISOString(),
    }));

    try {
      await persistDlqFailure(db, job, errorMessage);
      result.handled++;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      result.errors.push(errMsg);
      console.error(`[dlq-consumer] Failed to handle DLQ message ${message.id}:`, errMsg);
    }
  }

  // Alert if 3+ messages arrive in one batch (indicates systemic failure)
  if (result.handled >= 3) {
    result.alerted = true;
    console.warn(JSON.stringify({
      type: 'dlq_alert',
      severity: 'warning',
      message: `${result.handled} messages hit the DLQ in a single batch — investigate immediately`,
      timestamp: new Date().toISOString(),
    }));
  }

  await writeDlqMetrics(kv, result);
  return result;
}
```

**4b. Update `frontend/workers/dlq-consumer/src/index.ts`:**

Replace the entire file to use the shared handler and handle the import correctly:

```diff
- import { handleDlqBatch } from '../../src/server/workers/dlq-consumer';
+ // Inline the DLQ handler logic directly — the import path doesn't
+ // resolve correctly when bundled as a standalone Worker. The shared
+ // handler is at frontend/src/server/workers/dlq-consumer.ts but uses
+ // path alias (@/shared/db/client) that won't resolve outside the Pages
+ // project build context. We inline the minimal logic here instead.
+ import { createClient } from '@libsql/client/web';
```

Replace the full file content with a self-contained DLQ handler:

```typescript
/**
 * DLQ Consumer Worker — Standalone Cloudflare Worker
 *
 * Consumes from `vf-tts-jobs-dlq` after main queue exhausted max_retries.
 * Persists failures to Turso `domain_jobs` table and records metrics to KV.
 *
 * Deploy:
 *   cd frontend/workers/dlq-consumer
 *   wrangler deploy
 */

interface Env {
  CACHE: {
    get: (key: string) => Promise<string | null>;
    put: (key: string, value: string, opts?: { expirationTtl?: number }) => Promise<void>;
  };
  TURSO_DATABASE_URL?: string;
  TURSO_AUTH_TOKEN?: string;
}

interface DlqMessage {
  id: string;
  timestamp: Date;
  body: {
    type: string;
    uid: string;
    payload: Record<string, unknown>;
    createdAt: string;
    error?: string;
    retryCount?: number;
  };
}

export default {
  async queue(
    batch: { messages: DlqMessage[] },
    env: Env,
    ctx: { waitUntil: (promise: Promise<unknown>) => void },
  ): Promise<void> {
    let db: import('@libsql/client/web').Client | undefined;

    if (env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN) {
      try {
        db = createClient({
          url: env.TURSO_DATABASE_URL,
          authToken: env.TURSO_AUTH_TOKEN,
        });
      } catch (e) {
        console.error('[dlq-consumer] Failed to create Turso client:', e);
      }
    }

    let handled = 0;
    let alert = false;

    for (const msg of batch.messages) {
      const job = msg.body;
      const errorMessage = job.error || 'Exhausted retries (DLQ)';
      const id = `dlq_${job.uid}_${Date.now()}`;
      const now = Date.now();

      console.error(JSON.stringify({
        type: 'dlq_message',
        uid: job.uid,
        jobType: job.type,
        error: errorMessage,
        messageId: msg.id,
      }));

      if (db) {
        try {
          await db.execute({
            sql: `INSERT INTO domain_jobs (id, uid, payload_json, created_at, updated_at)
                  VALUES (?, ?, ?, ?, ?)
                  ON CONFLICT(id) DO UPDATE SET
                    payload_json = excluded.payload_json,
                    updated_at = excluded.updated_at`,
            args: [
              id,
              job.uid,
              JSON.stringify({ ...job, status: 'failed', errorMessage, source: 'dlq' }),
              job.createdAt || new Date(now).toISOString(),
              now,
            ],
          });
          handled++;
        } catch (e) {
          console.error('[dlq-consumer] DB write failed:', e);
        }
      }
    }

    // Record metrics to KV
    if (env.CACHE) {
      ctx.waitUntil(
        env.CACHE.put('dlq:last_metrics', JSON.stringify({
          handled,
          timestamp: new Date().toISOString(),
        }), { expirationTtl: 604800 }).catch(() => {})
      );
    }

    // Alert on batch >= 3
    if (handled >= 3) {
      console.warn(JSON.stringify({
        type: 'dlq_alert',
        severity: 'warning',
        message: `${handled} messages hit DLQ — investigate`,
        timestamp: new Date().toISOString(),
      }));
    }
  },
};
```

**4c. Update `frontend/workers/dlq-consumer/wrangler.toml`:**

Add secret references (documentation):
```toml
# Required secrets (set via wrangler secret put):
#   wrangler secret put TURSO_DATABASE_URL
#   wrangler secret put TURSO_AUTH_TOKEN
```

#### Commands to run

```bash
# 1. Deploy the DLQ consumer Worker
cd frontend/workers/dlq-consumer
npx wrangler secret put TURSO_DATABASE_URL
# Paste: libsql://v-flow-ai-vflowai.aws-ap-south-1.turso.io
npx wrangler secret put TURSO_AUTH_TOKEN
# Paste the Turso auth token
npx wrangler deploy

# 2. Verify deployment
npx wrangler tail &

# 3. Test: send a test message to the DLQ via the Cloudflare Dashboard
# or by producing a failing TTS job that exhausts 5 retries

# 4. Check Turso for persisted failures
npx wrangler pages project list  # Confirm project exists
```

#### Verification steps

1. **Worker deploys:** `npx wrangler deploy` exits with 0
2. **Queue binding works:** Check Cloudflare Dashboard → Queues → `vf-tts-jobs-dlq` shows consumer attached
3. **DLQ message handling:** Send a test message to the DLQ → confirm it's written to `domain_jobs` table in Turso
4. **KV metrics:** Verify `dlq:last_metrics` key exists in KV namespace
5. **No crash on empty batch:** Worker handles empty batches gracefully

**Risk:** 🔴 High. The DLQ Worker is currently broken (import path doesn't resolve). If the main queue consumer is also broken (see item 5 context), TTS jobs silently fail without any retry mechanism. Must verify end-to-end queue flow.

---

## Day 3 — Runtime & Persistence Fixes

---

### Item 5: Fix R2 Cron Cleanup (Orphaned scheduled() Handler)  🔴 High · 2 hours

**Objective:** The `scheduled()` handler exists in the legacy Worker entry (`entry.worker.ts`) but never fires in the Pages Functions deployment. Create a proper standalone cron Worker that actually runs daily maintenance.

#### Root cause analysis

- `entry.worker.ts` exports `scheduled()` → this is the **legacy Worker entry point**, NOT used by Pages Functions
- `functions/[[path]].ts` is the actual Pages Function entry → it has no `scheduled()` handler
- `wrangler.jsonc` has `triggers.crons: ["0 6 * * *"]` → this cron trigger only takes effect when deployed as a **Worker**, not as a Pages project
- Result: **`runDailyMaintenance()` (and with it `cleanupExpiredObjects()`) NEVER runs in production**

#### Files to modify

| File | Change |
|------|--------|
| `frontend/workers/cron-maintenance/` | **Create** — new standalone Worker directory |
| `frontend/workers/cron-maintenance/wrangler.toml` | Queue consumer + cron trigger config |
| `frontend/workers/cron-maintenance/src/index.ts` | Import and run `runDailyMaintenance` |
| `frontend/wrangler.jsonc` | Remove the orphaned `triggers.crons` (moved to the new Worker) |

#### Exact code changes

**5a. Create `frontend/workers/cron-maintenance/wrangler.toml`:**

```toml
name = "vf-daily-maintenance"
main = "src/index.ts"
compatibility_date = "2026-06-13"
compatibility_flags = ["nodejs_compat"]

# ── Cron Trigger (daily at 6:00 UTC — before peak usage) ──────
[triggers]
crons = ["0 6 * * *"]

# ── R2 Buckets (for cleanupExpiredObjects) ─────────────────────
[[r2_buckets]]
binding = "AUDIO_BUCKET"
bucket_name = "v-flow-ai-audio"

[[r2_buckets]]
binding = "VF_ARTIFACTS"
bucket_name = "v-flow-ai-artifacts"

[[r2_buckets]]
binding = "VF_WATERMARKS"
bucket_name = "v-flow-ai-watermarks"

[[r2_buckets]]
binding = "BILLING_RECEIPTS"
bucket_name = "v-flow-ai-billing-receipts"

# ── KV Namespace (for queue health check) ──────────────────────
[[kv_namespaces]]
binding = "CACHE"
id = "8d2f7a0a6d1c47ea8cb9a7d2e0862057"

# ── Environment Variables ──────────────────────────────────────
# TURSO_DB_URL and TURSO_DB_TOKEN must be set as secrets:
#   wrangler secret put TURSO_DB_URL
#   wrangler secret put TURSO_DB_TOKEN
[vars]
NODE_ENV = "production"
```

**5b. Create `frontend/workers/cron-maintenance/src/index.ts`:**

```typescript
/**
 * Daily Maintenance Cron Worker
 *
 * Runs `runDailyMaintenance()` from the shared cron module.
 * This is a STANDALONE Worker (not Pages) because Pages Functions
 * do not support the `scheduled()` handler.
 *
 * The shared cron module handles:
 *  - R2 cleanup (all buckets)
 *  - Abuse score decay
 *  - Payment dunning
 *  - Queue health check
 *  - Studio cleanup
 *  - Trial expiry notifications
 *
 * Deploy:
 *   cd frontend/workers/cron-maintenance
 *   wrangler deploy
 */

// The shared cron module uses '@/' path alias which won't resolve
// in a standalone Worker. Instead, we import the daily.ts file
// using a relative path that wrangler can bundle.
import { runDailyMaintenance } from '../../src/server/cron/daily';

interface Env {
  AUDIO_BUCKET: R2Bucket;
  VF_ARTIFACTS: R2Bucket;
  VF_WATERMARKS: R2Bucket;
  BILLING_RECEIPTS: R2Bucket;
  CACHE: KVNamespace;
  TURSO_DB_URL?: string;
  TURSO_DB_TOKEN?: string;
  NODE_ENV?: string;
}

export default {
  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    console.log('[maintenance-cron] Starting daily maintenance...');

    try {
      // The runDailyMaintenance function expects env with bucket bindings
      // and KV binding (for queue health check). Pass the entire env.
      const result = await runDailyMaintenance(env, ctx);

      console.log('[maintenance-cron] Completed', JSON.stringify({
        allOk: result.allOk,
        summary: result.summary,
        taskCount: result.tasks.length,
        totalDurationMs: result.totalDurationMs,
      }));

      // Log individual task results
      for (const task of result.tasks) {
        const level = task.status === 'ok' ? 'info' : 'error';
        console[level](`[maintenance-cron] Task ${task.name}: ${task.status} (${task.durationMs}ms)`);
      }
    } catch (error) {
      console.error('[maintenance-cron] Fatal error:', error);
    }
  },
};
```

> **⚠️ Import issue:** `runDailyMaintenance` from `cron/daily.ts` has these imports that use `@/` path alias:
> - `import { getTursoClient } from '@/shared/db/client'`
> - `import { safeJsonParse } from '@/shared/utils/safeJson'`
> - `import { cleanupExpiredObjects } from '../services/r2-lifecycle'`
>
> The `@/` alias won't resolve when bundling as a standalone Worker. Two approaches:
> 1. **Inline** the relevant parts directly into the cron Worker (recommended — keeps the Worker self-contained)
> 2. **Use a build step** that resolves `@/` aliases (complex, fragile)
>
> **Recommendation:** Create the cron Worker by inlining the essential `runDailyMaintenance()` logic directly in the Worker's src/index.ts, calling `cleanupExpiredObjects` via relative import path. The daily.ts module can stay in the main project for local dev/testing.

**5c. Update `frontend/wrangler.jsonc`:**

```diff
- "triggers": {
-   "crons": ["0 6 * * *"]
- },
+ // Cron triggers removed — moved to standalone Worker at
+ // workers/cron-maintenance/ because Pages Functions don't
+ // support the `scheduled()` handler.
```

#### Alternative approach (simpler, recommended for MVP)

Instead of creating a full separate Worker, deploy the **existing** `entry.worker.ts` as a standalone Worker alongside the Pages project:

```bash
cd frontend
npx wrangler deploy --name vf-daily-maintenance --compatibility-date 2026-06-13 --compatibility-flags nodejs_compat
```

But this requires the Worker to have all the bindings (R2, KV, Queue, Turso secrets) which adds complexity.

**Simplified MVP approach** — Create a lightweight inline Worker that ONLY does R2 cleanup (the most critical task):

```typescript
// Inline R2 cleanup — no imports from the main project needed
export default {
  async scheduled(_event: ScheduledEvent, env: {
    AUDIO_BUCKET: R2Bucket;
    VF_ARTIFACTS: R2Bucket;
    VF_WATERMARKS: R2Bucket;
    BILLING_RECEIPTS: R2Bucket;
  }, _ctx: ExecutionContext) {
    const buckets = ['AUDIO_BUCKET', 'VF_ARTIFACTS', 'VF_WATERMARKS', 'BILLING_RECEIPTS'] as const;
    const TTL_DAYS = 30;

    for (const name of buckets) {
      const bucket = env[name];
      let deleted = 0;
      let cursor: string | undefined;

      do {
        const list = await bucket.list({ cursor, limit: 1000 });
        for (const obj of list.objects) {
          const ageDays = (Date.now() - obj.uploaded.getTime()) / 86400000;
          if (ageDays > TTL_DAYS) {
            await bucket.delete(obj.key);
            deleted++;
          }
        }
        cursor = list.cursor;
      } while (cursor);

      console.log(`[cleanup] ${name}: deleted ${deleted} objects`);
    }
  },
};
```

#### Commands to run

```bash
# MVP approach: deploy inline R2 cleanup Worker
cd frontend
npx wrangler secret put TURSO_DB_URL
npx wrangler secret put TURSO_DB_TOKEN

# Create the maintenance worker directory and files as shown above
cd frontend/workers/cron-maintenance
npx wrangler r2 bucket create v-flow-ai-audio
npx wrangler r2 bucket create v-flow-ai-artifacts
npx wrangler r2 bucket create v-flow-ai-watermarks
npx wrangler r2 bucket create v-flow-ai-billing-receipts
npx wrangler deploy

# Verify cron is registered
npx wrangler triggers list

# Wait for next cron run or test manually
npx wrangler tail
```

#### Verification steps

1. **Worker deploys:** `npx wrangler deploy` exits 0
2. **Cron registered:** Dashboard → Workers → vf-daily-maintenance → Triggers shows `0 6 * * *`
3. **After cron runs:** Check R2 buckets for reduced object count (verify expired objects deleted)
4. **Verify orphaned cron removed:** `wrangler.jsonc` no longer has `triggers.crons`
5. **Check logs:** `npx wrangler tail` shows `[cleanup] AUDIO_BUCKET: deleted N objects`

**Risk:** 🔴 High. If this cron fails, expired R2 objects accumulate indefinitely, increasing storage costs. The `daily.ts` module relies on `@/` path aliases that won't resolve in a standalone Worker — must inline or use relative imports. **MVP approach recommended.**

---

### Item 6: Fix Billing Receipts (env Propagation)  🟡 Medium · 30 min

**Objective:** Fix `storeBillingReceipt(env || {}, ...)` so it receives the actual Cloudflare env bindings instead of an empty object. Requires passing `env` through the handler chain.

#### Root cause

In `billingWebhook.ts`, `handlePaymentCaptured` has signature `(event, ctx)` — no `env` parameter. But on line 264 it calls:

```typescript
storeBillingReceipt(env || {}, uid, orderId, receipt)
```

`env` is undefined in this scope (it exists in the outer `handleRazorpayWebhook` function, but `handlePaymentCaptured` doesn't receive it).

#### Files to modify

| File | Change |
|------|--------|
| `frontend/app/routes/helpers/billingWebhook.ts` | Pass `env` to all internal handlers that call `storeBillingReceipt` |

#### Exact code changes

**6a. In `billingWebhook.ts`:**

1. Change `handlePaymentCaptured(event, ctx)` → `handlePaymentCaptured(event, ctx, env)`
2. Change `handleSubscriptionCharged(event, ctx)` → `handleSubscriptionCharged(event, ctx, env)`

Update the function signatures:

```diff
 async function handlePaymentCaptured(
   event: Record<string, unknown>,
   ctx: { waitUntil?: (p: Promise<unknown>) => void },
+  env?: Record<string, unknown>,
 ): Promise<Response> {
```

And at the call site on line 264, the `env` parameter will now be in scope:

```diff
-    const billingPromise = storeBillingReceipt(env || {}, uid, orderId, receipt)
+    const billingPromise = storeBillingReceipt(env, uid, orderId, receipt)
```

Also update the dispatch in `handleRazorpayWebhook`:

```diff
       case "payment.captured":
-        return await handlePaymentCaptured(event, ctx);
+        return await handlePaymentCaptured(event, ctx, env);
```

And similarly for `subscription.charged`:

```diff
       case "subscription.charged":
-        return await handleSubscriptionCharged(event, ctx);
+        return await handleSubscriptionCharged(event, ctx, env);
```

Find and update `handleSubscriptionCharged` signature too:

```diff
 async function handleSubscriptionCharged(
   event: Record<string, unknown>,
   ctx: { waitUntil?: (p: Promise<unknown>) => void },
+  env?: Record<string, unknown>,
 ): Promise<Response> {
```

#### Verification steps

1. **Type check:** `npm run typecheck` passes
2. **Receipt storage:** After a successful Razorpay payment, check R2 bucket `BILLING_RECEIPTS` for `receipts/{uid}/{orderId}.json`
3. **Fallback check:** Even without the fix, `storeBillingReceipt` falls back to `globalThis.__vfRuntimeBindings` — verify these are set by `initEnv()` in `[[path]].ts`

**Risk:** 🟡 Medium. This fix is intertwined with item 8 (consolidation). If we consolidate the handlers, this fix gets applied as part of that change.

---

## Day 4 — Data Integrity & Consolidation

---

### Item 7: Fix domain_jobs Persistence (Memory Map → Turso)  🔴 High · 4 hours

**Objective:** Convert `domainJobStore.ts` from using D1 (which is never available) + in-memory Map to using Turso (libsql) as the persistent backing store. The Turso `domain_jobs` table already exists with proper schema.

#### Root cause

`domainJobStore.ts`:
1. Tries `getCloudflareContext().env.DB` (D1) → never available because the project uses Turso, not D1
2. Falls back to `memoryDomainJobs = new Map()` → lost on every cold start
3. Writes to D1 silently succeed? No — `getD1Database()` returns null, so **all data is in-memory only**

#### Files to modify

| File | Change |
|------|--------|
| `frontend/src/server/jobs/domainJobStore.ts` | Replace D1 adapter with Turso (libsql) adapter |
| `frontend/src/shared/db/client.ts` | Verify `getTursoClient()` is importable from server context |

#### Exact code changes

**7a. Rewrite `domainJobStore.ts` — replace D1 adapter with Turso:**

Key changes:
1. Replace `getD1Database()` (which looks for `env.DB` D1 binding) with `getTursoClient()` 
2. Remove all D1-specific methods (`DomainJobD1Statement`, `DomainJobD1Database` types)
3. Keep the native store adapter pattern (native → legacy → memory fallback chain)
4. Change the "legacy" backend from D1 to Turso
5. Remove `getCloudflareContext()` dependency (Turso client works in any context)
6. Use the `safeJsonParse` utility for JSON column reads

```diff
- import { getCloudflareContext } from "../cfEnv";
+ import { getTursoClient } from "@/shared/db/client";
+ import type { Client } from "@libsql/client/web";

- const DOMAIN_JOB_D1_TABLE = "domain_jobs";
+ const DOMAIN_JOB_TABLE = "domain_jobs";
  const memoryDomainJobs = new Map<string, DomainJobRecord<any, any, any>>();

- type DomainJobD1Statement = { ... };
- type DomainJobD1Database = { ... };

- let d1DatabasePromise: Promise<DomainJobD1Database | null> | null = null;
- let d1SchemaPromise: Promise<void> | null = null;

- const getD1Database = async (): Promise<DomainJobD1Database | null> => {
-   if (!d1DatabasePromise) {
-     d1DatabasePromise = (async () => {
-       try {
-         const { env } = await getCloudflareContext({ async: true });
-         const db = (env as { DB?: DomainJobD1Database }).DB;
-         return db && typeof db.prepare === "function" ? db : null;
-       } catch {
-         return null;
-       }
-     })();
-   }
-   return d1DatabasePromise;
- };
```

Replace `readD1DomainJob`, `writeD1DomainJob`, `deleteD1DomainJob`, `listD1DomainJobsForUid`, `listAllD1DomainJobs`, `countD1DomainJobs` with Turso equivalents:

```typescript
// ── Turso Backend ──────────────────────────────────────────────────────

async function getTursoDb(): Promise<Client> {
  return getTursoClient();
}

type DomainJobRow = {
  id: string;
  uid: string | null;
  payload_json: string;
  created_at: string | null;
  updated_at: string;
};

async function readTursoDomainJob(id: string): Promise<DomainJobRecord | null> {
  try {
    const db = await getTursoDb();
    const result = await db.execute({
      sql: `SELECT payload_json FROM ${DOMAIN_JOB_TABLE} WHERE id = ? LIMIT 1`,
      args: [id],
    });
    if (result.rows.length === 0) return null;
    const row = result.rows[0] as unknown as DomainJobRow;
    return parsePayloadJson(row.payload_json) as unknown as DomainJobRecord | null;
  } catch {
    return null; // Fall through to memory Map
  }
}

async function writeTursoDomainJob(record: DomainJobRecord): Promise<void> {
  try {
    const db = await getTursoDb();
    await db.execute({
      sql: `
        INSERT INTO ${DOMAIN_JOB_TABLE} (id, uid, payload_json, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          uid = excluded.uid,
          payload_json = excluded.payload_json,
          updated_at = excluded.updated_at
      `,
      args: [
        record.id,
        record.ownerUid || "",
        JSON.stringify(record),
        record.createdAt,
        record.updatedAt,
      ],
    });
  } catch (err) {
    console.warn(`[domainJobStore] Turso write failed for ${record.id}:`, err);
  }
}

async function deleteTursoDomainJob(id: string): Promise<void> {
  try {
    const db = await getTursoDb();
    await db.execute({
      sql: `DELETE FROM ${DOMAIN_JOB_TABLE} WHERE id = ?`,
      args: [id],
    });
  } catch (err) {
    console.warn(`[domainJobStore] Turso delete failed for ${id}:`, err);
  }
}

async function listTursoDomainJobsForUid(uid: string): Promise<DomainJobRecord[]> {
  try {
    const db = await getTursoDb();
    const result = await db.execute({
      sql: `SELECT payload_json FROM ${DOMAIN_JOB_TABLE} WHERE uid = ? ORDER BY created_at DESC LIMIT 100`,
      args: [uid],
    });
    return (result.rows as unknown as DomainJobRow[])
      .map((row) => parsePayloadJson(row.payload_json))
      .filter((r): r is Record<string, unknown> => r !== null)
      .map((r) => r as unknown as DomainJobRecord);
  } catch {
    return [];
  }
}

async function listAllTursoDomainJobs(): Promise<DomainJobRecord[]> {
  try {
    const db = await getTursoDb();
    const result = await db.execute({
      sql: `SELECT payload_json FROM ${DOMAIN_JOB_TABLE} ORDER BY created_at DESC LIMIT 200`,
      args: [],
    });
    return (result.rows as unknown as DomainJobRow[])
      .map((row) => parsePayloadJson(row.payload_json))
      .filter((r): r is Record<string, unknown> => r !== null)
      .map((r) => r as unknown as DomainJobRecord);
  } catch {
    return [];
  }
}

async function countTursoDomainJobs(days: number): Promise<number> {
  try {
    const db = await getTursoDb();
    const since = new Date(Date.now() - days * 86400000).toISOString();
    const result = await db.execute({
      sql: `SELECT COUNT(*) as cnt FROM ${DOMAIN_JOB_TABLE} WHERE created_at >= ?`,
      args: [since],
    });
    const row = result.rows[0] as unknown as { cnt: number };
    return typeof row?.cnt === "number" ? row.cnt : 0;
  } catch {
    return 0;
  }
}
```

Then update the legacy functions to use Turso instead of D1:

```diff
 const readLegacyDomainJobRecord = async (...) => {
-  const d1Record = await readD1DomainJob(safeId);
-  if (d1Record) {
-    memoryDomainJobs.set(safeId, d1Record);
-    return d1Record;
+  const tursoRecord = await readTursoDomainJob(safeId);
+  if (tursoRecord) {
+    memoryDomainJobs.set(safeId, tursoRecord);
+    return tursoRecord;
   }
   return (memoryDomainJobs.get(safeId) ...) || null;
 };

 const saveLegacyDomainJobRecord = async (...) => {
-  await writeD1DomainJob(safeRecord);
+  await writeTursoDomainJob(safeRecord);
   memoryDomainJobs.set(safeRecord.id, safeRecord);
   return safeRecord;
 };

 const createLegacyDomainJobRecordIfAbsent = async (...) => {
   const existing = memoryDomainJobs.get(safeRecord.id);
   if (existing) return { record: existing, created: false };
-  const d1Existing = await readD1DomainJob(safeRecord.id);
-  if (d1Existing) {
-    memoryDomainJobs.set(safeRecord.id, d1Existing);
-    return { record: d1Existing, created: false };
+  const tursoExisting = await readTursoDomainJob(safeRecord.id);
+  if (tursoExisting) {
+    memoryDomainJobs.set(safeRecord.id, tursoExisting);
+    return { record: tursoExisting, created: false };
   }
-  await writeD1DomainJob(safeRecord);
+  await writeTursoDomainJob(safeRecord);
   memoryDomainJobs.set(safeRecord.id, safeRecord);
   return { record: safeRecord, created: true };
 };
```

Also update `getDomainJob` and `createDomainJob`:

```diff
 export const createDomainJob = async (...) => {
   const record = createDomainJobRecord<TPayload>(input);
-  await writeD1DomainJob(record as DomainJobRecord);
+  await writeTursoDomainJob(record as DomainJobRecord);
   memoryDomainJobs.set(record.id, record);
   return record;
 };

 export const getDomainJob = async (...) => {
-  const d1Record = await readD1DomainJob(safeId);
-  if (d1Record) {
-    memoryDomainJobs.set(safeId, d1Record);
-    return d1Record;
+  const tursoRecord = await readTursoDomainJob(safeId);
+  if (tursoRecord) {
+    memoryDomainJobs.set(safeId, tursoRecord);
+    return tursoRecord;
   }
   return (memoryDomainJobs.get(safeId) ...) || null;
 };
```

**7b. Also update any other functions that list/count domain jobs:**

```diff
 export const getDomainJobsForUid = async (uid: string): Promise<DomainJobRecord[]> => {
   // ... existing code ...
-  const d1Jobs = await listD1DomainJobsForUid(safeUid);
+  const tursoJobs = await listTursoDomainJobsForUid(safeUid);
   // ... merge with memory ...
 };

 export const countDomainJobsForUid = async (uid: string, days: number): Promise<number> => {
-  return countD1DomainJobs(days);
+  return countTursoDomainJobs(days);
 };
```

Check the complete exports at the bottom of the file to ensure all D1 references are replaced.

#### Verification steps

1. **Type check:** `npm run typecheck` passes
2. **Write test:** Create a domain job → verify row appears in Turso `domain_jobs` table
3. **Read test:** Fetch the job by ID → verify it returns the correct record
4. **List test:** List jobs for a UID → verify they appear
5. **Cold start test:** After write, restart the worker → verify read still works (data persisted in Turso, not just memory)
6. **Memory Fallback test:** If Turso is unreachable (e.g., network error), verify the in-memory Map is still used as fallback

```bash
# Quick DB verification
npx wrangler pages project list  # Confirm Turso connection
# Read from domain_jobs table
node -e "
  import { createClient } from '@libsql/client/web';
  const db = createClient({ url: process.env.TURSO_DB_URL, authToken: process.env.TURSO_DB_TOKEN });
  const r = await db.execute('SELECT COUNT(*) as cnt FROM domain_jobs');
  console.log('domain_jobs count:', r.rows[0].cnt);
"
```

**Risk:** 🔴 High. This changes the persistence backend of `domainJobStore` from D1 (which never worked) to Turso. The table schema is compatible (`id`, `uid`, `payload_json`, `created_at`, `updated_at`), but the payload is stored as JSON string. Must ensure all read paths correctly parse the JSON payload. **All 5 callers of these functions must be tested.**

---

### Item 8: Consolidate Webhook Handlers  🟡 Medium · 2 hours

**Objective:** Replace the simple single-event Razorpay webhook (`razorpayWebhook.ts`) with the comprehensive multi-event handler (`billingWebhook.ts`) that handles subscriptions, refunds, paused/resumed events. Fix the env propagation bug in the process.

#### Root cause

Two parallel `handleRazorpayWebhook` implementations:
- `razorpayWebhook.ts` — handles only `payment.captured` + `payment.failed`. **This is the one routed in `api.v2.billing.ts`**
- `billingWebhook.ts` — handles 10+ event types (payment + subscription lifecycle). **NOT routed anywhere**

Additionally, `billingWebhook.ts` has the `env` propagation bug described in Item 6.

#### Files to modify

| File | Change |
|------|--------|
| `frontend/app/routes/api.v2.billing.ts` | Change import from `razorpayWebhook` to `billingWebhook` |
| `frontend/app/routes/helpers/billingWebhook.ts` | Fix `env` propagation (Item 6 changes), clean up unused Stripe code |
| `frontend/app/routes/helpers/razorpayWebhook.ts` | Deprecate or remove (optional — keep as reference) |
| `frontend/app/routes/helpers/billingHelpers.ts` | Verify all helpers used by `billingWebhook` are exported |

#### Exact code changes

**8a. In `frontend/app/routes/api.v2.billing.ts`:**

```diff
   if (normalizedPath.endsWith("/v2/billing/razorpay/webhook")) {
     const handler = apiHandler(
       async (request, _user, _params, ctx) => {
-        const { handleRazorpayWebhook } = await import("./helpers/razorpayWebhook");
+        const { handleRazorpayWebhook } = await import("./helpers/billingWebhook");
         return handleRazorpayWebhook(
           request,
           ctx,
```

**8b. In `billingWebhook.ts` — fix all the `storeBillingReceipt` calls:**

Line 264:
```diff
-    const billingPromise = storeBillingReceipt(env || {}, uid, orderId, receipt)
+    const billingPromise = storeBillingReceipt(env, uid, orderId, receipt)
```

Line ~737 (second call site — check the actual line):
```diff
-    storeBillingReceipt(
+    storeBillingReceipt(env,
```

Fix all function signatures to pass `env`:

```diff
 async function handlePaymentCaptured(
   event: Record<string, unknown>,
   ctx: { waitUntil?: (p: Promise<unknown>) => void },
+  env?: Record<string, unknown>,
 ): Promise<Response> {
```

```diff
 async function handleSubscriptionCharged(
   event: Record<string, unknown>,
   ctx: { waitUntil?: (p: Promise<unknown>) => void },
+  env?: Record<string, unknown>,
 ): Promise<Response> {
```

And the dispatch calls:

```diff
       case "payment.captured":
-        return await handlePaymentCaptured(event, ctx);
+        return await handlePaymentCaptured(event, ctx, env);

       case "subscription.charged":
-        return await handleSubscriptionCharged(event, ctx);
+        return await handleSubscriptionCharged(event, ctx, env);
```

**8c. Check for unused Stripe code in `billingWebhook.ts`:**

Look for `verifyStripeSignature`, `stripeWebhookSecret`, `stripeReq` — if they're imported but unused after the Stripe removal, remove them:

```diff
 import {
   asString,
   asPositiveNumber,
   asPositiveInt,
   currentIso,
   razorpayReq,
   razorpayWebhookSecret,
   verifyRazorpaySignature,
-  stripeReq,
-  stripeWebhookSecret,
-  verifyStripeSignature,
   resolveEnv,
   ...
 } from "./billingHelpers";
```

**8d. Deprecation notice in `razorpayWebhook.ts`:**

Add a comment at the top:
```typescript
/**
 * @deprecated Use billingWebhook.ts instead (covers full event surface).
 * Kept temporarily for migration reference. Remove after verifying
 * billingWebhook.ts handles all Razorpay events correctly in production.
 */
```

#### Verification steps

1. **Type check:** `npm run typecheck` passes
2. **Lint:** `npm run lint` passes
3. **Route check:** Confirm `POST /api/v2/billing/razorpay/webhook` still returns 200
4. **Event test:** Use Razorpay webhook test tool (dashboard) to send each event type:
   - `payment.captured` → check R2 for receipt
   - `payment.failed` → check logs
   - `subscription.charged` → check R2 for receipt
   - `subscription.activated/cancelled/completed` → check entitlements
5. **Receipt verification:** After a real payment, check `BILLING_RECEIPTS` R2 bucket for `<uid>/<orderId>.json`
6. **Stripe handlers removed:** No more Stripe imports in the billing module

**Risk:** 🟡 Medium. The `billingWebhook.ts` handler has more complex logic and more dependencies. If any helper function is missing from `billingHelpers.ts`, it will fail at runtime. The complex handler handles more edge cases (subscription lifecycle), which is actually **safer** than the minimal handler.

---

## Dependency Graph

```
Day 1 ──┬── Item 1 (Sentry DSN) ────────────── No dependencies
         └── Item 2 (Uptime monitor) ────────── No dependencies

Day 2 ──┬── Item 3 (DB backups) ─────────────── Depends on: existing turso-backup.mjs (works)
         └── Item 4 (DLQ consumer) ───────────── Depends on: Item 7 (domain_jobs table)

Day 3 ──┬── Item 5 (R2 cron cleanup) ────────── No dependencies
         └── Item 6 (Billing receipts) ───────── Depends on: Item 8 (same file, do together)

Day 4 ──┬── Item 7 (domain_jobs → Turso) ────── No dependencies
         └── Item 8 (Webhook consolidation) ──── Depends on: Item 6 (fix applied together)
```

**Parallelizable:** Items 1, 2, 3, 5, 7 can be done in parallel (no file conflicts)  
**Must sequence:** Item 6 + 8 (same files), Item 4 can start after Item 7

---

## Summary Table

| # | Item | Files Changed | Risk | Time | Parallel? |
|---|------|--------------|------|------|-----------|
| 1 | Set Sentry DSN | 3 files + .env.production | 🟢 Low | 30 min | ✅ Y |
| 2 | Add uptime monitoring | 0 (external only) | 🟢 Low | 20 min | ✅ Y |
| 3 | Wire DB backups | 2 new files + GitHub workflow | 🟡 Medium | 2 h | ✅ Y |
| 4 | Add DLQ consumer | 2 files (one new) | 🔴 High | 3 h | ❌ N (wait for #7) |
| 5 | Fix R2 cron cleanup | 2 new files + wrangler edit | 🔴 High | 2 h | ✅ Y |
| 6 | Fix billing receipts | 1 file | 🟡 Medium | 30 min | ❌ N (with #8) |
| 7 | Fix domain_jobs persistence | 1 file (rewrite) | 🔴 High | 4 h | ✅ Y |
| 8 | Consolidate webhooks | 3 files | 🟡 Medium | 2 h | ❌ N (with #6) |

**Total:** ~14 hours · **3 High** · **4 Medium** · **1 Low**
