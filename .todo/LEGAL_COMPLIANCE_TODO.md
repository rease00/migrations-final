# Legal Compliance — Implementation To-Do List
**Created:** 2026-06-14
**Status:** THIS WEEK'S TASKS COMPLETE

---

## Scope: What's Legally Required for V-Flow AI

V-Flow AI is an AI voice/TTS platform. Key legal obligations:

1. **Voice biometrics** = BIPA/Illinois, GDPR Art. 9 (special category data)
2. **User accounts + PII** = GDPR Art. 15-22 (data subject rights)
3. **Cookies** = ePrivacy / GDPR
4. **Multi-jurisdiction** = India DPDP, CCPA, GDPR

---

## 🔴 REQUIRED THIS WEEK (Legal Minimum)

| # | Task | Status | Agent | Effort |
|---|------|--------|-------|--------|
| 1 | Enable BetterAuth rate limiting | ✅ DONE | VF-SEC-1 | 15min |
| 2 | Move voice clone consent from localStorage → server-side DB | ✅ DONE | VF-SEC-2 | 4-6h |
| 3 | Fix account deletion to cascade ALL tables + R2 files | ✅ DONE | VF-SEC-3 | 4-8h |
| 4 | Remove voice clone biometric PII from localStorage | ✅ DONE | VF-SEC-4 | 2-3h |
| 5 | Add admin toggle for voice cloning feature (on/off) | ✅ DONE | VF-SEC-5 | 2-4h |

## 🟡 REQUIRED THIS SPRINT

| # | Task | Status | Agent | Effort |
|---|------|--------|-------|--------|
| 6 | Add POST /api/v2/account/data-export endpoint | ⏳ | — | 4-8h |
| 7 | Update Privacy Policy with specific retention, processors, biometrics | ⏳ | — | 2-4h |
| 8 | Add rel="noopener noreferrer" to all target="_blank" links | ⏳ | — | 30min |

## 🟢 NEXT SPRINT

| # | Task | Status | Agent | Effort |
|---|------|--------|-------|--------|
| 9 | Consent management system (DB records + withdrawal UI) | ⏳ | — | 2-3 days |
| 10 | Breach notification pipeline | ⏳ | — | 3-5 days |
| 11 | DPA / Records of Processing | ⏳ | — | 1-2 days |

---

## Updated Log
| Date | Task | Status | Notes |
|------|------|--------|-------|
| 2026-06-14 | #1 BetterAuth rate limiting | ✅ | `enabled: true, window: 60, max: 5` |
| 2026-06-14 | #2 Server-side voice consent | ✅ | `voice_clone_consent` table + consentService.ts + API endpoints |
| 2026-06-14 | #3 Account deletion cascade | ✅ | 28 tables + R2 cleanup + anonymized billing records |
| 2026-06-14 | #4 Remove localStorage biometrics | ✅ | Server API calls replace localStorage, in-memory cache |
| 2026-06-14 | #5 Admin toggle voice cloning | ✅ | `voice_cloning_enabled` flag in admin_config, 403 on disable |

## Files Changed
| File | Change |
|------|--------|
| `packages/shared/src/auth/index.ts` | Rate limiting enabled |
| `packages/shared/src/config/featureFlags.ts` | NEW — reusable feature flag helpers |
| `shared/schema.ts` | Added `voiceCloneConsent` table |
| `frontend/src/server/voiceClone/consentService.ts` | NEW — server-side consent service |
| `apps/studio/src/server/voiceClone/consentService.ts` | NEW — re-export |
| `frontend/src/features/voice-cloning/voiceCloneConsent.ts` | localStorage → server API |
| `frontend/app/routes/api.v2.voiceClone.ts` | Feature flag check + consent endpoints |
| `apps/studio/app/routes/api.v2.voiceClone.ts` | Feature flag check |
| `frontend/app/routes/api.v2.account.ts` | NEW — account delete handler (28 tables + R2) |
| `apps/studio/app/routes/api.v2.account.ts` | NEW — same |
| `frontend/app/routes.ts` | Registered account delete route |
| `apps/studio/app/routes.ts` | Registered account delete route |
| `apps/studio/src/server/account/service.ts` | deleteUserAccount + deleteUserR2Files |
| `frontend/src/server/account/service.ts` | Same |
| `frontend/src/server/voiceClone/service.ts` | Feature flag check in handler |
