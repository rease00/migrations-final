# AGENTS.md — V-Flow AI Workspace Agentic Config

> **Audience:** Any agentic coding tool (GitHub Copilot, Roo-Cline, Kilo-Code, Claude Code, custom sub-agents).
> This file is loaded automatically when an agent enters the workspace.

---

## 1. Environment (pinned)

| Item | Value | Why |
|------|-------|-----|
| **Node.js** | `22.22.2` (V8 `12.4.254.21-node.39`) | Matches `engines` field; LTS line that supports OpenSSL 3.5, native `fetch`, `test runner`, `--watch` |
| **V8 max-old-space** | `8192 MB` | Default ~4 GB + parallel agents + 1M ctx models blow past 4 GB |
| **V8 max-semi-space** | `128 MB` | Reduces GC pause for long agent sessions |
| **UV_THREADPOOL_SIZE** | `16` | Default 4 is starved with 8 cores + parallel agent I/O |
| **Heap size limit** | `~8 GB` (Node 22 64-bit) | Set via `NODE_OPTIONS=--max-old-space-size=8192` — must be propagated via `cross-env` (npm scripts) or `npm run with:flags` (ad-hoc); `.npmrc` does NOT propagate plain env vars |
| **Cwd** | `c:\Users\rease\Desktop\vflowai` | Workspace root; all paths relative here |

> **Do not** change Node major (e.g. 24.x) — the Cloudflare Workers build depends on `node:buffer`/`node:stream` APIs that are pinned to 22 in `wrangler.jsonc`. Engines field: `>=20.0.0 <23.0.0`.

### 1.1 Why `.npmrc` is the wrong place for V8 flags

`NODE_OPTIONS=--max-old-space-size=8192` in `.npmrc` only sets `process.env.npm_config_NODE_OPTIONS` — it does **not** set `process.env.NODE_OPTIONS`, so Node never sees it. The heap stayed at the default 4144 MB even with the line in `.npmrc`. Use one of these instead:

| Method | When to use |
|--------|-------------|
| `npm run dev` / `npm run build` (already wrapped with `cross-env`) | Day-to-day scripts |
| `npm run with:flags -- <cmd>` | One-off ad-hoc commands |
| `npm run env:source:ps \| Invoke-Expression` | Current shell, PowerShell |
| `eval "$(npm run env:source:bash --silent)"` | Current shell, bash |
| `notepad $PROFILE` then add the `env:source:ps` output | Permanent, every new shell |

---

## 2. Agentic Configuration (VS Code + Copilot)

### 2.1 Core settings (already applied in `settings.json`)

```jsonc
{
  "chat.agent.maxRequests": 1500,                  // hard cap per session
  "chat.agent.maxRequestParallelism": 8,           // = CPU cores (8); V8-safe
  "chat.agent.thinkingBudget": 8192,                // tokens for internal reasoning
  "chat.agent.retryOnError": { "max": 3, "backoffMs": [500, 1500, 5000] },
  "chat.agent.runCancelable": true,
  "chat.agent.networkFilter": false,
  "chat.agent.allowedNetworkDomains": ["*"],
  "chat.utilityModel": "opencode/deepseek-v4-flash-free",
  "chat.utilitySmallModel": "opencode/minimax-m3-free",   // fast, small ctx
  "chat.agent.model": "opencode/deepseek-v4-flash-free",
  "chat.agent.defaultModel": "opencode/deepseek-v4-flash-free",
  "chat.agent.fallbackModel": "opencode/minimax-m3-free"
}
```

> **YOLO mode** is on (`chat.permissions.default: "bypass"`, `chat.tools.global.autoApprove: true`, `chat.autopilot.enabled: true`). Sub-agents inherit parent permissions and get **all** tools (edit, terminal, browser, git, memory, MCP) without prompts.

### 2.2 Model routing

All settings use the canonical `<vendor>/<id>` format. The `id` must exist in `chatLanguageModels.json` under the matching vendor.

| Task | Model reference (in settings) | Display name | Reason |
|------|-------------------------------|--------------|--------|
| **Main chat** (agent) | `opencode/deepseek-v4-flash-free` | DeepSeek V4 Flash Free | 1M context, tool calling, free tier |
| **Utility (autocomplete)** | `opencode/deepseek-v4-flash-free` | DeepSeek V4 Flash Free | Same as main; OK for ~30-200 token completions |
| **Fallback / small jobs** | `opencode/minimax-m3-free` | MiniMax M3 Free | Fast, cheap |
| **Heavy / long-context** | `nim/deepseek-v4-pro` (NIM picker) | DeepSeek V4 Pro 1M (NIM) | Same class, NVIDIA NIM endpoint |
| **Coding** | `nim/glm5` or `nim/qwen3-coder` (NIM picker) | GLM-5 / Qwen3 Coder | Specialized for code |
| **Agentic loops / multi-step** | `nim/nemotron-super` (NIM picker) | Nemotron Super Agentic | Built for tool chains |
| **Vision / OCR** | `opencode/mimo-v2.5-free` or `opencode/qwen3.6-plus-free` | MiMo V2.5 / Qwen3.6 Plus | 1M ctx + vision |

