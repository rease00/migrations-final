# Dubbing Backend Architecture — v2

> **Status:** Definitive Design Document
> **Date:** 2026-07-09
> **Version:** 2.0 (replaces v1)
> **Depends on:** Existing TTS pipeline, Cloudflare Queues, Vertex AI multi-project router, better-auth

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [File Manifest](#2-file-manifest)
3. [Database Schema](#3-database-schema)
4. [Type Definitions](#4-type-definitions)
5. [API Route Design](#5-api-route-design)
6. [Processing Pipeline](#6-processing-pipeline)
7. [Queue Consumer](#7-queue-consumer)
8. [Token Consumption and Quota](#8-token-consumption--quota)
9. [WebSocket Progress](#9-websocket-progress)
10. [Shared Constants](#10-shared-constants)
11. [R2 Key Schema](#11-r2-key-schema)
12. [Wrangler Configuration](#12-wrangler-configuration)
13. [Error Handling](#13-error-handling)
14. [Security](#14-security)
15. [Cost Analysis](#15-cost-analysis)
16. [Implementation Phases](#16-implementation-phases)

---

## 1. Architecture Overview

### 1.1 High-Level Diagram

```mermaid
graph TD
    subgraph Client
        UI[Studio Dubbing UI]
        WS[WebSocket Connection]
    end

    subgraph Edge[Cloudflare Edge - Pages Functions]
        API[/api/v2/dubbing/*]
        MID[middleware: auth + plan gate]
        DO[DubbingProgressDo WebSocket Hub]
    end

    subgraph Storage[Cloudflare Storage Layer]
        D1[D1: dubbing_jobs_cache Edge-cached job state]
        R2_IN[R2: vf-dubbing-input Source files]
        R2_OUT[R2: vf-dubbing-output Dubbed files]
        KV[KV: Rate limits Concurrent job caps]
    end

    subgraph Database[Turso - Source of Truth]
        TURSO[(dubbing_jobs dubbing_usage)]
    end

    subgraph Queue[Cloudflare Queues]
        Q[vf-dubbing-jobs]
        DLQ[vf-dubbing-jobs-dlq]
    end

    subgraph Processing[Async Worker]
        CONSUMER[dubbing-consumer.ts]
        LANG[Language Detector Gemini Multimodal]
        TRANSLATE[Gemini 3.5 Live Translate]
        TTS[TTS Re-synthesis VECTOR/PRIME/NOVA]
        MIXER[Audio Mixer]
        VIDEO[Video Pipeline ffmpeg WASM]
    end

    UI -->|POST /api/v2/dubbing| API
    API -->|auth + plan gate| MID
    MID -->|create job| Q
    MID -->|cache job| D1
    MID -->|persist| TURSO
    Q -->|consume| CONSUMER
    CONSUMER --> LANG
    CONSUMER --> TRANSLATE
    CONSUMER --> TTS
    CONSUMER --> MIXER
    CONSUMER --> VIDEO
    CONSUMER -->|progress| DO
    CONSUMER -->|store output| R2_OUT
    DO -.->|WebSocket| WS
    WS -.->|real-time| UI

    style API fill:#0b525b,color:#fff
    style Q fill:#7b2cbf,color:#fff
    style DO fill:#e8590c,color:#fff
    style CONSUMER fill:#7b2cbf,color:#fff
    style TURSO fill:#1b4332,color:#fff
```

### 1.2 Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| **Separate R2 buckets** (input/output) | Isolates source from output; independent lifecycle policies |
| **Per-second VF billing** (15/25 VF/sec) | Predictable pricing; matches competitor models |
| **Paid-only gate at API layer** | Zero processing cost for free-tier requests |
| **D1 edge cache + Turso source of truth** | Same pattern as existing TTS pipeline |
| **Gemini 3.5 Live Translate** | Native audio-in with timestamps; eliminates STT+translation |
| **ffmpeg WASM in Worker** | No external service dependency |
| **Preview (30s) as free** | Conversion funnel; quality demo before commitment |

### 1.3 Processing Flow

```mermaid
sequenceDiagram
    participant U as User
    participant API as API Route
    participant Q as Cloudflare Queue
    participant C as Consumer
    participant G as Gemini 3.5
    participant T as TTS Engine
    participant R2 as R2 Storage
    participant DO as DubbingProgressDo

    U->>API: POST /api/v2/dubbing (upload)
    API->>API: Auth + Plan gate (paid only)
    API->>API: Quota check + VF balance
    API->>R2: Store source file
    API->>DB: Create dubbing_job (queued)
    API->>Q: Enqueue job
    API-->>U: 201 {jobId, estimatedCost}

    Q->>C: Consume message
    C->>DO: Broadcast (queued)

    alt auto-detect
        C->>G: Detect language (5%)
        G-->>C: sourceLang
    end

    C->>C: Extract audio if video (10%)

    loop Each 30s segment
        C->>G: Translate segment (20-55%)
        G-->>C: {sourceText, translatedText, timestamps}
    end

    loop Each segment
        C->>T: TTS re-synthesis (55-80%)
        T-->>C: Synthesized audio
    end

    C->>C: Mix audio segments (80-85%)

    alt video input
        C->>C: Mux audio into video (85-95%)
    end

    C->>R2: Store final output (95%)
    C->>DB: Deduct VF tokens + mark completed
    C->>DO: Broadcast (completed, 100%)
    DO-->>U: WebSocket: completed
```

---

## 2. File Manifest

### 2.1 New Files

| File Path | Purpose |
|-----------|---------|
| **API Routes** | |
| `frontend/app/routes/api.v2.dubbing.ts` | Main dubbing route handler |
| **Services** | |
| `frontend/src/server/dubbing/pipeline.ts` | Full pipeline orchestrator |
| `frontend/src/server/dubbing/geminiTranslate.ts` | Gemini 3.5 Live Translate integration |
| `frontend/src/server/dubbing/ttsSynthesizer.ts` | TTS re-synthesis of translated segments |
| `frontend/src/server/dubbing/audioMixer.ts` | Stitch segments into final audio |
| `frontend/src/server/dubbing/videoPipeline.ts` | Video audio extraction + mux (ffmpeg WASM) |
| `frontend/src/server/dubbing/languageDetector.ts` | Auto-detect source language |
| `frontend/src/server/dubbing/consumer.ts` | Queue consumer |
| `frontend/src/server/dubbing/dlqConsumer.ts` | Dead letter queue handler |
| `frontend/src/server/dubbing/tokenMeter.ts` | Per-second VF consumption |
| `frontend/src/server/dubbing/quotaGuard.ts` | Per-user quota enforcement |
| `frontend/src/server/dubbing/jobStore.ts` | Turso + D1 job CRUD |
| `frontend/src/server/dubbing/downloadProxy.ts` | R2 signed-URL generation |
| `frontend/src/server/dubbing/progressBroadcaster.ts` | DO communication helper |
| **Durable Objects** | |
| `frontend/src/server/do/DubbingProgressDo.ts` | WebSocket progress hub |
| **Shared Types** | |
| `frontend/src/shared/dubbing/types.ts` | TypeScript interfaces + enums |
| `frontend/src/shared/dubbing/languages.ts` | 70+ language registry |
| `frontend/src/shared/dubbing/schemas.ts` | Zod validation schemas |
| `frontend/src/shared/dubbing/constants.ts` | Rate limits, quotas, formats |
| **Migrations** | |
| `frontend/drizzle/migrations/0006_dubbing_jobs.sql` | Turso migration |
| `frontend/src/server/d1/migrations/dubbing_cache.sql` | D1 migration |

### 2.2 Files to Modify

| File Path | Changes |
|-----------|---------|
| `frontend/src/shared/schema.ts` | Append `dubbingJobs`, `dubbingUsage` tables |
| `frontend/src/shared/plans.ts` | Add dubbing limits to PlanConfig |
| `frontend/wrangler.jsonc` | Add 2 R2 buckets, queue, DO binding |
| `frontend/app/routes.ts` | Register dubbing route |
| `frontend/functions/[[path]].ts` | Route /api/v2/dubbing/* |
| `frontend/src/shared/r2Keys.ts` | Add dubbing key builders |
| `frontend/src/server/validation/requestSchemas.ts` | Add dubbing Zod schemas |

---

## 3. Database Schema

### 3.1 Turso: dubbing_jobs (Source of Truth)

```sql
CREATE TABLE dubbing_jobs (
  id                 TEXT PRIMARY KEY NOT NULL,
  uid                TEXT NOT NULL REFERENCES user_profiles(uid) ON DELETE CASCADE,
  input_type         TEXT NOT NULL CHECK (input_type IN ('audio', 'video')),
  input_r2_key       TEXT NOT NULL,
  input_duration_ms  INTEGER NOT NULL DEFAULT 0,
  input_size_bytes   INTEGER NOT NULL DEFAULT 0,
  input_mime_type    TEXT NOT NULL,
  source_lang        TEXT NOT NULL DEFAULT 'auto',
  target_lang        TEXT NOT NULL,
  detected_lang      TEXT,
  status             TEXT NOT NULL DEFAULT 'queued'
                     CHECK (status IN (
                       'queued', 'detecting', 'extracting', 'chunking',
                       'translating', 'synthesizing', 'mixing', 'muxing',
                       'completed', 'failed', 'cancelled'
                     )),
  progress_pct       INTEGER NOT NULL DEFAULT 0,
  current_stage      TEXT,
  segments_json      TEXT NOT NULL DEFAULT '[]',
  segment_count      INTEGER NOT NULL DEFAULT 0,
  vf_rate_per_sec    INTEGER NOT NULL DEFAULT 15,
  input_duration_sec INTEGER NOT NULL DEFAULT 0,
  vf_tokens_used     INTEGER NOT NULL DEFAULT 0,
  gemini_chars_used  INTEGER NOT NULL DEFAULT 0,
  gemini_cost_usd    REAL NOT NULL DEFAULT 0.0,
  output_r2_key      TEXT,
  output_duration_ms INTEGER,
  output_size_bytes  INTEGER,
  output_mime_type   TEXT,
  voice_id           TEXT,
  engine             TEXT NOT NULL DEFAULT 'VECTOR',
  preserve_tone      INTEGER NOT NULL DEFAULT 1,
  error_message      TEXT,
  error_code         TEXT,
  retry_count        INTEGER NOT NULL DEFAULT 0,
  max_retries        INTEGER NOT NULL DEFAULT 3,
  payload_json       TEXT NOT NULL DEFAULT '{}',
  created_at         INTEGER NOT NULL,
  started_at         INTEGER,
  completed_at       INTEGER,
  updated_at         INTEGER NOT NULL,
  expires_at         INTEGER
);

CREATE INDEX idx_dubbing_jobs_uid ON dubbing_jobs(uid);
CREATE INDEX idx_dubbing_jobs_uid_status ON dubbing_jobs(uid, status);
CREATE INDEX idx_dubbing_jobs_uid_created ON dubbing_jobs(uid, created_at DESC);
CREATE INDEX idx_dubbing_jobs_status ON dubbing_jobs(status);
CREATE INDEX idx_dubbing_jobs_expires ON dubbing_jobs(expires_at);
```

### 3.2 Turso: dubbing_usage (Monthly Aggregation)

```sql
CREATE TABLE dubbing_usage (
  uid                   TEXT NOT NULL REFERENCES user_profiles(uid) ON DELETE CASCADE,
  month                 TEXT NOT NULL,
  audio_jobs_count      INTEGER NOT NULL DEFAULT 0,
  video_jobs_count      INTEGER NOT NULL DEFAULT 0,
  total_input_secs      INTEGER NOT NULL DEFAULT 0,
  total_output_secs     INTEGER NOT NULL DEFAULT 0,
  total_vf_tokens       INTEGER NOT NULL DEFAULT 0,
  total_gemini_chars    INTEGER NOT NULL DEFAULT 0,
  total_gemini_cost_usd REAL NOT NULL DEFAULT 0.0,
  PRIMARY KEY (uid, month)
);
```

### 3.3 D1: dubbing_jobs_cache (Edge Cache)

```sql
CREATE TABLE dubbing_jobs_cache (
  id            TEXT PRIMARY KEY NOT NULL,
  uid           TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'queued',
  progress_pct  INTEGER NOT NULL DEFAULT 0,
  current_stage TEXT,
  output_r2_key TEXT,
  output_mime   TEXT,
  error_message TEXT,
  updated_at    INTEGER NOT NULL
);

CREATE INDEX idx_djc_uid_status ON dubbing_jobs_cache(uid, status);
CREATE INDEX idx_djc_updated   ON dubbing_jobs_cache(updated_at);
```

### 3.4 Drizzle Schema Addition

Append to `frontend/src/shared/schema.ts`:

```typescript
// --- Dubbing Jobs ---

export const dubbingJobs = sqliteTable(
  "dubbing_jobs",
  {
    id:              text("id").primaryKey().notNull(),
    uid:             text("uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    inputType:       text("input_type").notNull(),
    inputR2Key:      text("input_r2_key").notNull(),
    inputDurationMs: integer("input_duration_ms").notNull().default(0),
    inputSizeBytes:  integer("input_size_bytes").notNull().default(0),
    inputMimeType:   text("input_mime_type").notNull(),
    sourceLang:      text("source_lang").notNull().default("auto"),
    targetLang:      text("target_lang").notNull(),
    detectedLang:    text("detected_lang"),
    status:          text("status").notNull().default("queued"),
    progressPct:     integer("progress_pct").notNull().default(0),
    currentStage:    text("current_stage"),
    segmentsJson:    text("segments_json").notNull().default("[]"),
    segmentCount:    integer("segment_count").notNull().default(0),
    vfRatePerSec:    integer("vf_rate_per_sec").notNull().default(15),
    inputDurationSec: integer("input_duration_sec").notNull().default(0),
    vfTokensUsed:    integer("vf_tokens_used").notNull().default(0),
    geminiCharsUsed: integer("gemini_chars_used").notNull().default(0),
    geminiCostUsd:   real("gemini_cost_usd").notNull().default(0),
    outputR2Key:     text("output_r2_key"),
    outputDurationMs: integer("output_duration_ms"),
    outputSizeBytes: integer("output_size_bytes"),
    outputMimeType:  text("output_mime_type"),
    voiceId:         text("voice_id"),
    engine:          text("engine").notNull().default("VECTOR"),
    preserveTone:    integer("preserve_tone", { mode: "boolean" }).notNull().default(true),
    errorMessage:    text("error_message"),
    errorCode:       text("error_code"),
    retryCount:      integer("retry_count").notNull().default(0),
    maxRetries:      integer("max_retries").notNull().default(3),
    payloadJson:     text("payload_json").notNull().default("{}"),
    createdAt:       integer("created_at").notNull(),
    startedAt:       integer("started_at"),
    completedAt:     integer("completed_at"),
    updatedAt:       integer("updated_at").notNull(),
    expiresAt:       integer("expires_at"),
  },
  (table) => ({
    uidIdx:        index("idx_dubbing_uid").on(table.uid),
    uidStatusIdx:  index("idx_dubbing_uid_status").on(table.uid, table.status),
    uidCreatedIdx: index("idx_dubbing_uid_created").on(table.uid, table.createdAt),
    statusIdx:     index("idx_dubbing_status").on(table.status),
    expiresIdx:    index("idx_dubbing_expires").on(table.expiresAt),
  }),
);

export const dubbingUsage = sqliteTable(
  "dubbing_usage",
  {
    uid:                text("uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    month:              text("month").notNull(),
    audioJobsCount:     integer("audio_jobs_count").notNull().default(0),
    videoJobsCount:     integer("video_jobs_count").notNull().default(0),
    totalInputSecs:     integer("total_input_secs").notNull().default(0),
    totalOutputSecs:    integer("total_output_secs").notNull().default(0),
    totalVfTokens:      integer("total_vf_tokens").notNull().default(0),
    totalGeminiChars:   integer("total_gemini_chars").notNull().default(0),
    totalGeminiCostUsd: real("total_gemini_cost_usd").notNull().default(0),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.uid, table.month] }),
  }),
);
```

---

## 4. Type Definitions

### 4.1 frontend/src/shared/dubbing/types.ts

```typescript
export type DubbingInputType = 'audio' | 'video';

export type DubbingStatus =
  | 'queued' | 'detecting' | 'extracting' | 'chunking'
  | 'translating' | 'synthesizing' | 'mixing' | 'muxing'
  | 'completed' | 'failed' | 'cancelled';

export type DubbingStage =
  | 'upload_validating' | 'language_detection' | 'audio_extraction'
  | 'chunking' | 'gemini_translation' | 'tts_synthesis'
  | 'audio_normalization' | 'audio_mixing' | 'video_muxing'
  | 'output_upload' | 'cleanup';

export interface DubbingJob {
  id: string;
  uid: string;
  inputType: DubbingInputType;
  inputR2Key: string;
  inputDurationMs: number;
  inputSizeBytes: number;
  inputMimeType: string;
  sourceLang: string;
  targetLang: string;
  detectedLang?: string;
  status: DubbingStatus;
  progressPct: number;
  currentStage?: DubbingStage;
  segments: DubbingSegment[];
  segmentCount: number;
  vfRatePerSec: number;
  inputDurationSec: number;
  vfTokensUsed: number;
  geminiCharsUsed: number;
  geminiCostUsd: number;
  outputR2Key?: string;
  outputDurationMs?: number;
  outputSizeBytes?: number;
  outputMimeType?: string;
  voiceId?: string;
  engine: 'VECTOR' | 'PRIME' | 'NOVA';
  preserveTone: boolean;
  errorMessage?: string;
  errorCode?: string;
  retryCount: number;
  maxRetries: number;
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
  updatedAt: number;
  expiresAt: number;
}

export interface DubbingSegment {
  id: string;
  index: number;
  startTimeMs: number;
  endTimeMs: number;
  durationMs: number;
  sourceText: string;
  sourceLang: string;
  sourceSpeaker?: string;
  translatedText: string;
  targetLang: string;
  sourceAudioR2Key?: string;
  translatedAudioR2Key?: string;
  audioDurationMs?: number;
  confidence: number;
  emotion?: string;
}

export interface DubbingCreateRequest {
  uploadMethod: 'url' | 'multipart';
  sourceUrl?: string;
  mimeType: string;
  inputType: DubbingInputType;
  sourceLang?: string;
  targetLang: string;
  voiceId?: string;
  engine?: 'VECTOR' | 'PRIME' | 'NOVA';
  preserveTone?: boolean;
}

export interface DubbingCreateResponse {
  jobId: string;
  status: DubbingStatus;
  estimatedDurationMs: number;
  estimatedCostVf: number;
}

export interface DubbingJobResponse {
  job: DubbingJob;
  downloadUrl?: string;
}

export interface DubbingListResponse {
  jobs: DubbingJob[];
  total: number;
  page: number;
  pageSize: number;
}

export interface DubbingProgressEvent {
  jobId: string;
  status: DubbingStatus;
  progressPct: number;
  stage: DubbingStage;
  segmentIndex?: number;
  segmentTotal?: number;
  message?: string;
  timestamp: number;
}

export interface DubbingQuota {
  dailyLimit: number;
  dailyUsed: number;
  monthlyLimit: number;
  monthlyUsed: number;
  maxDurationSec: number;
  maxConcurrent: number;
  allowedInputTypes: DubbingInputType[];
  allowedEngines: string[];
  vfBalance: number;
}
```

### 4.2 frontend/src/shared/dubbing/languages.ts

```typescript
export interface LanguageDef {
  code: string;
  name: string;
  nativeName: string;
  geminiCode: string;
  ttsCode: string;
  ttsSupported: boolean;
  dubbingSupported: boolean;
  script?: string;
}

export const DUBBING_LANGUAGES: readonly LanguageDef[] = [
  { code: 'en', name: 'English',    nativeName: 'English',       geminiCode: 'en-US', ttsCode: 'en-US', ttsSupported: true, dubbingSupported: true },
  { code: 'es', name: 'Spanish',    nativeName: 'Espanol',      geminiCode: 'es-ES', ttsCode: 'es-ES', ttsSupported: true, dubbingSupported: true },
  { code: 'fr', name: 'French',     nativeName: 'Francais',     geminiCode: 'fr-FR', ttsCode: 'fr-FR', ttsSupported: true, dubbingSupported: true },
  { code: 'de', name: 'German',     nativeName: 'Deutsch',      geminiCode: 'de-DE', ttsCode: 'de-DE', ttsSupported: true, dubbingSupported: true },
  { code: 'it', name: 'Italian',    nativeName: 'Italiano',     geminiCode: 'it-IT', ttsCode: 'it-IT', ttsSupported: true, dubbingSupported: true },
  { code: 'pt', name: 'Portuguese', nativeName: 'Portugues',    geminiCode: 'pt-BR', ttsCode: 'pt-BR', ttsSupported: true, dubbingSupported: true },
  { code: 'ja', name: 'Japanese',   nativeName: 'Japanese',     geminiCode: 'ja-JP', ttsCode: 'ja-JP', ttsSupported: true, dubbingSupported: true },
  { code: 'ko', name: 'Korean',     nativeName: 'Korean',       geminiCode: 'ko-KR', ttsCode: 'ko-KR', ttsSupported: true, dubbingSupported: true },
  { code: 'zh', name: 'Chinese',    nativeName: 'Chinese',      geminiCode: 'zh-CN', ttsCode: 'zh-CN', ttsSupported: true, dubbingSupported: true },
  { code: 'hi', name: 'Hindi',      nativeName: 'Hindi',        geminiCode: 'hi-IN', ttsCode: 'hi-IN', ttsSupported: true, dubbingSupported: true },
  { code: 'ar', name: 'Arabic',     nativeName: 'Arabic',       geminiCode: 'ar-XA', ttsCode: 'ar-XA', ttsSupported: true, dubbingSupported: true },
  { code: 'bn', name: 'Bengali',    nativeName: 'Bengali',      geminiCode: 'bn-IN', ttsCode: 'bn-IN', ttsSupported: true, dubbingSupported: true },
  { code: 'nl', name: 'Dutch',      nativeName: 'Dutch',        geminiCode: 'nl-NL', ttsCode: 'nl-NL', ttsSupported: true, dubbingSupported: true },
  { code: 'pl', name: 'Polish',     nativeName: 'Polish',       geminiCode: 'pl-PL', ttsCode: 'pl-PL', ttsSupported: true, dubbingSupported: true },
  { code: 'ru', name: 'Russian',    nativeName: 'Russian',      geminiCode: 'ru-RU', ttsCode: 'ru-RU', ttsSupported: true, dubbingSupported: true },
  { code: 'tr', name: 'Turkish',    nativeName: 'Turkish',      geminiCode: 'tr-TR', ttsCode: 'tr-TR', ttsSupported: true, dubbingSupported: true },
  { code: 'vi', name: 'Vietnamese', nativeName: 'Vietnamese',   geminiCode: 'vi-VN', ttsCode: 'vi-VN', ttsSupported: true, dubbingSupported: true },
  { code: 'th', name: 'Thai',       nativeName: 'Thai',         geminiCode: 'th-TH', ttsCode: 'th-TH', ttsSupported: true, dubbingSupported: true },
  { code: 'id', name: 'Indonesian', nativeName: 'Indonesian',   geminiCode: 'id-ID', ttsCode: 'id-ID', ttsSupported: true, dubbingSupported: true },
  { code: 'ms', name: 'Malay',      nativeName: 'Malay',        geminiCode: 'ms-MY', ttsCode: 'ms-MY', ttsSupported: true, dubbingSupported: true },
  { code: 'sv', name: 'Swedish',    nativeName: 'Swedish',      geminiCode: 'sv-SE', ttsCode: 'sv-SE', ttsSupported: true, dubbingSupported: true },
  { code: 'da', name: 'Danish',     nativeName: 'Danish',       geminiCode: 'da-DK', ttsCode: 'da-DK', ttsSupported: true, dubbingSupported: true },
  { code: 'fi', name: 'Finnish',    nativeName: 'Finnish',      geminiCode: 'fi-FI', ttsCode: 'fi-FI', ttsSupported: true, dubbingSupported: true },
  { code: 'no', name: 'Norwegian',  nativeName: 'Norwegian',    geminiCode: 'nb-NO', ttsCode: 'nb-NO', ttsSupported: true, dubbingSupported: true },
  { code: 'uk', name: 'Ukrainian',  nativeName: 'Ukrainian',    geminiCode: 'uk-UA', ttsCode: 'uk-UA', ttsSupported: true, dubbingSupported: true },
  { code: 'cs', name: 'Czech',      nativeName: 'Czech',        geminiCode: 'cs-CZ', ttsCode: 'cs-CZ', ttsSupported: true, dubbingSupported: true },
  { code: 'el', name: 'Greek',      nativeName: 'Greek',        geminiCode: 'el-GR', ttsCode: 'el-GR', ttsSupported: true, dubbingSupported: true },
  { code: 'he', name: 'Hebrew',     nativeName: 'Hebrew',       geminiCode: 'he-IL', ttsCode: 'he-IL', ttsSupported: true, dubbingSupported: true },
  { code: 'ro', name: 'Romanian',   nativeName: 'Romanian',     geminiCode: 'ro-RO', ttsCode: 'ro-RO', ttsSupported: true, dubbingSupported: true },
  { code: 'hu', name: 'Hungarian',  nativeName: 'Hungarian',    geminiCode: 'hu-HU', ttsCode: 'hu-HU', ttsSupported: true, dubbingSupported: true },
  { code: 'sk', name: 'Slovak',     nativeName: 'Slovak',       geminiCode: 'sk-SK', ttsCode: 'sk-SK', ttsSupported: true, dubbingSupported: true },
  { code: 'bg', name: 'Bulgarian',  nativeName: 'Bulgarian',    geminiCode: 'bg-BG', ttsCode: 'bg-BG', ttsSupported: true, dubbingSupported: true },
  { code: 'hr', name: 'Croatian',   nativeName: 'Croatian',     geminiCode: 'hr-HR', ttsCode: 'hr-HR', ttsSupported: true, dubbingSupported: true },
  { code: 'sr', name: 'Serbian',    nativeName: 'Serbian',      geminiCode: 'sr-RS', ttsCode: 'sr-RS', ttsSupported: true, dubbingSupported: true },
  { code: 'sl', name: 'Slovenian',  nativeName: 'Slovenian',    geminiCode: 'sl-SI', ttsCode: 'sl-SI', ttsSupported: true, dubbingSupported: true },
  { code: 'et', name: 'Estonian',   nativeName: 'Estonian',     geminiCode: 'et-EE', ttsCode: 'et-EE', ttsSupported: true, dubbingSupported: true },
  { code: 'lv', name: 'Latvian',    nativeName: 'Latvian',      geminiCode: 'lv-LV', ttsCode: 'lv-LV', ttsSupported: true, dubbingSupported: true },
  { code: 'lt', name: 'Lithuanian', nativeName: 'Lithuanian',   geminiCode: 'lt-LT', ttsCode: 'lt-LT', ttsSupported: true, dubbingSupported: true },
  { code: 'ta', name: 'Tamil',      nativeName: 'Tamil',        geminiCode: 'ta-IN', ttsCode: 'ta-IN', ttsSupported: true, dubbingSupported: true },
  { code: 'te', name: 'Telugu',     nativeName: 'Telugu',       geminiCode: 'te-IN', ttsCode: 'te-IN', ttsSupported: true, dubbingSupported: true },
  { code: 'ml', name: 'Malayalam',  nativeName: 'Malayalam',    geminiCode: 'ml-IN', ttsCode: 'ml-IN', ttsSupported: true, dubbingSupported: true },
  { code: 'kn', name: 'Kannada',    nativeName: 'Kannada',      geminiCode: 'kn-IN', ttsCode: 'kn-IN', ttsSupported: true, dubbingSupported: true },
  { code: 'gu', name: 'Gujarati',   nativeName: 'Gujarati',     geminiCode: 'gu-IN', ttsCode: 'gu-IN', ttsSupported: true, dubbingSupported: true },
  { code: 'pa', name: 'Punjabi',    nativeName: 'Punjabi',      geminiCode: 'pa-IN', ttsCode: 'pa-IN', ttsSupported: true, dubbingSupported: true },
  { code: 'ur', name: 'Urdu',       nativeName: 'Urdu',         geminiCode: 'ur-PK', ttsCode: 'ur-PK', ttsSupported: true, dubbingSupported: true },
  { code: 'sw', name: 'Swahili',    nativeName: 'Swahili',      geminiCode: 'sw-KE', ttsCode: 'sw-KE', ttsSupported: true, dubbingSupported: true },
  { code: 'fil', name: 'Filipino',  nativeName: 'Filipino',     geminiCode: 'fil-PH', ttsCode: 'fil-PH', ttsSupported: true, dubbingSupported: true },
  { code: 'ca', name: 'Catalan',    nativeName: 'Catalan',      geminiCode: 'ca-ES', ttsCode: 'ca-ES', ttsSupported: true, dubbingSupported: true },
  { code: 'fa', name: 'Persian',    nativeName: 'Persian',      geminiCode: 'fa-IR', ttsCode: 'fa-IR', ttsSupported: true, dubbingSupported: true },
  // ... 20+ additional languages (full list in implementation)
] as const;

export function resolveGeminiLang(code: string): string {
  const lang = DUBBING_LANGUAGES.find((l) => l.code === code);
  return lang?.geminiCode ?? code;
}

export function isLanguageSupported(code: string): boolean {
  return DUBBING_LANGUAGES.some((l) => l.code === code && l.dubbingSupported);
}

export function getLanguageDef(code: string): LanguageDef | undefined {
  return DUBBING_LANGUAGES.find((l) => l.code === code);
}
```

### 4.3 frontend/src/shared/dubbing/schemas.ts

```typescript
import { z } from 'zod';

const LangCode = z.string().regex(/^[a-z]{2}(-[A-Z]{2})?$/, 'Invalid ISO 639-1 code');

export const dubbingCreateSchema = z
  .object({
    uploadMethod: z.enum(['url', 'multipart']),
    sourceUrl: z.string().url().max(2048).optional(),
    mimeType: z.enum([
      'audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/flac', 'audio/aac', 'audio/mp4',
      'video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo',
    ]),
    inputType: z.enum(['audio', 'video']),
    sourceLang: LangCode.or(z.literal('auto')).default('auto'),
    targetLang: LangCode,
    voiceId: z.string().max(100).optional(),
    engine: z.enum(['VECTOR', 'PRIME', 'NOVA']).default('VECTOR'),
    preserveTone: z.boolean().default(true),
  })
  .refine(
    (d) => d.uploadMethod !== 'url' || (d.sourceUrl && d.sourceUrl.length > 0),
    { message: 'sourceUrl required when uploadMethod is "url"', path: ['sourceUrl'] },
  );

export const dubbingListSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
  status: z.enum([
    'queued', 'detecting', 'extracting', 'chunking', 'translating',
    'synthesizing', 'mixing', 'muxing', 'completed', 'failed', 'cancelled',
  ]).optional(),
});
```

---

## 5. API Route Design

### 5.1 Endpoints

| Method | Path | Auth | Plan | Rate Limit | Description |
|--------|------|------|------|------------|-------------|
| `POST` | `/api/v2/dubbing` | Yes | Paid only | 5 RPM | Create dubbing job |
| `GET` | `/api/v2/dubbing` | Yes | Any | 30 RPM | List jobs (paginated) |
| `GET` | `/api/v2/dubbing/:jobId` | Yes | Any | 30 RPM | Get job + download URL |
| `DELETE` | `/api/v2/dubbing/:jobId` | Yes | Any | 10 RPM | Cancel job |
| `GET` | `/api/v2/dubbing/:jobId/download` | Yes | Any | 10 RPM | Download output |
| `GET` | `/api/v2/dubbing/quota` | Yes | Any | 30 RPM | Get quota + balance |
| `POST` | `/api/v2/dubbing/preview` | Yes | Paid only | 3 RPM | Preview 30s |
| `GET` | `/api/v2/dubbing/languages` | No | - | 30 RPM | List languages |
| `WS` | `/api/v2/dubbing/progress` | Yes | Any | - | WebSocket progress |

### 5.2 Plan Access Matrix

| Plan | Audio | Video | Daily Jobs | Monthly Jobs | Max Duration |
|------|-------|-------|------------|--------------|--------------|
| **Free** | No | No | 0 | 0 | - |
| **Starter** | Yes | No | 5 | 50 | 300s (5 min) |
| **Creator** | Yes | No | 15 | 200 | 600s (10 min) |
| **Pro** | Yes | Yes | 50 | 1,000 | 1,800s (30 min) |
| **Creator Pro** | Yes | Yes | 50 | 1,000 | 1,800s (30 min) |
| **Business** | Yes | Yes | 100 | 2,500 | 3,600s (60 min) |

### 5.3 VF Cost Per Second

```typescript
export const DUBBING_VF_RATES = {
  AUDIO: 15,    // 15 VF/sec = Rs 0.0900/sec = Rs 5.40/min
  VIDEO: 25,    // 25 VF/sec = Rs 0.1500/sec = Rs 9.00/min
  PREVIEW: 0,   // Free (30 seconds max)
} as const;
```

**Formula:** `totalVf = inputDurationSec * vfRatePerSec`

| Example | Duration | Rate | VF Cost |
|---------|----------|------|---------|
| Audio 30s | 30 sec | 15 | 450 VF |
| Audio 2min | 120 sec | 15 | 1,800 VF |
| Video 5min | 300 sec | 25 | 7,500 VF |
| Video 30min | 1,800 sec | 25 | 45,000 VF |

### 5.4 Route Handler Pattern

```typescript
// frontend/app/routes/api.v2.dubbing.ts

export const handle = apiHandler(async (request, ctx) => {
  const url = new URL(request.url);
  const { pathname: path, method } = url;

  // GET /api/v2/dubbing/languages (no auth)
  if (method === 'GET' && path === '/api/v2/dubbing/languages') {
    return respond({ languages: DUBBING_LANGUAGES.filter(l => l.dubbingSupported) });
  }

  // All other routes: auth required
  const auth = await requireAuth(request, ctx.env);
  if (!auth.ok) return auth.response;
  const { uid } = auth;

  // Plan gate: paid only
  const user = await getUserPlan(ctx.env, uid);
  const planKey = normalizePlanKey(user.plan);
  if (planKey === 'free') {
    return respondError(ErrorCode.FORBIDDEN, 'Dubbing requires a paid subscription.');
  }

  // POST /api/v2/dubbing - Create job
  if (method === 'POST' && path === '/api/v2/dubbing') {
    const parsed = await parseJsonBody(request, dubbingCreateSchema);
    if (!parsed.success) return respondError(ErrorCode.BAD_REQUEST, 'Invalid request');
    const body = parsed.data;

    // Validate languages
    if (!isLanguageSupported(body.targetLang)) {
      return respondError(ErrorCode.BAD_REQUEST, `Unsupported target: ${body.targetLang}`);
    }

    // Video gate: Pro+ only
    if (body.inputType === 'video' && !['pro', 'creator_pro', 'business'].includes(planKey)) {
      return respondError(ErrorCode.FORBIDDEN, 'Video dubbing requires Pro plan or above.');
    }

    // Quota check
    const quota = await checkDubbingQuota(ctx.env, uid, body);
    if (!quota.ok) return respondError(ErrorCode.TOO_MANY_REQUESTS, quota.error!);

    const job = await createDubbingJob(ctx.env, uid, body);
    return respond({
      jobId: job.id, status: job.status,
      estimatedDurationMs: job.inputDurationMs * 1.5,
      estimatedCostVf: job.vfTokensUsed,
    }, { status: 201 });
  }

  // GET /api/v2/dubbing - List jobs
  if (method === 'GET' && path === '/api/v2/dubbing') {
    const params = dubbingListSchema.parse(Object.fromEntries(url.searchParams));
    return respond(await listDubbingJobs(ctx.env, uid, params));
  }

  // GET /api/v2/dubbing/quota
  if (method === 'GET' && path === '/api/v2/dubbing/quota') {
    return respond(await getDubbingQuota(ctx.env, uid));
  }

  // GET/DELETE /api/v2/dubbing/:jobId
  const jobMatch = path.match(/^\/api\/v2\/dubbing\/([a-f0-9-]+)$/);
  if (jobMatch) {
    const jobId = jobMatch[1];
    if (method === 'GET') {
      const job = await getDubbingJob(ctx.env, uid, jobId);
      if (!job) return respondError(ErrorCode.NOT_FOUND, 'Job not found');
      const dlUrl = job.status === 'completed' && job.outputR2Key
        ? await getDubbingDownloadUrl(ctx.env, uid, job.outputR2Key) : undefined;
      return respond({ job, downloadUrl: dlUrl });
    }
    if (method === 'DELETE') {
      const ok = await cancelDubbingJob(ctx.env, uid, jobId);
      if (!ok) return respondError(ErrorCode.CONFLICT, 'Cannot cancel');
      return respond({ ok: true });
    }
  }

  // GET /api/v2/dubbing/:jobId/download
  const dlMatch = path.match(/^\/api\/v2\/dubbing\/([a-f0-9-]+)\/download$/);
  if (method === 'GET' && dlMatch) {
    const job = await getDubbingJob(ctx.env, uid, dlMatch[1]);
    if (!job?.outputR2Key) return respondError(ErrorCode.NOT_FOUND, 'Not available');
    const dlUrl = await getDubbingDownloadUrl(ctx.env, uid, job.outputR2Key);
    return new Response(null, { status: 302, headers: { Location: dlUrl } });
  }

  return respondError(ErrorCode.NOT_FOUND, 'Not found');
});
```

---

## 6. Processing Pipeline

### 6.1 frontend/src/server/dubbing/pipeline.ts

```typescript
/**
 * 10-stage dubbing pipeline orchestrator:
 * Upload -> Detect -> Extract -> Chunk -> Translate -> Synthesize -> Mix -> Mux -> Finalize -> Complete
 */

export async function createDubbingJob(env: Env, uid: string, req: DubbingCreateRequest): Promise<DubbingJob> {
  const vfRate = req.inputType === 'video' ? DUBBING_VF_RATES.VIDEO : DUBBING_VF_RATES.AUDIO;
  const inputR2Key = await uploadSourceToR2(env, uid, req);
  const estimatedDurationMs = estimateDurationFromSize(req.mimeType);

  const job = await createDubbingJobRecord(env, {
    uid, inputType: req.inputType, inputR2Key, inputMimeType: req.mimeType,
    inputDurationMs: estimatedDurationMs, sourceLang: req.sourceLang || 'auto',
    targetLang: req.targetLang, voiceId: req.voiceId, engine: req.engine || 'VECTOR',
    preserveTone: req.preserveTone ?? true, vfRatePerSec: vfRate,
  });

  // Reserve VF tokens (pre-deduct estimated cost)
  const estimatedVf = Math.ceil(estimatedDurationMs / 1000) * vfRate;
  await reserveVfTokens(env, uid, estimatedVf, job.id);

  // Enqueue for async processing
  await env.DUBBING_QUEUE.send({ type: 'dubbing:process', jobId: job.id, uid });
  return { ...job, vfTokensUsed: estimatedVf };
}

export async function processDubbingJob(env: Env, jobId: string): Promise<void> {
  const db = getTursoClient();
  const job = await getJobById(db, jobId);
  if (!job || job.status === 'cancelled') return;

  try {
    // Stage 1: Language Detection (auto only)
    if (job.sourceLang === 'auto' && !job.detectedLang) {
      await updateStage(env, job.id, 'detecting', 5, 'language_detection');
      const detected = await detectLanguage(env, job.inputR2Key, job.inputMimeType);
      await updateDubbingJob(db, jobId, { detectedLang: detected });
      job.detectedLang = detected;
    }

    // Stage 2: Audio Extraction (video only)
    let audioR2Key = job.inputR2Key;
    if (job.inputType === 'video') {
      await updateStage(env, job.id, 'extracting', 10, 'audio_extraction');
      audioR2Key = await extractAudioFromVideo(env, {
        id: job.id, uid: job.uid, inputR2Key: job.inputR2Key, inputMimeType: job.inputMimeType,
      });
    }

    // Stage 3-4: Chunk + Translate via Gemini 3.5 Live Translate
    await updateStage(env, job.id, 'translating', 20, 'gemini_translation');
    const translateResult = await translateAudioSegments(env, {
      audioR2Key, sourceLang: job.detectedLang || job.sourceLang,
      targetLang: job.targetLang, jobId: job.id, uid: job.uid,
      onProgress: (pct) => updateProgress(env, job.id, pct),
    });

    await updateDubbingJob(db, jobId, {
      segmentsJson: JSON.stringify(translateResult.segments),
      segmentCount: translateResult.segments.length,
      geminiCharsUsed: translateResult.totalCharsTranslated,
    });

    // Stage 5: TTS Re-synthesis
    await updateStage(env, job.id, 'synthesizing', 55, 'tts_synthesis');
    const synthesized = await synthesizeTranslatedSegments(env, {
      segments: translateResult.segments, voiceId: job.voiceId,
      engine: job.engine, uid: job.uid, jobId: job.id,
    });

    // Stage 6: Audio Mixing
    await updateStage(env, job.id, 'mixing', 80, 'audio_mixing');
    const mixedKey = await mixAudioSegments(env, {
      segments: synthesized, jobId: job.id, uid: job.uid,
    });

    // Stage 7: Video Muxing (video only)
    let outputR2Key = mixedKey;
    let outputMimeType = 'audio/mpeg';
    if (job.inputType === 'video') {
      await updateStage(env, job.id, 'muxing', 90, 'video_muxing');
      outputR2Key = await muxAudioIntoVideo(env, {
        videoR2Key: job.inputR2Key, audioR2Key: mixedKey, jobId: job.id, uid: job.uid,
      });
      outputMimeType = 'video/mp4';
    }

    // Stage 8: Finalize
    const durationSec = Math.ceil((job.inputDurationMs || 0) / 1000);
    const actualVf = durationSec * job.vfRatePerSec;
    await settleVfTokens(env, job.uid, actualVf, job.id);

    const now = Date.now();
    await updateDubbingJob(db, jobId, {
      status: 'completed', outputR2Key, outputMimeType, vfTokensUsed: actualVf,
      progressPct: 100, completedAt: now, updatedAt: now,
      expiresAt: now + 7 * 24 * 60 * 60 * 1000,
    });

    await broadcastProgress(env, job.uid, {
      jobId: job.id, status: 'completed', progressPct: 100,
      stage: 'output_upload', timestamp: now,
    });
  } catch (error) {
    await handleJobFailure(env, job, error);
  }
}
```

---

## 7. Queue Consumer

### 7.1 frontend/src/server/dubbing/consumer.ts

```typescript
/**
 * Dubbing Queue Consumer - batch_size: 1, max_retries: 3
 * Processes one job at a time to stay within Worker CPU limits.
 */

export async function handleDubbingQueue(batch: QueueBatch): Promise<void> {
  for (const message of batch.messages) {
    const { jobId, uid } = message.body;
    try {
      const env = await getCloudflareEnv();
      const db = getTursoClient();
      await db.execute({
        sql: `UPDATE dubbing_jobs SET status = 'queued', started_at = ?, updated_at = ?
              WHERE id = ? AND status = 'queued'`,
        args: [Date.now(), Date.now(), jobId],
      });
      await processDubbingJob(env!, jobId);
      batch.ack(message);
    } catch (error) {
      batch.retry(message);
    }
  }
}
```

### 7.2 frontend/src/server/dubbing/dlqConsumer.ts

```typescript
/**
 * DLQ Consumer - permanently fails jobs after max retries.
 * Refunds VF tokens and records error for debugging.
 */

export async function handleDubbingDlq(batch: {
  messages: { id: string; body: { jobId: string; uid: string; error?: string } }[];
  ackAll: () => void;
}): Promise<void> {
  for (const msg of batch.messages) {
    const { jobId, uid, error } = msg.body;
    const db = getTursoClient();
    await db.execute({
      sql: `UPDATE dubbing_jobs SET status = 'failed', error_message = ?,
            error_code = 'MAX_RETRIES_EXCEEDED', updated_at = ? WHERE id = ?`,
      args: [error || 'Exhausted all retries', Date.now(), jobId],
    });
    await refundReservedVf(await getCloudflareEnv(), uid, jobId);
  }
  batch.ackAll();
}
```

---

## 8. Token Consumption and Quota

### 8.1 Three-Phase Token Lifecycle

```typescript
// frontend/src/server/dubbing/tokenMeter.ts

/**
 * Phase 1: reserveVfTokens() - pre-deduct estimated cost at job creation
 * Phase 2: settleVfTokens()  - adjust to actual on success (refund excess)
 * Phase 3: refundReservedVf() - full refund on failure
 */

export function calculateDubbingVfCost(params: {
  durationSec: number;
  inputType: 'audio' | 'video';
}): number {
  const rate = params.inputType === 'video'
    ? DUBBING_VF_RATES.VIDEO : DUBBING_VF_RATES.AUDIO;
  return params.durationSec * rate;
}
```

### 8.2 Per-Plan Quota Limits

```typescript
// frontend/src/shared/dubbing/constants.ts

export const DUBBING_CONSTANTS = {
  PLAN_LIMITS: {
    free:        { dailyJobs: 0,   monthlyJobs: 0,    maxDurationSec: 0,    maxConcurrent: 0,  allowedInputTypes: [],              maxFileSizeMb: 0   },
    starter:     { dailyJobs: 5,   monthlyJobs: 50,   maxDurationSec: 300,  maxConcurrent: 2,  allowedInputTypes: ['audio'],        maxFileSizeMb: 100 },
    creator:     { dailyJobs: 15,  monthlyJobs: 200,  maxDurationSec: 600,  maxConcurrent: 3,  allowedInputTypes: ['audio'],        maxFileSizeMb: 250 },
    pro:         { dailyJobs: 50,  monthlyJobs: 1000, maxDurationSec: 1800, maxConcurrent: 5,  allowedInputTypes: ['audio','video'], maxFileSizeMb: 500 },
    creator_pro: { dailyJobs: 50,  monthlyJobs: 1000, maxDurationSec: 1800, maxConcurrent: 5,  allowedInputTypes: ['audio','video'], maxFileSizeMb: 500 },
    business:    { dailyJobs: 100, monthlyJobs: 2500, maxDurationSec: 3600, maxConcurrent: 10, allowedInputTypes: ['audio','video'], maxFileSizeMb: 500 },
  },
} as const;
```

---

## 9. WebSocket Progress

### 9.1 DubbingProgressDo (Durable Object)

```typescript
// frontend/src/server/do/DubbingProgressDo.ts

import { DurableObject } from 'cloudflare:workers';

export class DubbingProgressDo extends DurableObject {
  private sessions = new Map<string, { webSocket: WebSocket; jobId: string }>();

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/health') {
      return Response.json({ ok: true, sessions: this.sessions.size });
    }
    if (url.pathname === '/progress') {
      const jobId = url.searchParams.get('jobId') || '';
      if (this.sessions.size >= 5) return Response.json({ error: 'Max sessions' }, { status: 429 });
      const pair = new WebSocketPair();
      const [client, server] = [pair[0], pair[1]];
      this.ctx.acceptWebSocket(server);
      this.sessions.set(jobId, { webSocket: server, jobId });
      return new Response(null, { status: 101, webSocket: client });
    }
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  async broadcastProgress(event: {
    jobId: string; status: string; progressPct: number;
    stage: string; message?: string; timestamp: number;
  }): Promise<void> {
    const payload = JSON.stringify({ type: 'progress', ...event });
    for (const [jobId, session] of this.sessions.entries()) {
      if (jobId === event.jobId || !jobId) {
        try { session.webSocket.send(payload); } catch { this.sessions.delete(jobId); }
      }
    }
  }
}
```

### 9.2 Fallback: D1 Polling

When DO is unavailable, the frontend polls `GET /api/v2/dubbing/:jobId` every 2s, reading from D1 edge cache. D1 is updated on every stage change by the consumer.

---

## 10. Shared Constants

```typescript
// frontend/src/shared/dubbing/constants.ts

export const DUBBING_VF_RATES = {
  AUDIO: 15,    // 15 VF/sec
  VIDEO: 25,    // 25 VF/sec
  PREVIEW: 0,   // Free (30s max)
} as const;

export const DUBBING_CONSTANTS = {
  INPUT_BUCKET: 'DUBBING_INPUT',
  OUTPUT_BUCKET: 'DUBBING_OUTPUT',
  QUEUE_NAME: 'vf-dubbing-jobs',
  DLQ_NAME: 'vf-dubbing-jobs-dlq',
  MAX_INPUT_SIZE_MB: 500,
  MAX_AUDIO_DURATION_SEC: 3600,
  MAX_VIDEO_DURATION_SEC: 1800,
  CHUNK_DURATION_MS: 30_000,
  PREVIEW_DURATION_SEC: 30,
  MAX_RETRIES: 3,
  OUTPUT_TTL_DAYS: 7,
  DO_NAME: 'DubbingProgressDo',
  DO_MAX_SESSIONS: 5,
  RPM_LIMIT: 5,
  SUPPORTED_AUDIO_FORMATS: ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/flac', 'audio/aac', 'audio/mp4'],
  SUPPORTED_VIDEO_FORMATS: ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo'],
  PLAN_LIMITS: { /* see section 8.2 */ },
} as const;
```

---

## 11. R2 Key Schema

```typescript
// frontend/src/shared/r2Keys.ts - additions

export const dubbingInputKey = (uid: string, jobId: string, ext: string) =>
  `dubbing/${uid}/${jobId}/input.${ext}`;
export const dubbingOutputKey = (uid: string, jobId: string, ext: string) =>
  `dubbing/${uid}/${jobId}/output.${ext}`;
export const dubbingSegmentKey = (uid: string, jobId: string, idx: number, ext: string) =>
  `dubbing/${uid}/${jobId}/segments/${idx}.${ext}`;
export const dubbingExtractedAudioKey = (uid: string, jobId: string) =>
  `dubbing/${uid}/${jobId}/extracted.wav`;
export const dubbingMixedAudioKey = (uid: string, jobId: string) =>
  `dubbing/${uid}/${jobId}/mixed.wav`;
export const dubbingPreviewKey = (uid: string, jobId: string) =>
  `dubbing/${uid}/${jobId}/preview.wav`;
```

---

## 12. Wrangler Configuration

```jsonc
// Additions to frontend/wrangler.jsonc

{
  "r2_buckets": [
    // ...existing...
    { "binding": "DUBBING_INPUT", "bucket_name": "vf-dubbing-input" },
    { "binding": "DUBBING_OUTPUT", "bucket_name": "vf-dubbing-output" }
  ],
  "queues": {
    "producers": [
      { "binding": "DUBBING_QUEUE", "queue": "vf-dubbing-jobs" }
    ],
    "consumers": [
      {
        "queue": "vf-dubbing-jobs",
        "max_batch_size": 1,
        "max_batch_timeout": 30,
        "max_retries": 3,
        "dead_letter_queue": "vf-dubbing-jobs-dlq",
        "consumer": "dubbing-consumer"
      },
      {
        "queue": "vf-dubbing-jobs-dlq",
        "max_batch_size": 10,
        "max_batch_timeout": 60,
        "max_retries": 0,
        "consumer": "dubbing-dlq-consumer"
      }
    ]
  },
  "durable_objects": {
    "bindings": [
      { "name": "DUBBING_PROGRESS_DO", "class_name": "DubbingProgressDo" }
    ]
  },
  "migrations": [
    { "new_tag": "dubbing-do-v1", "new_classes": ["DubbingProgressDo"] }
  ]
}
```

---

## 13. Error Handling

| Error Code | HTTP Status | Retryable | User Action |
|------------|-------------|-----------|-------------|
| `QUOTA_EXCEEDED` | 429 | No | Upgrade plan |
| `INSUFFICIENT_VF_BALANCE` | 402 | No | Purchase tokens |
| `INVALID_LANGUAGE` | 400 | No | Check language code |
| `FILE_TOO_LARGE` | 413 | No | Reduce file size |
| `UNSUPPORTED_FORMAT` | 400 | No | Convert format |
| `TRANSLATION_FAILED` | 502 | Yes (3x) | Auto-retry then DLQ |
| `SYNTHESIS_FAILED` | 502 | Yes (3x) | Auto-retry then DLQ |
| `VIDEO_PROCESSING_FAILED` | 500 | Yes (2x) | Auto-retry |
| `STORAGE_ERROR` | 500 | Yes (2x) | Auto-retry |
| `MAX_RETRIES_EXCEEDED` | - | No | DLQ permanent failure |

**Retry backoff:** 0s -> 1s -> 5s -> 15s (exponential)

---

## 14. Security

| Control | Implementation |
|---------|---------------|
| **Auth** | better-auth session on all endpoints |
| **Plan gate** | Free users get 403 before processing |
| **Video gate** | Non-Pro users get 403 on video input |
| **File size** | Per-plan limit enforced before R2 upload |
| **MIME validation** | Zod enum + magic byte verification |
| **Ownership** | R2 keys prefixed with uid/; download checks ownership |
| **Rate limiting** | 5 creates/min via DUBBING_LIMITER (edge) |
| **Concurrent cap** | Max 5 concurrent jobs per user |
| **VF pre-check** | Balance verified + reserved before queuing |
| **Auto-cleanup** | R2 lifecycle: output deleted after 7 days |
| **Error isolation** | DLQ for failed jobs; internals never exposed |
| **GCP key rotation** | Multi-project router; auto-failover on key exhaustion |

---

## 15. Cost Analysis

### Per-Second Economics

| Metric | Audio (15 VF/s) | Video (25 VF/s) |
|--------|-----------------|-----------------|
| Revenue/sec | Rs 0.0900 | Rs 0.1500 |
| GCP Cost/sec | Rs 0.0315 | Rs 0.0473 |
| Margin | +186% | +217% |
| Profit/sec | Rs 0.0585 | Rs 0.1027 |

### Example Jobs

| Job | Duration | VF Cost | Revenue | GCP Cost | Profit |
|-----|----------|---------|---------|----------|--------|
| Audio 30s | 30 sec | 450 VF | Rs 2.70 | Rs 0.95 | Rs 1.75 |
| Audio 2min | 120 sec | 1,800 VF | Rs 10.80 | Rs 3.78 | Rs 7.02 |
| Video 5min | 300 sec | 7,500 VF | Rs 45.00 | Rs 14.19 | Rs 30.81 |
| Video 30min | 1,800 sec | 45,000 VF | Rs 270.00 | Rs 85.14 | Rs 184.86 |

### Plan Monthly Capacity

| Plan | Price | Audio Min | Video Min | Revenue Potential |
|------|-------|-----------|-----------|-------------------|
| Starter | Rs 450 | 83 min | - | Rs 448 |
| Creator | Rs 1,424 | 250 min | - | Rs 1,350 |
| Pro | Rs 2,849 | 556 min | 333 min | Rs 2,997 |
| Creator Pro | Rs 4,749 | 944 min | 567 min | Rs 5,098 |
| Business | Rs 14,999 | 2,222 min | 1,333 min | Rs 12,000 |

### Scale Costs

| Users | Jobs/mo | CF Cost | GCP Cost | Total |
|-------|---------|---------|----------|-------|
| 2K | 6K | $0 | $61 | $61 |
| 10K | 30K | $0 | $307 | $307 |
| 100K | 300K | $15 | $3,070 | $3,085 |

---

## 16. Implementation Phases

### Phase 1: Foundation (Week 1-2)
- [ ] Database schema (Turso + D1 migrations)
- [ ] Shared types, schemas, constants, languages
- [ ] R2 bucket creation + wrangler bindings
- [ ] jobStore.ts, tokenMeter.ts, quotaGuard.ts
- [ ] API route handler (api.v2.dubbing.ts)

### Phase 2: Processing Pipeline (Week 2-3)
- [ ] languageDetector.ts, geminiTranslate.ts
- [ ] ttsSynthesizer.ts, audioMixer.ts
- [ ] videoPipeline.ts (ffmpeg WASM)
- [ ] pipeline.ts (full orchestrator)

### Phase 3: Async Infrastructure (Week 3-4)
- [ ] consumer.ts, dlqConsumer.ts
- [ ] DubbingProgressDo.ts, progressBroadcaster.ts
- [ ] Queue + DO bindings in wrangler.jsonc

### Phase 4: Frontend (Week 4-6)
- [ ] Upload UI, language selection, voice config
- [ ] Real-time progress, job history, download
- [ ] Preview mode (30s), quota dashboard

### Phase 5: Testing and Launch (Week 6-8)
- [ ] Unit + integration + E2E tests
- [ ] Load testing (100 concurrent jobs)
- [ ] Security audit
- [ ] Production deploy with dubbing_v1 feature flag

---

## Appendix: Reuse Map

| Existing Module | What to Reuse |
|----------------|---------------|
| `src/server/tts/runtimePolicy.ts` | MultiProjectTtsRouter for TTS re-synthesis |
| `src/server/services/vf-service.ts` | Atomic VF deduction (BEGIN IMMEDIATE) |
| `src/server/services/tokenUsage.ts` | Monthly usage tracking |
| `src/server/do/TtsProgressDo.ts` | WebSocket DO pattern |
| `src/server/workers/dlq-consumer.ts` | DLQ handling pattern |
| `src/server/validation/requestSchemas.ts` | Zod + parseJsonBody |
| `src/server/observability/logger.ts` | Structured logging |
| `src/server/middleware/authGuard.ts` | requireAuth |
| `src/server/middleware/apiWrapper.ts` | apiHandler |
| `src/server/middleware/response.ts` | respond, respondError |
| `src/server/vertex/regionRouter.ts` | Multi-project key management |

No new Cloudflare secrets required - reuses existing GEMINI_API_KEY and GCP service accounts.

