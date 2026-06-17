/**
 * Voice Clone Consent Confirmation HTML Email Template
 *
 * Emailed to the user immediately after they consent to voice biometric data collection.
 * Provides a legal audit trail proof and a withdrawal link.
 * BIPA/GDPR compliant: records exactly what was consented to, when, and version.
 */

import type { ConsentData } from '../types';

export function renderConsentConfirmationEmail(data: ConsentData): { subject: string; html: string } {
  const subject = 'Voice Clone Consent Confirmation — V-Flow AI';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Consent Confirmation</title>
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
                    <span style="font-size:12px;color:#94a3b8;text-transform:uppercase;letter-spacing:1px;">Consent Record</span>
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
                    <span style="font-size:28px;">🛡️</span>
                    <h1 style="margin:10px 0 4px 0;font-size:20px;font-weight:600;color:#93c5fd;">Consent Confirmed</h1>
                    <p style="margin:0;font-size:14px;color:#94a3b8;">Your voice biometric consent has been recorded.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Consent Details -->
          <tr>
            <td style="padding:8px 32px;">
              <span style="font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:1px;">What You Consented To</span>
              <blockquote style="margin:12px 0;padding:16px 20px;background-color:#0f1117;border-left:3px solid #2563eb;border-radius:4px;font-size:13px;color:#cbd5e1;line-height:1.6;font-style:italic;">
                ${data.consentText}
              </blockquote>
            </td>
          </tr>

          <!-- Metadata Table -->
          <tr>
            <td style="padding:8px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding:6px 0;">
                    <span style="font-size:13px;color:#64748b;">Consent ID</span>
                  </td>
                  <td align="right">
                    <span style="font-size:13px;color:#e2e8f0;font-family:monospace;">${data.consentId}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding:6px 0;">
                    <span style="font-size:13px;color:#64748b;">Consent Version</span>
                  </td>
                  <td align="right">
                    <span style="font-size:13px;color:#e2e8f0;">${data.consentVersion}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding:6px 0;">
                    <span style="font-size:13px;color:#64748b;">Date & Time</span>
                  </td>
                  <td align="right">
                    <span style="font-size:13px;color:#e2e8f0;">${data.consentedAtFormatted}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding:6px 0;">
                    <span style="font-size:13px;color:#64748b;">Audio Format</span>
                  </td>
                  <td align="right">
                    <span style="font-size:13px;color:#e2e8f0;">${data.audioContentType}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding:6px 0;">
                    <span style="font-size:13px;color:#64748b;">Audio Fingerprint</span>
                  </td>
                  <td align="right">
                    <span style="font-size:11px;color:#94a3b8;font-family:monospace;">${data.audioSampleHash.slice(0, 24)}...</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding:6px 0;">
                    <span style="font-size:13px;color:#64748b;">IP Address</span>
                  </td>
                  <td align="right">
                    <span style="font-size:13px;color:#e2e8f0;">${data.ipAddress}</span>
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

          <!-- Your Rights -->
          <tr>
            <td style="padding:0 32px 16px 32px;">
              <h2 style="margin:0 0 12px 0;font-size:15px;font-weight:600;color:#e2e8f0;">Your Rights</h2>
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td valign="top" style="width:24px;padding:4px 8px 4px 0;"><span style="color:#34d399;">✓</span></td>
                  <td style="padding:4px 0;font-size:13px;color:#94a3b8;">You can <strong style="color:#e2e8f0;">withdraw consent</strong> at any time — this will stop future voice cloning</td>
                </tr>
                <tr>
                  <td valign="top" style="width:24px;padding:4px 8px 4px 0;"><span style="color:#34d399;">✓</span></td>
                  <td style="padding:4px 0;font-size:13px;color:#94a3b8;">You can <strong style="color:#e2e8f0;">request deletion</strong> of all voice biometric data</td>
                </tr>
                <tr>
                  <td valign="top" style="width:24px;padding:4px 8px 4px 0;"><span style="color:#34d399;">✓</span></td>
                  <td style="padding:4px 0;font-size:13px;color:#94a3b8;">Voice data is retained for a maximum of <strong style="color:#e2e8f0;">30 days</strong></td>
                </tr>
                <tr>
                  <td valign="top" style="width:24px;padding:4px 8px 4px 0;"><span style="color:#34d399;">✓</span></td>
                  <td style="padding:4px 0;font-size:13px;color:#94a3b8;">This email serves as your <strong style="color:#e2e8f0;">proof of consent</strong> — save it for your records</td>
                </tr>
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
                        <td style="background-color:#dc2626;border-radius:6px;padding:10px 24px;">
                          <a href="${data.withdrawUrl}" target="_blank" style="color:#ffffff;font-size:14px;font-weight:500;text-decoration:none;display:inline-block;">
                            Withdraw Consent
                          </a>
                        </td>
                        <td style="width:12px;"></td>
                        <td style="background-color:#2a2d3a;border-radius:6px;padding:10px 24px;">
                          <a href="${data.consentUrl}" target="_blank" style="color:#94a3b8;font-size:14px;font-weight:500;text-decoration:none;display:inline-block;">
                            View Record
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
                This is an automated confirmation of your voice biometric consent. 
                For questions about your data rights, contact privacy@v-flow-ai.com.<br/>
                Reference ID: ${data.consentId}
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
