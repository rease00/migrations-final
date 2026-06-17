/**
 * Payment Failed HTML Email Template
 *
 * Sent when a recurring payment fails (invoice.payment_failed).
 * Includes dunning information and a link to update payment method.
 */

import type { PaymentConfirmationData } from '../types';

export function renderPaymentFailedEmail(data: PaymentConfirmationData): { subject: string; html: string } {
  const subject = `Payment Failed — ${data.description} — V-Flow AI`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Payment Failed</title>
</head>
<body style="margin:0;padding:0;background-color:#0f1117;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Oxygen,Ubuntu,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#0f1117;padding:24px 0;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background-color:#1a1d27;border-radius:12px;overflow:hidden;border:1px solid #2a2d3a;">
          <tr>
            <td style="padding:32px 32px 0 32px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td><span style="font-size:22px;font-weight:700;color:#e2e8f0;">V-Flow AI</span></td>
                  <td align="right"><span style="font-size:12px;color:#94a3b8;text-transform:uppercase;letter-spacing:1px;">Payment Issue</span></td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:16px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#450a0a;border-radius:8px;padding:24px;">
                <tr>
                  <td align="center">
                    <span style="font-size:40px;">⚠️</span>
                    <h1 style="margin:12px 0 4px 0;font-size:22px;font-weight:600;color:#f87171;">Payment Failed</h1>
                    <p style="margin:0;font-size:14px;color:#94a3b8;">${data.description}</p>
                    <p style="margin:12px 0 0 0;font-size:24px;font-weight:700;color:#e2e8f0;">${data.amountFormatted}</p>
                    <p style="margin:2px 0 0 0;font-size:12px;color:#64748b;">via ${data.paymentGateway}</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:16px 32px;">
              <p style="margin:0;font-size:14px;color:#cbd5e1;line-height:1.6;">
                Hi ${data.userName},
              </p>
              <p style="margin:12px 0 0 0;font-size:14px;color:#94a3b8;line-height:1.6;">
                We were unable to process your recent payment. Your subscription may be suspended if the issue persists.
              </p>
              <p style="margin:12px 0 0 0;font-size:14px;color:#94a3b8;line-height:1.6;">
                <strong>Please update your payment method</strong> to continue using V-Flow AI without interruption.
              </p>
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:20px;">
                <tr>
                  <td align="center">
                    <table cellpadding="0" cellspacing="0">
                      <tr>
                        <td style="background-color:#dc2626;border-radius:6px;padding:14px 32px;">
                          <a href="${data.receiptUrl || '/app/account?tab=billing'}" target="_blank" style="color:#ffffff;font-size:14px;font-weight:500;text-decoration:none;display:inline-block;">
                            Update Payment Method →
                          </a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:8px 32px 32px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding:16px;background-color:#0f1117;border-radius:8px;">
                    <p style="margin:0;font-size:12px;color:#64748b;text-align:center;">
                      Need help? Contact us at <a href="mailto:support@v-flow-ai.com" style="color:#60a5fa;text-decoration:none;">support@v-flow-ai.com</a>
                    </p>
                  </td>
                </tr>
              </table>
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
