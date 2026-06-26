/**
 * Dead Code Scanner for src/server/ and src/api/
 * Scans all exports and checks for imports/usage across src/
 */
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const SRC = path.join(ROOT, 'src');

// Key directories to scan for exports
const SCAN_DIRS = [
  path.join(SRC, 'server'),
  path.join(SRC, 'api'),
];

// Directories to search for usages (full src/)
const SEARCH_DIRS = [SRC];

function getAllFiles(dir, ext = '.ts') {
  const results = [];
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules') {
        results.push(...getAllFiles(full, ext));
      } else if (e.isFile() && e.name.endsWith(ext) && !e.name.endsWith('.d.ts')) {
        results.push(full);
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

    // export function name
    let m = line.match(/^export\s+(async\s+)?function\s+(\w+)/);
    if (m) { exports.push({ name: m[2], line: lineNum, kind: 'function' }); continue; }

    // export const name = ...
    m = line.match(/^export\s+(const|let|var)\s+(\w+)\s*[=:]/);
    if (m) { exports.push({ name: m[2], line: lineNum, kind: 'const' }); continue; }

    // export class Name
    m = line.match(/^export\s+(abstract\s+)?class\s+(\w+)/);
    if (m) { exports.push({ name: m[2], line: lineNum, kind: 'class' }); continue; }

    // export interface Name
    m = line.match(/^export\s+interface\s+(\w+)/);
    if (m) { exports.push({ name: m[1], line: lineNum, kind: 'interface' }); continue; }

    // export type Name
    m = line.match(/^export\s+type\s+(\w+)/);
    if (m) { exports.push({ name: m[1], line: lineNum, kind: 'type' }); continue; }

    // export enum Name
    m = line.match(/^export\s+enum\s+(\w+)/);
    if (m) { exports.push({ name: m[1], line: lineNum, kind: 'enum' }); continue; }

    // export default
    m = line.match(/^export\s+default\s+(async\s+)?(function|class)\s+(\w+)/);
    if (m) { exports.push({ name: m[3], line: lineNum, kind: 'default' }); continue; }

    // Multi-line export const/function (handle async patterns)
    m = line.match(/^export\s+(const|let|var)\s+(\w+)\s*[=:]/);
    if (m) { exports.push({ name: m[2], line: lineNum, kind: 'const' }); continue; }
  }

  return exports;
}

