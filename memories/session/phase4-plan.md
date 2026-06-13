# Phase 4: Architecture Split — Execution Plan

## Task 4a: Remove Firebase — consolidate to better-auth only
Status: ~90% done (source code already clean, firebaseAdmin.ts already deleted)
Remaining work:
1. Clean up test file mocks:
   - `frontend/tests/audioNovelService.test.ts`: Remove dead `getFirebaseAdminFirestoreMock` calls, rename `verifyFirebaseRequestMock` → `verifySessionMock`
   - `frontend/tests/aiGenerateTextRoute.test.ts`: Rename `verifyFirebaseRequestMock` → `verifySessionMock`
   - `frontend/tests/api.v2.ai.test.ts`: Replace `verifyFirebaseToken` mock from non-existent `d1Auth` module
2. Remove Firestore legacy types from `frontend/src/types.ts` and `shared/types.ts`

## Task 4b: Replace Vertex AI gRPC SDKs → REST-only
Status: Already done (SDKs not in package.json, vertexAiRest.ts exists and used)
Remaining work:
1. Verify no gRPC SDK imports remain in source code
2. Remove `google-auth-library` if not needed (used by financeProviders.ts for BigQuery REST - different from Vertex AI gRPC)

## Task 4c: Migrate AppScreen enum → RRv7 declarative routing
Status: Needs full implementation
Files to change:
1. `frontend/src/types.ts` — Remove AppScreen enum
2. `frontend/types.ts` — Remove AppScreen enum
3. `shared/types.ts` — Remove AppScreen enum
4. `frontend/src/entities/contracts.ts` — Remove AppScreen re-export
5. `frontend/src/app/router/screenRouting.ts` — Convert to use route path strings
6. `frontend/src/app/router/screenRouting.test.ts` — Update tests
7. `frontend/src/app/navigation.ts` — Remove APP_SCREEN_TO_PATH mapping
8. `frontend/src/app/workspace/MainApp.tsx` — Replace AppScreen with navigate
9. `frontend/src/app/workspace/WorkspaceMainApp.tsx` — Replace setScreen prop with navigate
10. `frontend/src/app/workspace/studioAiTools.ts` — Replace AppScreen with navigate
11. `frontend/src/app/workspace/components/SidebarNavigation.tsx` — Replace AppScreen with navigate
12. `frontend/src/features/onboarding/Onboarding.tsx` — Replace AppScreen with navigate
13. `frontend/src/features/user-id-setup/UserIdSetup.tsx` — Replace AppScreen with navigate
14. `frontend/src/features/account/AccountCommandCenter.tsx` — Replace AppScreen with navigate
15. `frontend/tests/screenRouterAuth.test.ts` — Update test references
