/**
 * V-Flow AI — Voice Clone Consent Document
 *
 * Professional biometric consent form compliant with BIPA / GDPR Art. 9
 * requirements. Records the exact consent text, version, device/network
 * fingerprint, and audio sample hash for legal audit trail.
 *
 * Renders using the shared `renderBrandedDocument` layout.
 */

import { renderBrandedDocument } from './brandLayout';

// ── Types ────────────────────────────────────────────────────────────────

export interface ConsentDocumentData {
  /** Unique consent record identifier */
  consentId: string;
  /** User ID (account identifier) */
  uid: string;
  /** User's email address */
  userEmail: string;
  /** User's display name */
  userName: string;
  /** Exact consent text the user agreed to */
  consentText: string;
  /** Version of the consent text (e.g. "1.0") */
  consentVersion: string;
  /** Type of audio content consented to (e.g. "voice_clone", "custom_voice") */
  audioContentType: string;
  /** SHA-256 hash of the audio sample (hex string) */
  audioSampleHash: string;
  /** ISO timestamp of consent */
  consentedAt: string;
  /** Human-readable formatted date/time */
  consentedAtFormatted: string;
  /** IP address at time of consent */
  ipAddress: string;
  /** User-Agent string at time of consent */
  userAgent: string;
  /** Current consent status */
  status: 'active' | 'withdrawn';
}

// ── Render ───────────────────────────────────────────────────────────────

