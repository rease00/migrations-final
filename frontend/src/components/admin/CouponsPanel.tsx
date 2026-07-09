import React, { useState, useMemo } from 'react';
import { Ticket, Loader2 } from 'lucide-react';
import { useManagedTabs } from '@/shared/ui/tabs';

export type CouponKind = 'wallet_credit' | 'subscription_discount';
export type CouponPolicy = 'single_global' | 'single_per_user' | 'max_redemptions';

export interface CouponPlanDraftRow {
  id: string;
  plan: string;
  percentOff: string;
  amountOffInr: string;
}

export interface CouponsPanelProps {
  canCouponsRead: boolean;
  canCouponsWrite: boolean;
  coupons: any[];
  isLoadingCoupons: boolean;
  isSaving: string;
  withSaving: <T>(key: string, fn: () => Promise<T>) => Promise<T>;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
  createAdminCoupon: (coupon: any) => Promise<any>;
  generateAdminCouponCode: (options: { length: number }) => Promise<string>;
  patchAdminCoupon: (couponId: string, patch: any) => Promise<any>;
  reloadCouponsSafely: () => Promise<void>;
}

const createCouponPlanDraftRow = (plan = '', percentOff = '20', amountOffInr = '100'): CouponPlanDraftRow => ({
  id: `row_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
  plan,
  percentOff,
  amountOffInr,
});

const asNumber = (value: unknown): number => {
  const next = Number(value || 0);
  return Number.isFinite(next) ? next : 0;
};

const formatDate = (value?: string | null): string => {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '-';
  return parsed.toLocaleString();
};

const normalizeType = (couponType?: string): CouponKind =>
  String(couponType || '').toLowerCase() === 'subscription_discount' ? 'subscription_discount' : 'wallet_credit';

export const CouponsPanel: React.FC<CouponsPanelProps> = ({
  canCouponsRead,
  canCouponsWrite,
  coupons,
  isLoadingCoupons,
  isSaving,
  withSaving,
  onToast,
  createAdminCoupon,
  generateAdminCouponCode,
  patchAdminCoupon,
  reloadCouponsSafely,
}) => {
  const [couponTab, setCouponTab] = useState<CouponKind>('wallet_credit');
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponCredit, setNewCouponCredit] = useState('1000');
  const [newCouponPolicy, setNewCouponPolicy] = useState<CouponPolicy>('single_per_user');
  const [newCouponUsageLimit, setNewCouponUsageLimit] = useState('1');
  const [newCouponExpiry, setNewCouponExpiry] = useState('');
  const [newCouponNote, setNewCouponNote] = useState('');
  const [newCouponDiscountType, setNewCouponDiscountType] = useState<'percent' | 'fixed_inr'>('percent');
  const [couponPlanRows, setCouponPlanRows] = useState<CouponPlanDraftRow[]>(() => [
    createCouponPlanDraftRow('starter', '15', '80'),
    createCouponPlanDraftRow('pro', '20', '120'),
  ]);

  const couponTabIds: CouponKind[] = ['wallet_credit', 'subscription_discount'];

  const couponTabs = useManagedTabs({
    items: couponTabIds.map((id) => ({ id })),
    activeId: couponTab,
    onChange: setCouponTab,
    label: 'Coupon types',
    idBase: 'admin-coupon-types',
  });

  const sanitizePlanToken = (value: string): string =>
    value.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');

  const updateCouponPlanRow = (rowId: string, patch: Partial<Omit<CouponPlanDraftRow, 'id'>>) => {
    setCouponPlanRows((previous) =>
      previous.map((row) => (row.id === rowId ? { ...row, ...patch } : row))
    );
  };

  const addCouponPlanRow = (plan = '') => {
    const safePlan = sanitizePlanToken(plan);
    setCouponPlanRows((previous) => {
      if (safePlan && previous.some((row) => sanitizePlanToken(row.plan) === safePlan)) return previous;
      return [...previous, createCouponPlanDraftRow(safePlan, '20', '100')];
    });
  };

  const removeCouponPlanRow = (rowId: string) => {
    setCouponPlanRows((previous) => {
      if (previous.length <= 1) return previous;
      return previous.filter((row) => row.id !== rowId);
    });
  };

  const notifyError = (error: unknown, fallback: string) => {
    const message = String((error as { message?: string })?.message || fallback);
    onToast(message, 'error');
  };

  const hydrateGeneratedCouponCode = async () => {
    try {
      const code = await generateAdminCouponCode({ length: 12 });
      const normalized = String(code || '').trim().toUpperCase();
      if (normalized) setNewCouponCode(normalized);
      return normalized;
    } catch (error: unknown) {
      notifyError(error, 'Failed to generate coupon code.');
      return '';
    }
  };

  const handleCreateCoupon = async () => {
    if (!canCouponsWrite) {
      onToast('Missing coupons.write permission.', 'info');
      return;
    }
    let code = newCouponCode.trim().toUpperCase();
    if (!code) {
      code = await hydrateGeneratedCouponCode();
    }
    if (!code) {
      onToast('Coupon code is required.', 'info');
      return;
    }

    const payload: Record<string, unknown> = {
      code,
      couponType: couponTab,
      usagePolicy: newCouponPolicy,
      usageLimit: Math.max(1, Math.floor(Number(newCouponUsageLimit) || 1)),
      expiresAt: newCouponExpiry.trim() ? newCouponExpiry.trim() : undefined,
      note: newCouponNote.trim() ? newCouponNote.trim() : undefined,
      active: true,
    };
    if (couponTab === 'wallet_credit') {
      const creditVf = Math.max(1, Math.floor(Number(newCouponCredit) || 0));
      payload.creditVf = creditVf;
    } else {
      payload.discountType = newCouponDiscountType;
      const planDiscountMap = new Map<
        string,
        { plan: string; discountType: 'percent' | 'fixed_inr'; percentOff?: number; amountOffInr?: number }
      >();
      couponPlanRows.forEach((row) => {
        const safePlan = sanitizePlanToken(row.plan);
        if (!safePlan) return;
        if (newCouponDiscountType === 'percent') {
          const percentOff = Math.max(0.01, Math.min(100, Number(row.percentOff) || 0));
          planDiscountMap.set(safePlan, { plan: safePlan, discountType: 'percent', percentOff });
          return;
        }
        const amountOffInr = Math.max(1, Math.floor(Number(row.amountOffInr) || 0));
        planDiscountMap.set(safePlan, { plan: safePlan, discountType: 'fixed_inr', amountOffInr });
      });
      const planDiscounts = Array.from(planDiscountMap.values());
      if (!planDiscounts.length) {
        onToast('Select at least one plan and discount.', 'info');
        return;
      }
      payload.appliesToPlans = planDiscounts.map((entry) => entry.plan);
      payload.planDiscounts = planDiscounts;
      const primaryPlanDiscount = planDiscounts.find((entry) => entry.plan === 'pro') || planDiscounts[0];
      if (!primaryPlanDiscount) {
        onToast('Add at least one plan discount.', 'info');
        return;
      }
      if (primaryPlanDiscount.discountType === 'percent') {
        payload.percentOff = Number(primaryPlanDiscount.percentOff || 0);
      } else {
        payload.amountOffInr = Math.max(1, Math.floor(Number(primaryPlanDiscount.amountOffInr || 0)));
      }
    }

    await withSaving('coupon_create', async () => {
      await createAdminCoupon(payload as any);
      setNewCouponExpiry('');
      setNewCouponNote('');
      onToast('Coupon created.', 'success');
      await reloadCouponsSafely();
      await hydrateGeneratedCouponCode();
    });
  };

  const filteredCoupons = useMemo(
    () => coupons.filter((coupon) => normalizeType(coupon.couponType) === couponTab),
    [coupons, couponTab]
  );

  return (
    <section className="rounded-2xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-4 shadow-[var(--vf-shadow-soft)]">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-[color:var(--vf-text)]">
          <Ticket size={16} className="text-[color:var(--vf-accent-primary)]" />
          Coupons
        </div>
        <div className="inline-flex rounded-lg border border-[color:var(--vf-border)]/40 p-0.5" {...couponTabs.listProps}>
          <button
            {...couponTabs.getTabProps('wallet_credit')}
            className={`rounded px-2 py-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--vf-accent-primary)]/50 ${
              couponTab === 'wallet_credit' ? 'border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)]' : 'text-[color:var(--vf-text-muted)]'
            }`}
          >
            Wallet
          </button>
          <button
            {...couponTabs.getTabProps('subscription_discount')}
            className={`rounded px-2 py-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--vf-accent-primary)]/50 ${
              couponTab === 'subscription_discount' ? 'border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)]' : 'text-[color:var(--vf-text-muted)]'
            }`}
          >
            Subscription
          </button>
        </div>
      </div>
      <div {...couponTabs.getPanelProps(couponTab)}>
        {!canCouponsRead ? (
          <div className="rounded-xl border border-[color:var(--vf-accent-warning)]/30 bg-[color:var(--vf-accent-warning)]/10 p-3 text-xs text-[color:var(--vf-accent-warning)]">
            Missing `coupons.read` permission.
          </div>
        ) : (
          <>
            {canCouponsWrite && (
              <div className="grid gap-2">
                <div className="grid grid-cols-3 gap-2">
                  <input
                    value={newCouponCode}
                    onChange={(event) => setNewCouponCode(event.target.value)}
                    placeholder="Code"
                    className="col-span-2 h-9 rounded-lg border border-[color:var(--vf-border)]/40 px-2.5 text-xs"
                  />
                  <button
                    onClick={() => {
                      void withSaving('coupon_generate', async () => {
                        await hydrateGeneratedCouponCode();
                      });
                    }}
                    className="h-9 rounded-lg border border-[color:var(--vf-border)]/40 px-2 text-xs font-semibold text-[color:var(--vf-text)]"
                  >
                    Auto Code
                  </button>
                </div>
                {couponTab === 'wallet_credit' ? (
                  <input
                    value={newCouponCredit}
                    onChange={(event) => setNewCouponCredit(event.target.value)}
                    placeholder="Credit VF"
                    className="h-9 rounded-lg border border-[color:var(--vf-border)]/40 px-2.5 text-xs"
                  />
                ) : (
                  <div className="grid gap-2">
                    <select
                      value={newCouponDiscountType}
                      onChange={(event) => setNewCouponDiscountType(event.target.value as 'percent' | 'fixed_inr')}
                      className="h-9 rounded-lg border border-[color:var(--vf-border)]/40 px-2.5 text-xs"
                      title="Discount type"
                    >
                      <option value="percent">Percent</option>
                      <option value="fixed_inr">Fixed INR</option>
                    </select>
                    <div className="rounded-lg border border-[color:var(--vf-border)]/40 p-2">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-[color:var(--vf-text)]">Plan-specific discounts</div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => addCouponPlanRow('starter')}
                            className="rounded border border-[color:var(--vf-border)]/40 px-2 py-1 text-xs font-semibold text-[color:var(--vf-text)]"
                          >
                            + Starter
                          </button>
                          <button
                            type="button"
                            onClick={() => addCouponPlanRow('creator')}
                            className="rounded border border-[color:var(--vf-border)]/40 px-2 py-1 text-xs font-semibold text-[color:var(--vf-text)]"
                          >
                            + Creator
                          </button>
                          <button
                            type="button"
                            onClick={() => addCouponPlanRow('pro')}
                            className="rounded border border-[color:var(--vf-border)]/40 px-2 py-1 text-xs font-semibold text-[color:var(--vf-text)]"
                          >
                            + Pro
                          </button>
                          <button
                            type="button"
                            onClick={() => addCouponPlanRow('creator_pro')}
                            className="rounded border border-[color:var(--vf-border)]/40 px-2 py-1 text-xs font-semibold text-[color:var(--vf-text)]"
                          >
                            + Creator Pro
                          </button>
                          <button
                            type="button"
                            onClick={() => addCouponPlanRow()}
                            className="rounded border border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)] px-2 py-1 text-xs font-semibold text-[color:var(--vf-accent-primary)]"
                          >
                            + Add plan
                          </button>
                        </div>
                      </div>
                      <div className="grid gap-2">
                        {couponPlanRows.map((row) => (
                          <div key={row.id} className="grid grid-cols-12 gap-2">
                            <input
                              value={row.plan}
                              onChange={(event) => updateCouponPlanRow(row.id, { plan: event.target.value })}
                              placeholder="Plan key (starter, creator, pro, scale)"
                              className="col-span-6 h-9 rounded-lg border border-[color:var(--vf-border)]/40 px-2.5 text-xs"
                            />
                            {newCouponDiscountType === 'percent' ? (
                              <input
                                value={row.percentOff}
                                onChange={(event) => updateCouponPlanRow(row.id, { percentOff: event.target.value })}
                                placeholder="% Off"
                                className="col-span-4 h-9 rounded-lg border border-[color:var(--vf-border)]/40 px-2.5 text-xs"
                              />
                            ) : (
                              <input
                                value={row.amountOffInr}
                                onChange={(event) => updateCouponPlanRow(row.id, { amountOffInr: event.target.value })}
                                placeholder="INR Off"
                                className="col-span-4 h-9 rounded-lg border border-[color:var(--vf-border)]/40 px-2.5 text-xs"
                              />
                            )}
                            <button
                              type="button"
                              onClick={() => removeCouponPlanRow(row.id)}
                              className="col-span-2 rounded-lg border border-[color:var(--vf-border)]/40 px-2 text-xs font-semibold text-[color:var(--vf-text-muted)]"
                              disabled={couponPlanRows.length <= 1}
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={newCouponPolicy}
                    onChange={(event) => setNewCouponPolicy(event.target.value as CouponPolicy)}
                    className="h-9 rounded-lg border border-[color:var(--vf-border)]/40 px-2.5 text-xs"
                    title="Coupon policy"
                  >
                    <option value="single_global">single_global</option>
                    <option value="single_per_user">single_per_user</option>
                    <option value="max_redemptions">max_redemptions</option>
                  </select>
                  <input
                    value={newCouponUsageLimit}
                    onChange={(event) => setNewCouponUsageLimit(event.target.value)}
                    placeholder="Usage limit"
                    className="h-9 rounded-lg border border-[color:var(--vf-border)]/40 px-2.5 text-xs"
                  />
                  <input
                    value={newCouponExpiry}
                    onChange={(event) => setNewCouponExpiry(event.target.value)}
                    placeholder="Expiry ISO (optional)"
                    className="h-9 rounded-lg border border-[color:var(--vf-border)]/40 px-2.5 text-xs"
                  />
                </div>
                <input
                  value={newCouponNote}
                  onChange={(event) => setNewCouponNote(event.target.value)}
                  placeholder="Note"
                  className="h-9 rounded-lg border border-[color:var(--vf-border)]/40 px-2.5 text-xs"
                />
                <button
                  onClick={() => {
                    void handleCreateCoupon();
                  }}
                  className="h-9 rounded-lg border border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)] text-xs font-semibold text-[color:var(--vf-accent-primary)]"
                >
                  {isSaving === 'coupon_create' ? (
                    <Loader2 size={13} className="mx-auto animate-spin" />
                  ) : (
                    'Create Coupon'
                  )}
                </button>
              </div>
            )}
            <div className="mt-3 max-h-72 overflow-auto rounded-xl border border-[color:var(--vf-border)]/40">
              <table className="min-w-full text-xs">
                <thead className="sticky top-0 bg-[color:var(--vf-surface-soft)] text-[color:var(--vf-text-muted)]">
                  <tr>
                    <th className="px-2 py-2 text-left">Code</th>
                    <th className="px-2 py-2 text-left">Value</th>
                    <th className="px-2 py-2 text-left">Usage</th>
                    <th className="px-2 py-2 text-left">Expiry</th>
                    <th className="px-2 py-2 text-left">State</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoadingCoupons && (
                    <tr>
                      <td className="px-2 py-3 text-center text-[color:var(--vf-text-muted)]" colSpan={5}>
                        <Loader2 size={14} className="mx-auto animate-spin" />
                      </td>
                    </tr>
                  )}
                  {!isLoadingCoupons &&
                    filteredCoupons.map((coupon) => (
                      <tr key={coupon.id} className="border-t border-[color:var(--vf-border)]/40">
                        <td className="px-2 py-2 font-semibold text-[color:var(--vf-text)]">{coupon.code}</td>
                        <td className="px-2 py-2">
                          {normalizeType(coupon.couponType) === 'wallet_credit'
                            ? `${asNumber(coupon.creditVf).toLocaleString()} VF`
                            : (() => {
                                const planDiscounts = coupon.planDiscounts || {};
                                const planKeys = Object.keys(planDiscounts);
                                if (planKeys.length) {
                                  return planKeys
                                    .sort()
                                    .map((plan) => {
                                      const row = planDiscounts[plan] || {};
                                      if (String(row.discountType || coupon.discountType) === 'fixed_inr') {
                                        return `${plan}: INR ${asNumber(row.amountOffInr).toLocaleString()}`;
                                      }
                                      return `${plan}: ${asNumber(row.percentOff)}%`;
                                    })
                                    .join(' | ');
                                }
                                return coupon.discountType === 'fixed_inr'
                                  ? `INR ${asNumber(coupon.amountOffInr).toLocaleString()}`
                                  : `${asNumber(coupon.percentOff)}%`;
                              })()}
                        </td>
                        <td className="px-2 py-2">
                          {asNumber(coupon.redeemedCount)}
                          {asNumber(coupon.usageLimit || coupon.maxRedemptions) > 0
                            ? ` / ${asNumber(coupon.usageLimit || coupon.maxRedemptions)}`
                            : ''}
                        </td>
                        <td className="px-2 py-2">{formatDate(coupon.expiresAt)}</td>
                        <td className="px-2 py-2">
                          {canCouponsWrite ? (
                            <button
                              onClick={() => {
                                void withSaving(`coupon_toggle_${coupon.id}`, async () => {
                                  await patchAdminCoupon(coupon.id, { active: !coupon.active });
                                  await reloadCouponsSafely();
                                });
                              }}
                              className={`rounded border px-2 py-1 text-xs font-semibold ${
                                coupon.active ? 'border-[color:var(--vf-accent-success)]/30 text-[color:var(--vf-accent-success)]' : 'border-[color:var(--vf-border)]/40 text-[color:var(--vf-text-muted)]'
                              }`}
                            >
                              {coupon.active ? 'Active' : 'Inactive'}
                            </button>
                          ) : (
                            <span
                              className={`rounded border px-2 py-1 text-xs font-semibold ${
                                coupon.active ? 'border-[color:var(--vf-accent-success)]/30 text-[color:var(--vf-accent-success)]' : 'border-[color:var(--vf-border)]/40 text-[color:var(--vf-text-muted)]'
                              }`}
                            >
                              {coupon.active ? 'Active' : 'Inactive'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      {couponTabIds
        .filter((tabId) => tabId !== couponTab)
        .map((tabId) => (
          <div key={`admin-coupon-panel-${tabId}`} {...couponTabs.getPanelProps(tabId)} className="hidden" />
        ))}
    </section>
  );
};
