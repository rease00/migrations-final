# Agent 14: Validation (Zod) & Data Contracts Auditor — Summary

## Score: 78/100 | Findings: 21 (1 critical, 4 high, 10 medium, 6 low)

## Critical
- **VLD-CRIT-001**: PRIME_V2 engine missing from Zod enums in `requestSchemas.ts` (`TtsJobCreateSchema.engine`) and `studioSchemas.ts` (`StudioEngine`). Users selecting PRIME_V2 get validation errors. Fix: add `'PRIME_V2'` to both `z.enum([...])`.

## High
- **VLD-HIGH-001**: 4 admin schemas defined but never wired: `AdminCreateUserSchema`, `AdminUpdateConfigSchema`, `AdminFeatureFlagsSchema`, `AdminAuditQuerySchema`
- **VLD-HIGH-002**: 2 VC artifact schemas defined but never wired: `VoiceCloneArtifactQuerySchema`, `VoiceCloneArtifactActionSchema`
- **VLD-HIGH-003**: Voice clone job creation uses manual `request.json()` + `safeParse()` instead of `parseJsonBody()` — bypasses central `RequestValidationError` catch

## Medium
- Response envelope inconsistency: Account (16x `Response.json`), Admin (30x), Billing (9x) — don't use `respond()`/`respondError()`
- Dead code: `readJsonBody()` helper in admin route, legacy `asString/asNumber` helpers
- No `.max()` on array fields except `attachments`
- Auth route bypasses standard envelope (better-auth integration)

## Low
- `PlanKeyEnum` case-sensitive (rejects 'Free', 'PRO') — mismatch with normalization
- `outputFormat` in TTS ignored by handler (always 'wav')
- `BooleanLike` has baked-in `.optional()` — can't use as required field
- Redundant `filterAllowedFields()` + `.strict()` in admin schemas
- 10+ unused schema exports

## Positive
- `parseJsonBody()` used consistently across all route files ✓
- `RequestValidationError` caught centrally in apiWrapper.ts ✓
- Content-Type validation on all POST/PUT/PATCH ✓
- All billing POST endpoints have Zod schemas ✓
- `respond()`/`respondError()` provide consistent envelope where used ✓
- Plans and Engines have clean shared type definitions with normalization ✓
