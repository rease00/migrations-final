/**
 * V-Flow AI — Branded Document Layout
 *
 * Shared HTML wrapper for ALL generated documents (legal, invoices,
 * consent forms, welcome guides, etc.). Returns a complete, standalone
 * HTML document string with inline styles for email client compatibility
 * plus a <style> block for @media print.
 *
 * Brand identity:
 *   Deep purple:  #43358D
 *   Vibrant:      #6E5CFB
 *   Accent pink:  #FF4AA6
 *   Background:   #0f1117
 */

export interface BrandedDocumentOptions {
  /** Primary heading shown in the header area */
  title: string;
  /** Optional subtitle rendered below the title */
  subtitle?: string;
  /** Full inner HTML content for the card body */
  body: string;
  /** Optional watermark overlay text (e.g. "DRAFT", "COPY") */
  watermark?: string;
  /** Whether to show a download button below the card */
  showDownloadButton?: boolean;
  /** URL the download button links to */
  downloadUrl?: string;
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

// ── Inline CSS (emailed to almost every client) ──────────────────────────
function inlineStyles(bgColor: string, cardBg: string, borderColor: string): string {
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

// ── Print styles embedded separately ─────────────────────────────────────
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

// ── Render ───────────────────────────────────────────────────────────────
export function renderBrandedDocument(opts: BrandedDocumentOptions): string {
  const {
    title,
    subtitle,
    body,
    watermark,
    showDownloadButton = false,
    downloadUrl = '#',
  } = opts;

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
          <span style="color:#e2e8f0;">V-Flow</span>
          <span style="color:#6E5CFB;">AI</span>
        </span>
      </a>
    </div>

    <!-- Card -->
    <div class="vf-doc-card" style="background-color:${cardBg};border:1px solid ${borderColor};border-radius:12px;padding:40px 48px;margin:24px 0;box-shadow:0 8px 32px rgba(0,0,0,0.3);">
      <h1 class="vf-doc-title" style="font-size:26px;font-weight:700;color:#f1f5f9;margin:0 0 8px;line-height:1.3;">${escapeHtml(title)}</h1>
      ${subtitle ? `<p class="vf-doc-subtitle" style="font-size:15px;color:#94a3b8;margin:0 0 24px;line-height:1.5;">${escapeHtml(subtitle)}</p>` : ''}
      <div class="vf-doc-body" style="font-size:15px;line-height:1.75;color:#e2e8f0;">
        ${body}
      </div>
      ${downloadBtn}
    </div>

    <!-- Footer -->
    <div class="vf-doc-footer" style="text-align:center;padding:24px 0 32px;">
      <p class="vf-doc-footer-text" style="font-size:13px;color:#64748b;margin:4px 0;line-height:1.6;">
        V-Flow AI &mdash; Intelligent Voice &amp; Audio Platform
      </p>
      <p class="vf-doc-footer-text" style="font-size:13px;color:#64748b;margin:4px 0;line-height:1.6;">
        <a href="mailto:support@v-flow-ai.com" class="vf-doc-footer-link" style="color:#6E5CFB;text-decoration:none;">support@v-flow-ai.com</a>
        &nbsp;&middot;&nbsp;
        <a href="https://v-flow-ai.com" class="vf-doc-footer-link" style="color:#6E5CFB;text-decoration:none;">v-flow-ai.com</a>
      </p>
      <p class="vf-doc-footer-text" style="font-size:13px;color:#64748b;margin:4px 0;line-height:1.6;">
        &copy; ${currentYear} V-Flow AI. All rights reserved.
      </p>
    </div>

  </div>
</div>
${watermarkHtml}
</body>
</html>`;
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
