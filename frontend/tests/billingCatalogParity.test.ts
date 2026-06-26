import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  BILLING_PLAN_KEYS,
  BILLING_PLAN_ROWS,
  BILLING_TOKEN_PACK_KEYS,
  BILLING_TOKEN_PACK_ROWS,
  BILLING_VC_PACK_KEYS,
  BILLING_VC_PACK_ROWS,
} from '../src/features/billing/catalog';

const readText = (relativePath: string): string => readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), 'utf8');

describe('billing catalog parity', () => {
  it('keeps one canonical catalog with the expected plan and token keys', () => {
    expect(BILLING_PLAN_KEYS).toEqual(['starter', 'creator', 'pro', 'scale']);
    expect(BILLING_TOKEN_PACK_KEYS).toEqual(['pack1', 'pack2', 'pack3', 'pack4', 'pack5', 'pack6']);
    expect(BILLING_VC_PACK_KEYS).toEqual(['starter', 'standard', 'growth', 'pro', 'scale']);
    expect(BILLING_PLAN_ROWS.map((row) => row.name)).toEqual(['Starter', 'Creator', 'Pro', 'Scale']);
    expect(BILLING_PLAN_ROWS.map((row) => row.firstCycleInr)).toEqual([249, 1499, 2999, 4999]);
    expect(BILLING_PLAN_ROWS.map((row) => row.recurringInr)).toEqual([450, 1424, 2849, 4749]);
    expect(BILLING_TOKEN_PACK_ROWS.map((row) => row.label)).toEqual(['Mini', 'Starter', 'Boost', 'Power', 'Pro Pack', 'Scale Pack']);
    expect(BILLING_VC_PACK_ROWS.map((row) => row.label)).toEqual(['Starter', 'Standard', 'Growth', 'Pro', 'Scale']);
    expect(BILLING_VC_PACK_ROWS.map((row) => row.vc)).toEqual([55, 200, 500, 1500, 2600]);
    expect(BILLING_VC_PACK_ROWS.map((row) => row.priceInr)).toEqual([110, 400, 1000, 3000, 5000]);
  });

  it('routes public billing page through BillingCenter', () => {
    const publicBillingPageSource = readText('../src/features/billing/PublicBillingPage.tsx');
    expect(publicBillingPageSource).toContain("from './center'");
    expect(publicBillingPageSource).toContain('mode="public"');
  });

  it('routes app billing page through BillingCenter', () => {
    const appBillingSource = readText('../src/features/billing/AppBillingPage.tsx');
    expect(appBillingSource).toContain("from './PremiumBillingPage'");
  });
});
