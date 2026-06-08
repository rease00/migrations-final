#!/usr/bin/env node
// scripts/doctor-node.mjs
// Verifies the Node.js / V8 / Libuv environment is correctly tuned for
// agentic workloads (parallel sub-agents, large contexts, long sessions).
//
// Usage:  npm run doctor:node
// Exits 0 on green, 1 on red, 2 on yellow (warnings only).

import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import v8 from 'node:v8';
import os from 'node:os';
import { execSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');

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
function _strip(msg)             { return String(msg).replace(/\u001b\[[0-9;]*m/g, ''); }

function header(text) {
  console.log(`\n${BLUE}─── ${text} ${'─'.repeat(Math.max(0, 60 - text.length))}${RESET}`);
}

const v = process.versions;
const heap = v8.getHeapStatistics();
const totalMemGB = (os.totalmem() / 1073741824).toFixed(1);
const heapMB = (heap.heap_size_limit / 1048576).toFixed(0);
const cores = os.cpus().length;

// ─── 1. Node / V8 / OS ────────────────────────────────────────────
header('Node / V8 / OS');
console.log(`${DIM}Node  ${v.node}   V8  ${v.v8}   UV  ${v.uv}   OpenSSL  ${v.openssl}${RESET}`);
console.log(`${DIM}OS  ${os.platform()} ${os.arch()}   Cores  ${cores}   RAM  ${totalMemGB} GB   V8 heap  ${heapMB} MB${RESET}\n`);

const nodeMajor = parseInt(v.node.split('.')[0], 10);
if (nodeMajor >= 20 && nodeMajor < 23) {
  ok(`Node ${v.node} is within engines range (>=20 <23)`);
} else {
  fail(`Node ${v.node} is OUTSIDE engines range. Expected 20.x or 22.x. Update .nvmrc and reinstall.`);
}

// ─── 2. V8 heap limit ─────────────────────────────────────────────
header('V8 Heap (--max-old-space-size)');
const minHeap = 6144; // 6 GB minimum recommended for agentic workloads
const actualHeap = parseInt(heapMB, 10);
if (actualHeap >= minHeap) {
  ok(`V8 heap = ${heapMB} MB (>= ${minHeap} MB recommended)`);
} else if (actualHeap >= 4096) {
  warn(`V8 heap = ${heapMB} MB. Recommended >= ${minHeap} MB. Set NODE_OPTIONS=--max-old-space-size=8192 in .npmrc.`);
} else {
  fail(`V8 heap = ${heapMB} MB. CRITICAL: agentic workloads will OOM. Set NODE_OPTIONS=--max-old-space-size=8192 in .npmrc and reload shell.`);
}

const nodeOpts = process.env.NODE_OPTIONS || '';
if (nodeOpts.includes('--max-old-space-size=8192')) ok(`NODE_OPTIONS includes --max-old-space-size=8192`);
else if (nodeOpts.includes('--max-old-space-size=')) warn(`NODE_OPTIONS has a custom heap (${nodeOpts.match(/--max-old-space-size=\d+/)?.[0]}). 8192 recommended.`);
else warn(`NODE_OPTIONS does not set --max-old-space-size. Add to .npmrc for shell-wide effect.`);

// ─── 3. Libuv thread pool ────────────────────────────────────────
header('Libuv Thread Pool (UV_THREADPOOL_SIZE)');
const uvThreads = parseInt(process.env.UV_THREADPOOL_SIZE || '4', 10);
if (uvThreads >= 8) {
  ok(`UV_THREADPOOL_SIZE = ${uvThreads} (>= 8 recommended)`);
} else {
  warn(`UV_THREADPOOL_SIZE = ${uvThreads}. With ${cores} cores, set to 8 or 16 in .npmrc for better I/O parallelism.`);
}

// ─── 4. Pinned versions ──────────────────────────────────────────
header('Pinned Versions');
for (const f of ['.nvmrc', '.node-version']) {
  const p = resolve(root, f);
  if (!existsSync(p)) {
    warn(`${f} missing. Create it with: echo ${v.node} > ${f}`);
  } else {
    const ver = readFileSync(p, 'utf8').trim();
    if (ver !== v.node) {
      warn(`${f} pins ${ver} but running ${v.node}. Run: nvm use`);
    } else {
      ok(`${f} = ${ver} (matches running Node)`);
    }
  }
}

// ─── 5. engines field ────────────────────────────────────────────
header('package.json engines');
try {
  const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
  if (pkg.engines?.node) {
    if (pkg.engines.node.includes('<23') && pkg.engines.node.includes('>=20')) {
      ok(`engines.node = "${pkg.engines.node}" (correct range)`);
    } else {
      warn(`engines.node = "${pkg.engines.node}" — should be ">=20.0.0 <23.0.0"`);
    }
  } else {
    warn('engines.node is missing in package.json');
  }
} catch (e) {
  fail(`Cannot read package.json: ${e.message}`);
}

// ─── 6. Tool availability ────────────────────────────────────────
header('Tool Availability');
for (const cmd of ['git', 'npm', 'node', 'npx']) {
  try {
    const out = execSync(`${cmd} --version`, { encoding: 'utf8' }).trim();
    ok(`${cmd} → ${out}`);
  } catch {
    fail(`${cmd} not found in PATH`);
  }
}

// ─── Render results ──────────────────────────────────────────────
console.log(`\n${BLUE}─── Results ${'─'.repeat(53)}${RESET}\n`);
for (const r of results) {
  const sym = r.l === 'ok' ? `${GREEN}✓${RESET}` : r.l === 'warn' ? `${YELLOW}!${RESET}` : r.l === 'info' ? `${DIM}·${RESET}` : `${RED}✗${RESET}`;
  console.log(`  ${sym} ${r.m}`);
}

console.log(`\n${BLUE}─── Summary ${'─'.repeat(52)}${RESET}`);
if (exitCode === 0) console.log(`${GREEN}  ✓ Node/V8 environment is healthy.${RESET}\n`);
else if (exitCode === 1) console.log(`${RED}  ✗ Critical issues — fix before running agentic sessions.${RESET}\n`);
else console.log(`${YELLOW}  ! Warnings only — environment is functional but suboptimal.${RESET}\n`);

process.exit(exitCode);
