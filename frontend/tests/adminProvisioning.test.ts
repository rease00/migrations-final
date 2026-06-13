import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveAdminProvisioningHint } from '../src/shared/auth/adminProvisioning';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('admin provisioning hints', () => {
  it('surfaces a seed hint for an unseeded allowlisted admin login', () => {
    vi.stubEnv('VITE_ADMIN_LOGIN_EMAIL', 'admin1@v-flow-ai.local');

    const hint = resolveAdminProvisioningHint('admin1@v-flow-ai.local', 'auth/user-not-found');

    expect(hint).toContain('admin account has not been seeded yet');
  });

  it('does not hint for wrong-password failures', () => {
    vi.stubEnv('VITE_ADMIN_LOGIN_EMAIL', 'admin1@v-flow-ai.local');

    const hint = resolveAdminProvisioningHint('admin1@v-flow-ai.local', 'auth/wrong-password');

    expect(hint).toBeNull();
  });

  it('ignores non-admin emails', () => {
    vi.stubEnv('VITE_ADMIN_LOGIN_EMAIL', 'admin1@v-flow-ai.local');

    const hint = resolveAdminProvisioningHint('user@example.com', 'auth/user-not-found');

    expect(hint).toBeNull();
  });

  it('accepts the browser-safe admin allowlist envs', () => {
    vi.stubEnv('VITE_ADMIN_EMAIL_ALLOWLIST', 'admin2@v-flow-ai.local');

    const hint = resolveAdminProvisioningHint('admin2@v-flow-ai.local', 'auth/user-not-found');

    expect(hint).toContain('admin account has not been seeded yet');
  });
});
