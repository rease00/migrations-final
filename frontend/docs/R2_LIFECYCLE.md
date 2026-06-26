# R2 Bucket Lifecycle Policies

> **Last updated:** 2026-06-23
> **Applies to:** V-Flow AI Cloudflare Pages project (`v-flow-ai`)

## Overview

V-Flow AI uses 5 R2 buckets for different data classes. Each has distinct retention requirements based on data sensitivity, regulatory compliance, and cost optimization.

Lifecycle rules are configured **per bucket** via the Cloudflare Dashboard or the `wrangler r2 bucket lifecycle` CLI. Pages Functions does not support lifecycle rules in `wrangler.jsonc`.

## Bucket Inventory

| Bucket | Binding | Purpose | Data Sensitivity | Recommended Retention |
|--------|---------|---------|-----------------|----------------------|
| `vf-audio-storage` | `AUDIO_BUCKET` | Temporary TTS audio output files | Low | 30 days |
| `vf-billing-receipts` | `BILLING_RECEIPTS` | Payment receipts (compliance) | High | 7 years |
| `vf-watermarks` | `VF_WATERMARKS` | Watermark overlay assets | Low | 90 days |
| `vf-artifacts` | `VF_ARTIFACTS` | Build artifacts, temp processing | Low | 7 days |
| `vflow-payloads` | `R2_BUCKET` | User-uploaded payloads | Medium | 180 days |

## Lifecycle Rules

### 1. `vf-audio-storage` — Temporary Audio

**Rule:** Delete objects older than 30 days.

**Rationale:** TTS audio is cached in R2 for fast replay. After 30 days, the audio must be regenerated on demand. The `expiresAt` custom metadata set by `tts-consumer.ts` tags objects for the daily cleanup cron. This lifecycle rule is the safety net for objects that miss the cron.

```bash
wrangler r2 bucket lifecycle add vf-audio-storage \
  --rule '{"id":"delete-after-30d","conditions":{"type":"age","maxAgeSeconds":2592000},"actions":{"type":"deleteObject"}}'
```

**Also configure:** Abort incomplete multipart uploads after 1 day (prevent orphaned parts from accumulating):

```bash
wrangler r2 bucket lifecycle add vf-audio-storage \
  --rule '{"id":"abort-incomplete-mpu-1d","conditions":{"type":"age","maxAgeSeconds":86400,"type":"multipartUpload"},"actions":{"type":"deleteObject"}}'
```

### 2. `vf-billing-receipts` — Compliance Records

**Rule:** Delete objects older than 7 years.

**Rationale:** Tax and payment regulations (e.g., IT Act in India, GDPR in EU) require receipt retention for 5–7 years. After 7 years, safe to delete. **Never** use a shorter retention period.

```bash
wrangler r2 bucket lifecycle add vf-billing-receipts \
  --rule '{"id":"delete-after-7y","conditions":{"type":"age","maxAgeSeconds":220752000},"actions":{"type":"deleteObject"}}'
```

**Also configure:** Abort incomplete multipart uploads after 1 day:

```bash
wrangler r2 bucket lifecycle add vf-billing-receipts \
  --rule '{"id":"abort-incomplete-mpu-1d","conditions":{"type":"age","maxAgeSeconds":86400,"type":"multipartUpload"},"actions":{"type":"deleteObject"}}'
```

### 3. `vf-watermarks` — Watermark Assets

**Rule:** Delete objects older than 90 days.

**Rationale:** Watermark overlay images (PNG/SVG) are regenerated on schema change. 90 days is a safe window for rollback scenarios. Once a new watermark version is deployed, old ones are unused.

```bash
wrangler r2 bucket lifecycle add vf-watermarks \
  --rule '{"id":"delete-after-90d","conditions":{"type":"age","maxAgeSeconds":7776000},"actions":{"type":"deleteObject"}}'
```

**Also configure:** Abort incomplete multipart uploads after 1 day:

```bash
wrangler r2 bucket lifecycle add vf-watermarks \
  --rule '{"id":"abort-incomplete-mpu-1d","conditions":{"type":"age","maxAgeSeconds":86400,"type":"multipartUpload"},"actions":{"type":"deleteObject"}}'
```

### 4. `vf-artifacts` — Temp Processing

**Rule:** Delete objects older than 7 days.

**Rationale:** Build artifacts and temporary processing output. 7 days allows debugging of recent builds. No compliance requirements.

```bash
wrangler r2 bucket lifecycle add vf-artifacts \
  --rule '{"id":"delete-after-7d","conditions":{"type":"age","maxAgeSeconds":604800},"actions":{"type":"deleteObject"}}'
```

**Also configure:** Abort incomplete multipart uploads after 1 day:

```bash
wrangler r2 bucket lifecycle add vf-artifacts \
  --rule '{"id":"abort-incomplete-mpu-1d","conditions":{"type":"age","maxAgeSeconds":86400,"type":"multipartUpload"},"actions":{"type":"deleteObject"}}'
```

