# Dead Code Report: Server + API

*Generated: 2026-06-27 | Scope: `src/server/` (86 files) + `src/api/` (2 files)*

---

## Unused Server Functions & Handlers

| File | Function Name | Line | Reason |
|------|---------------|------|--------|
| `src/server/admin/service.ts` | `handleAdminRoute` | 3721 | Never imported anywhere |
| `src/server/services/audio-download.ts` | `handleAudioDownload` | 22 | Never imported anywhere |
| `src/server/services/audio-download.ts` | `handleAudioStream` | 90 | Never imported anywhere |
| `src/server/studio/service.ts` | `handleModernizeRoute` | 941 | Never imported anywhere |
| `src/server/studio/service.ts` | `handleStudioSynthesizeRoute` | 955 | Never imported anywhere |
| `src/server/studio/service.ts` | `handleStudioLongTextRoute` | 993 | Never imported anywhere |
| `src/server/studio/service.ts` | `handleStudioStreamRoute` | 1102 | Never imported anywhere |
| `src/server/studio/service.ts` | `handleStudioEngineStatusRoute` | 1163 | Never imported anywhere |
| `src/server/studio/service.ts` | `handleStudioEngineActivateRoute` | 1195 | Never imported anywhere |
| `src/server/studio/service.ts` | `handleStudioExportDriveRoute` | 1221 | Never imported anywhere |
| `src/server/studio/service.ts` | `studioInternals` | 1268 | Never imported anywhere |
| `src/server/studio/proxy.ts` | `proxyWhenStudioMode` | 22 | Never imported anywhere |
| `src/server/studio/proxy.ts` | `proxyStudioCompatibilityRequest` | 32 | Never imported anywhere |
| `src/server/observability/health.ts` | `handleWorkerHealthCheck` | 72 | Only used within own file |
| `src/server/vertex/regionRouter.ts` | `getRpmUsageSnapshot` | 362 | Never imported anywhere |
| `src/server/vertex/regionRouter.ts` | `recordKeySuccess` | 384 | Never imported anywhere |
| `src/server/vertex/regionRouter.ts` | `recordKeyFailure` | 394 | Never imported anywhere |
| `src/server/vertex/regionRouter.ts` | `isRpmQuotaError` | 406 | Never imported anywhere |
| `src/server/vertex/regionRouter.ts` | `logVertexAiMetrics` | 432 | Never imported anywhere |
| `src/server/auth/requestAuth.ts` | `readCookieValueFromHeader` | 70 | Never imported anywhere |
| `src/server/auth/requestAuth.ts` | `extractBearerToken` | 81 | Never imported anywhere |
| `src/server/auth/requestAuth.ts` | `readBearerToken` | 89 | Never imported anywhere |
| `src/server/auth/requestAuth.ts` | `verifySessionCookie` | 131 | Never imported anywhere |
| `src/server/auth/requestAuth.ts` | `verifyHeaders` | 151 | Never imported anywhere |
| `src/server/bytes.ts` | `decodeUtf8` | 29 | Never imported anywhere |
| `src/server/bytes.ts` | `readStreamToUint8Array` | 87 | Never imported anywhere |
| `src/server/vertexTextService.ts` | `isVertexTextConfigured` | 33 | Never imported anywhere |
| `src/server/vertexTextService.ts` | `buildReaderModernizePrompt` | 50 | Never imported anywhere |
| `src/server/vertexTextService.ts` | `translateTextWithVertex` | 64 | Never imported anywhere |
| `src/server/vertexTextService.ts` | `generateTextWithVertex` | 94 | Never imported anywhere |
| `src/server/kv/config-cache.ts` | `getCachedEngineRates` | 134 | Never imported anywhere |
| `src/server/kv/config-cache.ts` | `invalidateConfigCache` | 151 | Never imported anywhere |
| `src/server/kv/config-cache.ts` | `invalidateConfigCacheKey` | 169 | Never imported anywhere |
| `src/server/jobs/domainJobStore.ts` | `deleteDomainJob` | 567 | Never imported anywhere |
| `src/server/jobs/domainJobStore.ts` | `listDomainJobs` | 576 | Never imported anywhere |
| `src/server/jobs/domainJobStore.ts` | `getAllDomainJobs` | 604 | Never imported anywhere |
| `src/server/jobs/domainJobStore.ts` | `countDomainJobs` | 624 | Never imported anywhere |
| `src/server/admin/financeProviders.ts` | `syncRazorpaySettlements` | 619 | Never imported anywhere |
| `src/server/admin/financeProviders.ts` | `syncRazorpayPayouts` | 788 | Never imported anywhere |
| `src/server/services/billing/dunningService.ts` | `processDunning` | 90 | Never imported anywhere |
| `src/server/services/billing/walletService.ts` | `walletConvert` | 257 | Never imported anywhere |

