import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const studioTypesPath = fileURLToPath(new URL('../src/app/workspace/studioTypes.ts', import.meta.url));

describe('MainApp dev session contract', () => {
  it('defines the dev session heartbeat endpoint and configuration parameters', () => {
    const source = readFileSync(studioTypesPath, 'utf-8');

    expect(source).toContain("DEV_SESSION_HEARTBEAT_ENDPOINT = '/api/dev/session';");
    expect(source).toContain("DEV_SESSION_HEARTBEAT_INTERVAL_MS = 15000;");
  });
});
