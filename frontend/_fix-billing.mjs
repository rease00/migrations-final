import { readFileSync, writeFileSync } from 'fs';

const FILE = 'src/features/billing/surface/BillingSurface.tsx';
let c = readFileSync(FILE, 'utf8');

// ===== TOKEN SECTION =====
// Find the grid opening inside the token tab
const TOKEN_GRID_MARKER = '<div className="mx-auto max-w-5xl">\n  <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">';
const TOKEN_GRID_IDX = c.indexOf(TOKEN_GRID_MARKER);
if (TOKEN_GRID_IDX === -1) { console.error('ERROR: Token grid marker not found'); process.exit(1); }

// Find the end of the token section — look for the closing </div> followed by the VC section
const VC_MARKER = "{activeTab === 'vc' && (";
const VC_IDX = c.indexOf(VC_MARKER);
if (VC_IDX === -1) { console.error('ERROR: VC marker not found'); process.exit(1); }

const TOKEN_NEW = `<div className="mx-auto max-w-5xl">
  <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
    {BILLING_TOKEN_PACK_ROWS.map((pack) => {
      const isSelected = selectedPack === pack.key;
      const benefitPercent = Math.max(0, Number(pack.benefitPercent || 0));
      return (
        <button
          key={pack.key}
          onClick={() => setSelectedPack(pack.key)}
          className={\`group relative flex flex-col items-start rounded-xl border p-4 text-left transition-all duration-200 \${
            isSelected
              ? 'border-cyan-500 bg-cyan-500/5 ring-1 ring-cyan-500/50'
              : 'border-white/10 hover:border-white/20 hover:bg-white/[0.03]'
          }\`}
        >
          <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">{pack.label}</div>
          <div className="mt-1.5 text-xl font-bold text-white">{formatPrice(pack.priceInr, 'INR')}</div>
          {displayCurrency !== 'INR' && (
            <div className="text-[11px] text-slate-500">≈ {formatPrice(pack.priceInr, displayCurrency)}</div>
          )}
          <div className="mt-1.5 text-sm font-medium text-cyan-400">{formatNumber(pack.vf)} VF</div>
          {benefitPercent > 0 && (
            <div className="mt-2 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
              +{benefitPercent}% bonus
            </div>
          )}
          {isSelected && (
            <div className="absolute top-2 right-2 text-cyan-400"><Check size={14} /></div>
          )}
        </button>
      );
    })}
  </div>
  <div className="mt-4 flex items-center justify-center gap-2 text-xs text-slate-500">
    <Clock size={12} /> Valid for 2 months
  </div>
  <div className="mt-3 flex flex-col items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-4 sm:flex-row">
    <div className="text-sm text-slate-300">
      <span className="text-white font-medium">{selectedPackSummary.label}</span>:
      <span className="font-semibold"> {formatNumber(selectedPackSummary.vf)} VF</span> for {formatPrice(selectedPackSummary.priceInr, 'INR')}
      {displayCurrency !== 'INR' && <span className="text-xs text-slate-500"> (≈ {formatPrice(selectedPackSummary.priceInr, displayCurrency)})</span>}
    </div>
    <button onClick={() => void handleTokenCheckout()} disabled={Boolean(loadingKey) || billingCheckoutLocked}
      className="h-10 px-6 rounded-lg bg-white text-sm font-semibold text-black hover:bg-slate-200 transition-all active:scale-[0.97] disabled:opacity-50">
      {loadingKey === \`token:\${selectedPack}\` ? 'Starting...' : 'Checkout'}
    </button>
  </div>
</div>`;

c = c.substring(0, TOKEN_GRID_IDX) + TOKEN_NEW + c.substring(VC_IDX);
console.log('Token section replaced OK');

// ===== VC SECTION =====
const VC_OLD_START = `{activeTab === 'vc' && (\n              <div className="mx-auto max-w-5xl">`;
const VC_OLD_IDX = c.indexOf(VC_OLD_START);
if (VC_OLD_IDX === -1) { console.error('ERROR: VC old start not found'); process.exit(1); }

