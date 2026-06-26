import fs from 'fs';

const d = JSON.parse(fs.readFileSync('dead-code-result.json', 'utf8'));

console.log('=== SUMMARY ===');
console.log(JSON.stringify(d.summary, null, 2));

// Per-feature dead export counts
const byFeature = {};
for (const x of d.deadExports) {
  byFeature[x.feature] = (byFeature[x.feature] || 0) + 1;
}
const sorted = Object.entries(byFeature).sort((a, b) => b[1] - a[1]);
console.log('\n=== PER-FEATURE DEAD EXPORT COUNTS ===');
for (const [f, c] of sorted) console.log(`${f}: ${c}`);

// Orphaned files by feature
const orphanByFeature = {};
for (const o of d.orphans) {
  orphanByFeature[o.feature] = (orphanByFeature[o.feature] || 0) + 1;
}
const sortedO = Object.entries(orphanByFeature).sort((a, b) => b[1] - a[1]);
console.log('\n=== ORPHANED FILES BY FEATURE ===');
for (const [f, c] of sortedO) console.log(`${f}: ${c}`);

// Total unique dead exports
console.log(`\nTotal dead exports: ${d.deadExports.length}`);
console.log(`Total orphaned files: ${d.orphans.length}`);
console.log(`Features scanned: ${d.summary.featuresScanned}`);
console.log(`\nWorst feature: ${d.summary.worstFeature}`);

// Count dead exports by type
const byType = {};
for (const x of d.deadExports) {
  byType[x.type] = (byType[x.type] || 0) + 1;
}
console.log('\n=== DEAD EXPORTS BY TYPE ===');
for (const [t, c] of Object.entries(byType).sort((a, b) => b[1] - a[1])) {
  console.log(`${t}: ${c}`);
}
