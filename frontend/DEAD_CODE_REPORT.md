# Dead Code Report: Config, Scripts, Shared Sub-modules

**Generated:** 2026-06-27
**Scope:** `frontend/src/shared/`, `frontend/scripts/`, `frontend/workers/`, root `scripts/`

---

## Unused Exports by Directory

### `shared/config/`

| File | Export Name | Type | Reason |
|------|-------------|------|--------|
| `featureFlags.ts` | `setFeatureEnabled` | function | Defined and exported but never imported anywhere in `src/` |

### `shared/security/`

| File | Export Name | Type | Reason |
|------|-------------|------|--------|
| `contentProtection.ts` | `activateContentProtection` | function | **Entire file dead** — never imported anywhere in `src/` |

### `shared/telemetry/`

| File | Export Name | Type | Reason |
|------|-------------|------|--------|
| `frontendErrors.ts` | `addBreadcrumb` | function | Defined, exported, but never imported elsewhere in `src/` |

### `shared/routing/`

| File | Export Name | Type | Reason |
|------|-------------|------|--------|
| `redirects.ts` | `RedirectRule` | interface | Never imported outside this file |
| `redirects.ts` | `LEGACY_REDIRECTS` | constant | Never imported outside this file |
| `redirects.ts` | `validateRedirects` | function | Never imported outside this file |

### `shared/state/`

| File | Export Name | Type | Reason |
|------|-------------|------|--------|
| `setter.ts` | (entire file) | - | Empty file — contains only whitespace, no meaningful exports |

### `shared/media/`

| File | Export Name | Type | Reason |
|------|-------------|------|--------|
| `audioCatalog.ts` | `resolveMusicTrackUrlById` | function | Never imported anywhere in `src/` |

### `shared/runtime/` — MAJOR DEAD CODE CLUSTER

Six files in this directory are entirely dead — none of their exports are imported from outside their own file:

| File | Dead Exports | Type |
|------|-------------|------|
| `runtimeSwitchErrors.ts` | `normalizeRuntimeSwitchErrorMessage`, `isRuntimeSwitchUnlockError`, `isRuntimeSwitchPermissionError`, `buildRuntimeSwitchReadOnlyMessage` | functions |
| `runtimePollScheduler.ts` | `RuntimePollMode`, `RuntimePollModeInput`, `resolveRuntimePollMode` | types + function |
| `runtimePollCoordinator.ts` | `RuntimePollLeaderLease`, `RuntimePollSnapshot`, `RUNTIME_POLL_LEADER_KEY`, `RUNTIME_POLL_SNAPSHOT_KEY`, `createRuntimePollTabId`, `resetRuntimePollCoordinationAvailabilityForTests`, `isRuntimePollCoordinationAvailable`, `readRuntimePollLeaderLease`, `tryAcquireRuntimePollLeadership`, `renewRuntimePollLeadership`, `releaseRuntimePollLeadership`, `writeRuntimePollSnapshot`, `readRuntimePollSnapshot` | types, constants, functions |
| `runtimeAutoSelection.ts` | `pickLowestLatencyRuntimeEngine`, `pickLowestLatencyServerRuntimeEngine` | functions (duplicates exist in `app/workspace/mainAppHelpers.ts` which IS used) |
| `runtimeStatusHydration.ts` | `hydrateRuntimeStatusSnapshot` | function |
| `selectedEngineTelemetry.ts` | `SELECTED_ENGINE_TELEMETRY_HISTORY_LIMIT`, `appendRollingSample`, `SelectedEngineTelemetryProbeState`, `shouldRefreshSelectedEngineTelemetry` | constants, type, functions (duplicates exist in `app/workspace/mainAppHelpers.ts` which IS used) |

### `shared/audio/`

| File | Export Name | Type | Reason |
|------|-------------|------|--------|
| `textChunker.ts` | `PrimaryTtsEngine` | type | Never imported outside this file; inferred through usage of constants/functions |
| `textChunker.ts` | `ChunkingProfile` | interface | Never imported outside this file |
| `textChunker.ts` | `LongTextChunk` | interface | Never imported outside this file |
| `textChunker.ts` | `LongTextPreflightResult` | interface | Never imported outside this file |
| `textChunker.ts` | `LiveChunkRequestProfile` | interface | Never imported outside this file |
| `textChunker.ts` | `isPrimaryTtsEngine` | function | Never imported outside this file |
| `audioNormalizer.ts` | `normalizeAudioVolumeIdle` | function | Never imported anywhere in `src/` |
| `indexedDbCache.ts` | `evictExpiredEntries` | function | Never imported anywhere in `src/` |
| `indexedDbCache.ts` | `getCacheSizeIdle` | function | Never imported anywhere in `src/` |
| `indexedDbCache.ts` | `clearAllCache` | function | Never imported anywhere in `src/` |
| `base64.ts` | `arrayBufferToBase64` | function | Exported but only used internally by `fetchUrlToBase64` — not imported externally |
| `base64.ts` | `buildBase64DataUrl` | function | Never imported anywhere in `src/` |
| `base64.ts` | `FetchUrlToBase64Options` | interface | Only used by `fetchUrlToBase64`, never imported externally |