// Find the VC section end: look for the pattern before the closing main area
const VC_CLOSE = `            </div>\n\n\n          </div>\n        </main>`;
const VC_CLOSE_IDX = c.indexOf(VC_CLOSE);
if (VC_CLOSE_IDX === -1) {
  // Try alternate patterns
  const patterns = [
    `            </div>\n\n          </div>\n        </main>`,
    `          </div>\n        </main>`
  ];
  for (const p of patterns) {
    const idx = c.indexOf(p, VC_OLD_IDX);
    if (idx > 0) {
      console.log('Found close pattern at:', idx);
    }
  }
  console.error('ERROR: VC close not found');
  process.exit(1);
}

const VC_NEW = `{activeTab === 'vc' && (
              <div className="mx-auto max-w-5xl">
  <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
    {BILLING_VC_PACK_ROWS.map((pack) => {
      const isSelected = selectedVcPack === pack.key;
      return (
        <button
          key={pack.key}
          onClick={() => setSelectedVcPack(pack.key)}
          className={\`group relative flex flex-col items-start rounded-xl border p-4 text-left transition-all duration-200 \${
            isSelected
              ? 'border-cyan-500 bg-cyan-500/5 ring-1 ring-cyan-500/50'
              : 'border-white/10 hover:border-white/20 hover:bg-white/[0.03]'
          }\`}
        >
          <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">{pack.label}</div>
          <div className="mt-1.5 text-xl font-bold text-white">{formatPrice(pack.priceInr, 'INR')}</div>
          {displayCurrency !== 'INR' && (
            <div className="text-[11px] text-slate-500">≈ {formatPrice(pack.priceInr, displayCurrency)}</div>
          )}
          <div className="mt-1.5 text-sm font-medium text-cyan-400">{formatNumber(pack.vc)} Minutes</div>
          {isSelected && (
            <div className="absolute top-2 right-2 text-cyan-400"><Check size={14} /></div>
          )}
        </button>
      );
    })}
  </div>
  <div className="mt-4 flex items-center justify-center gap-2 text-xs text-slate-500">
    <Clock size={12} /> Valid for 2 months
  </div>
  <div className="mt-3 flex flex-col items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-4 sm:flex-row">
    <div className="text-sm text-slate-300">
      <span className="text-white font-medium">{selectedVcPackSummary.label}</span>:
      <span className="font-semibold"> {formatNumber(selectedVcPackSummary.vc)} Mins</span> for {formatPrice(selectedVcPackSummary.priceInr, 'INR')}
      {displayCurrency !== 'INR' && <span className="text-xs text-slate-500"> (≈ {formatPrice(selectedVcPackSummary.priceInr, displayCurrency)})</span>}
    </div>
    <button onClick={() => void handleVcCheckout()} disabled={Boolean(loadingKey) || billingCheckoutLocked}
      className="h-10 px-6 rounded-lg bg-white text-sm font-semibold text-black hover:bg-slate-200 transition-all active:scale-[0.97] disabled:opacity-50">
      {loadingKey === \`vc:\${selectedVcPack}\` ? 'Starting...' : 'Checkout'}
    </button>
  </div>
</div>`;

c = c.substring(0, VC_OLD_IDX) + VC_NEW + c.substring(VC_CLOSE_IDX);
console.log('VC section replaced OK');

// ===== FINAL CHECKS =====
const oldRefs = ['formatInr', 'formatUsd', 'formatNativeCurrency', 'formatVcPrice', 'SupportedBillingDisplayCurrency', 'VC_DISPLAY_INR_FX_RATES', 'nativeCurrencyCode', 'EUR_COUNTRY_CODES', 'COUNTRY_TO_NATIVE_CURRENCY', 'resolveNativeCurrencyCode'];
let issues = 0;
for (const ref of oldRefs) {
  if (c.includes(ref)) {
    console.error(`WARN: Old reference "${ref}" still exists`);
    issues++;
  }
}

writeFileSync(FILE, c, 'utf8');
console.log(`Done! Issues: ${issues}`);
