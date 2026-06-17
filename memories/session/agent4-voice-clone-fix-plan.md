# Agent 4: Voice Clone Fixer - Plan

## Files to fix (exclusive ownership):
1. `frontend/src/server/voiceClone/consentService.ts`
2. `frontend/src/server/voiceClone/service.ts`
3. `frontend/app/routes/api.v2.voiceClone.ts`
4. `frontend/src/server/validation/requestSchemas.ts`

## Fixes:

### Fix 1: consentService.ts — R2 bucket reference
- `withdrawConsent` currently only deletes from `r2.artifacts` (VF_ARTIFACTS)
- Voice clone audio is stored in `r2.audio` (AUDIO_BUCKET) at key `voice-clone/{jobId}/input.wav`
- **Fix:** Query `voice_clone_jobs` table for user's job IDs, construct audio keys, delete from `r2.audio`

### Fix 2: service.ts — Consent check in `startVoiceCloneJob`
- `startVoiceCloneJob` has balance check but NO consent check
- **Fix:** Import `hasActiveConsent` and call before balance check

### Fix 3: service.ts — Balance debit after job completion
- Balance checked at creation but never debited after success
- **Fix:** Add `walletDebit` call in `executeVoiceCloneJob` after successful completion

### Fix 4: api.v2.voiceClone.ts + requestSchemas.ts — Base64 validation
- `sourceAudioBase64`/`targetAudioBase64` forwarded directly to Modal runtime
- **Fix:** Add base64 validation (max 25MB decoded) before forwarding
