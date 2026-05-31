# Global Edge Scaling, Resilience & Batch Architecture Plan

## Background & Motivation
The current TTS synthesis architecture relies on a basic round-robin random region selection and application-level database rate limiting. Furthermore, long-form content (like 50-chapter audiobooks) relies on the real-time API, risking server OOM (Out of Memory) during massive concatenation and incurring high costs ($20/1M output tokens). 

To achieve infinite auto-scaling, lowest possible latency, zero database-associated rate limiting costs, and massive cost savings for background jobs, the system must shift to edge-based security, native GCP resilience features, and the **Vertex AI Batch Prediction API**.

## Scope & Impact
This master plan outlines a complete transformation of the Vertex AI interaction layer and the ingress security layer. It implements:
1. **Real-Time Resilience:** Cloudflare rate limiting, the "Smart Router" geographic pattern, robust cross-project/cross-region retries, strict chunking limits (max 3,600 bytes), and native safety filter integrations.
2. **Asynchronous Batch Processing:** A transition of the Audio Novel pipeline to the Vertex Batch API (saving 50% on generation costs).
3. **Multi-Speaker Queue Flattening:** A mechanism to process massive multi-chapter, multi-speaker queues without blocking the Node.js event loop.

## Proposed Solution: Real-Time Resilience

### 1. Cloudflare Native Rate Limiting (Zero DB Cost)
- **Action:** Move the 15 RPM per-user limit to Cloudflare WAF.
- **Criteria:** Group by `ip.src` or `cookie.session_id`. Limit to 15 requests per 1 minute. Block with HTTP `429`.
- **Impact:** Eliminates database reads/writes for quota checks, saving latency and money while strictly protecting Google's 150/125 global QPM limits.

### 2. Intelligent Region & Project Allocation ("Smart Router")
- **Action:** Implement the "Smart Router" pattern in `vertex.server.ts`. 
- **Implementation:** Use Cloudflare's `CF-IPCountry` header at the edge to route the user to the closest primary region (`us-central1` for Americas, `europe-west4` for EMEA, `asia-southeast1` for APAC).
- **Impact:** Reduces TTFB (Time-To-First-Byte) for real-time streaming.

### 3. Multi-Project Fallback & Retry Matrix (100% Success Rate)
- **Matrix Logic:**
  1. **Attempt 1:** Primary Local Region + Project 1.
  2. **Attempt 2:** Core Global Fallback Region + Project 2.
  3. **Attempt 3:** Random Global Region + Project 3.
- **Constraint:** Ensure all synchronous requests are strictly chunked to ~3,600 characters.

## Proposed Solution: Asynchronous Batch API (Audio Novels)

### 1. The Multi-Speaker "Flattening" Concept
For long-form Audio Novels (e.g., a 50-chapter book with multi-speaker dialogue), the server will **not** make 5,000 real-time API calls.
Instead, the backend uses the multi-speaker regex parser to "flatten" the entire queue into `.jsonl` (JSON Lines) files. 

**Example `input.jsonl` (uploaded to GCS):**
```json
{"request": {"contents": [{"role": "user", "parts": [{"text": "Alice sighed."}]}], "generationConfig": {"speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": "Kore"}}}}}, "metadata": {"chapterId": "ch-1", "runIndex": 0}}
{"request": {"contents": [{"role": "user", "parts": [{"text": "I can't believe this."}]}], "generationConfig": {"speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": "Puck"}}}}}, "metadata": {"chapterId": "ch-1", "runIndex": 1}}
```
*Note: Custom `metadata` is injected to ensure the output audio buffers can be correctly re-sequenced during the stitching phase.*

### 2. Parallel Batch Execution & Stitching
1. **Submit:** The `.jsonl` file is uploaded to a temporary Google Cloud Storage (GCS) bucket (`gs://vflow-batch-staging/inputs/`). A Batch Job is triggered via the Vertex AI REST API.
2. **Process:** Google processes the lines in parallel at a 50% discount ($10/1M tokens).
3. **Stitch:** A Cloudflare Cron-triggered endpoint polls the job. Upon completion, the server downloads the `output.jsonl`, groups the audio by `metadata.chapterId`, concatenates the PCM buffers chronologically (`runIndex`), and pushes the final `.mp3` files to Cloudflare R2 (zero egress fees).

## Implementation Steps

### Phase 1: Real-Time Resilience (Completed & Verified)
1. ~~Update `vertex.server.ts` with "Smart Router" logic (`resolveRegionFromHeader`).~~
2. ~~Refactor `callGeminiTtsSynthesize` to implement the 3-attempt retry matrix and 3,600 character chunk limit.~~
3. ~~Inject `NATIVE_SAFETY_SETTINGS` into payloads.~~
4. ~~Verify multi-speaker streaming and bidi-chunking.~~

### Phase 2: Batch Infrastructure & Database
1. Update `audioNovelJobs` in `schema.ts` to include `batchJobId` and detailed states (`staging`, `batch_running`, `stitching`).
2. Provision a GCS bucket (`vflow-batch-staging`) for secure file exchange with Google.

### Phase 3: Flattening & Submission
1. Refactor `api.v2.library.ts` (Audio Novel POST endpoint).
2. Parse text into dialogue runs, generate the `.jsonl` string with metadata, and upload to GCS.
3. Trigger the Vertex Batch API and save the Job ID.

### Phase 4: The Polling & Stitching Webhook
1. Create `/api/v2/cron/batch-sync` (triggered every 5m by Cloudflare).
2. Pull `output.jsonl`, extract base64, `stripWavHeader`, `Buffer.concat` per chapter.
3. Upload to Cloudflare R2 and update DB to `completed`.

## Verification & Validation
- **Real-Time:** Verified via `npm run test:ci` (CloudTtsService and LiveStreaming tests passing).
- **Batch Pipeline:** Submit a 3-chapter multi-speaker test book. Verify the DB transitions from `staging` -> `batch_running` -> `stitching` -> `completed`. Ensure the final R2 audio features seamless transitions between voices without popping artifacts.
- **Cost Audit:** Verify the Vertex API billing dashboard reflects the 50% Batch API rate for the background job tokens.