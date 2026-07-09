/**
 * AdminBillingPage.tsx
 *
 * Billing Operations tab — view subscriptions, invoices, payment history,
 * and manage Razorpay billing lifecycle.
 */

import React, { useState, useCallback, useEffect } from 'react';
import { useAdminPermissions } from '../context/AdminPermissionContext';
import { useManagedTabs } from '@/shared/ui/tabs';
import {
  fetchAdminSubscriptions,
  fetchAdminInvoices,
  fetchAdminPayments,
  cancelAdminSubscription,
  refundAdminPayment,
  fetchAdminKycRecords,
} from '@/services/adminService';
import { asNumber, formatDate, formatInr } from '@/components/adminPanelHelpers';

interface AdminBillingPageProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
}

export const AdminBillingPage: React.FC<AdminBillingPageProps> = ({
  adminApiBaseUrl,
  onToast,
}) => {
  const perms = useAdminPermissions();
  const [billingView, setBillingView] = useState<'subscriptions' | 'invoices' | 'payments' | 'kyc'>('subscriptions');

  // Subscriptions
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [isLoadingSubscriptions, setIsLoadingSubscriptions] = useState(false);

  // Invoices
  const [invoices, setInvoices] = useState<any[]>([]);
  const [isLoadingInvoices, setIsLoadingInvoices] = useState(false);

  // Payments
  const [payments, setPayments] = useState<any[]>([]);
  const [isLoadingPayments, setIsLoadingPayments] = useState(false);

  // KYC Records
  const [kycRecords, setKycRecords] = useState<any[]>([]);
  const [isLoadingKyc, setIsLoadingKyc] = useState(false);
  const [kycSearchUid, setKycSearchUid] = useState('');
  const [kycUserStatus, setKycUserStatus] = useState<string>('none');

  // Filters
  const [subscriptionStatusFilter, setSubscriptionStatusFilter] = useState('');

  const reloadSubscriptions = useCallback(async () => {
    setIsLoadingSubscriptions(true);
    try {
      const items = await fetchAdminSubscriptions(
        adminApiBaseUrl, 100, subscriptionStatusFilter || undefined,
      );
      setSubscriptions(items);
    } catch {
      onToast('Failed to load subscriptions.', 'error');
    } finally {
      setIsLoadingSubscriptions(false);
    }
  }, [adminApiBaseUrl, onToast, subscriptionStatusFilter]);

  const reloadInvoices = useCallback(async () => {
    setIsLoadingInvoices(true);
    try {
      const items = await fetchAdminInvoices(adminApiBaseUrl, 200);
      setInvoices(items);
    } catch {
      onToast('Failed to load invoices.', 'error');
    } finally {
      setIsLoadingInvoices(false);
    }
  }, [adminApiBaseUrl, onToast]);

  const reloadPayments = useCallback(async () => {
    setIsLoadingPayments(true);
    try {
      const items = await fetchAdminPayments(adminApiBaseUrl, 200);
      setPayments(items);
    } catch {
      onToast('Failed to load payments.', 'error');
    } finally {
      setIsLoadingPayments(false);
    }
  }, [adminApiBaseUrl, onToast]);

  const reloadKycRecords = useCallback(async () => {
    if (!kycSearchUid.trim()) {
      onToast('Enter a user UID to search.', 'info');
      return;
    }
    setIsLoadingKyc(true);
    try {
      const data = (await fetchAdminKycRecords(adminApiBaseUrl, kycSearchUid.trim())) as any;
      setKycRecords(data.data?.records || []);
      setKycUserStatus(data.data?.kycStatus || 'none');
    } catch {
      onToast('Failed to load KYC records.', 'error');
    } finally {
      setIsLoadingKyc(false);
    }
  }, [adminApiBaseUrl, onToast, kycSearchUid]);

  useEffect(() => {
    if (billingView === 'subscriptions') void reloadSubscriptions();
    else if (billingView === 'invoices') void reloadInvoices();
    else if (billingView === 'payments') void reloadPayments();
  }, [billingView, reloadSubscriptions, reloadInvoices, reloadPayments]);

  const handleCancelSubscription = async (subId: string) => {
    await perms.withSaving(`cancel_sub_${subId}`, async () => {
      await cancelAdminSubscription(adminApiBaseUrl, subId, 'Cancelled by admin');
      await reloadSubscriptions();
      onToast('Subscription cancelled.', 'success');
    });
  };

  const handleRefundPayment = async (txId: string) => {
    await perms.withSaving(`refund_${txId}`, async () => {
      await refundAdminPayment(adminApiBaseUrl, txId, 'Refunded by admin');
      await reloadPayments();
      onToast('Payment refunded.', 'success');
    });
  };

  return (
    <section className="rounded-2xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-4 shadow-[var(--vf-shadow-soft)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-bold text-[color:var(--vf-text)]">Billing Operations</div>
          <p className="mt-1 text-xs text-[color:var(--vf-text-muted)]">
            View and manage subscriptions, invoices, and payments.
          </p>
        </div>
        <button
          onClick={() => {
            if (billingView === 'subscriptions') void reloadSubscriptions();
            else if (billingView === 'invoices') void reloadInvoices();
            else if (billingView === 'payments') void reloadPayments();
            else if (billingView === 'kyc') void reloadKycRecords();
          }}
          className="rounded border-[color:var(--vf-border)]/40 px-2.5 py-1.5 text-xs font-semibold text-[color:var(--vf-text)]"
        >
          Refresh
        </button>
      </div>

      {/* View tabs */}
      <div className="mb-4 flex flex-wrap gap-2">
        {([
          ['subscriptions', 'Subscriptions'],
          ['invoices', 'Invoices'],
          ['payments', 'Payments'],
          ['kyc', 'KYC Records'],
        ] as const).map(([tabId, label]) => (
          <button
            key={tabId}
            onClick={() => setBillingView(tabId)}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
              billingView === tabId
                ? 'border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)]'
                : 'border-[color:var(--vf-border)]/40 text-[color:var(--vf-text)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Subscriptions view */}
      {billingView === 'subscriptions' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <label htmlFor="sub-status-filter" className="text-xs text-[color:var(--vf-text-muted)]">Status filter:</label>
            <select
              id="sub-status-filter"
              value={subscriptionStatusFilter}
              onChange={(e) => setSubscriptionStatusFilter(e.target.value)}
              className="rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1 text-xs"
            >
              <option value="">All statuses</option>
              <option value="created">Created</option>
              <option value="active">Active</option>
              <option value="cancelled">Cancelled</option>
              <option value="past_due">Past Due</option>
              <option value="expired">Expired</option>
            </select>
          </div>
          {isLoadingSubscriptions ? (
            <div className="py-4 text-center text-xs text-[color:var(--vf-text-muted)]">Loading subscriptions...</div>
          ) : subscriptions.length === 0 ? (
            <div className="py-4 text-center text-xs text-[color:var(--vf-text-muted)]">No subscriptions found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[color:var(--vf-border)]/20 text-[color:var(--vf-text-muted)]">
                    <th className="px-2 py-1.5 text-left font-semibold">UID</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Plan</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Status</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Period</th>
                    <th className="px-2 py-1.5 text-right font-semibold">Paid/Failed</th>
                    <th className="px-2 py-1.5 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {subscriptions.map((sub) => (
                    <tr key={sub.id} className="border-b border-[color:var(--vf-border)]/10 hover:bg-[color:var(--vf-surface-soft)]/50">
                      <td className="px-2 py-1.5 font-mono text-[10px]">{sub.uid?.slice(0, 16)}</td>
                      <td className="px-2 py-1.5 font-semibold">{sub.planKey}</td>
                      <td className="px-2 py-1.5">
                        <span className={`inline-flex rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                          sub.status === 'active' || sub.status === 'created'
                            ? 'bg-green-500/20 text-green-500'
                            : sub.status === 'cancelled' || sub.status === 'expired'
                            ? 'bg-red-500/20 text-red-500'
                            : 'bg-amber-500/20 text-amber-500'
                        }`}>
                          {sub.status}
                        </span>
                      </td>
                      <td className="px-2 py-1.5">
                        {sub.currentPeriodStart ? new Date(sub.currentPeriodStart).toLocaleDateString() : '-'}
                        {' → '}
                        {sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd).toLocaleDateString() : '-'}
                      </td>
                      <td className="px-2 py-1.5 text-right">{sub.paidCount}/{sub.failedCount}</td>
                      <td className="px-2 py-1.5 text-right">
                        {(sub.status === 'active' || sub.status === 'created') && (
                          <button
                            onClick={() => { void handleCancelSubscription(sub.id); }}
                            className="rounded px-2 py-0.5 text-[9px] font-semibold bg-red-500/20 text-red-500 hover:bg-red-500/30"
                          >
                            Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Invoices view */}
      {billingView === 'invoices' && (
        <div className="space-y-3">
          {isLoadingInvoices ? (
            <div className="py-4 text-center text-xs text-[color:var(--vf-text-muted)]">Loading invoices...</div>
          ) : invoices.length === 0 ? (
            <div className="py-4 text-center text-xs text-[color:var(--vf-text-muted)]">No invoices found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[color:var(--vf-border)]/20 text-[color:var(--vf-text-muted)]">
                    <th className="px-2 py-1.5 text-left font-semibold">ID</th>
                    <th className="px-2 py-1.5 text-left font-semibold">UID</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Kind</th>
                    <th className="px-2 py-1.5 text-right font-semibold">Amount</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Status</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="border-b border-[color:var(--vf-border)]/10 hover:bg-[color:var(--vf-surface-soft)]/50">
                      <td className="px-2 py-1.5 font-mono text-[10px]">{inv.id?.slice(0, 16)}</td>
                      <td className="px-2 py-1.5 font-mono text-[10px]">{inv.uid?.slice(0, 16)}</td>
                      <td className="px-2 py-1.5">{inv.billingKind}</td>
                      <td className="px-2 py-1.5 text-right font-semibold">{formatInr(inv.amount)}</td>
                      <td className="px-2 py-1.5">
                        <span className={`inline-flex rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                          inv.status === 'paid' ? 'bg-green-500/20 text-green-500' : 'bg-amber-500/20 text-amber-500'
                        }`}>
                          {inv.status}
                        </span>
                      </td>
                      <td className="px-2 py-1.5">{inv.createdAt ? new Date(inv.createdAt).toLocaleDateString() : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Payments view */}
      {billingView === 'payments' && (
        <div className="space-y-3">
          {isLoadingPayments ? (
            <div className="py-4 text-center text-xs text-[color:var(--vf-text-muted)]">Loading payments...</div>
          ) : payments.length === 0 ? (
            <div className="py-4 text-center text-xs text-[color:var(--vf-text-muted)]">No payments found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[color:var(--vf-border)]/20 text-[color:var(--vf-text-muted)]">
                    <th className="px-2 py-1.5 text-left font-semibold">TX ID</th>
                    <th className="px-2 py-1.5 text-left font-semibold">UID</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Type</th>
                    <th className="px-2 py-1.5 text-right font-semibold">Amount</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Status</th>
                    <th className="px-2 py-1.5 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((pmt) => (
                    <tr key={pmt.transactionId} className="border-b border-[color:var(--vf-border)]/10 hover:bg-[color:var(--vf-surface-soft)]/50">
                      <td className="px-2 py-1.5 font-mono text-[10px]">{pmt.transactionId?.slice(0, 16)}</td>
                      <td className="px-2 py-1.5 font-mono text-[10px]">{pmt.uid?.slice(0, 16)}</td>
                      <td className="px-2 py-1.5">{pmt.type}</td>
                      <td className="px-2 py-1.5 text-right font-semibold">{formatInr(pmt.amount)}</td>
                      <td className="px-2 py-1.5">
                        <span className={`inline-flex rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                          pmt.status === 'completed' ? 'bg-green-500/20 text-green-500'
                          : pmt.status === 'refunded' ? 'bg-blue-500/20 text-blue-500'
                          : 'bg-amber-500/20 text-amber-500'
                        }`}>
                          {pmt.status}
                        </span>
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        {pmt.status === 'completed' && (
                          <button
                            onClick={() => { void handleRefundPayment(pmt.transactionId); }}
                            className="rounded px-2 py-0.5 text-[9px] font-semibold bg-red-500/20 text-red-500 hover:bg-red-500/30"
                          >
                            Refund
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* KYC Records view */}
      {billingView === 'kyc' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="User UID"
              value={kycSearchUid}
              onChange={(e) => setKycSearchUid(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && reloadKycRecords()}
              className="flex-1 rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2.5 py-1.5 text-xs text-[color:var(--vf-text)] placeholder:text-[color:var(--vf-text-muted)]"
            />
            <button
              onClick={() => void reloadKycRecords()}
              disabled={isLoadingKyc}
              className="rounded border-[color:var(--vf-border)]/40 px-2.5 py-1.5 text-xs font-semibold text-[color:var(--vf-text)] disabled:opacity-50"
            >
              {isLoadingKyc ? 'Loading\u2026' : 'Search'}
            </button>
          </div>
          {kycRecords.length > 0 && (
            <div className="text-xs text-[color:var(--vf-text-muted)]">
              KYC Status:{' '}
              <span className={`font-semibold ${kycUserStatus === 'verified' ? 'text-green-500' : 'text-amber-500'}`}>
                {kycUserStatus}
              </span>
              {' \u00b7 '}{kycRecords.length} record{kycRecords.length !== 1 ? 's' : ''}
            </div>
          )}
          {isLoadingKyc ? (
            <div className="py-4 text-center text-xs text-[color:var(--vf-text-muted)]">Loading KYC records...</div>
          ) : kycRecords.length === 0 ? (
            <div className="py-4 text-center text-xs text-[color:var(--vf-text-muted)]">
              {kycSearchUid ? 'No KYC records found.' : 'Enter a UID and press Search.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[color:var(--vf-border)]/20 text-[color:var(--vf-text-muted)]">
                    <th className="px-2 py-1.5 text-left font-semibold">Date</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Method</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Email</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Phone</th>
                    <th className="px-2 py-1.5 text-right font-semibold">Amount</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Details</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Kind</th>
                  </tr>
                </thead>
                <tbody>
                  {kycRecords.map((r: any) => (
                    <tr key={r.id} className="border-b border-[color:var(--vf-border)]/10 hover:bg-[color:var(--vf-surface-soft)]/50">
                      <td className="px-2 py-1.5 whitespace-nowrap">{r.createdAt ? new Date(r.createdAt).toLocaleString() : '\u2014'}</td>
                      <td className="px-2 py-1.5">
                        <span className={`inline-flex rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                          r.method === 'upi' ? 'bg-green-500/20 text-green-500'
                          : r.method === 'card' ? 'bg-blue-500/20 text-blue-500'
                          : 'bg-amber-500/20 text-amber-500'
                        }`}>
                          {r.method?.toUpperCase()}
                        </span>
                      </td>
                      <td className="px-2 py-1.5">{r.email || '\u2014'}</td>
                      <td className="px-2 py-1.5">{r.phone || '\u2014'}</td>
                      <td className="px-2 py-1.5 text-right font-semibold">\u20b9{(r.amountInr || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                      <td className="px-2 py-1.5 max-w-[200px] overflow-hidden text-ellipsis">
                        {r.methodDetails ? Object.entries(r.methodDetails).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(', ') : '\u2014'}
                      </td>
                      <td className="px-2 py-1.5">{r.billingKind || '\u2014'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
