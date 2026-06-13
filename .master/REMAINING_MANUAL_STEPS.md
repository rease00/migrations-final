# Remaining Manual Steps

> These steps require human intervention or are part of the ongoing transformation.

## Phase 1 — Immediate (Do before next deploy)

- [ ] **Set Cloudflare secrets** — Add these via `wrangler secret put`:
  - `GCP_PROJECT_1_API_KEY`, `GCP_PROJECT_2_API_KEY`, `GCP_PROJECT_3_API_KEY`
  - `GCP_PROJECT_1_NUMBER`, `GCP_PROJECT_2_NUMBER`, `GCP_PROJECT_3_NUMBER`
  - `BETTER_AUTH_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
  - `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`
- [ ] **Create R2 buckets** — Create `vf-watermarks` and `vf-artifacts` buckets in Cloudflare dashboard
- [ ] **Run lifecycle script** — `cross-env CLOUDFLARE_ACCOUNT_ID=xxx CLOUDFLARE_API_TOKEN=xxx node scripts/r2-lifecycle-apply.mjs`
- [ ] **Remove @aws-sdk/client-s3 and @google-cloud/text-to-speech from package.json** — After verifying REST Vertex AI works
- [ ] **Deploy to Cloudflare Pages** — `npm run cloudflare:deploy`

## Phase 2 — This Sprint

- [ ] **Migrate remaining Firebase code to better-auth** — Search for `firebase` imports and replace
- [ ] **Verify rate limiting enforcement** — Test 429 responses for TTS/VC at 16th request in a minute window
- [ ] **Test SSR routes** — Verify `/`, `/landing`, `/billing`, `/legal` render correctly with SEO metadata
- [ ] **Test SPA routes** — Verify `/app/*` routes work with client-side routing
- [ ] **Add 7-day storage notice to TTS history page** — Use `TtsStorageNotice` component

## Phase 3 — Next Sprint

- [ ] **Migrate services to domain modules** — Move files from `src/services/` into `src/features/*/services/`
- [ ] **Create domain-specific barrel exports** — Each feature module gets an `index.ts` barrel
- [ ] **Add bundle analysis** — Run `npm run analyze` and check chunk sizes
- [ ] **Lighthouse audit** — Run `npm run perf:lighthouse` for baseline scores
- [ ] **CI/CD automation** — Add `.github/workflows/deploy.yml` for auto-deploy

## Phase 4 — Ongoing

- [ ] **Region RPM monitoring dashboard** — Set up GCP monitoring + Cloudflare Analytics
- [ ] **Cost tracking** — Configure budget alerts in Cloudflare + GCP
- [ ] **Load testing** — Run k6/artillery tests targeting 1000+ concurrent TTS requests
- [ ] **Watermark system integration** — Integrate watermark metadata into TTS pipeline
- [ ] **Remove Firebase entirely** — Verify no Firebase references remain
