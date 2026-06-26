# Agent 18 — Fix Plan: Cloudflare Infra & Wrangler Config

## Fix 1: wrangler.jsonc (HIGH)
1. Fix `"name": "v-flow-ai"` → `"vflowai"` (match CI prod usage)
2. Fix KV `preview_id` placeholder with actionable instructions
3. Add `env.preview` section with KV overrides for branch-based previews
4. Add `env.staging` section with separate bindings for data isolation
5. Add `env.production` section for completeness (mirrors root)

## Fix 2: corsOrigins.ts (MEDIUM)
1. Fix `PREVIEW_ORIGINS`: `vflow-ai.pages.dev` → `vflowai.pages.dev` (wrong project name)
2. Add comment explaining preview branch URL dynamism

## Fix 3: rateLimitConfig.ts (MEDIUM)
1. Review for correctness — no changes expected (config is valid for in-app rate limiting)