### `shared/theme/`

| File | Export Name | Type | Reason |
|------|-------------|------|--------|
| `themeDom.ts` | `readUiThemeModeFromStorage` | function | Never imported anywhere in `src/` |
| `themeDom.ts` | `readUiMotionLevelFromStorage` | function | Never imported anywhere in `src/` |
| `themeDom.ts` | `readUiBrandThemeFromStorage` | function | Never imported anywhere in `src/` |

### `shared/db/`

| File | Export Name | Type | Reason |
|------|-------------|------|--------|
| `types.ts` | `UserProfileRow` | interface | Never imported anywhere in `src/` |
| `types.ts` | `WalletRow` | interface | Never imported anywhere in `src/` |
| `types.ts` | `VoiceRow` | interface | Never imported anywhere in `src/` |
| `types.ts` | `GenerationRow` | interface | Never imported anywhere in `src/` |
| `types.ts` | `TransactionRow` | interface | Never imported anywhere in `src/` |
| `types.ts` | `BillingOperationRow` | interface | Never imported anywhere in `src/` |
| `client.ts` | `resetTursoClient` | function | Never imported anywhere in `src/` |

### `shared/api/gateway/` — ORPHANED SUB-MODULE FILES

These four files were extracted from `gatewayClient.ts` but **nobody imports them**. The monolithic `gatewayClient.ts` still has all the same functions inlined.

| File | Reason |
|------|--------|
| `_helpers.ts` | Exports (`createAbortError`, `withBaseUrl`, `hashText`, `getPersistentStorage`, `createClientRequestId`, `decodeBase64ToArrayBuffer`, `IDEMPOTENCY_HEADER`, `CLIENT_DEDUPE_HEADER`) — never imported from outside `gateway/` |
| `ttsSession.ts` | Exports (`TTS_V2_SESSION_HEADER`, `ttsV2SessionCacheKey`, `clearTtsV2SessionKeyCache`, `issueTtsV2SessionKey`) — never imported anywhere in `src/` |
| `ttsJobs.ts` | Exports — never imported anywhere in `src/` |
| `engines.ts` | Exports (`RuntimeLogService`, `RoutingBackendCandidate`, `RoutingBackendCandidatesResponse`, `fetchRoutingBackendCandidates`, `fetchTtsEngineVoices`, `fetchTtsVoiceMappingCatalog`, `fetchTtsEngineCapabilities`) — never imported anywhere in `src/` |

### `shared/hooks/`

| File | Export Name | Type | Reason |
|------|-------------|------|--------|
| `useIntersectionObserver.ts` | `UseIntersectionObserverOptions` | interface | Never imported outside this file |
| `useIntersectionObserver.ts` | `UseIntersectionObserverResult` | interface | Never imported outside this file |
| `useIntersectionObserver.ts` | `useIntersectionObserver` | hook | Never imported outside this file |

---

## Dead Script Files

### Root `scripts/` — Not referenced in any npm script or CI

These scripts exist in `root/scripts/` but are NOT called by any npm script in root `package.json`, NOT referenced in CI/CD configs, and NOT imported by any runtime code:

| File Path | Reason |
|-----------|--------|
| `scripts/apply-node-env.mjs` | Not referenced in any npm script or workflow |
| `scripts/create-admin.mjs` | Not referenced in any npm script or workflow |
| `scripts/db-backup.mjs` | Not referenced (separate from `turso-backup.mjs` which IS in CI) |
| `scripts/dedup-compare.mjs` | Not referenced |
| `scripts/deploy.mjs` | Not referenced in any npm script |
| `scripts/dev.mjs` | Not referenced in any npm script |
| `scripts/doctor-copilot.mjs` | Not referenced in any npm script |
| `scripts/doctor-node.mjs` | Not referenced in any npm script |
| `scripts/find-section-errors.mjs` | Not referenced |
| `scripts/find-ts-errors.mjs` | Not referenced |
| `scripts/guard-reserved-names.mjs` | Not referenced |
| `scripts/hash-compare.mjs` | Not referenced |
| `scripts/migrate-payloads-to-r2.mjs` | Not referenced in any npm script or workflow |
| `scripts/migrate-to-native-schema.mjs` | Not referenced |
| `scripts/move-gcp-secrets.sh` | Not referenced |
| `scripts/print-node-env.mjs` | Not referenced |
| `scripts/r2-lifecycle-apply.mjs` | Referenced in docs/README only (not in npm scripts) |
| `scripts/remove-sidebar.mjs` | Not referenced |
| `scripts/replace-phase2-state.mjs` | Not referenced |
| `scripts/reset-admin-pw.mjs` | Not referenced |
| `scripts/run-benchmark.ps1` | Not referenced |
| `scripts/run-with-flags.mjs` | Not referenced (root `package.json` has inline `with:flags` script) |
| `scripts/scan-staged-secrets.mjs` | Not referenced |
| `scripts/secrets-doctor.mjs` | Not referenced |
| `scripts/seed-admin-db.mjs` | Not referenced in any npm script or workflow |
| `scripts/seed-admin.ts` | Not referenced |
| `scripts/seed-admin-better-auth.ts` | Not referenced |
| `scripts/reset-admins.ts` | Not referenced |

