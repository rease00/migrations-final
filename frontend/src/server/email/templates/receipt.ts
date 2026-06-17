/**
 * Receipt HTML Email Template
 *
 * Renders a complete, professionally styled receipt/invoice email.
 * Designed to work across Gmail, Outlook, and all major email clients.
 * Uses inline styles (email client compatible) with dark theme matching V-Flow AI brand.
 */

import type { ReceiptData } from '../types';

/**
 * Render a billing receipt/invoice HTML email.
 * Call this after a successful payment or refund.
 */
export function renderReceiptEmail(data: ReceiptData): { subject: string; html: string } {
  const subject = data.status === 'refunded'
    ? `Refund Receipt — ${data.planName} — V-Flow AI`
    : `Receipt — ${data.planName} — V-Flow AI`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Receipt</title>
</head>
<body style="margin:0;padding:0;background-color:#0f1117;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Oxygen,Ubuntu,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#0f1117;padding:24px 0;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background-color:#1a1d27;border-radius:12px;overflow:hidden;border:1px solid #2a2d3a;">
          <!-- Header -->
          <tr>
            <td style="padding:32px 32px 0 32px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <span style="font-size:22px;font-weight:700;color:#e2e8f0;">V-Flow AI</span>
                  </td>
                  <td align="right">
                    <span style="font-size:12px;color:#94a3b8;text-transform:uppercase;letter-spacing:1px;">Receipt</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Status Banner -->
          <tr>
            <td style="padding:16px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0" style="background-color:${data.status === 'completed' ? '#064e3b' : data.status === 'refunded' ? '#451a03' : '#1c1917'};border-radius:8px;padding:16px 20px;">
                <tr>
                  <td>
                    <span style="font-size:18px;font-weight:600;color:${data.status === 'completed' ? '#34d399' : data.status === 'refunded' ? '#fbbf24' : '#f87171'};">
                      ${data.status === 'completed' ? '✓ Payment Received' : data.status === 'refunded' ? '↩ Refund Issued' : data.status === 'failed' ? '✗ Payment Failed' : '⏳ Payment Pending'}
                    </span>
                  </td>
                  <td align="right">
                    <span style="font-size:24px;font-weight:700;color:#e2e8f0;">${data.amountFormatted}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Receipt Details -->
          <tr>
            <td style="padding:8px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding:6px 0;">
                    <span style="font-size:13px;color:#64748b;">Receipt ID</span>
                  </td>
                  <td align="right">
                    <span style="font-size:13px;color:#e2e8f0;font-family:monospace;">${data.receiptId}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding:6px 0;">
                    <span style="font-size:13px;color:#64748b;">Date</span>
                  </td>
                  <td align="right">
                    <span style="font-size:13px;color:#e2e8f0;">${data.createdAtFormatted}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding:6px 0;">
                    <span style="font-size:13px;color:#64748b;">Payment Method</span>
                  </td>
                  <td align="right">
                    <span style="font-size:13px;color:#e2e8f0;">${data.paymentMethod} (${data.paymentGateway})</span>
                  </td>
                </tr>
                ${data.periodStart ? `
                <tr>
                  <td style="padding:6px 0;">
                    <span style="font-size:13px;color:#64748b;">Period</span>
                  </td>
                  <td align="right">
                    <span style="font-size:13px;color:#e2e8f0;">${data.periodStart} — ${data.periodEnd || 'ongoing'}</span>
                  </td>
                </tr>` : ''}
              </table>
            </td>
          </tr>

          <!-- Divider -->
          <tr>
            <td style="padding:16px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="border-top:1px solid #2a2d3a;"></td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Line Items -->
          <tr>
            <td style="padding:0 32px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:1px;padding-bottom:8px;">Description</td>
                  <td align="right" style="font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:1px;padding-bottom:8px;">Amount</td>
                </tr>
                ${(data.items && data.items.length > 0 ? data.items : [{ description: data.planName, amount: data.amount }]).map(item => `
                <tr>
                  <td style="padding:6px 0;font-size:14px;color:#e2e8f0;">${item.description}${item.quantity && item.quantity > 1 ? ` × ${item.quantity}` : ''}</td>
                  <td align="right" style="padding:6px 0;font-size:14px;color:#e2e8f0;">${data.currency} ${item.amount.toFixed(2)}</td>
                </tr>`).join('')}
              </table>
            </td>
          </tr>

          <!-- Total -->
          <tr>
            <td style="padding:8px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="border-top:1px solid #2a2d3a;"></td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 32px 24px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <span style="font-size:16px;font-weight:600;color:#e2e8f0;">Total</span>
                  </td>
                  <td align="right">
                    <span style="font-size:20px;font-weight:700;color:#34d399;">${data.amountFormatted}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Customer & Company Info -->
          <tr>
            <td style="padding:0 32px 24px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td valign="top" style="width:50%;">
                    <span style="font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:1px;">Customer</span>
                    <p style="margin:6px 0 0 0;font-size:13px;color:#94a3b8;line-height:1.5;">
                      ${data.userName}<br/>
                      ${data.userEmail}
                    </p>
                  </td>
                  <td valign="top" align="right" style="width:50%;">
                    <span style="font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:1px;">V-Flow AI</span>
                    <p style="margin:6px 0 0 0;font-size:13px;color:#94a3b8;line-height:1.5;">
                      ${data.companyName || 'V-Flow AI'}<br/>
                      ${data.companyEmail || 'support@v-flow-ai.com'}
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer Actions -->
          <tr>
            <td style="padding:0 32px 32px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center">
                    <table cellpadding="0" cellspacing="0">
                      <tr>
                        <td style="background-color:#2563eb;border-radius:6px;padding:10px 24px;">
                          <a href="${data.receiptUrl || '#'}" target="_blank" style="color:#ffffff;font-size:14px;font-weight:500;text-decoration:none;display:inline-block;">
                            View in Account →
                          </a>
                        </td>
                        <td style="width:12px;"></td>
                        <td style="background-color:#2a2d3a;border-radius:6px;padding:10px 24px;">
                          <a href="mailto:${data.companyEmail || 'support@v-flow-ai.com'}" style="color:#94a3b8;font-size:14px;font-weight:500;text-decoration:none;display:inline-block;">
                            Need Help?
                          </a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Fine Print -->
          <tr>
            <td style="padding:0 32px 32px 32px;">
              <p style="margin:0;font-size:11px;color:#475569;text-align:center;line-height:1.6;">
                This receipt was automatically generated. Payment processed by Razorpay. For billing inquiries, contact support@v-flow-ai.com.<br/>
                V-Flow AI — AI-powered voice content creation platform. Global HQ: West Bengal, India.
              </p>
            </td>
          </tr>
        </table>

        <!-- Footer -->
        <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;padding:16px 0;">
          <tr>
            <td align="center" style="font-size:11px;color:#475569;">
              © ${new Date().getFullYear()} V-Flow AI. All rights reserved.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, html };
}
