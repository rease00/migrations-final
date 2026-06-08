#!/usr/bin/env node
// scripts/print-node-env.mjs
// Prints shell commands that set the V8 / Libuv env vars for the
// current platform, then the user can eval the output to load them.
//
// Usage:
//   PowerShell:   npm run env:source:ps    | Invoke-Expression
//   bash/zsh:     eval "$(npm run env:source:bash --silent)"
//   Direct:       node scripts/print-node-env.mjs powershell
//                 node scripts/print-node-env.mjs bash

import process from 'node:process';

const shell = (process.argv[2] || (process.platform === 'win32' ? 'powershell' : 'bash')).toLowerCase();

const vars = {
  NODE_OPTIONS:         '--max-old-space-size=8192 --max-semi-space-size=128',
  UV_THREADPOOL_SIZE:   '16',
  NODE_NO_WARNINGS:     '1',
};

if (shell === 'powershell' || shell === 'ps1' || shell === 'pwsh') {
  // PowerShell — $env:NAME = 'value'  (works in PS Core 7+ on Windows)
  for (const [k, v] of Object.entries(vars)) {
    process.stdout.write(`$env:${k} = '${v}'\n`);
  }
  process.stdout.write(`Write-Host 'V8/Libuv env applied. Heap limit now 8 GB.'\n`);
} else if (shell === 'bash' || shell === 'sh' || shell === 'zsh') {
  // POSIX — `export NAME="value"`
  for (const [k, v] of Object.entries(vars)) {
    process.stdout.write(`export ${k}="${v}"\n`);
  }
  process.stdout.write(`echo "V8/Libuv env applied. Heap limit now 8 GB."\n`);
} else if (shell === 'cmd' || shell === 'batch') {
  for (const [k, v] of Object.entries(vars)) {
    process.stdout.write(`set ${k}=${v}\n`);
  }
} else {
  process.stderr.write(`Unknown shell: ${shell}\n`);
  process.exit(1);
}
