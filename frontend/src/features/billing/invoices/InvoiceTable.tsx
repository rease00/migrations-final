/**
 * InvoiceTable.tsx — Payment history table with status badges and download.
 *
 * Desktop: full table with Date, Description, Amount, Status, Action.
 * Mobile: stacked card layout per invoice.
 */

import { useMemo } from 'react';
import { Download, Receipt, CalendarDays } from 'lucide-react';
import type { InvoiceRowData } from '../center/BillingCenter.types';
import type { SupportedCurrency } from '@/shared/billing/currency';
import { formatPrice } from '@/shared/billing/currency';

// ── Types ───────────────────────────────────────────────────────

interface InvoiceTableProps {
  invoices: InvoiceRowData[];
  currency: SupportedCurrency;
  loading?: boolean;
}

// ── Helpers ─────────────────────────────────────────────────────

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function statusBadge(status: InvoiceRowData['status']) {
  return <span className={`bc-status bc-status--${status}`}>{status}</span>;
}

// ── Skeleton Row ────────────────────────────────────────────────

function SkeletonRow({ index }: { index: number }) {
  return (
    <tr className={index % 2 === 0 ? 'bg-white/[0.01]' : ''}>
      <td className="px-4 py-3">
        <div className="h-4 w-24 rounded bg-white/5 animate-pulse" />
      </td>
      <td className="px-4 py-3">
        <div className="h-4 w-40 rounded bg-white/5 animate-pulse" />
      </td>
      <td className="px-4 py-3">
        <div className="h-4 w-16 rounded bg-white/5 animate-pulse" />
      </td>
      <td className="px-4 py-3">
        <div className="h-5 w-16 rounded-full bg-white/5 animate-pulse" />
      </td>
      <td className="px-4 py-3">
        <div className="h-8 w-8 rounded bg-white/5 animate-pulse" />
      </td>
    </tr>
  );
}

// ── Skeleton Card ───────────────────────────────────────────────

function SkeletonCard() {
  return (
    <div className="rounded-lg border border-white/5 bg-white/[0.02] p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="h-4 w-24 rounded bg-white/5 animate-pulse" />
        <div className="h-5 w-16 rounded-full bg-white/5 animate-pulse" />
      </div>
      <div className="h-4 w-48 rounded bg-white/5 animate-pulse" />
      <div className="flex items-center justify-between">
        <div className="h-4 w-20 rounded bg-white/5 animate-pulse" />
        <div className="h-8 w-8 rounded bg-white/5 animate-pulse" />
      </div>
    </div>
  );
}

// ── Empty State ─────────────────────────────────────────────────

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="mb-4 rounded-full bg-slate-800 p-4">
        <Receipt className="h-8 w-8 text-slate-500" />
      </div>
      <p className="text-sm text-slate-400 max-w-xs">
        No invoices yet — your first invoice will appear after your first payment.
      </p>
      <div className="mt-4 flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={() => window.location.href = '/billing'}
          className="bc-btn-primary inline-flex w-auto px-6"
        >
          Browse Plans
        </button>
      </div>
    </div>
  );
}

// ── Desktop Table Row ───────────────────────────────────────────