### 2.3 Sub-agent rule (MANDATORY)

**Default model for ALL subagents: `DeepSeek V4 Flash Free (opencode)`.** This is the primary AI and the only model that should be used for subagents unless explicitly overridden for a specific narrow purpose (vision, tiny jobs).

When calling `runSubagent` (or any agent-spawning tool):

1. **Always use DeepSeek V4 Flash Free as the default.** Subagents automatically inherit the parent's model from `chat.agent.model`. Only pass the `model` parameter explicitly when overriding to a DIFFERENT model for a specific reason (e.g., a vision model for image analysis, or MiniMax for a trivial lookup).
   - **Do NOT pass `model="DeepSeek V4 Flash Free (opencode)"` explicitly** — it's already the inherited default.
   - When in doubt, **omit `model` entirely** — subagents will use the primary AI (DeepSeek V4 Flash Free).
2. **Model format when overriding:** The `model` parameter expects `"Model Name (Vendor)"` format — NOT the `vendor/id` format used in `settings.json`.  
   - Tiny jobs: `model="MiniMax M3 Free (opencode)"`  
   - Vision tasks: `model="MiMo V2.5 (opencode)"` or `model="Qwen3.6 Plus (opencode)"`  
   - Use the exact `name` (e.g. "opencode") from `chatLanguageModels.json` as the vendor prefix.
3. Sub-agents get **all** tools — never restrict their toolset.
4. Sub-agents can spawn their own sub-agents; do not artificially cap depth.
5. Each sub-agent run must return a single, structured final report.

### 2.4 Built-in agent definitions (CRITICAL — override VS Code defaults)

VS Code ships built-in agent definitions as `.agent.md` files in:
```
%APPDATA%\Code\User\globalStorage\github.copilot-chat\
├── explore-agent\Explore.agent.md    ← Uses model directly
├── ask-agent\Ask.agent.md            ← disable-model-invocation: true
└── plan-agent\Plan.agent.md          ← disable-model-invocation: true
```

**The `Explore` agent had `Claude Haiku 4.5 (copilot)` hardcoded as its model** — overriding the workspace's DeepSeek setting. This was fixed on 2026-06-09.

**⚠️ If VS Code updates, it may overwrite these files.** Re-check after VS Code updates.

| Agent | Status |
|-------|--------|
| `Explore` | ✅ Now uses `['DeepSeek V4 Flash Free (opencode)']` |
| `Ask` | ✅ `disable-model-invocation: true` (no model used) |
| `Plan` | ✅ `disable-model-invocation: true` (no model used) |

---

## 3. Tool & Permission Policy

- **Default mode:** `bypass` (all tools auto-approved; YOLO).
- **Terminal:** `chat.tools.terminal.autoApprove: true` — all commands OK.
- **Web:** `chat.tools.urls.autoApprove: { "*": { approveRequest: true, approveResponse: true } }` — fetch any URL.
- **Network domains:** `["*"]` (no filter).
- **MCP tools:** every MCP server the agent discovers is allowed.
- **Git:** `git`, `git log`, `git diff`, `git status` — all allowed without prompt.

---

## 4. Hook Locations

VS Code reads chat hooks from (first match wins):

1. `.github/hooks/` (workspace)
2. `.claude/settings.local.json` (workspace)
3. `.claude/settings.json` (workspace)
4. `~/.copilot/hooks/` (user)
5. `~/.claude/settings.json` (user)
6. `~/.agents/hooks/` (user)

> Empty/non-existent paths are skipped — no error if `.github/hooks` doesn't exist.

---

## 5. Project-Specific Notes for Agents

### 5.1 Build / Run
- `npm run dev` — start frontend dev server (React Router v7 + Vite) on port 3100
- `npm run build` — production build (React Router build + SPA shell generation)
- `npm run typecheck` — TypeScript with `tsconfig.vite.json`
- `npm run lint` — ESLint over `*.ts, *.tsx`
- `npm run test:ci` — Vitest, single thread, 30s timeout
- `npm run doctor` — Node + Copilot config verification
- `npm run with:flags -- <cmd>` — run any command with V8 heap + UV env

