#!/usr/bin/env node
// scripts/doctor-copilot.mjs
// Verifies VS Code + GitHub Copilot + custom-endpoint agentic config is
// consistent with AGENTS.md and free of known foot-guns (excessive
// parallelism, 1M-ctx models used for tiny jobs, missing fallbacks).
//
// Usage:  npm run doctor:copilot
// Exits 0 green, 1 red, 2 yellow.

import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const userSettingsPath = join(process.env.APPDATA || join(os.homedir(), 'AppData/Roaming'), 'Code', 'User', 'settings.json');
const userLmPath = join(process.env.APPDATA || join(os.homedir(), 'AppData/Roaming'), 'Code', 'User', 'chatLanguageModels.json');
const wsSettingsPath = resolve(root, '.vscode/settings.json');
const agentsPath = resolve(root, 'AGENTS.md');

const RED    = '\u001b[31m';
const YELLOW = '\u001b[33m';
const GREEN  = '\u001b[32m';
const BLUE   = '\u001b[34m';
const DIM    = '\u001b[2m';
const RESET  = '\u001b[0m';

const results = [];
let exitCode = 0;
const ok   = (m) => results.push({ l: 'ok',   m });
const warn = (m) => { results.push({ l: 'warn', m }); exitCode = Math.max(exitCode, 2); };
const fail = (m) => { results.push({ l: 'fail', m }); exitCode = 1; };
const info = (m) => results.push({ l: 'info', m });

const header = (t) => console.log(`\n${BLUE}─── ${t} ${'─'.repeat(Math.max(0, 60 - t.length))}${RESET}`);

function readJson(p) {
  try {
    if (!existsSync(p)) return null;
    let raw = readFileSync(p, 'utf8');
    // Strip // comments and /* */ comments — VS Code user settings allow them
    raw = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    return JSON.parse(raw);
  } catch (e) {
    return { _error: e.message };
  }
}

// ─── Load configs ────────────────────────────────────────────────
header('Loading Configs');
const user   = readJson(userSettingsPath);
const ws     = readJson(wsSettingsPath);
const lm     = readJson(userLmPath);

if (!user) warn(`User settings not readable at ${userSettingsPath}`);
else       ok('User settings.json loaded');
if (!ws)   info('Workspace .vscode/settings.json not present (using user defaults)');
else       ok('Workspace .vscode/settings.json loaded');
if (!lm)   warn('User chatLanguageModels.json not readable');
else       ok('User chatLanguageModels.json loaded');
if (!existsSync(agentsPath)) warn('AGENTS.md missing in workspace root');
else                          ok('AGENTS.md present in workspace root');

// ─── Chat agent parallelism (the #1 V8 killer) ─────────────────
header('Agent Parallelism (V8 Safety)');
const uMax = user?.['chat.agent.maxRequests']           ?? ws?.['chat.agent.maxRequests'];
const uPar = user?.['chat.agent.maxRequestParallelism'] ?? ws?.['chat.agent.maxRequestParallelism'];

if (uPar === undefined) {
  warn('chat.agent.maxRequestParallelism is not set. Default is too aggressive for V8. Set to 8.');
} else if (uPar > 32) {
  fail(`chat.agent.maxRequestParallelism = ${uPar} WILL OOM V8. Set to <= 16. Recommended: 8 (= CPU cores).`);
} else if (uPar > 16) {
  warn(`chat.agent.maxRequestParallelism = ${uPar} is high. Recommended: 8 (CPU cores).`);
} else {
  ok(`chat.agent.maxRequestParallelism = ${uPar} (V8-safe)`);
}

if (uMax === undefined) {
  warn('chat.agent.maxRequests is not set. Recommended: 1500.');
} else if (uMax > 5000) {
  warn(`chat.agent.maxRequests = ${uMax} is very high. Recommended: 1500.`);
} else {
  ok(`chat.agent.maxRequests = ${uMax}`);
}

// ─── Thinking / retry / cancel ───────────────────────────────────
header('Agent Stability Flags');
for (const key of ['chat.agent.thinkingBudget', 'chat.agent.runCancelable']) {
  const v = user?.[key] ?? ws?.[key];
  if (v === undefined) warn(`${key} not set`);
  else                 ok(`${key} = ${typeof v === 'string' ? v : JSON.stringify(v)}`);
}

const retry = user?.['chat.agent.retryOnError'] ?? ws?.['chat.agent.retryOnError'];
if (!retry) warn('chat.agent.retryOnError not set — transient errors will fail hard.');
else        ok(`chat.agent.retryOnError = ${JSON.stringify(retry)}`);

// ─── Utility / agent model routing ──────────────────────────────
header('Model Routing');
const utilModel      = user?.['chat.utilityModel']      ?? ws?.['chat.utilityModel'];
const utilSmallModel = user?.['chat.utilitySmallModel'] ?? ws?.['chat.utilitySmallModel'];
const agentModel     = user?.['chat.agent.model']       ?? ws?.['chat.agent.model'];
const fallbackModel  = user?.['chat.agent.fallbackModel']?? ws?.['chat.agent.fallbackModel'];

