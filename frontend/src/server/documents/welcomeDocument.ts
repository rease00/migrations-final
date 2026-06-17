/**
 * V-Flow AI — Welcome / Onboarding Document
 *
 * Professional welcome document for new users containing account details,
 * a quick-start guide, feature highlights, and support information.
 *
 * Renders using the shared `renderBrandedDocument` layout.
 */

import { renderBrandedDocument } from './brandLayout';

// ── Types ────────────────────────────────────────────────────────────────

export interface WelcomeDocumentData {
  /** User's display name */
  userName: string;
  /** User's email address */
  userEmail: string;
  /** Plan name the user signed up for (e.g. "Free", "Pro", "Enterprise") */
  planName: string;
  /** ISO timestamp of signup */
  signupDate: string;
  /** Human-readable formatted signup date */
  signupDateFormatted: string;
}

// ── Render ───────────────────────────────────────────────────────────────

export function renderWelcomeDocument(
  data: WelcomeDocumentData,
): { subject: string; html: string } {
  const body = `
<div style="margin-bottom:24px;padding:16px 20px;background:linear-gradient(135deg,rgba(110,92,251,0.12),rgba(67,53,141,0.08));border-radius:8px;">
  <p style="margin:0;font-size:16px;color:#c4b5fd;font-weight:600;">
    👋 Welcome, ${escapeHtml(data.userName)}!
  </p>
  <p style="margin:8px 0 0;font-size:14px;color:#94a3b8;">
    We're thrilled to have you on board. Your account is all set — here's everything you need to get started with V-Flow AI.
  </p>
</div>

<h2 style="font-size:18px;font-weight:600;color:#f1f5f9;margin:28px 0 12px;">Account Details</h2>
<table class="vf-doc-table" style="width:100%;border-collapse:collapse;margin:16px 0 24px;font-size:14px;">
  <tbody>
    <tr>
      <th style="text-align:left;padding:10px 12px;background:rgba(110,92,251,0.1);color:#c4b5fd;font-weight:600;border-bottom:1px solid #2a2d3a;width:30%;">Name</th>
      <td style="padding:10px 12px;border-bottom:1px solid #2a2d3a;color:#e2e8f0;">${escapeHtml(data.userName)}</td>
    </tr>
    <tr>
      <th style="text-align:left;padding:10px 12px;background:rgba(110,92,251,0.1);color:#c4b5fd;font-weight:600;border-bottom:1px solid #2a2d3a;">Email</th>
      <td style="padding:10px 12px;border-bottom:1px solid #2a2d3a;color:#e2e8f0;">
        <a href="mailto:${escapeHtml(data.userEmail)}" style="color:#6E5CFB;text-decoration:none;">${escapeHtml(data.userEmail)}</a>
      </td>
    </tr>
    <tr>
      <th style="text-align:left;padding:10px 12px;background:rgba(110,92,251,0.1);color:#c4b5fd;font-weight:600;border-bottom:1px solid #2a2d3a;">Plan</th>
      <td style="padding:10px 12px;border-bottom:1px solid #2a2d3a;">
        <span style="display:inline-block;padding:2px 10px;border-radius:9999px;font-size:12px;font-weight:600;background:rgba(110,92,251,0.15);color:#6E5CFB;">${escapeHtml(data.planName)}</span>
      </td>
    </tr>
    <tr>
      <th style="text-align:left;padding:10px 12px;background:rgba(110,92,251,0.1);color:#c4b5fd;font-weight:600;border-bottom:none;">Signup Date</th>
      <td style="padding:10px 12px;border-bottom:none;color:#e2e8f0;">${escapeHtml(data.signupDateFormatted)}</td>
    </tr>
  </tbody>
</table>

<h2 style="font-size:18px;font-weight:600;color:#f1f5f9;margin:28px 0 12px;">Quick Start Guide</h2>
<table class="vf-doc-table" style="width:100%;border-collapse:collapse;margin:16px 0 24px;font-size:14px;">
  <tbody>
    <tr>
      <td style="padding:14px 16px;border-bottom:1px solid #2a2d3a;vertical-align:top;width:40px;text-align:center;">
        <span style="display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:50%;background:rgba(110,92,251,0.15);color:#6E5CFB;font-weight:700;font-size:14px;">1</span>
      </td>
      <td style="padding:14px 16px;border-bottom:1px solid #2a2d3a;">
        <p style="margin:0;font-weight:600;color:#f1f5f9;">Set Up Your Profile</p>
        <p style="margin:4px 0 0;font-size:13px;color:#94a3b8;">Visit your account settings to complete your profile and configure your preferences.</p>
      </td>
    </tr>
    <tr>
      <td style="padding:14px 16px;border-bottom:1px solid #2a2d3a;vertical-align:top;text-align:center;">
        <span style="display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:50%;background:rgba(110,92,251,0.15);color:#6E5CFB;font-weight:700;font-size:14px;">2</span>
      </td>
      <td style="padding:14px 16px;border-bottom:1px solid #2a2d3a;">
        <p style="margin:0;font-weight:600;color:#f1f5f9;">Generate Your First Voiceover</p>
        <p style="margin:4px 0 0;font-size:13px;color:#94a3b8;">Open the Studio, type or paste any text, pick a voice from the library of 80+ languages, and generate natural-sounding speech powered by Google Vertex AI.</p>
      </td>
    </tr>
    <tr>
      <td style="padding:14px 16px;border-bottom:1px solid #2a2d3a;vertical-align:top;text-align:center;">
        <span style="display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:50%;background:rgba(110,92,251,0.15);color:#6E5CFB;font-weight:700;font-size:14px;">3</span>
      </td>
      <td style="padding:14px 16px;border-bottom:1px solid #2a2d3a;">
        <p style="margin:0;font-weight:600;color:#f1f5f9;">Create Multi-Speaker Scenes</p>
        <p style="margin:4px 0 0;font-size:13px;color:#94a3b8;">Use the AI Director to transform a raw script into a multi-voice production. Assign different voices to each speaker, set emotions, and render the full scene.</p>
      </td>
    </tr>
    <tr>
      <td style="padding:14px 16px;border-bottom:none;vertical-align:top;text-align:center;">
        <span style="display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:50%;background:rgba(110,92,251,0.15);color:#6E5CFB;font-weight:700;font-size:14px;">4</span>
      </td>
      <td style="padding:14px 16px;border-bottom:none;">
        <p style="margin:0;font-weight:600;color:#f1f5f9;">Add a Voice Clone (Optional)</p>
        <p style="margin:4px 0 0;font-size:13px;color:#94a3b8;">Want a custom voice? Upload a voice sample to create a voice clone via SeedVC. Add it to your studio and use it in any scene alongside built-in voices.</p>
      </td>
    </tr>
  </tbody>
</table>

<h2 style="font-size:18px;font-weight:600;color:#f1f5f9;margin:28px 0 12px;">Key Features</h2>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:16px 0 24px;">
  <div style="padding:14px 16px;background:rgba(15,17,23,0.5);border-radius:8px;border:1px solid #2a2d3a;">
    <p style="margin:0;font-size:14px;font-weight:600;color:#e2e8f0;">🔊 TTS Engine</p>
    <p style="margin:4px 0 0;font-size:13px;color:#64748b;">Natural multi-language text-to-speech via Google Vertex AI</p>
  </div>
  <div style="padding:14px 16px;background:rgba(15,17,23,0.5);border-radius:8px;border:1px solid #2a2d3a;">
    <p style="margin:0;font-size:14px;font-weight:600;color:#e2e8f0;">🧠 AI Director</p>
    <p style="margin:4px 0 0;font-size:13px;color:#64748b;">Raw text into structured multi-speaker scripts with emotion tags</p>
  </div>
  <div style="padding:14px 16px;background:rgba(15,17,23,0.5);border-radius:8px;border:1px solid #2a2d3a;">
    <p style="margin:0;font-size:14px;font-weight:600;color:#e2e8f0;">🎬 Multi-Speaker Audio</p>
    <p style="margin:4px 0 0;font-size:13px;color:#64748b;">Assign multiple voices per scene with emotion, music, and SFX</p>
  </div>
  <div style="padding:14px 16px;background:rgba(15,17,23,0.5);border-radius:8px;border:1px solid #2a2d3a;">
    <p style="margin:0;font-size:14px;font-weight:600;color:#e2e8f0;">🎙️ Voice Cloning</p>
    <p style="margin:4px 0 0;font-size:13px;color:#64748b;">Custom voice creation from short samples (via SeedVC)</p>
  </div>
</div>

<h2 style="font-size:18px;font-weight:600;color:#f1f5f9;margin:28px 0 12px;">Need Help?</h2>
<div style="padding:16px 20px;background:rgba(15,17,23,0.5);border-radius:8px;border:1px solid #2a2d3a;">
  <table style="width:100%;font-size:14px;border-collapse:collapse;">
    <tbody>
      <tr>
        <td style="padding:6px 0;color:#94a3b8;width:120px;">📧 Email</td>
        <td style="padding:6px 0;color:#e2e8f0;">
          <a href="mailto:support@v-flow-ai.com" style="color:#6E5CFB;text-decoration:none;">support@v-flow-ai.com</a>
        </td>
      </tr>
      <tr>
        <td style="padding:6px 0;color:#94a3b8;">🌐 Website</td>
        <td style="padding:6px 0;color:#e2e8f0;">
          <a href="https://v-flow-ai.com" style="color:#6E5CFB;text-decoration:none;">v-flow-ai.com</a>
        </td>
      </tr>
      <tr>
        <td style="padding:6px 0;color:#94a3b8;">📖 Docs</td>
        <td style="padding:6px 0;color:#e2e8f0;">
          <a href="https://docs.v-flow-ai.com" style="color:#6E5CFB;text-decoration:none;">docs.v-flow-ai.com</a>
        </td>
      </tr>
    </tbody>
  </table>
</div>

<hr style="border:none;border-top:1px solid #2a2d3a;margin:28px 0;" />

<p style="font-size:14px;color:#94a3b8;text-align:center;">
  We're here to make your voice AI journey amazing.
  <br />
  If you have any questions, just reply to this email or reach out on our
  <a href="https://v-flow-ai.com/contact" style="color:#6E5CFB;">contact page</a>.
</p>`;

  return {
    subject: `Welcome to V-Flow AI, ${data.userName}!`,
    html: renderBrandedDocument({
      title: 'Welcome to V-Flow AI',
      subtitle: `Getting started guide for ${escapeHtml(data.planName)} plan`,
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