### 5.2 Frontend
- React `19.2.4` + React Router `7.15.1` + Vite `6.x` + Tailwind `4.0.9`
- **Single Cloudflare Pages project** — hybrid SSR/SPA
- SSR enabled (`ssr: true`); SPA routes (`/app/*`) served as static SPA shell
- Manual vendor chunking in `vite.config.ts` (vendor-react, vendor-radix, vendor-motion, vendor-state, vendor-icons, vendor-auth, vendor-db, vendor-misc)
- Entry point: `functions/[[path]].ts` handles routing, CORS preflight, security headers, env initialization

### 5.3 Backend
- **1 Cloudflare Pages project** — single project handles landing (SSR), studio (SPA), and API (Functions)
- **Pages Functions** for all server logic (previously separate Workers)
- **Shared code** lives in `src/shared/` (db, config, types, plans, cors) imported via `@/shared/`
- **Cloudflare bindings**: 4 R2 buckets, KV namespace, Queue producer/consumer
- Native libsql/Turso (no ORM); better-auth with libsql adapter; Vertex AI REST

### 5.4 Conventions
- **Path alias:** `@/` → `src/`; `@services/` → service folders (`src/services/` or `src/features/*/services/`)
- **State:** Zustand (per-feature stores, colocated with feature modules)
- **UI:** Radix primitives + Tailwind; framer-motion for animation; re-exported from `src/ui/index.ts`
- **Auth:** better-auth with libsql adapter (Turso)
- **Validation:** Zod everywhere (schemas in `src/server/validation/`)
- **SSR rendering:** `app/entry.server.tsx` with streaming (`onShellReady`), CSP nonce, Sentry error tracking

### 5.5 Background Processes (Windows)
- `npm`/`node` are NOT Win32 applications — `Start-Process -FilePath "npm"` fails with "not a valid Win32 application"
- **Always** wrap background npm/node processes via `cmd /c`:
  ```powershell
  Start-Process -NoNewWindow -FilePath "cmd" -ArgumentList "/c npm run dev" -PassThru
  ```
- This applies to: dev servers, watchers, build servers, or any long-lived process
- Store PID and pass `-PassThru` if you need to terminate later: `$p = Start-Process ... -PassThru; $p.Kill()`

---

## 6. Troubleshooting Quick-Reference

| Symptom | Fix |
|---------|-----|
| `FATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory` | Run `npm run with:flags -- <cmd>` (or `cross-env NODE_OPTIONS=--max-old-space-size=8192`) **and** verify `chat.agent.maxRequestParallelism` is 8 |
| `MaxListenersExceededWarning` | UV default 4 threads → `UV_THREADPOOL_SIZE=16` (already set in `with:flags` and `cross-env`-wrapped scripts) |
| Agent hangs forever | Check `chat.agent.runCancelable: true` is on; cancel via Copilot UI |
| Sub-agent gets "tool not found" | Sub-agents MUST inherit all parent tools — do not restrict |
| Vite build OOM | `npm run with:flags -- run build` (or `cross-env` is already on the root `build` script) |
| Wrong model used for titles | `chat.utilitySmallModel: "opencode/minimax-m3-free"` (done) |
| Copilot complains "model not found" | Verify `chatLanguageModels.json` IDs match the `opencode` provider entries |
| `npm warn Unknown project config` in `.npmrc` | Do NOT put `NODE_OPTIONS` / `UV_THREADPOOL_SIZE` in `.npmrc`; use one of the methods in §1.1 |
| Heap stays at 4144 MB even with flags "set" | They weren't propagated. Use `npm run with:flags -- ...` or add to PowerShell profile. See §1.1. |

---

---## 7. Doctor Scripts

All verification runs through `npm run doctor`. Both halves report green/yellow/red and exit with 0/2/1 respectively.

| Script | What it checks |
|--------|---------------|
| `npm run doctor:node` | Node version, V8 heap limit, Libuv threads, pinned versions (`.nvmrc` / `.node-version`), `engines` field, `git`/`npm`/`npx` availability |
| `npm run doctor:copilot` | `chat.agent.*` (parallelism, maxRequests, thinkingBudget, runCancelable, retryOnError), utility/agent/fallback model references, YOLO flags, network policy, hook locations, `chatLanguageModels.json` integrity |
| `npm run doctor` | Both, in order |
| `npm run with:flags -- run doctor` | Both, **with the V8 env applied** — this is the canonical "fully green" check |
| `npm run env:apply -- <cmd>` | Run any ad-hoc command with V8 + UV env applied |
| `npm run with:flags -- run <subcmd>` | Run any npm subcommand with V8 + UV env applied |
| `npm run env:source:ps \| Invoke-Expression` | Print PowerShell commands to set the env in your current shell |
| `eval "$(npm run env:source:bash --silent)"` | Same for bash/zsh |
