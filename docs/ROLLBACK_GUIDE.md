# Rollback Guide — V-Flow AI

> **Purpose:** Step-by-step rollback instructions for every major change in each phase.
> **Applies to:** Production, Staging, and Local environments.
> **Last updated:** 2026-06-23

---

## Table of Contents

1. [General Rollback Principles](#1-general-rollback-principles)
2. [Phase 1: Production Hardening](#2-phase-1-production-hardening)
3. [Phase 2: Architecture & Blob Migration](#3-phase-2-architecture--blob-migration)
4. [Phase 3: RR7 → RR8 Migration](#4-phase-3-rr7--rr8-migration)
5. [Phase 4: Final QA & Polish](#5-phase-4-final-qa--polish)
6. [Database Rollback](#6-database-rollback)
7. [Secrets Rollback](#7-secrets-rollback)
8. [Cloudflare Config Rollback](#8-cloudflare-config-rollback)
9. [Emergency Rollback Script](#9-emergency-rollback-script)

---

## 1. General Rollback Principles

### Rollback Decision Flow

```
Is the issue affecting all users?
  ├── YES → Immediate rollback (no investigation)
  │         Steps:
  │         1. `git revert HEAD --no-edit`
  │         2. `git push origin main --force-with-lease`
  │         3. `npx wrangler pages deploy --branch main`
  │         4. Verify: curl -f https://v-flow.ai/api/health
  │
  └── NO  → Assess severity:
            ├── Data loss risk → Rollback immediately
            ├── Performance degradation → Rollback within 1 hour
            ├── Minor visual bug → No rollback; fix-forward
            └── New feature broken → Fix-forward preferred
```

### Rollback Levels

| Level | Scope | Time | Risk |
|-------|-------|------|------|
| **L1 — Git revert** | Code only | 2 min | Low |
| **L2 — Git revert + DB migration down** | Code + Schema | 5 min | Medium |
| **L3 — Full environment redeploy** | Code + DB + Config | 15 min | Medium |
| **L4 — DNS failover to static fallback** | Infrastructure | 30 min | Low |

---

## 2. Phase 1: Production Hardening

### Changes Made
- Environment variable validation (env.ts, apiWrapper.ts)
- Error boundary stabilization (entry.server.tsx)
- Security headers hardening ([[path]].ts)

### Rollback: Git Revert
```bash
# Find the Phase 1 commit(s)
git log --oneline --grep="Phase 1"

# Revert each commit in reverse order
git revert <commit-hash-3> --no-edit
git revert <commit-hash-2> --no-edit
git revert <commit-hash-1> --no-edit

# Or revert the merge commit
git revert -m 1 <merge-commit-hash> --no-edit

# Push
git push origin main
```

### Rollback: Files to Restore
If reverting individual files:
```bash
# Restore previous version of env utilities
git checkout HEAD~1 -- src/server/utils/env.ts
git checkout HEAD~1 -- src/server/middleware/apiWrapper.ts

# Restore previous security header config
git checkout HEAD~1 -- functions/[[path]].ts
git checkout HEAD~1 -- app/entry.server.tsx
```

---

## 3. Phase 2: Architecture & Blob Migration

### Changes Made
- JSON blob → typed column migration (account_entitlements, billing_coupons, domain_jobs)
- FK constraint enforcement
- Domain job store (domainJobStore.ts)
- D1 edge database client (d1/client.ts)
- DLQ consumer (dlq-consumer.ts)

### Rollback: Schema Migration
```bash
# 1. Apply down migration for blob columns
npx wrangler d1 execute EDGE_DB --file=./migrations/down/20260615_blob_migration.sql

# 2. For Turso, run the rollback SQL (see Section 6)
turso db shell vflowai < ./migrations/down/20260615_blob_migration_turso.sql
```

### Rollback: Code Revert
```bash
# Revert blob migration files
git revert <phase2-blob-migration-commit> --no-edit

# Revert FK constraint changes
git revert <phase2-fk-constraint-commit> --no-edit
```

### Rollback: Data Integrity Check
```sql
-- After rollback, verify no data loss
SELECT COUNT(*) FROM account_entitlements;
SELECT COUNT(*) FROM domain_jobs WHERE status IS NOT NULL;
```

---

## 4. Phase 3: RR7 → RR8 Migration

### Changes Made
- React Router v7 to v8 migration
- Route definitions updated
- Loader/action signatures changed
- `createRequestHandler` import updated

### Rollback: Git Revert
```bash
# Find the Phase 3 commit
git log --oneline --grep="RR8 migration\|Phase 3"

# Revert
git revert <phase3-commit> --no-edit
git push origin main

# Verify routes still work
curl -s -o /dev/null -w "%{http_code}" https://v-flow.ai/
curl -s -o /dev/null -w "%{http_code}" https://v-flow.ai/app/login
curl -s -o /dev/null -w "%{http_code}" https://v-flow.ai/api/health
```

### Rollback: Specific File Restores
```bash
# Restore RR7 version of key routing files
git checkout HEAD~1 -- functions/[[path]].ts
git checkout HEAD~1 -- app/entry.server.tsx
git checkout HEAD~1 -- app/root.tsx
git checkout HEAD~1 -- app/routes/
git checkout HEAD~1 -- react-router.config.ts
git checkout HEAD~1 -- package.json  # react-router version pin

# Reinstall dependencies
npm install
```

### Rollback: Verify
```bash
npm run build
npm run typecheck
# Check that all routes render correctly
curl -s https://v-flow.ai/ | head -c 100
```

---

## 5. Phase 4: Final QA & Polish

### Changes Made
- TypeScript error fixes in billing, queue, and domain job files
- Master QA script (scripts/phase4-qa.mjs)
- Rollback guide (this file)
- Production readiness score (PRODUCTION_READINESS_SCORE.md)

### Rollback: Git Revert
```bash
# Find the Phase 4 commit
git log --oneline --grep="Phase 4\|QA fix\|typecheck fix"

# Revert
git revert <phase4-commit> --no-edit
```

### Rollback: Selective File Restore
```bash
# Restore specific files if needed
git checkout HEAD~1 -- app/routes/api.v2.billing.ts
git checkout HEAD~1 -- functions/queue.ts
git checkout HEAD~1 -- src/server/jobs/domainJobStore.ts
```

---

## 6. Database Rollback

### 6.1 Turso — Structured Data

#### Rollback `account_entitlements` JSON blob conversion
```sql
-- Revert typed columns to JSON blob
BEGIN TRANSACTION;

-- Recreate the JSON payload column from typed columns
ALTER TABLE account_entitlements ADD COLUMN payload_json_backup TEXT;

UPDATE account_entitlements 
SET payload_json_backup = json_object(
  'plan', plan,
  'status', status,
  'subscriptionId', subscription_id,
  'earlyAccess', CASE WHEN early_access = 1 THEN json('true') ELSE json('false') END,
  'monthlyVfLimit', monthly_vf_limit
);

-- Verify data integrity
SELECT COUNT(*) FROM account_entitlements 
WHERE payload_json_backup IS NULL;

COMMIT;
```

#### Rollback `domain_jobs` typed columns
```sql
BEGIN TRANSACTION;

-- Drop typed columns, restore JSON-only pattern
ALTER TABLE domain_jobs DROP COLUMN IF EXISTS uid;
ALTER TABLE domain_jobs DROP COLUMN IF EXISTS type;
ALTER TABLE domain_jobs DROP COLUMN IF EXISTS status;
ALTER TABLE domain_jobs DROP COLUMN IF EXISTS error_message;
ALTER TABLE domain_jobs DROP COLUMN IF EXISTS completed_at;

COMMIT;
```

### 6.2 D1 Edge Database — Truncate

#### Wipe webhook dedup table (safe — idempotent)
```bash
npx wrangler d1 execute EDGE_DB --command="DELETE FROM webhook_dedup WHERE processed_at < unixepoch() - 86400"
```

#### Reset all feature flags
```bash
npx wrangler d1 execute EDGE_DB --command="DELETE FROM admin_feature_flags;"
```

#### Drop and recreate D1 tables
```bash
npx wrangler d1 execute EDGE_DB --command="DROP TABLE IF EXISTS webhook_dedup; DROP TABLE IF EXISTS rate_limit_counters; DROP TABLE IF EXISTS admin_feature_flags;"
```

---

## 7. Secrets Rollback

### Restore previous environment variables

```bash
# 1. List current secrets
npx wrangler pages secret list --project-name vflowai

# 2. If a secret was changed, restore the previous value
# Get the previous value from environment backup
cat .env.production.backup

# 3. Restore specific secrets
echo "<previous-value>" | npx wrangler pages secret put TURSO_DB_TOKEN --project-name vflowai
echo "<previous-value>" | npx wrangler pages secret put RAZORPAY_KEY_ID --project-name vflowai
echo "<previous-value>" | npx wrangler pages secret put RAZORPAY_KEY_SECRET --project-name vflowai
echo "<previous-value>" | npx wrangler pages secret put RAZORPAY_WEBHOOK_SECRET --project-name vflowai
echo "<previous-value>" | npx wrangler pages secret put SENTRY_DSN --project-name vflowai

# 4. Verify new values
npx wrangler pages secret list --project-name vflowai
```

### Backup secrets before any change
```bash
# Before modifying secrets, always snapshot current state
npx wrangler pages secret list --project-name vflowai > .secrets.backup.$(date +%Y%m%d).txt
```

---

## 8. Cloudflare Config Rollback

### Wrangler Configuration
```bash
# If wrangler.jsonc was modified, restore from git
git checkout <previous-commit> -- wrangler.jsonc

# If routing or redirect rules changed
# Restore via Cloudflare Dashboard → Rules → Page Rules
# Or use API:
curl -X PATCH "https://api.cloudflare.com/client/v4/zones/{zone_id}/rulesets/{ruleset_id}" \
  -H "Authorization: Bearer {token}" \
  -H "Content-Type: application/json" \
  -d @previous-ruleset.json
```

### KV Namespace Rollback
```bash
# Restore KV from backup
npx wrangler kv key list --namespace-id <KV_ID> --prefix "backup:20260623" | \
  jq -c '.[]' | while read entry; do
    key=$(echo $entry | jq -r '.name' | sed 's/^backup:20260623://')
    value=$(echo $entry | jq -r '.value')
    echo "$value" | npx wrangler kv key put --namespace-id <KV_ID> "$key" --stdin
  done
```

### R2 Bucket Rollback
```bash
# R2 does not support point-in-time restore.
# If a bad object was uploaded:
r2 cp "r2://vflowai-backups/$(date -d '1 day ago' +%Y%m%d)/" "r2://vflowai-production/" --recursive
```

### Queue / Consumer Rollback
```bash
# If queue consumer code is broken:
# 1. Revert the consumer code
git revert <queue-change-commit>

# 2. Deploy
npx wrangler pages deploy

# 3. If queue is poisoned:
#    3a. Purge the queue (drops all pending messages)
npx wrangler queues purge vf-tts-jobs
#    3b. Purge DLQ
npx wrangler queues purge vf-tts-jobs-dlq
```

---

## 9. Emergency Rollback Script

Create a file `scripts/emergency-rollback.sh`:

```bash
#!/bin/bash
# Emergency Rollback Script — V-Flow AI
# Usage: ./scripts/emergency-rollback.sh [--db] [--full]
#   --db    Also rollback database schema changes
#   --full  Full rollback including secrets and config

set -euo pipefail

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${YELLOW}⚠️  EMERGENCY ROLLBACK${NC}"
echo "Timestamp: $(date -u +%Y-%m-%dT%H:%M:%SZ)"

# 1. Save current state (just in case)
echo -e "\n${GREEN}→ Saving current HEAD hash...${NC}"
git rev-parse HEAD > .rollback-from.txt

# 2. Revert to previous deploy
echo -e "\n${GREEN}→ Reverting to previous deployment...${NC}"
git revert HEAD --no-edit || {
  echo -e "${RED}Revert conflict detected.${NC}"
  echo "Resolve conflicts manually, then run:"
  echo "  git revert --continue"
  exit 1
}

# 3. Push revert
echo -e "\n${GREEN}→ Pushing revert...${NC}"
git push origin main

# 4. Redeploy
echo -e "\n${GREEN}→ Redeploying Cloudflare Pages...${NC}"
npx wrangler pages deploy --branch main

# 5. Verify health
echo -e "\n${GREEN}→ Verifying health endpoint...${NC}"
for i in {1..5}; do
  STATUS=$(curl -s -o /dev/null -w "%{http_code}" https://v-flow.ai/api/health 2>/dev/null || echo "000")
  if [ "$STATUS" = "200" ]; then
    echo -e "${GREEN}✅ Health check passed (200)${NC}"
    break
  fi
  echo "Waiting... attempt $i/5"
  sleep 5
done

# 6. Optional DB rollback
if [[ "${1:-}" == "--db" || "${1:-}" == "--full" ]]; then
  echo -e "\n${GREEN}→ Rolling back D1 database...${NC}"
  npx wrangler d1 execute EDGE_DB --file=./migrations/down/emergency_rollback.sql
fi

# 7. Optional secrets rollback
if [[ "${1:-}" == "--full" ]]; then
  echo -e "\n${GREEN}→ Restoring secrets from backup...${NC}"
  if [ -f .secrets.backup.*.txt ]; then
    latest_backup=$(ls -t .secrets.backup.*.txt | head -1)
    echo "Using backup: $latest_backup"
    # Re-apply secrets (manual step — secrets require stdin)
    echo -e "${YELLOW}Secrets must be restored manually. See: docs/ROLLBACK_GUIDE.md§7${NC}"
  fi
fi

echo -e "\n${GREEN}✅ Rollback complete${NC}"
echo "To verify: curl -f https://v-flow.ai/api/health"
```

---

## Rollback Checklist

- [ ] Notify team: `#engineering` Slack channel
- [ ] Open incident ticket (if production)
- [ ] Identify the rollback scope (L1/L2/L3/L4)
- [ ] Run the appropriate git revert
- [ ] Push and deploy
- [ ] Verify health endpoint
- [ ] Verify critical user flows (login, billing, TTS generation)
- [ ] Check Sentry for new errors after rollback
- [ ] Post-mortem: document root cause and prevention
