/**
 * Terms of Service Acceptance Record HTML Email Template
 *
 * Emailed to the user after they accept the Terms of Service during signup.
 * Provides a permanent record of what version they agreed to and when.
 * Critical for legal CYA — proves the user had the opportunity to review
 * and explicitly accepted the current ToS.
 */

import type { TosAcceptanceData } from '../types';

export function renderTosAcceptanceEmail(data: TosAcceptanceData): { subject: string; html: string } {
  const subject = 'Terms of Service Accepted — V-Flow AI';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Terms Accepted</title>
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
                    <span style="font-size:12px;color:#94a3b8;text-transform:uppercase;letter-spacing:1px;">Legal Record</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Confirmation Banner -->
          <tr>
            <td style="padding:16px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#1e3a5f;border-radius:8px;padding:20px;">
                <tr>
                  <td align="center">
                    <span style="font-size:28px;">📋</span>
                    <h1 style="margin:10px 0 4px 0;font-size:20px;font-weight:600;color:#93c5fd;">Terms Accepted</h1>
                    <p style="margin:0;font-size:14px;color:#94a3b8;">Your agreement to our Terms of Service has been recorded.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Account Info -->
          <tr>
            <td style="padding:16px 32px 8px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding:6px 0;">
                    <span style="font-size:13px;color:#64748b;">Account</span>
                  </td>
                  <td align="right">
                    <span style="font-size:13px;color:#e2e8f0;">${data.userName} (${data.userEmail})</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding:6px 0;">
                    <span style="font-size:13px;color:#64748b;">Accepted On</span>
                  </td>
                  <td align="right">
                    <span style="font-size:13px;color:#e2e8f0;">${data.acceptedAtFormatted}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding:6px 0;">
                    <span style="font-size:13px;color:#64748b;">Terms Version</span>
                  </td>
                  <td align="right">
                    <span style="font-size:13px;color:#e2e8f0;font-family:monospace;">${data.tosVersion}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding:6px 0;">
                    <span style="font-size:13px;color:#64748b;">Privacy Policy Version</span>
                  </td>
                  <td align="right">
                    <span style="font-size:13px;color:#e2e8f0;font-family:monospace;">${data.privacyVersion}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding:6px 0;">
                    <span style="font-size:13px;color:#64748b;">IP Address</span>
                  </td>
                  <td align="right">
                    <span style="font-size:13px;color:#e2e8f0;font-family:monospace;">${data.ipAddress}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Divider -->
          <tr>
            <td style="padding:16px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr><td style="border-top:1px solid #2a2d3a;"></td></tr>
              </table>
            </td>
          </tr>

          <!-- What This Means -->
          <tr>
            <td style="padding:0 32px 16px 32px;">
              <h2 style="margin:0 0 12px 0;font-size:15px;font-weight:600;color:#e2e8f0;">By creating an account, you agreed to:</h2>
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td valign="top" style="width:24px;padding:4px 8px 4px 0;"><span style="color:#fbbf24;">📄</span></td>
                  <td style="padding:4px 0;font-size:13px;color:#94a3b8;">
                    <strong style="color:#e2e8f0;">Terms of Service</strong> — rules for using V-Flow AI, account responsibilities, acceptable use, and liability limits
                  </td>
                </tr>
                <tr>
                  <td valign="top" style="width:24px;padding:4px 8px 4px 0;"><span style="color:#fbbf24;">🔒</span></td>
                  <td style="padding:4px 0;font-size:13px;color:#94a3b8;">
                    <strong style="color:#e2e8f0;">Privacy Policy</strong> — how we collect, process, store, and protect your personal data
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- What Happens If Terms Change -->
          <tr>
            <td style="padding:0 32px 16px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#0f1117;border-radius:8px;padding:16px 20px;border:1px solid #2a2d3a;">
                <tr>
                  <td>
                    <span style="font-size:13px;color:#fbbf24;font-weight:500;">ℹ️ If our terms are updated</span>
                    <p style="margin:6px 0 0 0;font-size:12px;color:#64748b;line-height:1.5;">
                      We will notify you and ask you to re-accept the updated terms before continuing to use the service. 
                      You will always have the opportunity to review changes before accepting.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Links -->
          <tr>
            <td style="padding:8px 32px 32px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center">
                    <table cellpadding="0" cellspacing="0">
                      <tr>
                        <td style="background-color:#2a2d3a;border-radius:6px;padding:10px 24px;">
                          <a href="${data.termsUrl}" target="_blank" style="color:#94a3b8;font-size:14px;font-weight:500;text-decoration:none;display:inline-block;">
                            View Terms of Service
                          </a>
                        </td>
                        <td style="width:12px;"></td>
                        <td style="background-color:#2a2d3a;border-radius:6px;padding:10px 24px;">
                          <a href="${data.privacyUrl}" target="_blank" style="color:#94a3b8;font-size:14px;font-weight:500;text-decoration:none;display:inline-block;">
                            View Privacy Policy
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
                This is an automated record of your Terms of Service acceptance. 
                Keep this email for your records. For legal inquiries, contact legal@v-flow-ai.com.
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