### 5. `vflow-payloads` — User Payloads

**Rule:** Delete objects older than 180 days.

**Rationale:** User-uploaded payloads (audio files, reference clips, etc.) are needed for active projects. After 180 days of inactivity, they're stale. Users can re-upload if needed.

```bash
wrangler r2 bucket lifecycle add vflow-payloads \
  --rule '{"id":"delete-after-180d","conditions":{"type":"age","maxAgeSeconds":15552000},"actions":{"type":"deleteObject"}}'
```

**Also configure:** Abort incomplete multipart uploads after 1 day:

```bash
wrangler r2 bucket lifecycle add vflow-payloads \
  --rule '{"id":"abort-incomplete-mpu-1d","conditions":{"type":"age","maxAgeSeconds":86400,"type":"multipartUpload"},"actions":{"type":"deleteObject"}}'
```

## Bulk CLI Script

To apply all lifecycle rules at once, run the following from the `frontend/` directory:

```powershell
# Prerequisites: wrangler must be authenticated
#   wrangler login

# ── vf-audio-storage ──
wrangler r2 bucket lifecycle add vf-audio-storage `
  --rule '{"id":"delete-after-30d","conditions":{"type":"age","maxAgeSeconds":2592000},"actions":{"type":"deleteObject"}}'
wrangler r2 bucket lifecycle add vf-audio-storage `
  --rule '{"id":"abort-incomplete-mpu-1d","conditions":{"type":"age","maxAgeSeconds":86400,"type":"multipartUpload"},"actions":{"type":"deleteObject"}}'

# ── vf-billing-receipts ──
wrangler r2 bucket lifecycle add vf-billing-receipts `
  --rule '{"id":"delete-after-7y","conditions":{"type":"age","maxAgeSeconds":220752000},"actions":{"type":"deleteObject"}}'
wrangler r2 bucket lifecycle add vf-billing-receipts `
  --rule '{"id":"abort-incomplete-mpu-1d","conditions":{"type":"age","maxAgeSeconds":86400,"type":"multipartUpload"},"actions":{"type":"deleteObject"}}'

# ── vf-watermarks ──
wrangler r2 bucket lifecycle add vf-watermarks `
  --rule '{"id":"delete-after-90d","conditions":{"type":"age","maxAgeSeconds":7776000},"actions":{"type":"deleteObject"}}'
wrangler r2 bucket lifecycle add vf-watermarks `
  --rule '{"id":"abort-incomplete-mpu-1d","conditions":{"type":"age","maxAgeSeconds":86400,"type":"multipartUpload"},"actions":{"type":"deleteObject"}}'

# ── vf-artifacts ──
wrangler r2 bucket lifecycle add vf-artifacts `
  --rule '{"id":"delete-after-7d","conditions":{"type":"age","maxAgeSeconds":604800},"actions":{"type":"deleteObject"}}'
wrangler r2 bucket lifecycle add vf-artifacts `
  --rule '{"id":"abort-incomplete-mpu-1d","conditions":{"type":"age","maxAgeSeconds":86400,"type":"multipartUpload"},"actions":{"type":"deleteObject"}}'

# ── vflow-payloads ──
wrangler r2 bucket lifecycle add vflow-payloads `
  --rule '{"id":"delete-after-180d","conditions":{"type":"age","maxAgeSeconds":15552000},"actions":{"type":"deleteObject"}}'
wrangler r2 bucket lifecycle add vflow-payloads `
  --rule '{"id":"abort-incomplete-mpu-1d","conditions":{"type":"age","maxAgeSeconds":86400,"type":"multipartUpload"},"actions":{"type":"deleteObject"}}'
```

## Verification

Check current lifecycle rules on any bucket:

```bash
wrangler r2 bucket lifecycle list vf-audio-storage
```

Remove a specific rule:

```bash
wrangler r2 bucket lifecycle remove vf-audio-storage --rule-id "delete-after-30d"
```

## Important Notes

1. **Lifecycle rules are additive** — each `add` appends a rule. Running the script twice will create duplicate rules. Use `list` first to check existing rules.
2. **Multipart upload rules** use `"type":"multipartUpload"` in conditions — this is the correct syntax to target incomplete multipart uploads only.
3. **Cost impact:** Deletion rules are free on R2. They reduce storage costs by removing stale data, and reduce the `list` scan size for the daily cleanup cron.
4. **Compliance:** The 7-year retention for `vf-billing-receipts` satisfies Indian IT Act (§ 92, 93) and EU GDPR (Art. 5, Art. 17) requirements. Consult legal before reducing.
5. **The daily cleanup cron** (`cleanupExpiredObjects` in `r2-lifecycle.ts`) provides an additional application-level cleanup that removes objects past their `expiresAt` metadata. The lifecycle rules are the infrastructure-level safety net.
