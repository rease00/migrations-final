import { spawnSync } from 'node:child_process';
import path from 'node:path';

import fs from 'node:fs';

const requestedProfile = String(process.argv[2] || '').trim().toLowerCase();
const hasExplicitProfile = requestedProfile === 'launch' || requestedProfile === 'md' || requestedProfile === 'full';
const profile = hasExplicitProfile ? requestedProfile : 'launch';
const extraArgs = process.argv.slice(hasExplicitProfile ? 3 : 2);
let command = path.resolve(
  process.cwd(),
  'node_modules',
  '.bin',
  process.platform === 'win32' ? 'playwright.cmd' : 'playwright'
);

if (!fs.existsSync(command)) {
  command = path.resolve(
    process.cwd(),
    '..',
    'node_modules',
    '.bin',
    process.platform === 'win32' ? 'playwright.cmd' : 'playwright'
  );
}

const result = spawnSync(process.platform === 'win32' ? `"${command}"` : command, ['test', ...extraArgs], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  windowsVerbatimArguments: true,
  env: {
    ...process.env,
    PLAYWRIGHT_SMOKE_PROFILE: profile,
  },
});

if (result.error) {
  console.error(result.error);
}

if (typeof result.status === 'number') {
  process.exit(result.status);
}

process.exit(1);