export function renderConsentDocument(
  data: ConsentDocumentData,
): { subject: string; html: string } {
  const statusBadge =
    data.status === 'active'
      ? '<span class="vf-badge vf-badge-active" style="display:inline-block;padding:4px 14px;border-radius:9999px;font-size:12px;font-weight:600;letter-spacing:0.03em;text-transform:uppercase;background:rgba(52,211,153,0.15);color:#34d399;">ACTIVE</span>'
      : '<span class="vf-badge vf-badge-cancelled" style="display:inline-block;padding:4px 14px;border-radius:9999px;font-size:12px;font-weight:600;letter-spacing:0.03em;text-transform:uppercase;background:rgba(248,113,113,0.15);color:#f87171;">WITHDRAWN</span>';

  const body = `
<div style="margin-bottom:24px;padding:12px 16px;background:rgba(110,92,251,0.08);border-left:3px solid #6E5CFB;border-radius:4px;">
  <p style="margin:0;font-size:13px;color:#94a3b8;">
    This document serves as the official record of voice biometric consent for
    <strong style="color:#e2e8f0;">${escapeHtml(data.userName)}</strong>
    in compliance with BIPA, GDPR Art. 9, and applicable privacy regulations.
  </p>
  <p style="margin:8px 0 0;font-size:13px;color:#94a3b8;">
    Data processing may occur across globally distributed infrastructure. GDPR protections under Art. 3 (territorial scope) apply to all users regardless of jurisdiction.
  </p>
</div>

<h2 style="font-size:18px;font-weight:600;color:#f1f5f9;margin:28px 0 12px;">Status</h2>
<p>${statusBadge}</p>

<h2 style="font-size:18px;font-weight:600;color:#f1f5f9;margin:28px 0 12px;">Consent Text</h2>
<blockquote style="margin:12px 0 20px;padding:16px 20px;background:rgba(15,17,23,0.5);border-radius:8px;border-left:3px solid #6E5CFB;color:#e2e8f0;font-style:italic;">
  ${escapeHtml(data.consentText)}
</blockquote>

<h2 style="font-size:18px;font-weight:600;color:#f1f5f9;margin:28px 0 12px;">Consent Details</h2>
<table class="vf-doc-table" style="width:100%;border-collapse:collapse;margin:16px 0 24px;font-size:14px;">
  <tbody>
    <tr>
      <th style="text-align:left;padding:10px 12px;background:rgba(110,92,251,0.1);color:#c4b5fd;font-weight:600;border-bottom:1px solid #2a2d3a;width:40%;">User ID</th>
      <td style="padding:10px 12px;border-bottom:1px solid #2a2d3a;color:#e2e8f0;font-family:monospace;font-size:13px;">${escapeHtml(data.uid)}</td>
    </tr>
    <tr>
      <th style="text-align:left;padding:10px 12px;background:rgba(110,92,251,0.1);color:#c4b5fd;font-weight:600;border-bottom:1px solid #2a2d3a;">Consent ID</th>
      <td style="padding:10px 12px;border-bottom:1px solid #2a2d3a;color:#e2e8f0;font-family:monospace;font-size:13px;">${escapeHtml(data.consentId)}</td>
    </tr>
    <tr>
      <th style="text-align:left;padding:10px 12px;background:rgba(110,92,251,0.1);color:#c4b5fd;font-weight:600;border-bottom:1px solid #2a2d3a;">Date / Time</th>
      <td style="padding:10px 12px;border-bottom:1px solid #2a2d3a;color:#e2e8f0;">${escapeHtml(data.consentedAtFormatted)}</td>
    </tr>
    <tr>
      <th style="text-align:left;padding:10px 12px;background:rgba(110,92,251,0.1);color:#c4b5fd;font-weight:600;border-bottom:1px solid #2a2d3a;">Consent Version</th>
      <td style="padding:10px 12px;border-bottom:1px solid #2a2d3a;color:#e2e8f0;">${escapeHtml(data.consentVersion)}</td>
    </tr>
    <tr>
      <th style="text-align:left;padding:10px 12px;background:rgba(110,92,251,0.1);color:#c4b5fd;font-weight:600;border-bottom:1px solid #2a2d3a;">IP Address</th>
      <td style="padding:10px 12px;border-bottom:1px solid #2a2d3a;color:#e2e8f0;font-family:monospace;font-size:13px;">${escapeHtml(data.ipAddress)}</td>
    </tr>
    <tr>
      <th style="text-align:left;padding:10px 12px;background:rgba(110,92,251,0.1);color:#c4b5fd;font-weight:600;border-bottom:1px solid #2a2d3a;">User Agent</th>
      <td style="padding:10px 12px;border-bottom:1px solid #2a2d3a;color:#94a3b8;font-size:12px;word-break:break-all;">${escapeHtml(data.userAgent)}</td>
    </tr>
    <tr>
      <th style="text-align:left;padding:10px 12px;background:rgba(110,92,251,0.1);color:#c4b5fd;font-weight:600;border-bottom:1px solid #2a2d3a;">Audio Content Type</th>
      <td style="padding:10px 12px;border-bottom:1px solid #2a2d3a;color:#e2e8f0;font-family:monospace;font-size:13px;">${escapeHtml(data.audioContentType)}</td>
    </tr>
    <tr>
      <th style="text-align:left;padding:10px 12px;background:rgba(110,92,251,0.1);color:#c4b5fd;font-weight:600;border-bottom:none;">Audio Sample Hash</th>
      <td style="padding:10px 12px;border-bottom:none;color:#94a3b8;font-family:monospace;font-size:12px;word-break:break-all;">${escapeHtml(data.audioSampleHash)}</td>
    </tr>
  </tbody>
</table>

<div style="margin-top:28px;padding:16px 20px;background:rgba(255,74,166,0.06);border:1px solid rgba(255,74,166,0.15);border-radius:8px;">
  <p style="margin:0 0 8px;font-size:14px;font-weight:600;color:#FF4AA6;">${data.status === 'active' ? '🔴 Right to Withdraw' : '✅ Consent Withdrawn'}</p>
  ${
    data.status === 'active'
      ? `<p style="margin:0;font-size:14px;color:#e2e8f0;">You have the right to withdraw this consent at any time. To withdraw, visit your <strong>Account Settings → Voice Clone</strong> section in the app or contact <a href="mailto:support@v-flow-ai.com" style="color:#6E5CFB;">support@v-flow-ai.com</a>. Withdrawal does not affect the lawfulness of processing carried out before withdrawal.</p>`
      : `<p style="margin:0;font-size:14px;color:#e2e8f0;">This consent was withdrawn on ${escapeHtml(data.consentedAtFormatted)}. All voice biometric data associated with this consent has been scheduled for deletion in accordance with our retention policy.</p>`
  }
</div>

<hr style="border:none;border-top:1px solid #2a2d3a;margin:28px 0;" />

<p style="font-size:13px;color:#64748b;text-align:center;">
  <strong>This is a legally binding document.</strong> It records the precise consent transaction and
  serves as the authoritative audit trail for voice biometric processing.
</p>`;

  return {
    subject: `Voice Biometric Consent ${data.status === 'active' ? 'Confirmation' : 'Withdrawal'} — V-Flow AI`,
    html: renderBrandedDocument({
      title: 'VOICE BIOMETRIC CONSENT FORM',
      subtitle: `${data.status === 'active' ? 'Consent Granted' : 'Consent Withdrawn'} — ${escapeHtml(data.consentedAtFormatted)}`,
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
