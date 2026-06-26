# Turso Read Replicas Setup

## Overview

Turso offers **embedded read replicas** that can be deployed in multiple regions,
significantly reducing read latency for users far from the primary database location.

### Current Setup

- **Primary database location:** `aws-ap-south-1` (Mumbai, India)
- **Primary latency for India users:** ~5–20ms
- **Latency for US East users:** ~200–400ms (data crosses Atlantic + Indian Ocean)
- **Latency for EU users:** ~150–300ms

### Target

Add read replicas in **us-east-1** and **eu-west-1** to bring read latency for
non-India users from ~200–400ms down to ~30–60ms.

---

## Benefits

| Region | Current Latency | With Replica | Improvement |
|--------|----------------|-------------|-------------|
| India (ap-south-1) | 5–20ms | 5–20ms (primary) | — |
| US East (us-east-1) | 200–400ms | ~30–60ms | **5–10x faster** |
| EU West (eu-west-1) | 150–300ms | ~30–60ms | **3–6x faster** |

Additional benefits:
- **Automatic read routing**: Turso's embedded replicas auto-route read queries
  to the nearest replica. No code changes required.
- **Write-forwarding**: Writes are automatically forwarded to the primary.
  The SDK handles this transparently.
- **Free tier eligible**: All three locations stay within Turso's free tier
  (9GB storage, 1B row reads/month).
- **No overhead**: Replicas are thin — they sync from the primary automatically
  with no application-level replication logic.

---

## Commands

### Prerequisites

Ensure you have the Turso CLI installed and authenticated:

```bash
# Install Turso CLI
curl -sSfL https://get.turso.io | bash

# Authenticate
turso auth login

# Verify current database
turso db list
```

### Create Replicas

```bash
# 1. Create read replica in US East (Northern Virginia)
turso db locations add --location us-east-1

# 2. Create read replica in EU West (London/Ireland)
turso db locations add --location eu-west-1

# 3. Verify replicas
turso db list
turso db show v-flow-ai
```

### Outcome

After running the commands, `turso db show v-flow-ai` will show three locations:

```
Name:           v-flow-ai
Locations:      ap-south-1 (primary), us-east-1 (replica), eu-west-1 (replica)
```

---

## How It Works

Turso uses **libsql's embedded replicas** feature:

1. Your application connects to Turso using the standard `libsql://` URL
2. The Turso client lib (libsql) automatically connects to the **nearest**
   replica based on DNS resolution
3. **Read queries** are served from the local replica (~1–5ms network hop)
4. **Write queries** are forwarded to the primary in `ap-south-1` over Turso's
   internal backbone
5. Replicas stay in sync within **100–500ms** of the primary

> ⚠️ Read replicas may serve data that is up to 500ms stale.
> This is acceptable for:
> - Plan catalog data (changes rarely)
> - User entitlements (cache-friendly, TTL-aware)
> - Feature flags and config
>
> For **write-after-read consistency** (e.g., create subscription → read it back),
> use the primary via `sync()` or add `sync` flag to your query.

---

## Cost Impact

| Location | Storage Cost | Included In Free Tier? |
|----------|-------------|-----------------------|
| ap-south-1 (primary) | $0 | ✅ (9GB free) |
| us-east-1 (replica) | $0 | ✅ (shared storage pool) |
| eu-west-1 (replica) | $0 | ✅ (shared storage pool) |

**Total monthly cost: $0** (within free tier limits)

Turso's free tier includes:
- 9 GB total storage (shared across all replicas)
- 1 billion row reads per month
- Up to 3 database locations

If you exceed free tier limits:
- Storage over 9 GB: $0.75/GB/mo
- Reads over 1B: $0.75/million

---

## Application Code

**No code changes required.** The Turso/libsql client SDK automatically:
1. Resolves the nearest replica via anycast DNS
2. Routes reads to the local replica
3. Forwards writes to the primary

The existing connection string remains the same:
```
TURSO_DB_URL=libsql://v-flow-ai-vflowai.aws-ap-south-1.turso.io
```

---

## Monitoring Replica Lag

To check replica lag from your application:

```sql
-- Returns the current replication index
SELECT replication_index();
```

In Node.js/libsql:
```typescript
import { createClient } from '@libsql/client';

const db = createClient({ url: process.env.TURSO_DB_URL! });

// Check lag (in seconds)
const result = await db.execute("SELECT unixepoch() - (SELECT MAX(clock) FROM _replica_clock) AS lag_seconds");
console.log('Replica lag:', result.rows[0]?.lag_seconds, 'seconds');
```

For critical write-then-read operations, force sync:
```typescript
import { createClient } from '@libsql/client';

const db = createClient({ url: process.env.TURSO_DB_URL!, syncUrl: process.env.TURSO_SYNC_URL! });

// Force sync before reading after a write
await db.sync();
const result = await db.execute("SELECT ...");
```
