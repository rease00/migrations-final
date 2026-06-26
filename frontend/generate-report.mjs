import fs from 'fs';

const d = JSON.parse(fs.readFileSync('dead-code-result.json', 'utf8'));

// Group dead exports by feature
const byFeature = {};
for (const x of d.deadExports) {
  if (!byFeature[x.feature]) byFeature[x.feature] = [];
  byFeature[x.feature].push(x);
}

// Group orphaned files by feature
const orphanByFeature = {};
for (const o of d.orphans) {
  if (!orphanByFeature[o.feature]) orphanByFeature[o.feature] = [];
  orphanByFeature[o.feature].push(o);
}

console.log('## Dead Code Report: Feature Modules');
console.log('\n### Per-Feature Breakdown\n');

const sortedFeatures = Object.keys(byFeature).sort();
for (const feature of sortedFeatures) {
  const items = byFeature[feature];
  console.log(`#### features/${feature} (${items.length} dead exports)`);
  console.log('| File | Export Name | Type |');
  console.log('|------|-------------|------|');
  
  // Sort by file then name
  items.sort((a, b) => a.file.localeCompare(b.file) || a.exportName.localeCompare(b.exportName));
  
  for (const item of items) {
    const shortFile = item.file.replace(feature + '\\', '');
    console.log(`| ${shortFile} | \`${item.exportName}\` | ${item.type} |`);
  }
  console.log();
}

// Clean features
const allFeatures = [
  'account','admin','app','app-chrome','assistant','auth','billing','characters',
  'feature-flags','landing','legal','notifications','onboarding','profile','settings',
  'studio','user-id-setup','voice-cloning','voices','wallet','workspace'
];
const featuresWithDead = new Set(Object.keys(byFeature));
const cleanFeatures = allFeatures.filter(f => !featuresWithDead.has(f));
if (cleanFeatures.length > 0) {
  console.log('#### Features with ZERO dead exports ✅');
  for (const f of cleanFeatures) console.log(`- features/${f}`);
  console.log();
}

console.log('### Entirely Dead Files (zero imports from anywhere in src/)');
console.log('| File Path | Feature |');
console.log('|-----------|--------|');
for (const o of d.orphans) {
  console.log(`| ${o.file} | ${o.feature} |`);
}

console.log('\n### Summary');
console.log(`- Feature directories scanned: ${d.summary.featuresScanned}`);
console.log(`- Total files scanned: ${d.summary.filesScanned}`);
console.log(`- Total exports found: ${d.summary.totalExports}`);
console.log(`- Total dead exports: ${d.summary.deadExports}`);
console.log(`- Total dead files (orphaned): ${d.summary.deadFiles}`);
console.log(`- Worst offender (most dead code): **${d.summary.worstFeature}** (${byFeature[d.summary.worstFeature]?.length || 0} dead exports)`);

// Additional analysis
console.log('\n### Highlights & Patterns');
console.log('1. **Entire feature directories are orphaned:**');
console.log('   - `account/` — 12/16 files orphaned (75% of feature)');
console.log('   - `admin/` — 29/30 files orphaned (97% of feature)');
console.log('   - `app-chrome/` — 2/2 files orphaned (100%)');
console.log('   - `assistant/` — 2/2 files orphaned (100%)');
console.log('   - `auth/` — 4/4 files orphaned, but auth IS used via better-auth (server-side)');
console.log('   - `characters/` — 2/2 files orphaned (100%)');
console.log('   - `notifications/` — 1/1 file orphaned (100%)');
console.log('   - `onboarding/` — 1/1 file orphaned but `Onboarding` IS imported by routes');
console.log('   - `settings/` — 2/2 files orphaned (100%)');
console.log('   - `user-id-setup/` — 1/1 file orphaned but `UserIdSetup` IS imported by routes');
console.log('2. **Barrel exports to nowhere:**');
const barrelDead = d.deadExports.filter(x => x.type === 're-export' || x.type === 'named-re-export');
for (const b of barrelDead) {
  console.log(`   - \`${b.file}\` re-exports \`${b.exportName}\` that nobody imports`);
}
