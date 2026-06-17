/**
 * V-Flow AI — Invoice / Tax Invoice Document
 *
 * Professional billing invoice template with itemized line items,
 * tax breakdown, payment status, and company details.
 *
 * Renders using the shared `renderBrandedDocument` layout.
 * Supports dark theme with status-colored badges.
 */

import { renderBrandedDocument } from './brandLayout';

// ── Types ────────────────────────────────────────────────────────────────

export interface InvoiceLineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface InvoiceData {
  /** Unique invoice number (e.g. "INV-2026-0001") */
  invoiceNumber: string;
  /** Invoice issue date (formatted string, e.g. "June 15, 2026") */
  invoiceDate: string;
  /** Payment due date (formatted string) */
  dueDate?: string;
  /** Customer's full name or company name */
  customerName: string;
  /** Customer's email address */
  customerEmail: string;
  /** Optional customer billing address */
  customerAddress?: string;
  /** Itemized line items */
  items: InvoiceLineItem[];
  /** Subtotal before tax */
  subtotal: number;
  /** Tax percentage (e.g. 18 for 18% GST) */
  taxPercent?: number;
  /** Computed tax amount */
  taxAmount?: number;
  /** Grand total */
  total: number;
  /** ISO 4217 currency code */
  currency: string;
  /** Currency symbol (e.g. "$", "₹", "€") */
  currencySymbol: string;
  /** Pre-formatted total string (e.g. "$49.99") */
  amountFormatted: string;
  /** Payment terms description */
  paymentTerms?: string;
  /** Payment status */
  status: 'paid' | 'pending' | 'overdue' | 'cancelled';
  /** Date payment was received (formatted string) */
  paidAt?: string;
}

// ── Helpers ──────────────────────────────────────────────────────────────

const STATUS_BADGE: Record<InvoiceData['status'], string> = {
  paid: '<span class="vf-badge vf-badge-paid" style="display:inline-block;padding:4px 14px;border-radius:9999px;font-size:12px;font-weight:600;letter-spacing:0.03em;text-transform:uppercase;background:rgba(52,211,153,0.15);color:#34d399;">PAID</span>',
  pending:
    '<span class="vf-badge vf-badge-pending" style="display:inline-block;padding:4px 14px;border-radius:9999px;font-size:12px;font-weight:600;letter-spacing:0.03em;text-transform:uppercase;background:rgba(251,191,36,0.15);color:#fbbf24;">PENDING</span>',
  overdue:
    '<span class="vf-badge vf-badge-overdue" style="display:inline-block;padding:4px 14px;border-radius:9999px;font-size:12px;font-weight:600;letter-spacing:0.03em;text-transform:uppercase;background:rgba(248,113,113,0.15);color:#f87171;">OVERDUE</span>',
  cancelled:
    '<span class="vf-badge vf-badge-cancelled" style="display:inline-block;padding:4px 14px;border-radius:9999px;font-size:12px;font-weight:600;letter-spacing:0.03em;text-transform:uppercase;background:rgba(248,113,113,0.15);color:#f87171;">CANCELLED</span>',
};

function fmtCurrency(
  amount: number,
  symbol: string,
  currency: string,
): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
    }).format(amount);
  } catch {
    // Fallback if currency code is unknown to Intl
    return `${symbol}${amount.toFixed(2)}`;
  }
}

// ── Render ───────────────────────────────────────────────────────────────

