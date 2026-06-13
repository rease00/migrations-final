# Environment Variables Reference

> Consolidated list of all environment variables used by V-Flow AI.
> Set these in Cloudflare Pages/Workers secrets or in your local `.dev.vars`.

## Core

| Variable | Description | Required |
|----------|-------------|----------|
| `NODE_ENV` | `production` or `development` | ✅ |
| `VF_STUDIO_MODE` | Studio mode: `native` | ✅ |
| `VF_ADMIN_OPS_MODE` | Admin ops mode: `native` | ✅ |
| `VF_VOICE_CLONE_MODE` | Voice clone mode: `native` | ✅ |
| `VF_ACCOUNT_BILLING_MODE` | Billing mode: `native` | ✅ |
| `VF_TTS_TEXTTOSPEECH_MODEL` | TTS model: `gemini-2.5-flash-tts` | ✅ |
| `VF_READER_TRANSLATION_MODEL` | Reader model: `gemini-2.5-flash-lite` | ✅ |
| `VF_NOVEL_IMPORT_MODEL_CANDIDATES` | Import models | ✅ |

## Cloudflare R2

| Variable | Description | Required |
|----------|-------------|----------|
| `R2_BUCKET_NAME` | Legacy bucket name | Deprecated |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account ID (for API) | For scripts |
| `CLOUDFLARE_API_TOKEN` | Cloudflare API token (for scripts) | For scripts |

> R2 buckets are accessed via native Cloudflare bindings. No credentials needed in Pages.

## Google Cloud / Vertex AI (REST Only)

| Variable | Description | Required |
|----------|-------------|----------|
| `GCP_PROJECT_1_NUMBER` | GCP project 1 number | ✅ (at least 1) |
| `GCP_PROJECT_1_API_KEY` | Vertex AI API key for project 1 | ✅ |
| `GCP_PROJECT_2_NUMBER` | GCP project 2 number | Optional |
| `GCP_PROJECT_2_API_KEY` | Vertex AI API key for project 2 | Optional |
| `GCP_PROJECT_3_NUMBER` | GCP project 3 number | Optional |
| `GCP_PROJECT_3_API_KEY` | Vertex AI API key for project 3 | Optional |
| `VF_GEMINI_VERTEX_LOCATION` | Default Vertex AI region | ✅ |
| `GCP_REGION_MONITORING` | Set to `1` to enable RPM monitoring | Optional |

## Auth (better-auth)

| Variable | Description | Required |
|----------|-------------|----------|
| `BETTER_AUTH_SECRET` | Auth secret key | ✅ |
| `BETTER_AUTH_URL` | Auth URL (e.g., `https://v-flow-ai.com`) | ✅ |

## Billing (Stripe)

| Variable | Description | Required |
|----------|-------------|----------|
| `STRIPE_SECRET_KEY` | Stripe secret key | ✅ |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret | ✅ |
| `VF_ADMIN_USD_TO_INR` | USD to INR conversion rate | ✅ |
| `VF_ADMIN_EUR_TO_INR` | EUR to INR conversion rate | ✅ |
| `VF_ADMIN_GBP_TO_INR` | GBP to INR conversion rate | ✅ |

## Turso Database

| Variable | Description | Required |
|----------|-------------|----------|
| `TURSO_DATABASE_URL` | Turso database URL (libsql://) | ✅ |
| `TURSO_AUTH_TOKEN` | Turso auth token | ✅ |

## Firebase (Legacy — Being Removed)

| Variable | Description | Required |
|----------|-------------|----------|
| `FIREBASE_PROJECT_ID` | Firebase project ID | Being removed |
| `FIREBASE_PRIVATE_KEY` | Firebase service account key | Being removed |
| `FIREBASE_CLIENT_EMAIL` | Firebase client email | Being removed |

---

## Removal Plan

| Dependency | Replacement | Status |
|-----------|-------------|--------|
| `@aws-sdk/client-s3` | Native R2 bindings (`r2-native.ts`) | 🔄 In Progress |
| `@aws-sdk/s3-request-presigner` | Native R2 signed URLs | 🔄 In Progress |
| `@google-cloud/text-to-speech` | REST API (`vertexAiRest.ts`) | 🔄 In Progress |
| `@google/genai` | REST API (`vertexAiRest.ts`) | 🔄 In Progress |
| `firebase` | better-auth only | 📋 Planned |

**Bundle Size Impact:** Removing these SDKs saves approximately 800KB+ from the deployment bundle.
