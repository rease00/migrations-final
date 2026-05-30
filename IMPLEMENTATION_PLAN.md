# V FLOW AI — Complete Implementation Plan

## LAUNCH READINESS SCORE: 72/100

---

## PHASE 1: Fix Broken Core Features (~60h)

### Sub-Phase 1A: Studio V2 — Wire Up Broken Functionality

| # | Agent | Task | Files | Est. |
|---|-------|------|-------|------|
| 1A-1 | agent-studio-playback | Fix audio playback: wire handlePlay → audioRef.current.play(), connect play/pause/seek | StudioShellV2.tsx, GenerationDock.tsx | 2h |
| 1A-2 | agent-studio-preview | Fix voice preview: replace fake spinner with real audio fetch+play | VoicePickerDrawer.tsx, ttsVoiceRegistryService.ts | 2h |
| 1A-3 | agent-studio-controls | Add engine selector + speed/pitch controls in expandable dock settings | GenerationDock.tsx, studioStore.ts | 4h |
| 1A-4 | agent-studio-queue | Wire queue system: connect queueLength to useAudioQueue, open queue modal | StudioShellV2.tsx, useAudioQueue.ts | 3h |
| 1A-5 | agent-studio-translation | Add translation UI: toolbar button → /studio/translate/modernize API | StudioShellV2.tsx, EditorPane.tsx | 2h |
| 1A-6 | agent-studio-export | Add Drive export button in dock → /studio/tts/export/drive API | GenerationDock.tsx | 1h |
| 1A-7 | agent-studio-history | Add generation history tab in rail → fetch from D1/Firestore | model/layout.ts, new HistoryPanel.tsx | 4h |
| 1A-8 | agent-studio-presets | Add character presets UI: CRUD in voice panel | VoicePickerDrawer.tsx, new PresetsPanel.tsx | 4h |
| 1A-9 | agent-studio-mixing | Add music mixing UI: track selector + volume sliders → studioMixService | New MixPanel.tsx, GenerationDock.tsx | 4h |
| 1A-10 | agent-studio-blocks | Make Blocks editor mode functional with drag-and-drop script blocks | EditorPane.tsx, studioStore.ts | 6h |
| 1A-11 | agent-studio-multispeaker | Add multi-speaker cast UI: per-speaker voice mapping panel | VoicePickerDrawer.tsx, new CastPanel.tsx | 6h |
| 1A-12 | agent-studio-cleanup | Remove debug console.log, clean up dead code | StudioRouteScreen.tsx | 5m |

### Sub-Phase 1B: Settings — Consolidate Two Systems

| # | Agent | Task | Files | Est. |
|---|-------|------|-------|------|
| 1B-1 | agent-settings-merge | Merge SettingsV2 panels into Account Command Center | AccountCommandCenter.tsx, SettingsPageV2.tsx | 6h |
| 1B-2 | agent-settings-persist | Wire Appearance/Audio/Privacy to /account/profile API + localStorage | settingsStore.ts, useAccountData.ts | 4h |
| 1B-3 | agent-settings-notifs | Connect notification toggles to PATCH /notification-preferences | PreferenceSection.tsx, useAccountData.ts | 2h |
| 1B-4 | agent-settings-sub-modal | Implement missing subscription plan change modal | New SubscriptionModal.tsx, BillingSection.tsx | 3h |
| 1B-5 | agent-settings-cancel | Implement missing cancel subscription confirmation dialog | New CancelDialog.tsx, BillingSection.tsx | 2h |
| 1B-6 | agent-settings-route | Fix /app/account dead redirect → functional alias or remove from nav | account/page.tsx, nav component | 1h |
| 1B-7 | agent-settings-kyc | Add KYC status UI in Security tab → /account/kyc API | SecuritySection.tsx | 4h |
| 1B-8 | agent-settings-chars | Add character management UI in Account → CRUD for custom characters | New CharactersSection.tsx | 3h |

### Sub-Phase 1C: Voice Workspace — Complete Missing Features

