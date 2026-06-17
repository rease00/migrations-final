import { createHash } from 'crypto';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

const base = 'C:\\Users\\rease\\Desktop\\vflowai';
const dirs = [
  { name: 'frontend/src/components', path: join(base, 'frontend/src/components') },
  { name: 'apps/studio/src/components', path: join(base, 'apps/studio/src/components') },
  { name: 'apps/landing/src/components', path: join(base, 'apps/landing/src/components') },
];
const uiDirs = [
  { name: 'frontend/src/ui', path: join(base, 'frontend/src/ui') },
  { name: 'apps/studio/src/ui', path: join(base, 'apps/studio/src/ui') },
  { name: 'apps/landing/src/ui', path: join(base, 'apps/landing/src/ui') },
];

function getAllFiles(dirPath) {
  const results = [];
  try {
    const entries = readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = join(dirPath, entry.name);
      if (entry.isDirectory()) {
        results.push(...getAllFiles(fullPath));
      } else if (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts')) {
        results.push(fullPath);
      }
    }
  } catch (e) { /* dir doesn't exist */ }
  return results;
}

function md5(filePath) {
  try {
    return createHash('md5').update(readFileSync(filePath)).digest('hex');
  } catch { return null; }
}

function compareDirGroup(dirList, label) {
  const fileMap = new Map(); // relPath -> { dirName -> { hash, fullPath } }

  for (const dir of dirList) {
    const files = getAllFiles(dir.path);
    for (const filePath of files) {
      const relPath = relative(dir.path, filePath).replace(/\\/g, '/');
      const hash = md5(filePath);
      if (!hash) continue;
      if (!fileMap.has(relPath)) fileMap.set(relPath, {});
      fileMap.get(relPath)[dir.name] = { hash, fullPath: filePath };
    }
  }

  const identical = [];
  const different = [];
  const singletons = [];

  for (const [relPath, locations] of Object.entries(Object.fromEntries(fileMap))) {
    const locNames = Object.keys(locations);
    if (locNames.length === 1) {
      singletons.push({ relPath, location: locNames[0] });
      continue;
    }
    const hashes = [...new Set(locNames.map(l => locations[l].hash))];
    if (hashes.length === 1) {
      identical.push({ relPath, locations: locNames, hash: hashes[0] });
    } else {
      different.push({ relPath, locations: locNames, hashes: locNames.map(l => ({ name: l, hash: locations[l].hash })) });
    }
  }

  console.log(`\n=== ${label} ===`);
  console.log(`\n--- IDENTICAL (can delete copies) ---`);
  if (identical.length === 0) console.log('  (none)');
  for (const f of identical.sort((a,b) => a.relPath.localeCompare(b.relPath))) {
    console.log(`  ${f.relPath}  [${f.locations.length} copies]`);
    for (const loc of f.locations) console.log(`    - ${loc}`);
  }

  console.log(`\n--- DIFFERENT (need merge decisions) ---`);
  if (different.length === 0) console.log('  (none)');
  for (const f of different.sort((a,b) => a.relPath.localeCompare(b.relPath))) {
    console.log(`  ${f.relPath}`);
    for (const h of f.hashes) console.log(`    - ${h.name} => ${h.hash}`);
  }

  console.log(`\n--- SINGLETON (unique to one location) ---`);
  if (singletons.length === 0) console.log('  (none)');
  for (const f of singletons.sort((a,b) => a.relPath.localeCompare(b.relPath))) {
    console.log(`  ${f.relPath}  [${f.location}]`);
  }

  return { identical, different, singletons };
}

console.log('### COMPONENTS ###');
const compResult = compareDirGroup(dirs, 'components/');

console.log('\n\n### UI PRIMITIVES ###');
const uiResult = compareDirGroup(uiDirs, 'ui/');

// Summary
console.log('\n\n### SUMMARY ###');
console.log(`Components: ${compResult.identical.length} identical, ${compResult.different.length} different, ${compResult.singletons.length} unique`);
console.log(`UI: ${uiResult.identical.length} identical, ${uiResult.different.length} different, ${uiResult.singletons.length} unique`);
console.log(`TOTAL IDENTICAL (safe to dedupe): ${compResult.identical.length + uiResult.identical.length}`);
console.log(`TOTAL DIFFERENT (need review): ${compResult.different.length + uiResult.different.length}`);
console.log(`TOTAL SINGLETON: ${compResult.singletons.length + uiResult.singletons.length}`);

// Write JSON for further analysis
const output = { components: compResult, ui: uiResult };
import { writeFileSync } from 'fs';
writeFileSync(join(base, 'scripts/hash-results.json'), JSON.stringify(output, null, 2));
console.log('\nJSON results written to scripts/hash-results.json');
