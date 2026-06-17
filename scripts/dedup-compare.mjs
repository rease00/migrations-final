import { createHash } from 'crypto';
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'fs';
import { join, relative, extname } from 'path';

const base = 'C:\\Users\\rease\\Desktop\\vflowai';

function getAllFiles(dirPath) {
  const results = [];
  if (!existsSync(dirPath)) return results;
  const entries = readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fp = join(dirPath, entry.name);
    if (entry.isDirectory()) results.push(...getAllFiles(fp));
    else if (['.tsx', '.ts'].includes(extname(entry.name))) results.push(fp);
  }
  return results;
}

function md5(filePath) {
  return createHash('md5').update(readFileSync(filePath)).digest('hex');
}

function compareGroup(label, dirList) {
  const fileMap = new Map();
  for (const { name, path } of dirList) {
    for (const fp of getAllFiles(path)) {
      const rel = fp.replace(path + '\\', '').replace(/\//g, '/');
      const hash = md5(fp);
      if (!fileMap.has(rel)) fileMap.set(rel, {});
      fileMap.get(rel)[name] = hash;
    }
  }

  const lines = [];
  lines.push(`\n### ${label} ###\n`);

  const identical = [], different = [], single = [];
  for (const [rel, locs] of fileMap) {
    const keys = Object.keys(locs);
    if (keys.length === 1) { single.push({ rel, loc: keys[0] }); continue; }
    const hashes = [...new Set(keys.map(k => locs[k]))];
    if (hashes.length === 1) identical.push({ rel, keys });
    else different.push({ rel, keys, hashes: keys.map(k => ({ name: k, hash: locs[k] })) });
  }

  lines.push('#### IDENTICAL (safe to remove copies) ####');
  if (!identical.length) lines.push('(none)');
  for (const f of identical.sort((a,b) => a.rel.localeCompare(b.rel)))
    lines.push(`- ${f.rel} [${f.keys.join(', ')}]`);

  lines.push('\n#### DIFFERENT (need merge) ####');
  if (!different.length) lines.push('(none)');
  for (const f of different.sort((a,b) => a.rel.localeCompare(b.rel))) {
    lines.push(`- ${f.rel}`);
    for (const h of f.hashes) lines.push(`    ${h.name}: ${h.hash}`);
  }

  lines.push('\n#### SINGLETON ####');
  if (!single.length) lines.push('(none)');
  for (const f of single.sort((a,b) => a.rel.localeCompare(b.rel)))
    lines.push(`- ${f.rel} [${f.loc}]`);

  lines.push(`\n**Summary:** ${identical.length} identical, ${different.length} different, ${single.length} singleton\n`);
  return { lines, identical, different, single };
}

const comp = compareGroup('components/', [
  { name: 'frontend', path: join(base, 'frontend/src/components') },
  { name: 'studio', path: join(base, 'apps/studio/src/components') },
  { name: 'landing', path: join(base, 'apps/landing/src/components') },
]);
const ui = compareGroup('ui/', [
  { name: 'frontend', path: join(base, 'frontend/src/ui') },
  { name: 'studio', path: join(base, 'apps/studio/src/ui') },
  { name: 'landing', path: join(base, 'apps/landing/src/ui') },
]);

const output = [
  '# Component Deduplication Analysis',
  `Date: ${new Date().toISOString()}`,
  '',
  ...comp.lines,
  ...ui.lines,
  '',
  `## TOTALS`,
  `- Identical (safe to dedupe): ${comp.identical.length + ui.identical.length}`,
  `- Different (need merge): ${comp.different.length + ui.different.length}`,
  `- Singleton: ${comp.single.length + ui.single.length}`,
  `- Grand total duplicated: ${comp.identical.length + comp.different.length + ui.identical.length + ui.different.length}`,
].join('\n');

writeFileSync(join(base, 'scripts/dedup-results.md'), output);
console.log('DONE');
console.log(output);
