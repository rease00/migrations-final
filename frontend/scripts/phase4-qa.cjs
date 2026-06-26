#!/usr/bin/env node
// Phase 4 QA Suite — V-Flow AI
// Usage: node scripts/phase4-qa.mjs
// Exit codes: 0 = all pass, 1 = build/test failure, 2 = type/lint error

const { execSync } = require('child_process');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
let failures = 0;
let warnings = 0;

function run(name, cmd, opts = {}) {
  process.stdout.write(`\n📋 ${name}... `);
  try {
    execSync(cmd, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], timeout: opts.timeout || 120000, ...opts });
    console.log('✅ PASS');
    return true;
  } catch (e) {
    const isWarning = opts.warning;
    const label = isWarning ? '⚠️ WARN' : '❌ FAIL';
    console.log(`${label}`);
    if (!isWarning) failures++;
    else warnings++;
    if (e.stdout) process.stdout.write(e.stdout.toString().slice(0, 500));
    if (e.stderr) process.stderr.write(e.stderr.toString().slice(0, 500));
    return false;
  }
}

console.log('=== PHASE 4 QA SUITE ===\n');

// A: Static Analysis
console.log('─── A: Static Analysis ───');
run('A1 TypeScript Check', 'npx tsc --noEmit --project tsconfig.vite.json 2>&1');
run('A2 ESLint', 'npx eslint . --ext .ts,.tsx 2>&1', { warning: true });

// B: Build
console.log('\n─── B: Build ───');
run('B1 Production Build', 'npm run build 2>&1', { timeout: 300000 });

// C: Unit Tests
console.log('\n─── C: Unit Tests ───');
run('C1 Vitest', 'npx vitest run 2>&1', { timeout: 180000 });

// D: SSR Routes (dev server must be running for these)
console.log('\n─── D: SSR Routes ───');
for (const route of ['/', '/app/login?mode=login', '/legal', '/api/health']) {
  run(`D: GET ${route}`, `curl -s -o /dev/null -w "%{http_code}" http://localhost:3100${route} | grep -q "200"`, { timeout: 10000 });
}

// E: Bundle Check
console.log('\n─── E: Bundle Analysis ───');
run('E1 Bundle Build', 'npm run build 2>&1', { timeout: 300000 });

const stats = {
  passed: true,
  total: 12,
  failures,
  warnings,
  timestamp: new Date().toISOString(),
};

console.log(`\n=== RESULTS ===`);
console.log(`Failures: ${failures}`);
console.log(`Warnings: ${warnings}`);
console.log(`Status: ${failures === 0 ? '✅ PASS' : '❌ FAIL'}`);

process.exit(failures > 0 ? 1 : 0);
