# Agent 3: Voice Clone Fixer — Plan

## Overview
Fix fire-and-forget patterns and R2 bucket deletion in voice clone files.

## Changes

### Fix 1: api.v2.voiceClone.ts — Wrap runtime fetch in ctx.ctx.waitUntil
- **Lines 558–593**: The `fetch("https://runtime.v-flow-ai.com/voice-clone/start")` with `.then().catch()` is fire-and-forget
- Store the promise, wrap with `ctx.ctx?.waitUntil(promise)`

### Fix 2: consentService.ts — withdrawConsent BOTH buckets with Promise.allSettled
- **Sections 3a & 3b**: Currently delete from r2.artifacts and r2.audio in separate try/catch blocks
- Consolidate into single block: list all VC objects from BOTH buckets, delete via single `Promise.allSettled`
- Update audit log to remove separate audio counters

### Fix 3: Verify and fix any other fire-and-forget patterns
- service.ts: `writeVoiceCloneJobD1Record(record).catch(() => {})` is awaited, NOT fire-and-forget
- service.ts: `response.json().catch(() => ({}))` are awaited patterns
- consentService.ts: `lookupUserEmail(uid).then(...)` — add `.catch()` to prevent unhandled rejections

## Verification
- Run `npx tsc --noEmit --project tsconfig.vite.json` from `c:\Users\rease\Desktop\vflowai\frontend`
