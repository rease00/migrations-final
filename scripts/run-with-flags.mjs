#!/usr/bin/env node
// scripts/run-with-flags.mjs
// Like `apply-node-env`, but routes through npm so workspace scripts
// (dev, build, test) are still discoverable.
//
// Usage:
//   npm run with:flags -- run dev
//   npm run with:flags -- run build
//   npm run with:flags -- exec vitest run
//   npm run with:flags -- run doctor

import { spawn } from 'node:child_process';
import process from 'node:process';

const [, , ...rest] = process.argv;

if (rest.length === 0) {
  process.stderr.write('Usage: npm run with:flags -- <npm-subcommand> [args...]\n');
  process.stderr.write('Example: npm run with:flags -- run dev\n');
  process.exit(2);
}

const env = {
  ...process.env,
  NODE_OPTIONS:       '--max-old-space-size=8192 --max-semi-space-size=128',
  UV_THREADPOOL_SIZE: '16',
  NODE_NO_WARNINGS:   '1',
};

const child = spawn('npm', ['--silent', ...rest], {
  stdio: 'inherit',
  env,
  shell: process.platform === 'win32',
});

child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else        process.exit(code ?? 0);
});
child.on('error', (err) => {
  process.stderr.write(`Failed to spawn npm: ${err.message}\n`);
  process.exit(1);
});