if (utilModel) ok(`utilityModel = ${utilModel}`); else warn('chat.utilityModel not set');
if (utilSmallModel) ok(`utilitySmallModel = ${utilSmallModel}`);
else warn('chat.utilitySmallModel not set');
if (utilSmallModel && utilSmallModel === utilModel) {
  warn('chat.utilitySmallModel == chat.utilityModel. Use a smaller/faster model for titles & labels.');
}
if (agentModel) ok(`agent.model = ${agentModel}`); else warn('chat.agent.model not set');
if (fallbackModel) ok(`agent.fallbackModel = ${fallbackModel}`);
else warn('chat.agent.fallbackModel not set — no fallback if primary fails');

// ─── Tool auto-approval / YOLO ──────────────────────────────────
header('Tool Auto-Approval (YOLO)');
const yoloKeys = [
  'chat.tools.global.autoApprove',
  'chat.permissions.default',
  'chat.autopilot.enabled',
  'chat.tools.terminal.autoApprove',
  'chat.tools.urls.autoApprove',
];
for (const k of yoloKeys) {
  const v = user?.[k] ?? ws?.[k];
  if (v === undefined) warn(`${k} not set`);
  else                 ok(`${k} = ${typeof v === 'object' ? JSON.stringify(v) : v}`);
}

// ─── Network filter ─────────────────────────────────────────────
header('Network Policy');
const nf = user?.['chat.agent.networkFilter'] ?? ws?.['chat.agent.networkFilter'];
const allowed = user?.['chat.agent.allowedNetworkDomains'] ?? ws?.['chat.agent.allowedNetworkDomains'];
if (nf === false) ok('chat.agent.networkFilter = false (open)');
else if (nf === undefined) info('chat.agent.networkFilter not set (default may be restrictive)');
else warn(`chat.agent.networkFilter = ${nf}`);
if (Array.isArray(allowed)) ok(`allowedNetworkDomains = ${JSON.stringify(allowed)}`);

// ─── Hook paths ─────────────────────────────────────────────────
header('Hook Locations');
const hookLocs = user?.['chat.hookFilesLocations'] ?? ws?.['chat.hookFilesLocations'];
if (hookLocs && typeof hookLocs === 'object') {
  for (const [loc, enabled] of Object.entries(hookLocs)) {
    if (enabled) info(`hook: ${loc} (enabled)`);
  }
  ok('chat.hookFilesLocations configured');
} else {
  warn('chat.hookFilesLocations not set');
}

// ─── chatLanguageModels.json integrity ──────────────────────────
header('Custom Model Provider (chatLanguageModels.json)');
if (lm) {
  const providers = Array.isArray(lm) ? lm : [lm];
  for (const p of providers) {
    if (!p.name) continue;
    info(`provider: ${p.name} (vendor=${p.vendor || '?'})`);
    if (p.vendor === 'customendpoint' && Array.isArray(p.models)) {
      for (const m of p.models) {
        const ctx = m.maxInputTokens || 0;
        if (ctx >= 500000) info(`  model ${m.id} (ctx=${ctx}, tool=${!!m.toolCalling}, vision=${!!m.vision})`);
        else               ok(`  model ${m.id} (ctx=${ctx}, tool=${!!m.toolCalling}, vision=${!!m.vision})`);
      }
    }
  }
  const custom = providers.find((p) => p.vendor === 'customendpoint');
  if (!custom) warn('No customendpoint provider registered in chatLanguageModels.json');
  else {
    const ids   = (custom.models || []).map((m) => m.id);
    const names = (custom.models || []).map((m) => m.name);
    // Helper: normalize "Name (vendor)" OR "vendor/id" to bare id used in chatLanguageModels.json
    const toId = (s) => {
      if (!s) return '';
      if (s.includes('/')) return s.split('/').slice(1).join('/');
      // "Name (vendor)" → match by display name
      const m = s.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
      if (m) {
        const disp = m[1].trim();
        const idx = names.findIndex((n) => n === disp);
        if (idx >= 0) return ids[idx];
      }
      return s;
    };
    if (agentModel) {
      const id = toId(agentModel);
      if (ids.includes(id)) ok(`agent.model "${id}" is registered in customendpoint provider`);
      else warn(`agent.model "${agentModel}" → id "${id}" NOT found in customendpoint provider. Add it to chatLanguageModels.json.`);
    }
    if (utilSmallModel) {
      const id = toId(utilSmallModel);
      if (ids.includes(id)) ok(`utilitySmallModel "${id}" is registered in customendpoint provider`);
      else warn(`utilitySmallModel "${utilSmallModel}" → id "${id}" NOT found in customendpoint provider. Add it to chatLanguageModels.json.`);
    }
  }
}

// ─── Render ─────────────────────────────────────────────────────
console.log(`\n${BLUE}─── Results ${'─'.repeat(53)}${RESET}\n`);
for (const r of results) {
  const sym = r.l === 'ok' ? `${GREEN}✓${RESET}` : r.l === 'warn' ? `${YELLOW}!${RESET}` : r.l === 'info' ? `${DIM}·${RESET}` : `${RED}✗${RESET}`;
  console.log(`  ${sym} ${r.m}`);
}
console.log(`\n${BLUE}─── Summary ${'─'.repeat(52)}${RESET}`);
if (exitCode === 0) console.log(`${GREEN}  ✓ Copilot/agentic config is healthy.${RESET}\n`);
else if (exitCode === 1) console.log(`${RED}  ✗ Critical issues — fix before running agentic sessions.${RESET}\n`);
else console.log(`${YELLOW}  ! Warnings only — config is functional but suboptimal.${RESET}\n`);

process.exit(exitCode);