function InvoiceDesktopRow({
  invoice,
  currency,
  index,
}: {
  invoice: InvoiceRowData;
  currency: SupportedCurrency;
  index: number;
}) {
  const canDownload = invoice.status === 'paid' && invoice.razorpayInvoiceId;

  function handleDownload() {
    if (!invoice.razorpayInvoiceId) return;
    const url = `https://dashboard.razorpay.com/invoices/${invoice.razorpayInvoiceId}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  return (
    <tr
      className={`transition-colors hover:bg-white/[0.03] ${
        index % 2 === 0 ? 'bg-white/[0.01]' : ''
      }`}
    >
      <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-300">
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays className="h-3.5 w-3.5 text-slate-500" />
          {formatDate(invoice.date)}
        </span>
      </td>
      <td className="px-4 py-3 text-sm text-slate-200 max-w-[260px] truncate">
        {invoice.description}
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-sm font-medium text-white">
        {formatPrice(invoice.amountPaise / 100, currency as SupportedCurrency)}
      </td>
      <td className="px-4 py-3">
        {statusBadge(invoice.status)}
      </td>
      <td className="px-4 py-3">
        {canDownload && (
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-white/5 hover:text-cyan-400"
            aria-label={`Download invoice ${invoice.id}`}
            title="Download invoice"
          >
            <Download className="h-4 w-4" />
          </button>
        )}
      </td>
    </tr>
  );
}

// ── Mobile Card ─────────────────────────────────────────────────

function InvoiceMobileCard({
  invoice,
  currency,
}: {
  invoice: InvoiceRowData;
  currency: SupportedCurrency;
}) {
  const canDownload = invoice.status === 'paid' && invoice.razorpayInvoiceId;

  function handleDownload() {
    if (!invoice.razorpayInvoiceId) return;
    const url = `https://dashboard.razorpay.com/invoices/${invoice.razorpayInvoiceId}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  return (
    <div className="rounded-lg border border-white/5 bg-white/[0.02] p-4 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-500">{formatDate(invoice.date)}</span>
        {statusBadge(invoice.status)}
      </div>
      <p className="text-sm text-slate-200 truncate">{invoice.description}</p>
      <div className="flex items-center justify-between pt-1">
        <span className="text-sm font-medium text-white">
          {formatPrice(invoice.amountPaise / 100, currency as SupportedCurrency)}
        </span>
        {canDownload && (
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-white/5 hover:text-cyan-400"
            aria-label={`Download invoice ${invoice.id}`}
            title="Download invoice"
          >
            <Download className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}

// ── Main Component ──────────────────────────────────────────────

export function InvoiceTable({ invoices, currency, loading = false }: InvoiceTableProps) {
  const count = invoices.length;

  const sorted = useMemo(
    () => [...invoices].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [invoices],
  );

  return (
    <section aria-labelledby="invoice-table-heading" className="space-y-4">
      {/* Header */}
      <div className="flex items-center gap-3">
        <h2
          id="invoice-table-heading"
          className="text-lg font-semibold text-white"
        >
          Payment History
        </h2>
        {!loading && count > 0 && (
          <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-cyan-500/10 px-2 text-xs font-medium text-cyan-400 border border-cyan-500/20">
            {count}
          </span>
        )}
      </div>

      {/* Loading */}
      {loading && (
        <>
          {/* Desktop skeleton */}
          <div className="hidden md:block overflow-hidden rounded-lg border border-white/5">
            <table className="w-full text-left" aria-label="Loading invoices">
              <thead>
                <tr className="border-b border-white/5 bg-white/[0.02]">
                  {['Date', 'Description', 'Amount', 'Status', ''].map((h) => (
                    <th
                      key={h}
                      className="px-4 py-2.5 text-xs font-medium uppercase tracking-wider text-slate-500"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {[0, 1, 2].map((i) => (
                  <SkeletonRow key={i} index={i} />
                ))}
              </tbody>
            </table>
          </div>
          {/* Mobile skeleton */}
          <div className="md:hidden space-y-3">
            {[0, 1, 2].map((i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        </>
      )}

      {/* Empty */}
      {!loading && count === 0 && <EmptyState />}

      {/* Data */}
      {!loading && count > 0 && (
        <>
          {/* Desktop table */}
          <div className="hidden md:block overflow-hidden rounded-lg border border-white/5">
            <table className="w-full text-left" aria-label="Payment history">
              <thead>
                <tr className="border-b border-white/5 bg-white/[0.02]">
                  {['Date', 'Description', 'Amount', 'Status', ''].map((h) => (
                    <th
                      key={h}
                      className="px-4 py-2.5 text-xs font-medium uppercase tracking-wider text-slate-500"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {sorted.map((inv, i) => (
                  <InvoiceDesktopRow
                    key={inv.id}
                    invoice={inv}
                    currency={currency}
                    index={i}
                  />
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {sorted.map((inv) => (
              <InvoiceMobileCard
                key={inv.id}
                invoice={inv}
                currency={currency}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
