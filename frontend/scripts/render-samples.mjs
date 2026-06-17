#!/usr/bin/env node

/**
 * render-samples.mjs
 *
 * Standalone Node.js script that renders three sample branded documents
 * (Welcome, Invoice, Consent) using the V-Flow AI brand identity.
 *
 * Outputs beautiful standalone .html files to docs/samples/.
 *
 * Usage:  node frontend/scripts/render-samples.mjs
 *
 * Brand identity:
 *   Deep purple:  #43358D
 *   Vibrant:      #6E5CFB
 *   Accent pink:  #FF4AA6
 *   Background:   #0f1117
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// ── Helpers ──────────────────────────────────────────────────────────────

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function fmtCurrency(amount, symbol, currency) {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${symbol}${Number(amount).toFixed(2)}`;
  }
}

// ── Brand SVG logo (inline) ──────────────────────────────────────────────

const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="none" width="48" height="48">
  <defs>
    <radialGradient id="vfOrbDoc" cx="0" cy="0" r="1" gradientTransform="translate(94 72) rotate(43) scale(188)" gradientUnits="userSpaceOnUse">
      <stop stop-color="#5A4AC0" /><stop offset="0.58" stop-color="#43358D" /><stop offset="1" stop-color="#2A235C" />
    </radialGradient>
    <linearGradient id="vfCoreDoc" x1="96" y1="88" x2="162" y2="162" gradientUnits="userSpaceOnUse">
      <stop stop-color="#6E5CFB" /><stop offset="1" stop-color="#A020F0" />
    </linearGradient>
  </defs>
  <circle cx="128" cy="128" r="94" fill="url(#vfOrbDoc)" />
  <rect x="78" y="78" width="100" height="100" rx="30" fill="#FFFFFF" fill-opacity="0.08" stroke="#FFFFFF" stroke-opacity="0.28" />
  <rect x="98" y="98" width="60" height="60" rx="14" fill="url(#vfCoreDoc)" />
  <path d="M128 148.5C136.008 148.5 142.5 142.008 142.5 134V122.5H136.5V134C136.5 138.694 132.694 142.5 128 142.5C123.306 142.5 119.5 138.694 119.5 134V122.5H113.5V134C113.5 142.008 119.992 148.5 128 148.5Z" fill="#F8FAFF"/>
  <rect x="120.5" y="108" width="15" height="29" rx="7.5" stroke="#F8FAFF" stroke-width="5"/>
  <path d="M128 148.5V157" stroke="#F8FAFF" stroke-width="5" stroke-linecap="round"/>
</svg>`;

// ── Styles ───────────────────────────────────────────────────────────────

function inlineStyles(bgColor, cardBg, borderColor) {
  return `
    body {
      margin: 0; padding: 0;
      background-color: ${bgColor};
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .vf-doc-wrapper { width: 100%; background-color: ${bgColor}; padding: 32px 16px; }
    .vf-doc-container { max-width: 680px; margin: 0 auto; }
    .vf-doc-header { text-align: center; padding: 24px 0 8px; }
    .vf-doc-brand { display: flex; align-items: center; justify-content: center; gap: 12px; text-decoration: none; }
    .vf-doc-brand-text { font-size: 22px; font-weight: 700; letter-spacing: -0.02em; }
    .vf-doc-brand-vflow { color: #e2e8f0; }
    .vf-doc-brand-ai { color: #6E5CFB; }
    .vf-doc-card {
      background-color: ${cardBg};
      border: 1px solid ${borderColor};
      border-radius: 12px;
      padding: 40px 48px;
      margin: 24px 0;
      box-shadow: 0 8px 32px rgba(0,0,0,0.3);
    }
    .vf-doc-title { font-size: 26px; font-weight: 700; color: #f1f5f9; margin: 0 0 8px; line-height: 1.3; }
    .vf-doc-subtitle { font-size: 15px; color: #94a3b8; margin: 0 0 24px; line-height: 1.5; }
    .vf-doc-body { font-size: 15px; line-height: 1.75; color: #e2e8f0; }
    .vf-doc-body h2 { font-size: 18px; font-weight: 600; color: #f1f5f9; margin: 28px 0 12px; }
    .vf-doc-body h3 { font-size: 16px; font-weight: 600; color: #f1f5f9; margin: 22px 0 10px; }
    .vf-doc-body p { margin: 0 0 14px; color: #e2e8f0; }
    .vf-doc-body ul, .vf-doc-body ol { margin: 0 0 14px; padding-left: 24px; color: #e2e8f0; }
    .vf-doc-body li { margin-bottom: 6px; }
    .vf-doc-body a { color: #6E5CFB; text-decoration: underline; }
    .vf-doc-body strong { color: #f1f5f9; }
    .vf-doc-body hr { border: none; border-top: 1px solid ${borderColor}; margin: 28px 0; }
    .vf-doc-badge {
      display: inline-block;
      padding: 4px 14px;
      border-radius: 9999px;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.03em;
      text-transform: uppercase;
    }
    .vf-badge-active { background: rgba(52,211,153,0.15); color: #34d399; }
    .vf-badge-pending { background: rgba(251,191,36,0.15); color: #fbbf24; }
    .vf-badge-overdue,
    .vf-badge-cancelled { background: rgba(248,113,113,0.15); color: #f87171; }
    .vf-badge-paid { background: rgba(52,211,153,0.15); color: #34d399; }
    .vf-doc-table { width: 100%; border-collapse: collapse; margin: 16px 0 24px; font-size: 14px; }
    .vf-doc-table th { text-align: left; padding: 10px 12px; background: rgba(110,92,251,0.1); color: #c4b5fd; font-weight: 600; border-bottom: 1px solid ${borderColor}; }
    .vf-doc-table td { padding: 10px 12px; border-bottom: 1px solid ${borderColor}; color: #e2e8f0; }
    .vf-doc-table tr:last-child td { border-bottom: none; }
    .vf-doc-footer { text-align: center; padding: 24px 0 32px; }
    .vf-doc-footer-text { font-size: 13px; color: #64748b; margin: 4px 0; line-height: 1.6; }
    .vf-doc-footer-link { color: #6E5CFB; text-decoration: none; }
    .vf-doc-btn {
      display: inline-block;
      padding: 10px 28px;
      border-radius: 8px;
      font-size: 14px;
      font-weight: 600;
      text-decoration: none;
      color: #ffffff;
      background: linear-gradient(135deg, #6E5CFB, #43358D);
      border: none;
      cursor: pointer;
    }
    .vf-doc-btn:hover { background: linear-gradient(135deg, #7d6dff, #5445a0); }
    .vf-doc-watermark {
      position: fixed; top: 50%; left: 50%; transform: translate(-50%,-50%) rotate(-30deg);
      font-size: 80px; font-weight: 900; color: rgba(110,92,251,0.06);
      pointer-events: none; z-index: 9999;
      letter-spacing: 0.1em; text-transform: uppercase;
      white-space: nowrap;
    }
    @media (max-width: 600px) {
      .vf-doc-card { padding: 24px 20px; }
      .vf-doc-title { font-size: 22px; }
      .vf-doc-watermark { font-size: 48px; }
    }
  `;
}

const PRINT_STYLES = `
@media print {
  @page { margin: 20mm; }
  body { background: #ffffff !important; }
  .vf-doc-wrapper { background: #ffffff !important; padding: 0 !important; }
  .vf-doc-card { box-shadow: none !important; border: 1px solid #ddd !important; background: #ffffff !important; padding: 24px !important; }
  .vf-doc-header { padding: 12px 0 !important; }
  .vf-doc-brand-text, .vf-doc-brand-vflow { color: #1f2937 !important; }
  .vf-doc-title { color: #111827 !important; }
  .vf-doc-subtitle { color: #6b7280 !important; }
  .vf-doc-body { color: #374151 !important; }
  .vf-doc-body h2, .vf-doc-body h3, .vf-doc-body strong { color: #111827 !important; }
  .vf-doc-body p, .vf-doc-body li { color: #374151 !important; }
  .vf-doc-table td { color: #374151 !important; }
  .vf-doc-footer-text { color: #9ca3af !important; }
  .vf-doc-watermark { color: rgba(110,92,251,0.08) !important; }
  .vf-doc-btn { display: none !important; }
  .vf-doc-table th { background: #f3f4f6 !important; color: #111827 !important; }
}
`;

// ── Branded Document Renderer ────────────────────────────────────────────

function renderBrandedDocument({ title, subtitle, body, watermark, showDownloadButton = false, downloadUrl = '#' }) {
  const bgColor = '#0f1117';
  const cardBg = '#1a1d27';
  const borderColor = '#2a2d3a';

  const downloadBtn = showDownloadButton
    ? `<div style="text-align:center;margin-top:24px;">
        <a href="${escapeHtml(downloadUrl)}" class="vf-doc-btn">Download Document</a>
       </div>`
    : '';

  const watermarkHtml = watermark
    ? `<div class="vf-doc-watermark">${escapeHtml(watermark)}</div>`
    : '';

  const currentYear = new Date().getFullYear();

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<meta name="color-scheme" content="dark">
<meta name="format-detection" content="telephone=no,address=no,email=no">
<title>${escapeHtml(title)} — V-Flow AI</title>
<style>${inlineStyles(bgColor, cardBg, borderColor)}${PRINT_STYLES}</style>
</head>
<body>
<div class="vf-doc-wrapper" style="width:100%;background-color:${bgColor};padding:32px 16px;">
  <div class="vf-doc-container" style="max-width:680px;margin:0 auto;">

    <!-- Header -->
    <div class="vf-doc-header" style="text-align:center;padding:24px 0 8px;">
      <a class="vf-doc-brand" href="https://v-flow-ai.com" style="display:flex;align-items:center;justify-content:center;gap:12px;text-decoration:none;">
        ${LOGO_SVG}
        <span style="font-size:22px;font-weight:700;letter-spacing:-0.02em;">
          <span class="vf-doc-brand-vflow" style="color:#e2e8f0;">V-Flow</span>
          <span class="vf-doc-brand-ai" style="color:#6E5CFB;">AI</span>
        </span>
      </a>
    </div>

    <!-- Card -->
    <div class="vf-doc-card" style="background-color:${cardBg};border:1px solid ${borderColor};border-radius:12px;padding:40px 48px;margin:24px 0;box-shadow:0 8px 32px rgba(0,0,0,0.3);">

      <!-- Watermark -->
      ${watermarkHtml}

      <!-- Title -->
      <h1 class="vf-doc-title" style="font-size:26px;font-weight:700;color:#f1f5f9;margin:0 0 8px;line-height:1.3;">${escapeHtml(title)}</h1>
      ${subtitle ? `<p class="vf-doc-subtitle" style="font-size:15px;color:#94a3b8;margin:0 0 24px;line-height:1.5;">${escapeHtml(subtitle)}</p>` : ''}

      <!-- Body -->
      <div class="vf-doc-body" style="font-size:15px;line-height:1.75;color:#e2e8f0;">
        ${body}
      </div>

      <!-- Download Button -->
      ${downloadBtn}
    </div>

    <!-- Footer -->
    <div class="vf-doc-footer" style="text-align:center;padding:24px 0 32px;">
      <p class="vf-doc-footer-text" style="font-size:13px;color:#64748b;margin:4px 0;line-height:1.6;">
        V-Flow AI &mdash; Intelligent Voice &amp; Audio Platform
      </p>
      <p class="vf-doc-footer-text" style="font-size:13px;color:#64748b;margin:4px 0;line-height:1.6;">
        <a href="https://v-flow-ai.com" class="vf-doc-footer-link" style="color:#6E5CFB;text-decoration:none;">v-flow-ai.com</a>
        &nbsp;&middot;&nbsp;
        <a href="mailto:support@v-flow-ai.com" class="vf-doc-footer-link" style="color:#6E5CFB;text-decoration:none;">support@v-flow-ai.com</a>
      </p>
      <p class="vf-doc-footer-text" style="font-size:13px;color:#64748b;margin:4px 0;line-height:1.6;">
        &copy; ${currentYear} V-Flow AI. All rights reserved.
      </p>
    </div>

  </div>
</div>
</body>
</html>`;
}

// ═════════════════════════════════════════════════════════════════════════
//  1. WELCOME DOCUMENT
// ═════════════════════════════════════════════════════════════════════════

function renderWelcomeDocument(data) {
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

  return renderBrandedDocument({
    title: 'Welcome to V-Flow AI',
    subtitle: `Getting started guide for ${escapeHtml(data.planName)} plan`,
    body,
  });
}

// ═════════════════════════════════════════════════════════════════════════
//  2. INVOICE DOCUMENT
// ═════════════════════════════════════════════════════════════════════════

const STATUS_BADGE = {
  paid: '<span class="vf-badge vf-badge-paid" style="display:inline-block;padding:4px 14px;border-radius:9999px;font-size:12px;font-weight:600;letter-spacing:0.03em;text-transform:uppercase;background:rgba(52,211,153,0.15);color:#34d399;">PAID</span>',
  pending: '<span class="vf-badge vf-badge-pending" style="display:inline-block;padding:4px 14px;border-radius:9999px;font-size:12px;font-weight:600;letter-spacing:0.03em;text-transform:uppercase;background:rgba(251,191,36,0.15);color:#fbbf24;">PENDING</span>',
  overdue: '<span class="vf-badge vf-badge-overdue" style="display:inline-block;padding:4px 14px;border-radius:9999px;font-size:12px;font-weight:600;letter-spacing:0.03em;text-transform:uppercase;background:rgba(248,113,113,0.15);color:#f87171;">OVERDUE</span>',
  cancelled: '<span class="vf-badge vf-badge-cancelled" style="display:inline-block;padding:4px 14px;border-radius:9999px;font-size:12px;font-weight:600;letter-spacing:0.03em;text-transform:uppercase;background:rgba(248,113,113,0.15);color:#f87171;">CANCELLED</span>',
};

function renderInvoiceDocument(data) {
  const statusBadge = STATUS_BADGE[data.status] || STATUS_BADGE.pending;

  const itemRows = data.items
    .map((item, i) => `
<tr${i === data.items.length - 1 ? ' style="border-bottom:none;"' : ''}>
  <td style="padding:12px;border-bottom:1px solid #2a2d3a;color:#e2e8f0;">${escapeHtml(item.description)}</td>
  <td style="padding:12px;border-bottom:1px solid #2a2d3a;color:#94a3b8;text-align:center;">${item.quantity}</td>
  <td style="padding:12px;border-bottom:1px solid #2a2d3a;color:#e2e8f0;text-align:right;font-family:monospace;font-size:13px;">${fmtCurrency(item.unitPrice, data.currencySymbol, data.currency)}</td>
  <td style="padding:12px;border-bottom:1px solid #2a2d3a;color:#e2e8f0;text-align:right;font-family:monospace;font-size:13px;font-weight:600;">${fmtCurrency(item.amount, data.currencySymbol, data.currency)}</td>
</tr>`)
    .join('\n');

  const totalsRows = `
<tr>
  <td colspan="3" style="padding:10px 12px;color:#94a3b8;text-align:right;font-size:14px;">Subtotal</td>
  <td style="padding:10px 12px;color:#e2e8f0;text-align:right;font-family:monospace;font-size:14px;">${fmtCurrency(data.subtotal, data.currencySymbol, data.currency)}</td>
</tr>
${data.taxPercent != null && data.taxAmount != null ? `
<tr>
  <td colspan="3" style="padding:10px 12px;color:#94a3b8;text-align:right;font-size:14px;">Tax (${data.taxPercent}%)</td>
  <td style="padding:10px 12px;color:#e2e8f0;text-align:right;font-family:monospace;font-size:14px;">${fmtCurrency(data.taxAmount, data.currencySymbol, data.currency)}</td>
</tr>` : ''}
<tr>
  <td colspan="3" style="padding:12px;color:#f1f5f9;text-align:right;font-size:16px;font-weight:700;border-top:2px solid #6E5CFB;">Total Due</td>
  <td style="padding:12px;color:#6E5CFB;text-align:right;font-family:monospace;font-size:16px;font-weight:700;border-top:2px solid #6E5CFB;">${fmtCurrency(data.total, data.currencySymbol, data.currency)}</td>
</tr>`;

  const metaRows = [
    ['Invoice Number', escapeHtml(data.invoiceNumber)],
    ['Invoice Date', escapeHtml(data.invoiceDate)],
    ...(data.dueDate ? [['Due Date', escapeHtml(data.dueDate)]] : []),
    ...(data.paidAt ? [['Paid Date', escapeHtml(data.paidAt)]] : []),
    ['Status', statusBadge],
  ]
    .map(([label, value]) => `
<tr>
  <th style="text-align:left;padding:8px 12px;background:rgba(110,92,251,0.1);color:#c4b5fd;font-weight:600;border-bottom:1px solid #2a2d3a;width:30%;">${label}</th>
  <td style="padding:8px 12px;border-bottom:1px solid #2a2d3a;color:#e2e8f0;">${value}</td>
</tr>`)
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

  return renderBrandedDocument({
    title: 'INVOICE',
    subtitle: `${escapeHtml(data.invoiceNumber)} — ${escapeHtml(data.invoiceDate)}`,
    body,
  });
}

// ═════════════════════════════════════════════════════════════════════════
//  3. CONSENT DOCUMENT
// ═════════════════════════════════════════════════════════════════════════

function renderConsentDocument(data) {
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
  ${data.status === 'active'
    ? `<p style="margin:0;font-size:14px;color:#e2e8f0;">You have the right to withdraw this consent at any time. To withdraw, visit your <strong>Account Settings → Voice Clone</strong> section in the app or contact <a href="mailto:legal@v-flow-ai.com" style="color:#6E5CFB;">legal@v-flow-ai.com</a>. Withdrawal does not affect the lawfulness of processing carried out before withdrawal.</p>`
    : `<p style="margin:0;font-size:14px;color:#e2e8f0;">This consent was withdrawn on ${escapeHtml(data.consentedAtFormatted)}. All voice biometric data associated with this consent has been scheduled for deletion in accordance with our retention policy.</p>`
  }
</div>

<hr style="border:none;border-top:1px solid #2a2d3a;margin:28px 0;" />

<p style="font-size:13px;color:#64748b;text-align:center;">
  <strong>This is a legally binding document.</strong> It records the precise consent transaction and
  serves as the authoritative audit trail for voice biometric processing.
</p>`;

  return renderBrandedDocument({
    title: 'VOICE BIOMETRIC CONSENT FORM',
    subtitle: `${data.status === 'active' ? 'Consent Granted' : 'Consent Withdrawn'} — ${escapeHtml(data.consentedAtFormatted)}`,
    body,
  });
}

// ═════════════════════════════════════════════════════════════════════════
//  MAIN
// ═════════════════════════════════════════════════════════════════════════

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT_DIR = join(ROOT, 'docs', 'samples');

mkdirSync(OUT_DIR, { recursive: true });

// ── 1. Welcome Document ─────────────────────────────────────────────────

const welcomeHtml = renderWelcomeDocument({
  userName: 'Priya Sharma',
  userEmail: 'priya@example.com',
  planName: 'Pro Monthly',
  signupDateFormatted: 'June 16, 2026',
});

writeFileSync(join(OUT_DIR, 'welcome.html'), welcomeHtml, 'utf-8');
console.log('✅  docs/samples/welcome.html');

// ── 2. Invoice Document ─────────────────────────────────────────────────

const invoiceHtml = renderInvoiceDocument({
  invoiceNumber: 'INV-2026-0001',
  customerName: 'Priya Sharma',
  customerEmail: 'priya@example.com',
  items: [
    { description: 'Pro Monthly Subscription', quantity: 1, unitPrice: 139, amount: 139 },
  ],
  subtotal: 139,
  taxPercent: null,
  taxAmount: null,
  total: 139,
  currency: 'INR',
  currencySymbol: '₹',
  amountFormatted: '₹139.00',
  status: 'paid',
  invoiceDate: 'June 16, 2026',
  dueDate: 'July 16, 2026',
  paidAt: 'June 16, 2026',
});

writeFileSync(join(OUT_DIR, 'invoice.html'), invoiceHtml, 'utf-8');
console.log('✅  docs/samples/invoice.html');

// ── 3. Consent Document ─────────────────────────────────────────────────

const consentHtml = renderConsentDocument({
  consentId: 'consent_a1b2c3d4-e5f6-7890-abcd-ef1234567890',
  uid: 'user_abc123xyz',
  userEmail: 'priya@example.com',
  userName: 'Priya Sharma',
  consentText: 'I explicitly consent to V-Flow AI collecting, processing, and storing my voice biometric data for the purpose of voice cloning. I confirm that I am the person whose voice is being cloned, OR I have explicit written permission from that person. I understand that my voice data may be retained for up to 30 days and can be withdrawn at any time. I acknowledge that providing false information may result in account termination and legal liability.',
  consentVersion: '1.0',
  audioContentType: 'audio/wav',
  audioSampleHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  consentedAt: '2026-06-16T10:30:00Z',
  consentedAtFormatted: 'June 16, 2026, 04:00 PM',
  ipAddress: '103.95.84.12',
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0',
  status: 'active',
});

writeFileSync(join(OUT_DIR, 'consent.html'), consentHtml, 'utf-8');
console.log('✅  docs/samples/consent.html');

console.log(`\n📁  All samples written to: ${OUT_DIR}`);
console.log('📂  Open any .html file in your browser to preview.');
