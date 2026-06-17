/**
 * Payment Confirmation HTML Email Template
 *
 * Sent immediately after a successful payment.
 * Includes transaction details, new wallet balance, and receipt link.
 * Lighter and more immediate than the full receipt — this is the "thank you" email.
 */

import type { PaymentConfirmationData } from '../types';

export function renderPaymentConfirmationEmail(data: PaymentConfirmationData): { subject: string; html: string } {
  const subject = `Payment Confirmed — ${data.description} — V-Flow AI`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Payment Confirmed</title>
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
                  <td><span style="font-size:22px;font-weight:700;color:#e2e8f0;">V-Flow AI</span></td>
                  <td align="right"><span style="font-size:12px;color:#94a3b8;text-transform:uppercase;letter-spacing:1px;">Payment</span></td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Success Banner -->
          <tr>
            <td style="padding:16px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#064e3b;border-radius:8px;padding:24px;">
                <tr>
                  <td align="center">
                    <span style="font-size:40px;">🎉</span>
                    <h1 style="margin:12px 0 4px 0;font-size:22px;font-weight:600;color:#34d399;">Payment Successful!</h1>
                    <p style="margin:0;font-size:14px;color:#94a3b8;">${data.description}</p>
                    <p style="margin:12px 0 0 0;font-size:32px;font-weight:700;color:#e2e8f0;">${data.amountFormatted}</p>
                    <p style="margin:2px 0 0 0;font-size:12px;color:#64748b;">via ${data.paymentGateway} (${data.paymentMethod})</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Transaction Details -->
          <tr>
            <td style="padding:16px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding:6px 0;"><span style="font-size:13px;color:#64748b;">Transaction ID</span></td>
                  <td align="right"><span style="font-size:13px;color:#e2e8f0;font-family:monospace;">${data.transactionId}</span></td>
                </tr>
                <tr>
                  <td style="padding:6px 0;"><span style="font-size:13px;color:#64748b;">Date</span></td>
                  <td align="right"><span style="font-size:13px;color:#e2e8f0;">${data.createdAtFormatted}</span></td>
                </tr>
                <tr>
                  <td style="padding:6px 0;"><span style="font-size:13px;color:#64748b;">Status</span></td>
                  <td align="right"><span style="font-size:13px;color:#34d399;font-weight:500;">Completed</span></td>
                </tr>
                ${data.newBalance !== undefined ? `
                <tr>
                  <td style="padding:6px 0;"><span style="font-size:13px;color:#64748b;">New Wallet Balance</span></td>
                  <td align="right"><span style="font-size:13px;color:#e2e8f0;">${data.currency} ${data.newBalance.toFixed(2)}</span></td>
                </tr>` : ''}
              </table>
            </td>
          </tr>

          <!-- Actions -->
          <tr>
            <td style="padding:8px 32px 32px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center">
                    <table cellpadding="0" cellspacing="0">
                      <tr>
                        <td style="background-color:#2563eb;border-radius:6px;padding:12px 28px;">
                          <a href="${data.receiptUrl || '#'}" target="_blank" style="color:#ffffff;font-size:14px;font-weight:500;text-decoration:none;display:inline-block;">
                            View Receipt →
                          </a>
                        </td>
                        <td style="width:12px;"></td>
                        <td style="background-color:#2a2d3a;border-radius:6px;padding:12px 28px;">
                          <a href="mailto:support@v-flow-ai.com" style="color:#94a3b8;font-size:14px;font-weight:500;text-decoration:none;display:inline-block;">
                            Get Help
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
                A detailed receipt has been stored in your account. Download it anytime from your billing page.<br/>
                Questions? Contact billing@v-flow-ai.com.
              </p>
            </td>
          </tr>
        </table>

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
