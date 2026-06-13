import { describe, it, expect } from 'vitest';

// Basic billing API contract tests
describe('Billing API', () => {
  it('validates checkout session schema', async () => {
    const { CheckoutSessionSchema } = await import('../src/server/validation/requestSchemas');

    // Missing required planKey should throw
    expect(() => CheckoutSessionSchema.parse({})).toThrow();

    // Valid checkout session
    const result = CheckoutSessionSchema.parse({
      planKey: 'pro',
      cycle: 'monthly',
    });
    expect(result.planKey).toBe('pro');
    expect(result.cycle).toBe('monthly');
  });

  it('validates coupon redeem schema', async () => {
    const { CouponRedeemSchema } = await import('../src/server/validation/requestSchemas');

    // Missing code should throw
    expect(() => CouponRedeemSchema.parse({})).toThrow();

    // Valid coupon
    const result = CouponRedeemSchema.parse({ code: 'LAUNCH2025' });
    expect(result.code).toBe('LAUNCH2025');
  });

  it('validates wallet convert schema', async () => {
    const { WalletConvertSchema } = await import('../src/server/validation/requestSchemas');

    // Missing amount should throw
    expect(() => WalletConvertSchema.parse({})).toThrow();

    // Valid convert from VF to VC
    const result = WalletConvertSchema.parse({
      amount: 1000,
      sourceCurrency: 'VF',
      targetCurrency: 'VC',
    });
    expect(result.amount).toBe(1000);
    expect(result.sourceCurrency).toBe('VF');
  });

  it('rejects invalid plan keys', async () => {
    const { CheckoutSessionSchema } = await import('../src/server/validation/requestSchemas');

    expect(() =>
      CheckoutSessionSchema.parse({ planKey: 'enterprise', cycle: 'monthly' })
    ).toThrow();

    expect(() =>
      CheckoutSessionSchema.parse({ planKey: 'free', cycle: 'weekly' })
    ).toThrow();
  });

  it('rejects excessively large wallet conversions', async () => {
    const { WalletConvertSchema } = await import('../src/server/validation/requestSchemas');

    expect(() =>
      WalletConvertSchema.parse({
        amount: 9_999_999,
        sourceCurrency: 'VF',
        targetCurrency: 'VC',
      })
    ).toThrow();
  });
});