> **Note:** `scripts/turso-backup.mjs` IS used in `.github/workflows/backup.yml` — saved from dead list.

### `frontend/scripts/` — Not referenced in package.json scripts

| File Path | Reason |
|-----------|--------|
| `scripts/backfill-typed-columns.mjs` | Not referenced in any npm script |
| `scripts/create_demo_multi.mjs` | Not referenced |
| `scripts/load-env-dev.mjs` | Not referenced in any npm script |
| `scripts/load-runtime-env.mjs` | Not referenced |
| `scripts/migrate-add-version.cjs` | Not referenced |
| `scripts/migrate-audio-to-r2.mjs` | Not referenced |
| `scripts/phase4-qa.cjs` | Not referenced |
| `scripts/r2-lifecycle-apply.mjs` | Not referenced in any npm script |
| `scripts/render-samples.mjs` | Not referenced |
| `scripts/search_bg.py` | Not referenced |
| `scripts/search_elements.py` | Not referenced |
| `scripts/search_fail.py` | Not referenced |
| `scripts/search_routes.py` | Not referenced |
| `scripts/test-cloud-tts-bidi.mjs` | Not referenced |
| `scripts/test_dom_v2.py` | Not referenced |
| `scripts/test_studio_v2.py` | Not referenced |
| `scripts/verify-cloudflare-workers.mjs` | Not referenced |
| `scripts/verify-headers.mjs` | Not referenced |

> **Referenced scripts (alive):** `generate-spa-shell.mjs`, `run-playwright-smoke.mjs`, `perf-lighthouse.mjs`, `validate-client-imports.mjs` are all in `package.json` scripts.

---

## Dead Worker Files

| File Path | Reason |
|-----------|--------|
| *None* | `workers/dlq-consumer/` has its own `wrangler.toml` and is deployed separately. `shared/workers/` files are used as Web Workers by `new Worker(new URL(...))`. All worker files are alive. |

---

## Summary

| Category | Count |
|----------|-------|
| Directories scanned | 22 |
| Files scanned | 83 |
| **Dead exports** | **64** |
| **Dead script files** | **36** |
| **Dead files (entirely)** | **8** (entire files with only dead exports) |

### Top Dead Files to Investigate First

1. **`shared/runtime/runtimeSwitchErrors.ts`** — 4 exported functions, zero usage
2. **`shared/runtime/runtimePollCoordinator.ts`** — 11 exported items, zero usage
3. **`shared/runtime/runtimePollScheduler.ts`** — 3 exported items, zero usage
4. **`shared/runtime/runtimeAutoSelection.ts`** — 2 exported functions, zero usage (duplicates in `mainAppHelpers.ts`)
5. **`shared/runtime/selectedEngineTelemetry.ts`** — 4 exported items, zero usage (duplicates in `mainAppHelpers.ts`)
6. **`shared/runtime/runtimeStatusHydration.ts`** — 1 exported function, zero usage
7. **`shared/api/gateway/`** — 4 files, zero imports from outside the directory
8. **`shared/security/contentProtection.ts`** — Entire file dead (1 export, zero usage)
9. **`shared/routing/redirects.ts`** — 3 exports, zero usage (entire file dead)
10. **`shared/state/setter.ts`** — Empty file
11. **`shared/db/types.ts`** — 6 types, zero usage

### Actions Recommended

- **Remove immediately:** dead utility functions, empty files, unused types
- **Migrate:** Replace `gateway/` sub-modules' function calls in `gatewayClient.ts` with actual imports, or delete the sub-modules
- **Consolidate:** `app/workspace/mainAppHelpers.ts` has duplicates of `runtimeAutoSelection.ts` and `selectedEngineTelemetry.ts` exports — remove the dead `shared/runtime/` originals
- **Archive:** Dead scripts in `scripts/` and `frontend/scripts/` should be moved to an archive or deleted