| # | Agent | Task | Files | Est. |
|---|-------|------|-------|------|
| 1C-1 | agent-voice-separate | Unhide "Separate" tab: add to VOICE_UTILITY_TAB_ITEMS | VoicesWorkspace.tsx | 30m |
| 1C-2 | agent-voice-manage | Add "My Cloned Voices" section: browse/rename/delete | New ClonedVoicesPanel.tsx, VoicesWorkspace.tsx | 6h |
| 1C-3 | agent-voice-history | Add voice cloning history: jobs list, results, re-download | New CloneHistoryPanel.tsx, api.ts | 4h |
| 1C-4 | agent-voice-compare | Add A/B voice comparison: side-by-side player | New VoiceComparePlayer.tsx | 4h |
| 1C-5 | agent-voice-watermark | Wire watermark check UI trigger in clone modal | VoiceCloneModal.tsx, api.ts | 2h |
| 1C-6 | agent-voice-usage | Add VC unit consumption dashboard in billing/usage | UsageSection.tsx, api.ts | 3h |

---

## PHASE 2: Desktop + Mobile Responsive Redesign (~50h)

### Sub-Phase 2A: Studio Workspace Responsive

| # | Agent | Task | Files | Est. |
|---|-------|------|-------|------|
| 2A-1 | agent-studio-responsive-grid | Responsive grid layout: grid-cols-1 lg:grid-cols-[1fr_320px] | StudioShellV2.tsx | 1h |
| 2A-2 | agent-studio-drawer | Collapsible voice drawer: bottom sheet mobile, side panel desktop | VoicePickerDrawer.tsx | 3h |
| 2A-3 | agent-studio-dock-responsive | Dock adaptation: vertical stack mobile, horizontal desktop | GenerationDock.tsx, model/generateDock.ts | 2h |
| 2A-4 | agent-studio-settings-modal | Engine/speed/pitch in modal on mobile, inline on desktop | New StudioSettingsModal.tsx | 2h |
| 2A-5 | agent-studio-touch | Touch target sizing ≥44×44px, proper spacing | All studio components | 2h |
| 2A-6 | agent-studio-fonts | Font size fixes: min 16px body, readable labels | All studio components | 1h |
| 2A-7 | agent-studio-keyboard | Keyboard shortcuts: Cmd+Enter generate, Space play/pause | StudioShellV2.tsx, GenerationDock.tsx | 2h |

### Sub-Phase 2B: Voice Workspace Responsive

| # | Agent | Task | Files | Est. |
|---|-------|------|-------|------|
| 2B-1 | agent-voice-tabs | Tab bar adaptation: horizontal scroll mobile, vertical rail desktop | VoicesWorkspace.tsx | 2h |
| 2B-2 | agent-voice-card-grid | Voice card responsive grid: grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 | VoicesWorkspace.tsx | 1h |
| 2B-3 | agent-voice-clone-sheet | Clone panel as bottom sheet mobile, side panel desktop | VoiceCloningTabContent.tsx | 3h |
| 2B-4 | agent-voice-upload | Upload area touch-friendly: drag+tap, ≥44px targets | VoiceCloningTabContent.tsx | 2h |
| 2B-5 | agent-voice-card-text | Increase card text: 9px→min 12px mobile | VoicesWorkspace.tsx | 1h |
| 2B-6 | agent-voice-empty | Add empty state illustrations for library/no-results | New EmptyStateIllustration.tsx | 3h |

### Sub-Phase 2C: Settings/Account Responsive

| # | Agent | Task | Files | Est. |
|---|-------|------|-------|------|
| 2C-1 | agent-settings-fonts | Fix font sizes: 7px-9px → min 11px body, 13px labels | All account sections | 2h |
| 2C-2 | agent-settings-nav | Nav adaptation: horizontal scroll mobile, vertical sidebar desktop | AccountShell.tsx | 2h |
| 2C-3 | agent-settings-drawer | Settings drawer: Appearance/Audio/Notifications collapsible on mobile | New SettingsDrawer.tsx | 3h |
| 2C-4 | agent-settings-forms | Form layouts: 1 col mobile → 2 col desktop | All account section forms | 2h |
| 2C-5 | agent-settings-touch | Touch targets: all interactive ≥44×44px | All account components | 1h |
| 2C-6 | agent-settings-api-keys | API Keys section: replace "coming soon" with functional key management | New ApiKeysSection.tsx | 4h |
| 2C-7 | agent-settings-sessions | Session management: replace mock with real /account/sessions endpoint | SecuritySection.tsx, new API route | 4h |

---

## PHASE 3: Infrastructure & Launch Prep (~40h)