function parseReExports(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  const reexports = [];
  const lines = content.split('\n');
  const relPath = path.relative(ROOT, filePath).replace(/\\/g, '/');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const lineNum = i + 1;

    // export { ... } from './xxx'
    let m = line.match(/^export\s+\{\s*([^}]+)\}\s*from\s+['"]/);
    if (m) {
      const names = m[1].split(',').map(s => s.trim().split(/\s+as\s+/).pop().trim()).filter(Boolean);
      names.forEach(n => reexports.push({ name: n, line: lineNum, kind: 're-export', source: relPath }));
      continue;
    }

    // export * from './xxx'
    m = line.match(/^export\s+\*\s+from\s+['"]/);
    if (m) {
      reexports.push({ name: '*', line: lineNum, kind: 'wildcard-reexport', source: relPath });
    }

    // export { ... }; (no from)
  }
  return reexports;
}

function getAllSrcFiles() {
  return getAllFiles(SRC, '.ts').concat(getAllFiles(SRC, '.tsx')).concat(getAllFiles(SRC, '.mjs'));
}

function searchInFile(filePath, pattern) {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    return pattern.test(content);
  } catch { return false; }
}

function checkUsage(name, excludeFile) {
  const excludeRel = path.relative(ROOT, excludeFile).replace(/\\/g, '/');
  let count = 0;
  const files = [];
  const srcFiles = getAllSrcFiles();
  
  // Build import pattern for this specific name
  const importPattern = new RegExp(
    `(?:import\\s*\\{[^}]*\\b${escapeRegex(name)}\\b[^}]*\\}\\s*from|import\\s+${escapeRegex(name)}\\s+from|import\\s+\\*\\s+as\\s+${escapeRegex(name)}\\s+from|\\b${escapeRegex(name)}\\b)`
  );

  for (const f of srcFiles) {
    const relF = path.relative(ROOT, f).replace(/\\/g, '/');
    if (relF === excludeRel) continue;
    
    if (searchInFile(f, importPattern)) {
      count++;
      files.push(relF);
    }
  }
  
  return { count, files };
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const allExports = [];
const allReexports = [];

for (const dir of SCAN_DIRS) {
  const files = getAllFiles(dir);
  for (const file of files) {
    const exps = parseExports(file);
    const reexps = parseReExports(file);
    
    for (const e of exps) {
      const relPath = path.relative(ROOT, file).replace(/\\/g, '/');
      allExports.push({ ...e, file: relPath });
    }
    
    for (const r of reexps) {
      const relPath = path.relative(ROOT, file).replace(/\\/g, '/');
      allReexports.push({ ...r, file: relPath });
    }
  }
}

// Deduplicate by name
const seen = new Set();
const uniqueExports = [];

for (const e of allExports) {
  const key = `${e.file}:${e.name}`;
  if (!seen.has(key)) {
    seen.add(key);
    uniqueExports.push(e);
  }
}

// For each export, check usage
const results = {
  unusedFunctions: [],
  unusedHandlers: [],
  unusedMiddleware: [],
  unusedSchemas: [],
  unusedTypes: [],
  unusedOther: [],
};

// Categorize by file path
for (const exp of uniqueExports) {
  const { count, files } = checkUsage(exp.name, path.join(ROOT, exp.file));
  
  // Skip if used elsewhere (count > 0) or if it's a re-exported symbol
  if (count > 0) continue;
  
  // Check if it's re-exported
  const isReexported = allReexports.some(r => r.name === exp.name || r.name === '*');
  if (isReexported) {
    // It's re-exported, so it might be used via the re-export
    // Check usage of the re-export pattern
    const recheckCount = countUsageViaReexport(exp.name, exp.file);
    if (recheckCount > 0) continue;
  }

  const entry = {
    file: exp.file,
    name: exp.name,
    line: exp.line,
    reason: 'No imports or usages found across src/'
  };

  // Categorize
  if (exp.file.includes('/services/') || exp.name.startsWith('handle') || exp.name.includes('Route') || exp.name.includes('Handler')) {
    results.unusedFunctions.push(entry);
  } else if (exp.file.includes('/middleware/')) {
    results.unusedMiddleware.push(entry);
  } else if (exp.file.includes('/validation/') && (exp.name.endsWith('Schema') || exp.name.endsWith('schema'))) {
    results.unusedSchemas.push(entry);
  } else if (exp.kind === 'interface' || exp.kind === 'type') {
    results.unusedTypes.push(entry);
  } else {
    results.unusedOther.push(entry);
  }
}

function countUsageViaReexport(name, excludeFile) {
  const excludeRel = excludeFile.replace(/\\/g, '/');
  let count = 0;
  const srcFiles = getAllSrcFiles();
  const pattern = new RegExp(`\\b${escapeRegex(name)}\\b`);
  
  for (const f of srcFiles) {
    const relF = path.relative(ROOT, f).replace(/\\/g, '/');
    if (relF === excludeRel) continue;
    try {
      const content = fs.readFileSync(f, 'utf-8');
      if (pattern.test(content)) {
        if (name.length >= 3 || content.includes(`{${name}}`) || content.includes(`${name},`) || content.includes(`,${name}`)) {
          count++;
        }
      }
    } catch {}
  }
  return count;
}

// Also check any exports from api/
for (const exp of uniqueExports) {
  if (!exp.file.startsWith('src/api/')) continue;
  const { count } = checkUsage(exp.name, path.join(ROOT, exp.file));
  if (count === 0) {
    results.unusedOther.push({
      file: exp.file,
      name: exp.name,
      line: exp.line,
      reason: 'No imports found across src/'
    });
  }
}

// Check for completely dead files (files with no imports from anywhere else)
const allServerFiles = getAllFiles(path.join(SRC, 'server'));
const allApiFiles = getAllFiles(path.join(SRC, 'api'));
const deadFiles = [];

for (const file of [...allServerFiles, ...allApiFiles]) {
  const relPath = path.relative(ROOT, file).replace(/\\/g, '/');
  
  // Skip index files that re-export - they might exist for organization
  if (file.endsWith('index.ts')) continue;
  
  // Check if any file outside this dir imports it
  let imported = false;
  const filename = path.basename(file, '.ts');
  const srcFiles = getAllSrcFiles();
  
  for (const m of srcFiles) {
    const relM = path.relative(ROOT, m).replace(/\\/g, '/');
    if (relM === relPath) continue;
    try {
      const mContent = fs.readFileSync(m, 'utf-8');
      
      // Check for actual import statement, not just filename match
      const escapedFilename = escapeRegex(filename);
      const importRegex = new RegExp(`from\\s+['\"][^'\"]*${escapedFilename}['\"]`);
      const importRegex2 = new RegExp(`import\\s+['\"][^'\"]*${escapedFilename}['\"]`);
      const importRegex3 = new RegExp(`require\\(['\"][^'\"]*${escapedFilename}['\"]`);
      
      if (importRegex.test(mContent) || importRegex2.test(mContent) || importRegex3.test(mContent)) {
        imported = true;
        break;
      }
      
      // Also check for relative paths to this file
      const relImportRegex = new RegExp(`from\\s+['\"]([\\./]+${escapedFilename}|[\\./]+${escapedFilename})['\"]`);
      if (relImportRegex.test(mContent)) {
        imported = true;
        break;
      }
    } catch {}
  }
  
  if (!imported) {
    // Check if ALL exports from this file are unused
    const fileExports = uniqueExports.filter(e => e.file === relPath);
    if (fileExports.length > 0) {
      const allUnused = fileExports.every(e => 
        results.unusedFunctions.some(u => u.file === e.file && u.name === e.name) ||
        results.unusedMiddleware.some(u => u.file === e.file && u.name === e.name) ||
        results.unusedSchemas.some(u => u.file === e.file && u.name === e.name) ||
        results.unusedTypes.some(u => u.file === e.file && u.name === e.name) ||
        results.unusedOther.some(u => u.file === e.file && u.name === e.name)
      );
      if (allUnused) {
        deadFiles.push(relPath);
      }
    }
  }
}

// OUTPUT
console.log('\n## Dead Code Report: Server + API\n');

// Deduplicate and organize output
const outputFuns = [...results.unusedFunctions];
const outputMiddleware = [...results.unusedMiddleware];
const outputSchemas = [...results.unusedSchemas];
const outputTypes = [...results.unusedTypes];
const outputOther = [...results.unusedOther];

// Remove items that are actually re-exported and used
function removeUsed(items) {
  return items.filter(item => {
    const reexport = allReexports.find(r => r.name === item.name || r.name === '*');
    if (reexport) {
      // Check if the re-exporting index file is imported somewhere
      const { count } = checkUsage(item.name, path.join(ROOT, reexport.file));
      return count === 0;
    }
    return true;
  });
}

// Filter out common false positives (widely-used primitives)
const COMMON_SYMBOLS = new Set([
  'AdminPermission', 'AdminContext', 'ALL_PERMISSIONS', 'ROLE_MATRIX', 'COLLECTIONS',
  'AdminOpsMode', 'VoiceCloneMode',
  'DecodedIdToken', 'ServerAuthedUserContext', 'SESSION_COOKIE_NAME',
  'GoogleServiceAccount',
  'EmailCategory', 'EmailPayload', 'EmailResult',
  'RequestConfig', 'ApiClient',
]);

const filteredFuns = outputFuns.filter(e => !COMMON_SYMBOLS.has(e.name));
const filteredMiddleware = outputMiddleware.filter(e => !COMMON_SYMBOLS.has(e.name));
const filteredSchemas = outputSchemas.filter(e => !COMMON_SYMBOLS.has(e.name));
const filteredTypes = outputTypes.filter(e => !COMMON_SYMBOLS.has(e.name));
const filteredOther = outputOther.filter(e => !COMMON_SYMBOLS.has(e.name));

console.log(`### Unused Server Functions\n`);
console.log(`| File | Function Name | Line | Reason |`);
console.log(`|------|---------------|------|--------|`);
for (const e of filteredFuns) {
  console.log(`| ${e.file} | \`${e.name}\` | ${e.line} | ${e.reason} |`);
}

console.log(`\n### Dead API Handlers\n`);
console.log(`| File | Handler Name | Line | Reason |`);
console.log(`|------|--------------|------|--------|`);
for (const e of [...filteredOther.filter(e => e.file.startsWith('src/api/')), ...filteredFuns.filter(e => e.file.startsWith('src/api/'))]) {
  console.log(`| ${e.file} | \`${e.name}\` | ${e.line} | ${e.reason} |`);
}

console.log(`\n### Dead Middleware\n`);
console.log(`| File | Middleware Name | Line | Reason |`);
console.log(`|------|-----------------|------|--------|`);
for (const e of filteredMiddleware) {
  console.log(`| ${e.file} | \`${e.name}\` | ${e.line} | ${e.reason} |`);
}

console.log(`\n### Dead Validation Schemas\n`);
console.log(`| File | Schema Name | Line | Reason |`);
console.log(`|------|-------------|------|--------|`);
for (const e of filteredSchemas) {
  console.log(`| ${e.file} | \`${e.name}\` | ${e.line} | ${e.reason} |`);
}

console.log(`\n### Dead Types\n`);
console.log(`| File | Type Name | Line | Reason |`);
console.log(`|------|-----------|------|--------|`);
for (const e of filteredTypes) {
  console.log(`| ${e.file} | \`${e.name}\` | ${e.line} | ${e.reason} |`);
}

console.log(`\n### Dead/Unused Exports (Other)\n`);
console.log(`| File | Export Name | Line | Reason |`);
console.log(`|------|-------------|------|--------|`);
for (const e of filteredOther) {
  console.log(`| ${e.file} | \`${e.name}\` | ${e.line} | ${e.reason} |`);
}

console.log(`\n### Dead Files\n`);
console.log(`| File Path | Reason |`);
console.log(`|-----------|--------|`);
for (const f of deadFiles) {
  console.log(`| ${f} | No imports from other files in src/ |`);
}

console.log(`\n### Summary`);
const totalScanned = allServerFiles.length + allApiFiles.length;
const totalDead = filteredFuns.length + filteredMiddleware.length + filteredSchemas.length + filteredTypes.length + filteredOther.length + deadFiles.length;
console.log(`- Files scanned: ${totalScanned}`);
console.log(`- Dead exports: ${filteredFuns.length + filteredMiddleware.length + filteredSchemas.length + filteredTypes.length + filteredOther.length}`);
console.log(`  - Unused functions: ${filteredFuns.length}`);
console.log(`  - Dead middleware: ${filteredMiddleware.length}`);
console.log(`  - Dead validation schemas: ${filteredSchemas.length}`);
console.log(`  - Dead types: ${filteredTypes.length}`);
console.log(`  - Other dead exports: ${filteredOther.length}`);
console.log(`- Dead files: ${deadFiles.length}`);