export function renderInvoiceDocument(
  data: InvoiceData,
): { subject: string; html: string } {
  const statusBadge = STATUS_BADGE[data.status] || STATUS_BADGE.pending;

  // ── Itemized table ──────────────────────────────────────────────────
  const itemRows = data.items
    .map(
      (item, i) => `
<tr${i === data.items.length - 1 ? ' style="border-bottom:none;"' : ''}>
  <td style="padding:12px;border-bottom:1px solid #2a2d3a;color:#e2e8f0;">${escapeHtml(item.description)}</td>
  <td style="padding:12px;border-bottom:1px solid #2a2d3a;color:#94a3b8;text-align:center;">${item.quantity}</td>
  <td style="padding:12px;border-bottom:1px solid #2a2d3a;color:#e2e8f0;text-align:right;font-family:monospace;font-size:13px;">${fmtCurrency(item.unitPrice, data.currencySymbol, data.currency)}</td>
  <td style="padding:12px;border-bottom:1px solid #2a2d3a;color:#e2e8f0;text-align:right;font-family:monospace;font-size:13px;font-weight:600;">${fmtCurrency(item.amount, data.currencySymbol, data.currency)}</td>
</tr>`,
    )
    .join('\n');

  // ── Totals ──────────────────────────────────────────────────────────
  const totalsRows = `
<tr>
  <td colspan="3" style="padding:10px 12px;color:#94a3b8;text-align:right;font-size:14px;">Subtotal</td>
  <td style="padding:10px 12px;color:#e2e8f0;text-align:right;font-family:monospace;font-size:14px;">${fmtCurrency(data.subtotal, data.currencySymbol, data.currency)}</td>
</tr>
${
  data.taxPercent != null && data.taxAmount != null
    ? `
<tr>
  <td colspan="3" style="padding:10px 12px;color:#94a3b8;text-align:right;font-size:14px;">Tax (${data.taxPercent}%)</td>
  <td style="padding:10px 12px;color:#e2e8f0;text-align:right;font-family:monospace;font-size:14px;">${fmtCurrency(data.taxAmount, data.currencySymbol, data.currency)}</td>
</tr>`
    : ''
}
<tr>
  <td colspan="3" style="padding:12px;color:#f1f5f9;text-align:right;font-size:16px;font-weight:700;border-top:2px solid #6E5CFB;">Total Due</td>
  <td style="padding:12px;color:#6E5CFB;text-align:right;font-family:monospace;font-size:16px;font-weight:700;border-top:2px solid #6E5CFB;">${fmtCurrency(data.total, data.currencySymbol, data.currency)}</td>
</tr>`;

  // ── Invoice metadata ────────────────────────────────────────────────
  const metaRows = [
    ['Invoice Number', escapeHtml(data.invoiceNumber)],
    ['Invoice Date', escapeHtml(data.invoiceDate)],
    ...(data.dueDate ? [['Due Date', escapeHtml(data.dueDate)]] : []),
    ...(data.paidAt ? [['Paid Date', escapeHtml(data.paidAt)]] : []),
    ['Status', statusBadge],
  ]
    .map(
      ([label, value]) => `
<tr>
  <th style="text-align:left;padding:8px 12px;background:rgba(110,92,251,0.1);color:#c4b5fd;font-weight:600;border-bottom:1px solid #2a2d3a;width:30%;">${label}</th>
  <td style="padding:8px 12px;border-bottom:1px solid #2a2d3a;color:#e2e8f0;">${value}</td>
</tr>`,
    )
    .join('\n');

  const body = `
<div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:16px;margin-bottom:24px;">
  <div>
    <p style="font-size:13px;font-weight:600;color:#6E5CFB;text-transform:uppercase;letter-spacing:0.05em;margin:0 0 4px;">Tax Invoice</p>
    <h2 style="font-size:20px;font-weight:700;color:#f1f5f9;margin:0;">${escapeHtml(data.invoiceNumber)}</h2>
  </div>
  <div style="text-align:right;">
    ${statusBadge}
  </div>
</div>

<h2 style="font-size:16px;font-weight:600;color:#f1f5f9;margin:24px 0 12px;">Invoice Details</h2>
<table class="vf-doc-table" style="width:100%;border-collapse:collapse;margin:16px 0 24px;font-size:14px;">
  <tbody>${metaRows}</tbody>
</table>

<h2 style="font-size:16px;font-weight:600;color:#f1f5f9;margin:24px 0 12px;">Bill To</h2>
<table class="vf-doc-table" style="width:100%;border-collapse:collapse;margin:16px 0 24px;font-size:14px;">
  <tbody>
    <tr>
      <th style="text-align:left;padding:8px 12px;background:rgba(110,92,251,0.1);color:#c4b5fd;font-weight:600;border-bottom:1px solid #2a2d3a;width:30%;">Name</th>
      <td style="padding:8px 12px;border-bottom:1px solid #2a2d3a;color:#e2e8f0;">${escapeHtml(data.customerName)}</td>
    </tr>
    <tr>
      <th style="text-align:left;padding:8px 12px;background:rgba(110,92,251,0.1);color:#c4b5fd;font-weight:600;border-bottom:1px solid #2a2d3a;">Email</th>
      <td style="padding:8px 12px;border-bottom:1px solid #2a2d3a;color:#6E5CFB;">
        <a href="mailto:${escapeHtml(data.customerEmail)}" style="color:#6E5CFB;text-decoration:none;">${escapeHtml(data.customerEmail)}</a>
      </td>
    </tr>
    ${
      data.customerAddress
        ? `
    <tr>
      <th style="text-align:left;padding:8px 12px;background:rgba(110,92,251,0.1);color:#c4b5fd;font-weight:600;border-bottom:1px solid #2a2d3a;">Address</th>
      <td style="padding:8px 12px;border-bottom:1px solid #2a2d3a;color:#94a3b8;font-size:13px;">${escapeHtml(data.customerAddress)}</td>
    </tr>`
        : ''
    }
  </tbody>
</table>

<h2 style="font-size:16px;font-weight:600;color:#f1f5f9;margin:24px 0 12px;">Items</h2>
<table class="vf-doc-table" style="width:100%;border-collapse:collapse;margin:16px 0 24px;font-size:14px;">
  <thead>
    <tr>
      <th style="text-align:left;padding:12px;background:rgba(110,92,251,0.1);color:#c4b5fd;font-weight:600;border-bottom:1px solid #2a2d3a;">Description</th>
      <th style="text-align:center;padding:12px;background:rgba(110,92,251,0.1);color:#c4b5fd;font-weight:600;border-bottom:1px solid #2a2d3a;width:80px;">Qty</th>
      <th style="text-align:right;padding:12px;background:rgba(110,92,251,0.1);color:#c4b5fd;font-weight:600;border-bottom:1px solid #2a2d3a;width:120px;">Unit Price</th>
      <th style="text-align:right;padding:12px;background:rgba(110,92,251,0.1);color:#c4b5fd;font-weight:600;border-bottom:1px solid #2a2d3a;width:120px;">Amount</th>
    </tr>
  </thead>
  <tbody>
    ${itemRows}
  </tbody>
  <tfoot>
    ${totalsRows}
  </tfoot>
</table>

${
  data.paymentTerms
    ? `
<div style="margin-top:20px;padding:14px 18px;background:rgba(15,17,23,0.5);border-radius:8px;">
  <p style="margin:0;font-size:13px;color:#94a3b8;">
    <strong style="color:#e2e8f0;">Payment Terms:</strong> ${escapeHtml(data.paymentTerms)}
  </p>
</div>`
    : ''
}

<hr style="border:none;border-top:1px solid #2a2d3a;margin:28px 0;" />

<div style="font-size:12px;color:#64748b;line-height:1.6;">
  <p style="margin:0 0 4px;">
    <strong style="color:#94a3b8;">V-Flow AI</strong> &mdash; Intelligent Voice &amp; Audio Platform
  </p>
  <p style="margin:0 0 4px;">
    🌍 Global service &middot; HQ: West Bengal, India
  </p>
  <p style="margin:0 0 4px;">
    Powered by Razorpay &middot; International cards accepted
  </p>
  <p style="margin:0;">
    GST: Not charged (below ₹20L threshold) &middot;
    For billing inquiries: <a href="mailto:billing@v-flow-ai.com" style="color:#6E5CFB;">billing@v-flow-ai.com</a>
  </p>
</div>`;

  return {
    subject: `Invoice ${data.invoiceNumber} — V-Flow AI`,
    html: renderBrandedDocument({
      title: 'INVOICE',
      subtitle: `${escapeHtml(data.invoiceNumber)} — ${escapeHtml(data.invoiceDate)}`,
      body,
    }),
  };
}

// ── Helper ───────────────────────────────────────────────────────────────
function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
