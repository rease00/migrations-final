import fs from 'fs';

const data = JSON.parse(fs.readFileSync('dead-code-result.json', 'utf8'));
const deadNames = new Set(data.deadExports.map(d => d.exportName));
const checks = ['Onboarding', 'VoicesWorkspace', 'UserIdSetup', 'NotificationCenter', 'CookieConsent', 'WalletView', 'LegalCenter', 'Profile', 'PublicLandingPage', 'AppBillingPage', 'BillingCenter', 'PlanGrid', 'PackGrid', 'InvoiceTable', 'UsageDashboard', 'EngineEconomics', 'CommandPalette', 'AppToaster', 'LegalLinks', 'MarketingLandingV2'];

console.log('=== Name-based checks (rough — duplicate names across files may confuse) ===');
for (const c of checks) {
  const isDead = deadNames.has(c);
  const entries = data.deadExports.filter(d => d.exportName === c);
  console.log(isDead ? '❌ DEAD: ' : '✅ ALIVE: ', c, entries.length > 0 ? `(${entries.map(e=>e.file).join(', ')})` : '');
}

// Check Onboarding specifically
const onboardingDead = data.deadExports.filter(d => d.file.includes('Onboarding'));
console.log('\n=== Onboarding dead entries:', onboardingDead.length, '===');
onboardingDead.forEach(d => console.log('  ', d.file, '-', d.exportName));

// Check for specific known-alive exports
console.log('\n=== Live exports we expect to find ===');
const liveExpected = ['Onboarding', 'VoicesWorkspace', 'UserIdSetup', 'CookieConsent', 'LegalCenter', 'Profile'];
for (const name of liveExpected) {
  const inDead = data.deadExports.find(d => d.exportName === name);
  console.log(name, inDead ? `❌ INCORRECTLY flagged dead (${inDead.file})` : '✅ CORRECTLY NOT in dead list');
}

console.log(`\n=== Summary ===`);
console.log(`Dead exports: ${data.deadExports.length}`);
console.log(`Dead files: ${data.orphans.length}`);
console.log(`Features: ${data.summary.featuresScanned}`);