| # | Agent | Task | Files | Est. |
|---|-------|------|-------|------|
| 3A | agent-ci-cd | GitHub Actions CI/CD: typecheck → lint → test → E2E → deploy | .github/workflows/*.yml | 3-5 days |
| 3B | agent-stripe | Stripe production config: live keys, webhooks, price IDs, URLs | .env.example, billing routes | 1-2 days |
| 3C | agent-monitoring | Monitoring SDK: Sentry error tracking + Cloudflare Analytics | layout.tsx, next.config.mjs | 2-3 days |
| 3D | agent-error-boundary | React Error Boundary: global graceful fallback UI | New ErrorBoundary.tsx, layout.tsx | 0.5 day |
| 3E | agent-backend-lint | Backend ESLint setup for Hono/Remix | backend/eslint.config.js | 1 day |
| 3F | agent-env-audit | Environment variable audit: provision all production vars | .env.example, docs | 1 day |
| 3G | agent-runbook | Deployment runbook: steps, rollback, health checks | docs/deployment-runbook.md | 1 day |
| 3H | agent-api-docs | API documentation: all /api/v1/* endpoints with examples | docs/api-reference.md | 2 days |

---

## PHASE 4: Structure Relayout (~30h, parallel with Phase 2-3)

| # | Agent | Task | Files | Est. |
|---|-------|------|-------|------|
| 4A | agent-move-frontend | Move frontend/ → apps/web/, update imports + workspace config | package.json, all imports | 4h |
| 4B | agent-move-backend | Move backend/ → apps/api/, update wrangler config | wrangler.jsonc, imports | 2h |
| 4C | agent-consolidate-types | Consolidate shared/ + packages/shared/ → packages/types/ | packages/types/, all imports | 3h |
| 4D | agent-extract-ui | Extract shared components → packages/ui/ | packages/ui/, all consumers | 6h |
| 4E | agent-extract-utils | Extract shared utilities → packages/utils/ | packages/utils/, all consumers | 3h |
| 4F | agent-clean-artifacts | Add dist/, build/, .wrangler/ to .gitignore | .gitignore | 1h |
| 4G | agent-clean-logs | Remove scattered .log files from repo | .gitignore, cleanup script | 1h |
| 4H | agent-docs-folder | Create docs/ folder: architecture, API ref, dev guide | docs/ | 2 days |
| 4I | agent-infra-folder | Create infra/ folder: Cloudflare, Firebase, Terraform configs | infra/ | 1 day |

---

## EXECUTION FLOW

```
PHASE 1 (Week 1-2)
├── Batch 1A (6 agents): 1A-1, 1A-2, 1A-3, 1A-4, 1A-5, 1A-6
├── Batch 1B (4 agents): 1B-1, 1B-2, 1B-3, 1B-4
├── Batch 1C (3 agents): 1C-1, 1C-2, 1C-3
├── Batch 1A-2 (5 agents): 1A-7, 1A-8, 1A-9, 1A-10, 1A-11
├── Batch 1B-2 (4 agents): 1B-5, 1B-6, 1B-7, 1B-8
├── Batch 1C-2 (3 agents): 1C-4, 1C-5, 1C-6
└── Cleanup: 1A-12

PHASE 2 (Week 2-3)
├── Batch 2A (4 agents): 2A-1, 2A-2, 2A-3, 2A-4
├── Batch 2B (3 agents): 2B-1, 2B-2, 2B-3
├── Batch 2C (4 agents): 2C-1, 2C-2, 2C-3, 2C-4
├── Batch 2A-2 (3 agents): 2A-5, 2A-6, 2A-7
├── Batch 2B-2 (3 agents): 2B-4, 2B-5, 2B-6
└── Batch 2C-2 (3 agents): 2C-5, 2C-6, 2C-7

PHASE 3 (Week 3-4)
├── Batch 3A (3 agents): 3A, 3B, 3C
├── Batch 3B (3 agents): 3D, 3E, 3F
└── Batch 3C (2 agents): 3G, 3H

PHASE 4 (Parallel with Phase 2-3)
├── Batch 4A (2 agents, blocking): 4A, 4B
├── Batch 4B (3 agents): 4C, 4D, 4E
└── Batch 4C (4 agents): 4F, 4G, 4H, 4I
```

## TOTALS

| Metric | Value |
|--------|-------|
| Total Phases | 4 |
| Total Sub-Phases | 7 |
| Total Sub-Agents | 53 |
| Max Parallel Agents | 6 at once |
| Estimated Duration | 4 weeks |
| Estimated Hours | ~180h |