## Dead API Handlers

| File | Handler Name | Line | Reason |
|------|--------------|------|--------|
| `src/api/index.ts` | `apiClient` | 12 | Never imported anywhere (all feature imports use `features/*/api` not `src/api`) |
| `src/api/index.ts` | `authApi` | 15 | Never imported anywhere |
| `src/api/index.ts` | `ttsApi` | 28 | Never imported anywhere |
| `src/api/index.ts` | `voiceApi` | 36 | Never imported anywhere |
| `src/api/index.ts` | `bookApi` | 47 | Never imported anywhere |
| `src/api/index.ts` | `studioApi` | 59 | Never imported anywhere |
| `src/api/index.ts` | `adminApi` | 71 | Never imported anywhere |

> **Note:** All exports from `src/api/` appear to be dead. The feature-level APIs are in `src/features/*/api/` instead.

## Dead Validation Schemas

| File | Schema Name | Line | Reason |
|------|-------------|------|--------|
| `src/server/validation/requestSchemas.ts` | `KycSubmitSchema` | 107 | Never imported anywhere |
| `src/server/validation/requestSchemas.ts` | `AdminCouponCreateSchema` | 244 | Never imported anywhere |
| `src/server/validation/requestSchemas.ts` | `AdminCouponUpdateSchema` | 262 | Never imported anywhere |
| `src/server/validation/requestSchemas.ts` | `AdminReverseTransactionSchema` | 280 | Never imported anywhere |
| `src/server/validation/requestSchemas.ts` | `AdminCreateUserSchema` | 291 | Never imported anywhere |
| `src/server/validation/requestSchemas.ts` | `AdminUpdateConfigSchema` | 309 | Never imported anywhere |
| `src/server/validation/requestSchemas.ts` | `AdminFeatureFlagsSchema` | 318 | Never imported anywhere |
| `src/server/validation/requestSchemas.ts` | `AdminAuditQuerySchema` | 329 | Never imported anywhere |
| `src/server/validation/requestSchemas.ts` | `VoiceCloneConsentSchema` | 344 | Never imported anywhere |
| `src/server/validation/requestSchemas.ts` | `VoiceCloneArtifactQuerySchema` | 357 | Never imported anywhere |
| `src/server/validation/requestSchemas.ts` | `VoiceCloneArtifactActionSchema` | 367 | Never imported anywhere |
| `src/server/validation/requestSchemas.ts` | `ApiResponseSchema` | 387 | Never imported anywhere |
| `src/server/validation/requestSchemas.ts` | `ErrorResponseSchema` | 403 | Never imported anywhere |
| `src/server/validation/requestSchemas.ts` | `AccountDeleteSchema` | 100 | Never imported anywhere |
| `src/server/validation/requestSchemas.ts` | `SupportMessageSchema` | 131 | Never imported anywhere |
| `src/server/validation/requestSchemas.ts` | `CouponRedeemSchema` | 162 | Never imported anywhere |
| `src/server/validation/requestSchemas.ts` | `PortalSessionSchema` | 491 | Never imported anywhere |
| `src/server/validation/requestSchemas.ts` | `TokenPackCheckoutSchema` | 497 | Never imported anywhere |
| `src/server/validation/requestSchemas.ts` | `VcTokenPackCheckoutSchema` | 505 | Never imported anywhere |
| `src/server/validation/requestSchemas.ts` | `AiAnalyzeScriptSchema` | 525 | Never imported anywhere |
| `src/server/validation/requestSchemas.ts` | `AudioBase64String` | 217 | Never imported anywhere |
| `src/server/validation/requestSchemas.ts` | `BooleanLike` | 36 | Never imported anywhere |
| `src/server/validation/studioSchemas.ts` | `createStudioSessionSchema` | 34 | Never imported anywhere |
| `src/server/validation/studioSchemas.ts` | `updateStudioSessionSchema` | 42 | Never imported anywhere |
| `src/server/validation/studioSchemas.ts` | `studioGenerationSchema` | 53 | Never imported anywhere |
| `src/server/validation/studioSchemas.ts` | `studioSynthesizeSchema` | 66 | Never imported anywhere |
| `src/server/validation/studioSchemas.ts` | `studioModernizeSchema` | 91 | Never imported anywhere |
| `src/server/validation/studioSchemas.ts` | `studioExportDriveSchema` | 102 | Never imported anywhere |
| `src/server/validation/studioSchemas.ts` | `speakerConfigSchema` | 114 | Never imported anywhere |
| `src/server/validation/studioSchemas.ts` | `createCharacterPresetSchema` | 125 | Never imported anywhere |

