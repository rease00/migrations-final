#!/usr/bin/env node
// scripts/apply-node-env.mjs
// Forks a child process that inherits NODE_OPTIONS / UV_THREADPOOL_SIZE
// / NODE_NO_WARNINGS. Use this to run ad-hoc commands with the
// workspace's V8 tuning without modifying your shell profile.
//
// Usage:
//   node scripts/apply-node-env.mjs <command> [args...]
//   npm run env:apply -- <command> [args...]
//   npm run env:apply -- node --version
//   npm run env:apply -- npm run dev:frontend

import { spawn } from 'node:child_process';
import process from 'node:process';

const [, , ...rest] = process.argv;

if (rest.length === 0) {
  process.stderr.write('Usage: node scripts/apply-node-env.mjs <command> [args...]\n');
  process.exit(2);
}

const env = {
  ...process.env,
  NODE_OPTIONS:       '--max-old-space-size=8192 --max-semi-space-size=128',
  UV_THREADPOOL_SIZE: '16',
  NODE_NO_WARNINGS:   '1',
};

const [cmd, ...args] = rest;
const child = spawn(cmd, args, { stdio: 'inherit', env, shell: process.platform === 'win32' });

child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else        process.exit(code ?? 0);
});
child.on('error', (err) => {
  process.stderr.write(`Failed to spawn ${cmd}: ${err.message}\n`);
  process.exit(1);
});
