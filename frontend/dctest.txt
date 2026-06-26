/**
 * Accurate Dead Code Scanner v2
 * Scans ALL exports from src/server/ and src/api/
 * Checks for imports across:
 *   - src/ (all .ts, .tsx, .mjs)
 *   - app/ (all .ts, .tsx)
 *   - functions/ (all .ts, .ts, .mjs)
 *   - tests/ (all .ts, .tsx)
 *   - workers/ (all .ts)
 */
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const SRC = path.join(ROOT, 'src');

// ALL directories to search for usages
const SEARCH_DIRS = [
  SRC,
  path.join(ROOT, 'app'),
  path.join(ROOT, 'functions'),
  path.join(ROOT, 'tests'),
  path.join(ROOT, 'workers'),
].filter(d => { try { return fs.statSync(d).isDirectory(); } catch { return false; } });

console.log('SEARCH_DIRS:', SEARCH_DIRS.map(d => path.relative(ROOT, d)).join(', '));

function getAllFiles(dir, exts = ['.ts', '.tsx', '.mjs']) {
  const results = [];
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules' && e.name !== 'build') {
        results.push(...getAllFiles(full, exts));
      } else if (e.isFile()) {
        const match = exts.some(ext => e.name.endsWith(ext));
        if (match && !e.name.endsWith('.d.ts')) {
          results.push(full);
        }
      }
    }
  } catch {}
  return results;
}

function parseExports(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  const exports = [];
  const lines = content.split('\n');
  const relPath = path.relative(ROOT, filePath).replace(/\\/g, '/');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNum = i + 1;

    let m = line.match(/^export\s+(async\s+)?function\s+(\w+)/);
    if (m) { exports.push({ name: m[2], line: lineNum, kind: 'function' }); continue; }

    m = line.match(/^export\s+(const|let|var)\s+(\w+)\s*[=:]/);
    if (m) { exports.push({ name: m[2], line: lineNum, kind: 'const' }); continue; }

    m = line.match(/^export\s+(abstract\s+)?class\s+(\w+)/);
    if (m) { exports.push({ name: m[2], line: lineNum, kind: 'class' }); continue; }

    m = line.match(/^export\s+interface\s+(\w+)/);
    if (m) { exports.push({ name: m[1], line: lineNum, kind: 'interface' }); continue; }

    m = line.match(/^export\s+type\s+(\w+)/);
    if (m) { exports.push({ name: m[1], line: lineNum, kind: 'type' }); continue; }

    m = line.match(/^export\s+enum\s+(\w+)/);
    if (m) { exports.push({ name: m[1], line: lineNum, kind: 'enum' }); continue; }
  }
  return exports;
}