## Dead Types & Interfaces

| File | Type Name | Line | Reason |
|------|-----------|------|--------|
| `src/server/admin/financeProviders.ts` | `ProviderSnapshot` | 59 | Never imported anywhere |
| `src/server/admin/financeProviders.ts` | `ExternalBudgetRecord` | 83 | Never imported anywhere |
| `src/server/ai/scriptService.ts` | `GenerateReaderScriptInput` | 44 | Never imported anywhere |
| `src/server/ai/scriptService.ts` | `GenerateReaderScriptResult` | 50 | Never imported anywhere |
| `src/server/cron/daily.ts` | `TaskResult` | 27 | Never imported anywhere |
| `src/server/cron/daily.ts` | `DailyMaintenanceResult` | 36 | Never imported anywhere |
| `src/server/email/config.ts` | `EmailConfig` | 8 | Never imported anywhere |
| `src/server/kv/config-cache.ts` | `CachedPlanConfigs` | 57 | Never imported externally (internal) |
| `src/server/kv/config-cache.ts` | `CachedEngineConfigs` | 62 | Never imported externally (internal) |
| `src/server/observability/analytics.ts` | `AnalyticsBinding` | 11 | Never imported externally (internal) |
| `src/server/observability/analytics.ts` | `AnalyticsClient` | 19 | Never imported externally (internal) |
| `src/server/replatform/contracts.ts` | `ReplatformContractDomain` | 3 | Never imported anywhere |
| `src/server/studio/contracts.ts` | `ReaderSpeakerConfig` | 14 | Never imported anywhere |
| `src/server/tts/runtimePolicy.ts` | `TtsStoragePolicy` | 4 | Never imported anywhere |
| `src/server/tts/runtimePolicy.ts` | `EngineDefinition` | 10 | Never imported externally (internal) |
| `src/server/tts/runtimePolicy.ts` | `RuntimePolicyMeta` | 97 | Never imported externally (internal) |
| `src/server/services/watermark.ts` | `WatermarkPayload` | 3 | Only used within server/workers/* (not imported from app/ or src/ features) |
| `src/server/services/watermark-service.ts` | `CreateWatermarkInput` | 4 | Entire file never imported |
| `src/server/services/watermark-service.ts` | `WatermarkRecord` | 15 | Entire file never imported |
| `src/server/services/watermark-service.ts` | `WatermarkBrandingRecord` | 30 | Entire file never imported |
| `src/server/services/document-storage.ts` | `InvoiceData` | 4 | Entire file never imported |
| `src/server/services/document-storage.ts` | `AgreementData` | 14 | Entire file never imported |
| `src/server/services/document-storage.ts` | `HistoryMetadata` | 23 | Entire file never imported |
| `src/server/services/policyFilter.ts` | `PolicyFilterResult` | 22 | Entire file never imported |
| `src/server/services/policyFilter.ts` | `PolicyFilterOptions` | 29 | Entire file never imported |
| `src/server/services/billing/dunningService.ts` | `DunningEvent` | 31 | Never imported anywhere |
| `src/server/services/billing/dunningService.ts` | `DunningResult` | 46 | Never imported anywhere |
| `src/server/services/billing/refundService.ts` | `RefundReasonCategory` | 34 | Never imported anywhere |
| `src/server/services/billing/refundService.ts` | `RefundResolution` | 44 | Never imported anywhere |
| `src/server/services/billing/refundService.ts` | `RefundRequest` | 52 | Never imported anywhere |
| `src/server/services/billing/refundService.ts` | `RefundDecision` | 75 | Never imported anywhere |
| `src/server/services/billing/refundService.ts` | `RefundNotificationEmail` | 98 | Never imported anywhere |
| `src/server/services/billing/walletService.ts` | `WalletBucket` | 38 | Never imported anywhere |
| `src/server/services/billing/walletService.ts` | `WalletOperationKind` | 39 | Never imported anywhere |
| `src/server/services/billing/walletService.ts` | `WalletCreditInput` | 41 | Never imported anywhere |
| `src/server/services/billing/walletService.ts` | `WalletDebitInput` | 50 | Never imported anywhere |
| `src/server/services/billing/walletService.ts` | `WalletConversionInput` | 58 | Never imported anywhere |
| `src/server/services/vf-service.ts` | (no types exported) | — | — |
| `src/server/support/automation.ts` | `SupportAutomationResult` | 7 | Never imported externally |
| `src/server/vertex/regionRouter.ts` | `VertexAiMetrics` | 417 | Never imported anywhere |
| `src/server/vertexTextService.ts` | `VertexTranslationInput` | 38 | Never imported anywhere |
| `src/server/vertexTextService.ts` | `VertexGenerateTextInput` | 43 | Never imported anywhere |
| `src/server/workers/dlq-consumer.ts` | `DlqMessageBody` | 27 | Never imported anywhere |
| `src/server/workers/dlq-consumer.ts` | `DlqBatch` | 36 | Never imported anywhere |
| `src/server/workers/studio-cleanup.ts` | `StudioCleanupResult` | 19 | Never imported externally |

## Dead Exports (Constants, Re-exports, Other)

| File | Export Name | Line | Reason |
|------|-------------|------|--------|
| `src/server/auth/requestAuth.ts` | `SESSION_COOKIE_NAME` | 57 | Never imported anywhere |
| `src/server/vertexTextService.ts` | `DEFAULT_TRANSLATION_MODEL` | re-export | Never imported anywhere |
| `src/server/vertexTextService.ts` | `MAX_TRANSLATION_CHARS` | re-export | Never imported anywhere |
| `src/server/tts/runtimePolicy.ts` | `ENGINE_RUNTIME_LABELS` | 85 | Never imported anywhere |
| `src/server/tts/runtimePolicy.ts` | `ENGINE_MODEL_POLICY` | 91 | Never imported anywhere |
| `src/server/tts/runtimePolicy.ts` | `getModelPolicyForEngine` | 108 | Never imported anywhere |
| `src/server/tts/runtimePolicy.ts` | `getCachedEngineConfig` | 142 | Only used internally |
| `src/server/tts/runtimePolicy.ts` | `getEngineConfig` | 177 | Only used internally |
| `src/server/services/watermark.ts` | `extractMetadataWatermark` | 355 | Only used internally |
| `src/server/services/watermark.ts` | `analyzeAudioForensics` | 433 | Used in tests via mock |
| `src/server/services/watermark.ts` | `watermarkBufferToBase64` | 460 | Never imported anywhere (re-export of encodeBase64) |
| `src/server/services/watermark-service.ts` | `createWatermarkRecord` | 45 | Entire file never imported |
| `src/server/services/watermark-service.ts` | `getWatermarkByAudioKey` | 90 | Entire file never imported |
| `src/server/services/watermark-service.ts` | `getDefaultBranding` | 117 | Entire file never imported |
| `src/server/services/watermark-service.ts` | `verifyWatermarkIntegrity` | 139 | Entire file never imported |
| `src/server/services/document-storage.ts` | `storeInvoice` | 66 | Entire file never imported |
| `src/server/services/document-storage.ts` | `getInvoicePdf` | 99 | Entire file never imported |
| `src/server/services/document-storage.ts` | `listUserInvoices` | 109 | Entire file never imported |
| `src/server/services/document-storage.ts` | `storeAgreement` | 128 | Entire file never imported |
| `src/server/services/document-storage.ts` | `getAgreementPdf` | 147 | Entire file never imported |
| `src/server/services/document-storage.ts` | `storeKycDocument` | 174 | Entire file never imported |
| `src/server/services/document-storage.ts` | `getKycDocument` | 187 | Entire file never imported |
| `src/server/services/document-storage.ts` | `storeHistoryMetadata` | 209 | Entire file never imported |
| `src/server/services/document-storage.ts` | `deleteHistoryMetadata` | 220 | Entire file never imported |
| `src/server/services/document-storage.ts` | `downloadHistoryAudio` | 229 | Entire file never imported |
| `src/server/services/policyFilter.ts` | `applyPolicyFilter` | 83 | Entire file never imported |
| `src/server/services/r2-lifecycle.ts` | (storeBillingReceipt) | Used | Used in billingWebhook.ts |
| `src/server/services/tts-router.ts` | `TtsRoutePlan` | 12 | Never imported anywhere |
| `src/server/services/vertex.server.ts` | `VERTEX_LOCATION` | 19 | Never imported (api.v2.ai.ts has local copy) |
| `src/server/services/vertex.server.ts` | `getNearestTtsRegion` | 87 | Never imported anywhere |
| `src/server/services/vertex.server.ts` | `getRandomTtsRegion` | 95 | Never imported anywhere |
| `src/server/services/vertex.server.ts` | `getVertexSaJsonFromEnv` | 97 | Never imported anywhere |
| `src/server/services/vertex.server.ts` | `getVertexSaJson` | 101 | Never imported (api.v2.ai.ts has local copy) |
| `src/server/services/vertex.server.ts` | `getVertexAccessTokenKv` | 114 | Never imported anywhere |
| `src/server/services/vertex.server.ts` | `getVertexAccessToken` | 170 | Never imported (api.v2.ai.ts has local copy) |
| `src/server/services/vertex.server.ts` | `buildVertexAiUrl` | 178 | Never imported (api.v2.ai.ts has local copy) |
| `src/server/services/vertex.server.ts` | `GcpSafetyThreshold` | 192 | Never imported anywhere |
| `src/server/services/vertex.server.ts` | `GcpSafetySetting` | 194 | Never imported anywhere |
| `src/server/services/vertex.server.ts` | `DEFAULT_TTS_SAFETY_SETTINGS` | 203 | Never imported anywhere |
| `src/server/services/vertex.server.ts` | `POLICY_BLOCK_ERROR_NAME` | 235 | Never imported anywhere |
| `src/server/services/vertex.server.ts` | `VertexGenerateContentResponse` | 259 | Never imported (api.v2.ai.ts has local copy) |
| `src/server/services/vertex.server.ts` | `callVertexGenerateContent` | 273 | Never imported (api.v2.ai.ts has local copy) |
| `src/server/services/vertex.server.ts` | `extractVertexText` | 309 | Never imported (api.v2.ai.ts has local copy) |
| `src/server/services/vertex.server.ts` | `VertexSafetyVerdict` | 336 | Never imported anywhere |
| `src/server/services/vertex.server.ts` | `extractVertexSafetyVerdict` | 352 | Never imported anywhere |
| `src/server/services/billing/refundService.ts` | `renderRefundNotificationEmail` | 103 | Never imported anywhere |
| `src/server/services/billing/refundService.ts` | `persistRefundDecision` | 399 | Never imported anywhere |
| `src/server/services/billing/refundService.ts` | `getRefundPolicySummary` | 511 | Never imported anywhere |
| `src/server/kv/featureFlags.ts` | `getFeatureFlagFromKv` | re-export | Never imported anywhere |
| `src/server/kv/featureFlags.ts` | `setFeatureFlagToKv` | re-export | Never imported anywhere |
| `src/server/kv/featureFlags.ts` | `isFeatureEnabledKv` | re-export | Never imported anywhere |

## Dead Files

| File Path | Reason |
|-----------|--------|
| `src/server/services/document-storage.ts` | Zero imports from any workspace file |
| `src/server/services/policyFilter.ts` | Zero imports from any workspace file |
| `src/server/services/watermark-service.ts` | Zero imports from any workspace file |
| `src/server/services/billing/dunningService.ts` | Zero imports from any workspace file (processDunning never called) |
| `src/server/replatform/accountBillingMode.ts` | Zero imports from any workspace file |
| `src/server/replatform/backendProxyConfig.ts` | Zero imports from any workspace file |
| `src/server/replatform/contracts.ts` | Zero imports from any workspace file |
| `src/server/replatform/runtime.ts` | Zero imports from any workspace file |
| `src/server/studio/proxy.ts` | Zero imports from any workspace file |
| `src/server/studio/mode.ts` | Zero imports from any workspace file |
| `src/server/voiceClone/mode.ts` | Zero imports from any workspace file |
| `src/server/ops/mode.ts` | Zero imports from any workspace file |
| `src/server/support/automation.ts` | Only imported by account/service.ts (`analyzeSupportRequest`) — low-value but not dead |
| `src/server/cache/cacheThrough.ts` | Used by api.v2.admin.ts — NOT dead |
| `src/server/cron/daily.ts` | Used by _scheduled.ts and entry.worker.ts — NOT dead |
| `src/server/workers/tts-consumer.ts` | Used by entry.worker.ts — NOT dead |
| `src/server/workers/dlq-consumer.ts` | Used by entry.worker.ts — NOT dead |
| `src/server/workers/studio-cleanup.ts` | Used by cron/daily.ts — NOT dead |
| `src/api/index.ts` | Zero imports (raw `src/api/` barrel never imported; features use `features/*/api/` instead) |

## Summary

| Category | Count |
|----------|-------|
| **Files scanned** | 88 (86 server + 2 api) |
| **Total dead exports** | **135** |
| Unused server functions/handlers | 42 |
| Dead API handlers | 7 |
| Dead validation schemas | 30 |
| Dead types/interfaces | 37 |
| Dead exports (constants/other) | 19 |
| **Dead files** | **12** (not counting re-export-only barrels) |

### Key Findings

1. **`src/api/index.ts` — Entire file dead.** Feature-level APIs use `src/features/*/api/` instead.
2. **`src/server/studio/service.ts` — 7 dead handler functions.** All `handleStudio*Route` exports are never imported; they were likely replaced by v2 API routes in `app/`.
3. **`src/server/services/vertex.server.ts` — 16 dead exports.** The `api.v2.ai.ts` file has its own local copies of `getVertexSaJson`, `buildVertexAiUrl`, `extractVertexText`, `callVertexGenerateContent`, etc.
4. **`src/server/replatform/` — 3 whole dead files.** The `replatform` directory appears to be from a legacy architecture.
5. **`src/server/validation/studioSchemas.ts` — 7 dead schemas.** Studio v2 API routes likely use inline validation.
6. **`src/server/validation/requestSchemas.ts`** has many dead schemas for features no longer using this validation (KYC, Admin coupon, Voice clone consent, Portal session, Token packs).
7. **`src/server/services/billing/` — `dunningService.ts` and `walletService.ts` are dead** (except `walletDebit` used by voiceClone/service.ts and `walletCredit` used by refundService.ts internally).
