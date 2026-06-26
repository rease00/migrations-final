# Cleanup Manifest — Codebase Cleanup & Deprecation Sweep

**Date:** 2026-06-25
**Session:** Sub-Agent 12 — Codebase Cleanup & Deprecation Sweeper

---

## 1. Novel/Library Feature Audit

### Finding: No standalone novel/library feature exists in active source code.

All "novel" references in `frontend/src/` are **integrated features of the Studio/TTS system** (the "Audio Novel" directing mode), which is excluded from deletion per the task constraint "Do NOT delete TTS engine code."

All "library" references in `frontend/src/` refer to the **Voice Library** (part of voice cloning), which is also excluded.

| Pattern | Location | Status | Reason |
|---------|----------|--------|--------|
| `handleNovelImport()` | `tts-consumer.ts` | ✅ **Already removed** | Function does not exist in current codebase |
| `ECONOMY` tier | `tts-router.ts` | ✅ **Already removed** | Model tier no longer in `MODEL_TIERS` |
| `'novel'` mode | `geminiDirectorService.ts` | ✅ **Kept** | Audio Novel directing — part of TTS engine |
| `'novel'` mode | `studioAiTools.ts`, `useStudioAssistant.ts`, `useAiTools.ts` | ✅ **Kept** | Studio AI tool mode — part of TTS/studio |
| `localizeNovel()` | `geminiGenerationService.ts` | ✅ **Kept** | TTS generation service — part of TTS engine |
| `"audio-novel"` scope | `admin/service.ts`, `support/automation.ts` | ✅ **Kept** | Admin/support categorization |
| `'Novel Generation Workflows'` | `BrandingPanel.tsx` | ✅ **Kept** | Landing page feature list item |
| `VoiceLibrarySection` | `voice-cloning/sections/` | ✅ **Kept** | Voice library — part of voice cloning feature |
| `useVoiceLibrary` | `voice-cloning/hooks/` | ✅ **Kept** | Voice library hook — part of voice cloning |
| `razorpayWebhook.ts` duplicate | `helpers/razorpayWebhook.ts` | ✅ **Already recycled** | In `_recycle/razorpay-webhook-old/` |

## 2. Actions Taken

### Removed
| Item | Location | Reason |
|------|----------|--------|
| Empty `library/` directory | `frontend/src/app/library/` | Empty placeholder folder — no files existed |

### Verified Already Cleaned (no action needed)
| Item | Location | Evidence |
|------|----------|----------|
| `handleNovelImport()` | `tts-consumer.ts` | Grep confirmed zero matches in file |
| ECONOMY tier | `tts-router.ts` | `MODEL_TIERS` contains only `STANDARD`, `PREMIUM`, `PREMIUM_V2` |
| `razorpayWebhook.ts` duplicate | `frontend/app/routes/helpers/` | File already moved to `_recycle/razorpay-webhook-old/` |

### Not Modified (by constraint)
| Item | Reason |
|------|--------|
| "Audio Novel" mode in studio/TTS | Part of TTS engine — excluded from deletion |
| "Voice Library" feature | Voice cloning feature — excluded from deletion |
| `TOKEN_PACK_MATRIX` | Still imported by `CreditsSurface.tsx` |
| Launcher plan references | Part of billing system — excluded from deletion |

## 3. Stale TODO/FIXME Review

| Location | TODO Text | Status |
|----------|-----------|--------|
| `BillingSurface.tsx:229` | `TODO: use cn() instead of template literal className` | 🔴 **Stale** — minor style preference, low priority |
| `mainAppHelpers.ts:248` | `TODO: re-enable with proper observability logger` | 🔴 **Stale** — AI director telemetry not wired |
| `billing/catalog.ts:10` | `TODO: Update all import paths to shared/billing/catalog.ts` | 🔴 **Stale** — migration task, needs manual review |
| `useProfileStore.ts:230` | `TODO: fix type — textPreview and voice_id are legacy API fields` | 🔴 **Stale** — legacy API field types |
| `StudioShell.tsx:122` | `TODO: fix type — Editor expects any for studioDirectorModeState` | 🔴 **Stale** — type mismatch, needs manual fix |
| `useAiTools.ts:150` | `TODO: fix type — syncCast should accept the cast item type` | 🔴 **Stale** — type mismatch |
| `routes.ts:40` | `// route("api/dev/*")` — commented out with warning | ✅ **Intentional** — dev-only route with security warning |

## 4. Dead Code Paths Review

| Path | Status | Details |
|------|--------|---------|
| ECONOMY TTS tier | ✅ **Already removed** | Was in `tts-router.ts` but already cleaned |
| `TOKEN_PACK_MATRIX` (deprecated) | ✅ **Kept** | `@deprecated` but still imported by `CreditsSurface.tsx` |
| `@deprecated` in `requestAuth.ts:101` | ✅ **Kept** | Dev auth bypass — deprecated note only |
| Empty `features/app/index.ts` | ✅ **Kept** | Placeholder barrel file, not imported but harmless |

## 5. Duplicate Type Definitions

| Files | Overlap | Status |
|-------|---------|--------|
| `frontend/src/types.ts` ↔ `frontend/src/shared/types.ts` | Many shared type defs (TtsEngineKey, VoiceOption, etc.) | ✅ **Kept** — `src/types.ts` is imported by `src/constants.ts` |
| `frontend/types.ts` ↔ `frontend/src/shared/types.ts` | Similar overlap | ✅ **Kept** — separate module boundary |

## 6. Updated Recycle Contents

Existing recycle items (from `_recycle/README.md`):
- `tts-economy-tier/` — Unused TTS model
- `email-resend/` — Replaced by Gmail API
- `razorpay-webhook-old/` — Duplicate of billingWebhook.ts
- `stripe/` — Stripe fully removed
- `old-type-files/` — Duplicate type definitions

## 7. Verification

- **Typecheck:** 4 pre-existing errors (unrelated to this cleanup)
  - `AdminSupportPage.tsx:134` — argument type mismatch
  - `WalletView.tsx:144,159` — `PackExpiryBadge` not found
  - `adminService.ts:24` — module re-export ambiguity
- **Build:** Not run (typecheck must pass first)
- **No new errors introduced by this cleanup**

## 8. Remaining Items (not cleanly removable)

| Item | Reason |
|------|--------|
| `@deprecated` stubs in `mainAppHelpers.ts` | Still imported by active code |
| Duplicate types across `src/types.ts`, `shared/types.ts`, `frontend/types.ts` | Each has active consumers; consolidation needs refactoring |
| Stale TODOs in studio/hooks | Require manual type fixes, not automated cleanup |