function parseReExports(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  const reexports = [];
  const lines = content.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    let m = line.match(/^export\s+\{\s*([^}]+)\}\s*from\s+['"]/);
    if (m) {
      const names = m[1].split(',').map(s => s.trim().split(/\s+as\s+/).pop().trim()).filter(Boolean);
      names.forEach(n => reexports.push({ name: n }));
      continue;
    }
    m = line.match(/^export\s+\*\s+from\s+['"]/);
    if (m) {
      reexports.push({ name: '*' });
    }
  }
  return reexports;
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Search ALL search dir files for imports of a specific name.
 * Returns list of unique files that import it (excluding self).
 */
function findImporters(name, excludeRel) {
  const importers = new Set();
  const allFiles = SEARCH_DIRS.flatMap(d => getAllFiles(d));
  
  const importPattern1 = new RegExp(`import\\s*\\{[^}]*\\b${escapeRegex(name)}\\b[^}]*\\}\\s*from`);
  const importPattern2 = new RegExp(`import\\s+${escapeRegex(name)}\\s+from`);
  const importPattern3 = new RegExp(`import\\s+\\*\\s+as\\s+${escapeRegex(name)}\\s+from`);
  const usagePattern = new RegExp(`\\b${escapeRegex(name)}\\b`);

  for (const f of allFiles) {
    const relF = path.relative(ROOT, f).replace(/\\/g, '/');
    if (relF === excludeRel) continue;
    try {
      const content = fs.readFileSync(f, 'utf-8');
      // Must have actual import or reference
      const hasImport = importPattern1.test(content) || importPattern2.test(content) || importPattern3.test(content);
      if (hasImport) {
        importers.add(relF);
      } else if (name.length >= 5 && usagePattern.test(content)) {
        // For longer names, check if it could be a usage
        // Filter out comments and self-references
        const lines = content.split('\n');
        for (const line of lines) {
          if (line.includes(name) && !line.trim().startsWith('//') && !line.trim().startsWith('*')) {
            importers.add(relF);
            break;
          }
        }
      }
    } catch {}
  }
  return importers;
}

// Gather ALL exported names from server/ and api/
const scanDirs = [
  path.join(SRC, 'server'),
  path.join(SRC, 'api'),
];

const allExports = [];
const allReexports = [];
const seen = new Set();

for (const dir of scanDirs) {
  const files = getAllFiles(dir);
  for (const file of files) {
    const exps = parseExports(file);
    const reexps = parseReExports(file);
    const relPath = path.relative(ROOT, file).replace(/\\/g, '/');
    
    for (const e of exps) {
      const key = `${relPath}:${e.name}`;
      if (!seen.has(key)) {
        seen.add(key);
        allExports.push({ ...e, file: relPath });
      }
    }
    for (const r of reexps) {
      allReexports.push({ ...r, file: relPath });
    }
  }
}

console.log(`Found ${allExports.length} unique exports across ${scanDirs.length} directories`);

// For each export, check usage across all search dirs
const deadExports = [];

for (const exp of allExports) {
  const importers = findImporters(exp.name, exp.file);
  
  // Remove the export's own file from importers (self-references via regex match)
  const externalImporters = [...importers].filter(f => f !== exp.file);
  
  // Check if re-exported through an index.ts barrel
  const isReexported = allReexports.some(r => r.name === exp.name || r.name === '*');
  
  // For re-exported items, check if the barrel file itself is imported
  let reexportImporters = new Set();
  if (isReexported) {
    const reexportFiles = allReexports
      .filter(r => r.name === exp.name || r.name === '*')
      .map(r => r.file);
    
    for (const rf of reexportFiles) {
      const rfImporters = findImporters(rf.replace(/^src\//, ''), rf); // relaxed check
      for (const i of rfImporters) {
        if (i !== rf) reexportImporters.add(i);
      }
    }
  }
  
  if (externalImporters.length === 0 && reexportImporters.size === 0) {
    deadExports.push(exp);
  }
}

// Categorize
const unusedFunctions = [];
const deadSchemas = [];
const deadTypes = [];
const deadOther = [];

for (const exp of deadExports) {
  const entry = {
    file: exp.file,
    name: exp.name,
    line: exp.line,
    reason: 'No imports or usages found across src/, app/, functions/, tests/, workers/'
  };
  
  if (exp.kind === 'interface' || exp.kind === 'type') {
    deadTypes.push(entry);
  } else if (exp.name.endsWith('Schema') || exp.name.endsWith('schema')) {
    deadSchemas.push(entry);
  } else {
    unusedFunctions.push(entry);
  }
}

// Find dead files (files where ALL exports are dead, or files with zero imports)
const serverFiles = getAllFiles(path.join(SRC, 'server'));
const apiFiles = getAllFiles(path.join(SRC, 'api'));
const allExportedFiles = new Set(allExports.map(e => e.file));
const deadFilesSet = new Set();

// Check each non-index file for any import from outside
for (const file of [...serverFiles, ...apiFiles]) {
  const relPath = path.relative(ROOT, file).replace(/\\/g, '/');
  if (relPath.endsWith('index.ts')) continue;
  
  const filename = path.basename(file, '.ts');
  const escaped = escapeRegex(filename.replace(/\.(ts|tsx|mjs)$/, ''));
  
  let imported = false;
  const allSearchFiles = SEARCH_DIRS.flatMap(d => getAllFiles(d));
  
  for (const searchFile of allSearchFiles) {
    const relSf = path.relative(ROOT, searchFile).replace(/\\/g, '/');
    if (relSf === relPath) continue;
    try {
      const content = fs.readFileSync(searchFile, 'utf-8');
      // Check for imports like from './xxx' or from '../server/xxx' or from '@/server/xxx'
      const importPattern = new RegExp(
        `from\\s+['"][^'"]*\\/?${escaped}['"]`
      );
      if (importPattern.test(content)) {
        imported = true;
        break;
      }
    } catch {}
  }
  
  if (!imported) {
    deadFilesSet.add(relPath);
  }
}

// OUTPUT
console.log('\n## Dead Code Report: Server + API\n');

console.log(`### Unused Server Functions & Handlers\n`);
console.log(`| File | Function Name | Line | Reason |`);
console.log(`|------|---------------|------|--------|`);
for (const e of unusedFunctions.sort((a,b) => a.file.localeCompare(b.file) || a.line - b.line)) {
  console.log(`| ${e.file} | \`${e.name}\` | ${e.line} | ${e.reason} |`);
}

console.log(`\n### Dead Validation Schemas\n`);
console.log(`| File | Schema Name | Line | Reason |`);
console.log(`|------|-------------|------|--------|`);
for (const e of deadSchemas.sort((a,b) => a.file.localeCompare(b.file) || a.line - b.line)) {
  console.log(`| ${e.file} | \`${e.name}\` | ${e.line} | ${e.reason} |`);
}

console.log(`\n### Dead Types & Interfaces\n`);
console.log(`| File | Type Name | Line | Reason |`);
console.log(`|------|-----------|------|--------|`);
for (const e of deadTypes.sort((a,b) => a.file.localeCompare(b.file) || a.line - b.line)) {
  console.log(`| ${e.file} | \`${e.name}\` | ${e.line} | ${e.reason} |`);
}

console.log(`\n### Dead/Unused Exports (Other)\n`);
console.log(`| File | Export Name | Line | Reason |`);
console.log(`|------|-------------|------|--------|`);
for (const e of deadOther.sort((a,b) => a.file.localeCompare(b.file) || a.line - b.line)) {
  console.log(`| ${e.file} | \`${e.name}\` | ${e.line} | ${e.reason} |`);
}

console.log(`\n### Dead Files\n`);
console.log(`| File Path | Reason |`);
console.log(`|-----------|--------|`);
for (const f of [...deadFilesSet].sort()) {
  console.log(`| ${f} | No imports from other workspace files |`);
}

console.log(`\n### Summary`);
const totalScanned = serverFiles.length + apiFiles.length;
console.log(`- Files scanned: ${totalScanned}`);
console.log(`- Dead exports: ${unusedFunctions.length + deadSchemas.length + deadTypes.length + deadOther.length}`);
console.log(`  - Unused functions/handlers: ${unusedFunctions.length}`);
console.log(`  - Dead validation schemas: ${deadSchemas.length}`);
console.log(`  - Dead types/interfaces: ${deadTypes.length}`);
console.log(`  - Other dead exports: ${deadOther.length}`);
console.log(`- Dead files: ${deadFilesSet.size}`);
