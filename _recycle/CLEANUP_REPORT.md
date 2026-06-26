# 🧹 Workspace Cleanup Report — 16-Agent File Audit

**Date:** 2026-06-17
**Scope:** Entire `C:\Users\rease\Desktop\vflowai\` workspace
**Agents:** 16 parallel sub-agents scanning for duplicated, useless, and unnecessary files

---

## Executive Summary

| Verdict | Count | Description |
|---------|-------|-------------|
| **🗑️ REMOVE** | **~100+** | Definitively safe to delete |
| **🔍 REVIEW** | **~20** | Needs human judgment |
| **✅ KEEP** | ~60 | Actively used / valuable |
| **📦 CONSOLIDATE** | ~8 | Merge into fewer files |
| **🙈 GITIGNORE** | ~4 | Add to `.gitignore` |

---

## 1. 🔴 CRITICAL: Files DEFINITELY to Remove

### 1.1 Root TSC/Agent Artifacts (28 files)

All stale TypeScript compiler output snapshots from previous agent runs. Many are empty, duplicates, or aborted-run fragments.

| File | Reason | Size |
|------|--------|------|
| `tsc-all.txt` | Stale UTF-16 tsc dump | ~52KB |
| `tsc-output-new.txt` | Duplicate of tsc-all.txt | ~52KB |
| `tsc-output.txt` | Tiny fragment (146 bytes) | 146B |
| `tsc_agent1_check.txt` | Empty sentinel | 0B |
| `tsc_agent1_out.txt` | Aborted run (`Terminate batch job`) | 22B |
| `tsc_agent6_full.txt` | Aborted run | 55B |
| `tsc_agent6_raw.txt` | Duplicate of above | 55B |
| `tsc_agent7_errors.txt` | Stale errors (also in build_agent9.txt) | ~2KB |
| `tsc_agent7_verify.txt` | Single-line error | 100B |
| `tsc_agent9.txt` | **Duplicate** of tsc_agent7_errors.txt | ~2KB |
| `tsc_agentJ_check.txt` | Empty sentinel | 0B |
| `tsc_ariacheck.txt` | Empty sentinel | 0B |
| `agent6_results.txt` | Empty file | 0B |
| `build_agent9.txt` | Stale build output | ~5KB |
| `compare_out.txt` | Truncated (only header) | 25B |

### 1.2 Frontend TSC/Agent Artifacts (23 files)

Same pattern in `frontend/` — stale snapshots from agent runs, many empty or duplicated.

| File | Reason |
|------|--------|
| `frontend/tsc_agent2_out.txt` | UTF-16LE tsc dump |
| `frontend/tsc_agent6_errors.txt` | Stale errors |
| `frontend/tsc_agent7_raw.txt` | Empty (0B) |
| `frontend/tsc_agent8_output.txt` | Empty (0B) |
| `frontend/tsc_agent9_check.txt` | Stale errors |
| `frontend/tsc_agent9_check2.txt` | **Duplicate** of check |
| `frontend/tsc_agent9_final.txt` | **Duplicate** of check |
| `frontend/tsc_agentJ_check.txt` | Empty (0B) |
| `frontend/tsc_billing_check.txt` | Stale billing tsc errors |
| `frontend/tsc_billing_check_temp.txt` | Empty (0B) |
| `frontend/tsc_billing_final.txt` | Empty (0B) |
| `frontend/tsc_check_agent3.txt` | UTF-16LE tsc dump (38KB) |
| `frontend/tsc_errors.txt` | Empty (0B) |
| `frontend/tsc_schema_errs.txt` | Empty (0B) |
| `frontend/tsc-errors.txt` | Empty (0B) |
| `frontend/tsc-output-new.txt` | UTF-16LE tsc dump (52KB) |
| `frontend/tsc-razorpay-check.txt` | Stale tsc errors |
| `frontend/tserrors.txt` | Empty (0B) |
| `frontend/typecheck-all.txt` | Stale command output |
| `frontend/test-result.txt` | Contains only `init ok` |
| `frontend/lint_agentJ_out.txt` | UTF-16LE lint dump (110KB) |
| `frontend/build_agentJ_out.txt` | Stale build output |

### 1.3 Duplicate Install Scripts (13 files)

All install testing deps that are **already in `package.json` devDependencies**. Rendered obsolete by `npm install`.

| File | Purpose |
|------|---------|
| `frontend/bg-install.mjs` | Background test-deps installer |
| `frontend/bg.mjs` | Generic `npm install` wrapper |
| `frontend/check-install.mjs` | Polls install-status.txt |
| `frontend/do-install.sh` | Unix test-deps installer |
| `frontend/install-bg.cjs` | CJS background installer |
| `frontend/install-deps.mjs` | Sync `npm install` wrapper |
| `frontend/install-test-deps.bat` | Windows test-deps installer |
| `frontend/install.sh` | Unix test-deps installer |
| `frontend/run-install.mjs` | ESM sync installer |
| `frontend/poll-install.mjs` | Polls install-done.txt |
| `frontend/poll-install2.mjs` | Same as above |
| `frontend/run-test.cjs` | Runs 1 test, duplicated by .sh |
| `frontend/run-test.sh` | Same test, different format |

### 1.4 Orphaned Playwright Configs (2 files)

Superseded by the main `playwright.config.ts` profile system.

| File | Reason |
|------|--------|
| `frontend/playwright.manual.config.ts` | Not referenced by any npm script |
| `frontend/playwright.smoke.config.ts` | Entirely redundant with main config |

### 1.5 Dead `apps/` Monorepo Stubs

Re-export stubs from an abandoned monorepo split. No package.json, no tsconfig, extraneous in lockfile.

| Directory | Files | Status |
|-----------|-------|--------|
| `apps/landing/` | 13 re-export stubs | **DELETE ALL** |
| `apps/studio/` | 7 re-export stubs | **DELETE ALL** |

### 1.6 Stale Audit Reports (`.audit/` — ~30+ files)

Old audit artifacts superseded by newer runs:

| File | Reason |
|------|--------|
| `.audit/context.json` | Superseded by vf-context.json |
| `.audit/omni-context.json` | Same stack info, no unique data |
| `.audit/preflight-context.json` | Oldest, inaccurate stack |
| `.audit/re-audit-report-20260611.json` | Stale post-phase-10 |
| `.audit/MASTER_REPORT.md` | Superseded by Stage 3 |
| `.audit/OMNI_REPORT.md` | Superseded by Stage 3 |
| `.audit/artifacts/priority-matrix.json` | Superseded by newer matrix |
| `.audit/browser/` (entire dir) | Stale browser audit + empty subdirs |
| `.audit/cloudflare/context.json` | Stale context |
| `.audit/css-frontend-shell/context.json` | Stale context |
| `.audit/db/db-context.json` | Stale context (mentions Drizzle) |
| `.audit/db/COMPLIANCE_VERIFICATION.md` | Oldest, inaccurate |
| `.audit/db/artifacts/` | Empty dirs |
| `.audit/db/platform-comparison/` | Empty dir |
| `.audit/frontend/` (entire dir) | Superseded by Stage 3 |
| `.audit/preflight/preflight-context.json` | Stale |
| `.audit/preflight/reports/` | Superseded |
| `.audit/preflight/artifacts/` | Empty |
| `.audit/reports/` (14 JSONs) | Superseded by Stage 3 |
| `.audit/screenshots/` | Empty |
| `.audit/security/` (entire dir) | Superseded by security-hardening-findings.json |

### 1.7 Stale Config Files (3 files)

| File | Reason |
|------|--------|
| `backend-dev.env.json` | REDACTED copy of example.json — 0 value |
| `.env.example` (root) | Stale legacy vars; `frontend/.env.example` is canonical |
| `.node-version` | Exact duplicate of `.nvmrc` (both have `22.22.2`) |

### 1.8 Empty/Stale Directories

| Directory | Reason |
|-----------|--------|
| `.plans/vf-rebuild/` | Empty directory |
| `.plans/` | Only contains empty subdir |
| `public/screenshots/` | Empty directory |
| `build/client/screenshots/` | Empty (copied from above) |
| `.audit/browser/artifacts/` | Empty |
| `.audit/browser/reports/` | Empty |
| `.audit/browser/screenshots/*` | Empty |
| `.audit/db/artifacts/` | Empty |
| `.audit/db/platform-comparison/` | Empty |
| `.audit/perf/artifacts/` | Empty |
| `.audit/preflight/artifacts/` | Empty |
| `.audit/screenshots/` | Empty |
| `.audit/security/artifacts/` | Empty |
| `docs/samples/` | Build artifacts, belongs with render script |

### 1.9 Binary/Media Artifacts

| File | Reason |
|------|--------|
| `after_login_debug.png` | Debug screenshot, redundant |
| `after_login_detailed.png` | Debug screenshot, redundant |
| `test-tts-output.wav` | Test audio artifact |
| `3min-tts-output.wav` | Test audio artifact |
| `dev.log` | Stale dev server log |
| `nohup.out` | Cygwin error artifact |
| `nul` | Accidental Windows redirect artifact |

### 1.10 Redundant Test Scripts (root)

| File | Reason |
|------|--------|
| `do_test.sh` | Overlaps with test_bg.sh |
| `run_tests.sh` | Runs only tts, subset of others |
| `run_tts_tests.sh` | Runs only tts, subset of others |
| `test_bg.sh` | Overlaps with do_test.sh |
| `run-test.sh` (root) | Unix duplicate of run-test.cmd |
| `todo.md` | All items checked off — stale |

### 1.11 Stray Artifact in Drizzle

| File | Reason |
|------|--------|
| `frontend/drizzle/migrations/agent2-db-schema-audit.json` | Stray audit artifact in migration folder |

---

## 2. 🟡 REVIEW: Files Needing Human Judgment

| File | Reason |
|------|--------|
| `after_login.png` | Reference screenshot — may want to move to screenshots/ |
| `app_home.png` | Reference screenshot |
| `landing_screenshot.png` | Reference screenshot |
| `login_page.png` | Reference screenshot |
| `dedup_results.txt` | Useful service dedup data — archive or keep |
| `frontend/metadata.json` | PWA metadata — unclear if consumed |
| `frontend/run-db-tests.sh` | Unique purpose but Unix-only |
| `.master/` | Large audit artifact dir — archive if duplicates in .audit/ |
| `.design/` | Stale design spec — overlaps with docs/ |
| `.audit/browser/BROWSER_AUDIT_REPORT.md` | Stale but unique page-level data |
| `.audit/cloudflare/reports/` | 7 CF sub-agent JSONs — granular but stale |
| `.audit/cloudflare/CLOUDFLARE_REPORT.md` | Valuable CF analysis |
| `.audit/css-frontend-shell/CSS_FRONTEND_SHELL_REPORT.md` | Unique CSS analysis |
| `.audit/css-frontend-shell/FIX_PLAN.md` | 46 fix items — unclear completion status |
| `.audit/css-frontend-shell/reports/` | Granular CSS sub-agent data |
| `.audit/db/DB_AUDIT_REPORT.md` | Broader schema analysis |
| `.audit/db/ACCOUNT_PROFILES_MERGE.md` | Migration plan — unclear execution status |
| `.audit/db/PAYLOAD_JSON_MIGRATION.md` | Migration plan |
| `.audit/db/reports/` | DB sub-agent data |
| `.audit/perf/PERFORMANCE_REPORT.md` | Performance analysis |
| `.audit/perf/reports/` | Perf sub-agent data |
| `.audit/preflight/PREFLIGHT_REPORT.md` | Pre-launch checklist (unique framing) |
| `docs/CLOUDFLARE_OPTIMIZATION.md` | 20 lines, overlaps with frontend/docs/ |
| `docs/samples/` | HTML templates — move to frontend/scripts/ |

---

## 3. 🟢 KEEP: Files Confirmed Valuable

| File | Reason |
|------|--------|
| `AGENTS.md` | Active agentic config |
| `ARCHITECTURE.md` | Live architecture docs |
| `IMPLEMENTATION_PLAN.md` | Active planning document |
| `CONTRIBUTING.md` | Code style guide |
| `README.md` | Project entry point |
| `_PRODUCTION_READINESS_REVIEW.md` | Critical bug findings |
| `package.json` (root) | Workspace orchestrator |
| `package-lock.json` | Single lockfile |
| `dedup-services.ps1` | Useful utility |
| `run_tts_vc.bat` | Windows-native test runner |
| `run-test.cmd` | Windows-native test runner |
| `.npmrc` | npm config |
| `.nvmrc` | Node version |
| `.githooks/` | Security hooks |
| `.github/` | CI/CD workflows |
| `.vscode/` | Editor config |
| `.todo/LEGAL_COMPLIANCE_TODO.md` | Active legal tracking |
| `infra/cloudflare/site-lock/` | Active infrastructure |
| `frontend/package.json` | Main project dependencies |
| `frontend/vite.config.ts` | Build config |
| `frontend/vitest.config.ts` | Test config |
| `frontend/vitest.setup.ts` | Test setup |
| `frontend/eslint.config.js` | Linting |
| `frontend/postcss.config.cjs` | CSS processing |
| `frontend/react-router.config.ts` | Routing |
| `frontend/wrangler.jsonc` | CF Pages config |
| `frontend/playwright.config.ts` | Main Playwright config |
| `frontend/lighthouserc.json` | Lighthouse CI config |
| `frontend/.gitignore` | Git ignore rules |
| `frontend/tsconfig.json` | Base TypeScript config |
| `frontend/tsconfig.vite.json` | Active vite tsc config |
| All source files in `frontend/src/`, `frontend/app/`, `frontend/functions/` | Active code |
| `.audit/agent*.json` (from 2026-06-17) | Fresh Stage 3 audits |
| `.audit/backend-16/` | Current audit cycle |
| `.audit/billing/` | Current audit |
| `.audit/deployment-ci-cd-env-audit/` | Current audit |
| `.audit/perf/baseline.json` | Performance benchmark |

---

## 4. 📦 CONSOLIDATE: Files to Merge

| Files | Suggestion |
|-------|-----------|
| `docs/CLOUDFLARE_OPTIMIZATION.md` → `frontend/docs/CLOUDFLARE_SETUP.md` | Merge 20-line HOWTO into canonical doc |
| `docs/samples/*.html` → `frontend/scripts/templates/` | Co-locate with render-samples.mjs |
| `do_test.sh` + `test_bg.sh` + `run_tts_vc.bat` | Consolidate into one package.json script |

---

## 5. 🙈 ADD TO .gitignore

| Pattern | Why |
|---------|-----|
| `.react-router/` | Auto-generated build output |
| `artifacts/` | Generated lighthouse/bundle reports |
| `*.wav` | Test audio artifacts |
| `test-*.png` | Debug screenshots (already partial) |
| `dev.log` | Already in *.log |
| `nohup.out` | Already in *.out |

---

## 6. 🏆 Quick-Win Deletion Summary

**Total space to reclaim:** ~500KB+ of stale artifacts + entire `apps/` + empty dirs + `.audit/` superseded content

**Top 15 items to delete RIGHT NOW:**
1. Root: all 14 tsc_*.txt files
2. Root: `build_agent9.txt`, `compare_out.txt`, `agent6_results.txt`
3. Root: `after_login_debug.png`, `after_login_detailed.png`
4. Root: `test-tts-output.wav`, `3min-tts-output.wav`
5. Root: `dev.log`, `nohup.out`, `nul`
6. Root: `do_test.sh`, `run_tests.sh`, `run_tts_tests.sh`, `test_bg.sh`, `run-test.sh`
7. Root: `todo.md`
8. Root: `backend-dev.env.json`, `.env.example`, `.node-version`
9. Frontend: all 22 tsc_*.txt/stale files
10. Frontend: all 13 install/poll scripts
11. Frontend: `playwright.manual.config.ts`, `playwright.smoke.config.ts`
12. Frontend: `run-test.cjs`, `run-test.sh`
13. Frontend: `drizzle/migrations/agent2-db-schema-audit.json`
14. `apps/landing/` and `apps/studio/` (entire dirs)
15. `.plans/` (empty)

---

## ✅ Execution Summary (2026-06-17)

All deletions below have been **executed** — files moved to Windows Recycle Bin:

| Batch | Items | Verdict | Status |
|-------|-------|---------|--------|
| 1 | Root tsc/agent artifacts, stale scripts, old configs | 22 files | ✅ Recycled |
| 2 | Frontend tsc/agent artifacts | 22 files | ✅ Recycled |
| 3 | Frontend install/poll scripts | 13 files | ✅ Recycled |
| 4 | Orphaned Playwright configs + stray drizzle artifact | 3 files | ✅ Recycled |
| 5 | Root media/bin files + empty dirs | 8 files | ✅ Recycled |
| 6 | `apps/landing/` + `apps/studio/` | 2 dirs (~20 files) | ✅ Recycled |
| 7 | `.audit/` stale contexts, reports, empty subdirs | ~25+ items | ✅ Recycled |
| 8 | `.plans/` empty directory | 1 dir | ✅ Recycled |

**Total reclaimed:** ~100+ files and directories

**`.gitignore` updated:** Added `*.wav` to both root and frontend `.gitignore`

*Generated by 16 parallel sub-agents on 2026-06-17. Cleanup executed same day. All agents used DeepSeek V4 Flash Free.*
