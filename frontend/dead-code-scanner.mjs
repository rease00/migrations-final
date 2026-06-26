/**
 * Dead Code Scanner for src/services/ and src/shared/
 * Uses pure Node.js (no rg dependency) to find ALL exports and check for usages.
 */

import { readFileSync, readdirSync, writeFileSync } from 'fs';
import { join, relative, resolve } from 'path';

const ROOT = resolve(import.meta.dirname, 'src');
const SERVICES_DIR = join(ROOT, 'services');
const SHARED_DIR = join(ROOT, 'shared');

// Known false positives (common words appearing in strings/comments)
const FALSE_POSITIVE_NAMES = new Set([
  'name', 'value', 'key', 'type', 'id', 'url', 'src', 'href', 'text', 'size',
  'max', 'min', 'set', 'get', 'error', 'data', 'info', 'status', 'config', 'mode',
  'start', 'stop', 'open', 'close', 'show', 'hide', 'load', 'save',
  'add', 'remove', 'update', 'delete', 'create', 'read', 'write',
  'true', 'false', 'none', 'all', 'any', 'default', 'current', 'previous',
  'left', 'right', 'top', 'bottom', 'height', 'width', 'length',
  'title', 'label', 'icon', 'color', 'style', 'class', 'theme',
  'props', 'state', 'action', 'event', 'handler', 'callback', 'context',
  'children', 'content', 'header', 'footer', 'body', 'container',
  'small', 'medium', 'large', 'primary', 'secondary', 'danger', 'warning',
  'success', 'light', 'dark', 'link', 'btn', 'input', 'form',
]);

// Collect all .ts/.tsx files recursively (optionally filtered)
function collectFiles(dir) {
  const files = [];
  try {
    const entries = readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = join(dir, entry.name);
      if (entry.isDirectory()) {
        files.push(...collectFiles(fullPath));
      } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
        files.push(fullPath);
      }
    }
  } catch (_) { /* skip */ }
  return files;
}

// Read all source files into memory (keyed by resolved path)
function buildFileIndex(fileList) {
  const index = new Map();
  for (const f of fileList) {
    try {
      index.set(resolve(f), readFileSync(f, 'utf8'));
    } catch (_) { /* skip */ }
  }
  return index;
}

// Check if an export name appears in an import statement of a file's content
function isExportUsedInFile(exportName, content, selfPath, definingFilePath) {
  // Build regex patterns for different import styles
  const patterns = [
    // import { ... Name ... } from '...'
    new RegExp(`import\\s*\\{[^}]*\\b${escapeRegex(exportName)}\\b[^}]*\\}\\s*from`, 'g'),
    // import Name from '...'
    new RegExp(`import\\s+${escapeRegex(exportName)}\\s+from`, 'g'),
    // import type { ... Name ... } from '...'
    new RegExp(`import\\s+type\\s*\\{[^}]*\\b${escapeRegex(exportName)}\\b[^}]*\\}\\s*from`, 'g'),
    // JSX usage: <Name ...> or <Name/>
    new RegExp(`<${escapeRegex(exportName)}[\\s/>]`, 'g'),
  ];
  
  for (const pat of patterns) {
    if (pat.test(content)) return true;
  }
  return false;
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Check if a file is imported by any other file (by path patterns)
function isFileImported(filePath, allContent) {
  let importPath = relative(ROOT, filePath).replace(/\\/g, '/').replace(/\.(ts|tsx)$/, '');
  const patterns = [
    `'${importPath}'`, `"${importPath}"`,
    `'./${importPath}'`, `"./${importPath}"`,
    `'../${importPath}'`, `"../${importPath}"`,
  ];
  // Also try just the filename
  const fileName = importPath.split('/').pop();
  
  const resolved = resolve(filePath);
  for (const [otherPath, content] of allContent) {
    if (otherPath === resolved) continue;
    for (const pat of patterns) {
      if (content.includes(pat)) return true;
    }
    // Also check for bare 'from "path/filename"' patterns
    const bareImport = new RegExp(`from\\s*['"](${escapeRegex(fileName)})['"]`, 'g');
    if (bareImport.test(content)) return true;
  }
  return false;
}

// Extract exports from file content
function extractExports(content) {
  const exports = [];
  const patterns = [
    { regex: /^export\s+(?:async\s+)?function\s+(\w+)/gm, type: 'function' },
    { regex: /^export\s+(?:const|let|var)\s+(\w+)/gm, type: 'const' },
    { regex: /^export\s+(?:abstract\s+)?class\s+(\w+)/gm, type: 'class' },
    { regex: /^export\s+interface\s+(\w+)/gm, type: 'interface' },
    { regex: /^export\s+type\s+(\w+)/gm, type: 'type' },
    { regex: /^export\s+enum\s+(\w+)/gm, type: 'enum' },
  ];
  
  for (const { regex, type } of patterns) {
    let match;
    while ((match = regex.exec(content)) !== null) {
      const lineNum = content.substring(0, match.index).split('\n').length;
      // Deduplicate by name+type
      if (!exports.some(e => e.name === match[1] && e.type === type)) {
        exports.push({ name: match[1], type, line: lineNum });
      }
    }
  }
  
  // Named block exports: export { foo, bar }
  const blockRegex = /^export\s+\{\s*([^}]+)\s*\}/gm;
  let match;
  while ((match = blockRegex.exec(content)) !== null) {
    const items = match[1].split(',').map(s => {
      const t = s.trim().match(/(\w+)/);
      return t ? t[1] : null;
    }).filter(Boolean);
    const lineNum = content.substring(0, match.index).split('\n').length;
    for (const name of items) {
      if (!exports.some(e => e.name === name && e.type === 'rexport')) {
        exports.push({ name, type: 'rexport', line: lineNum });
      }
    }
  }
  
  return exports;
}

// Known false positives (words common in comments/strings/code that aren't real export names being checked)
const FALSE_POSITIVE_NAMES = new Set([
  'name', 'value', 'key', 'type', 'id', 'url', 'src', 'href', 'text', 'size',
  'max', 'min', 'set', 'get', 'error', 'data', 'info', 'status', 'config', 'mode',
  'start', 'stop', 'open', 'close', 'show', 'hide', 'load', 'save',
  'add', 'remove', 'update', 'delete', 'create', 'read', 'write',
  'true', 'false', 'none', 'all', 'any', 'default', 'current', 'previous',
  'left', 'right', 'top', 'bottom', 'height', 'width', 'length',
  'title', 'label', 'icon', 'color', 'size', 'style', 'class', 'theme',
  'props', 'state', 'action', 'event', 'handler', 'callback', 'context',
  'children', 'content', 'header', 'footer', 'body', 'container',
  'small', 'medium', 'large', 'primary', 'secondary', 'danger', 'warning',
  'success', 'info', 'light', 'dark', 'link', 'btn', 'input', 'form',
]);

function main() {
  const servicesFiles = collectFiles(SERVICES_DIR);
  const sharedFiles = collectFiles(SHARED_DIR);
  const allTargetFiles = [...servicesFiles, ...sharedFiles];
  
  // Build list of ALL src files for import checking
  const allSrcFiles = collectFiles(ROOT);
  
  console.log(`Found ${allTargetFiles.length} target files (services: ${servicesFiles.length}, shared: ${sharedFiles.length})`);
  console.log(`Total src files for import checking: ${allSrcFiles.length}\n`);
  
  const deadExports = [];
  const deadFiles = [];
  const aliveExports = [];
  
  for (let i = 0; i < allTargetFiles.length; i++) {
    const filePath = allTargetFiles[i];
    const relPath = relative(ROOT, filePath).replace(/\\/g, '/');
    
    if ((i + 1) % 20 === 0) console.log(`Progress: ${i + 1}/${allTargetFiles.length}`);
    
    let content;
    try {
      content = readFileSync(filePath, 'utf8');
    } catch (_) { continue; }
    
    const exports = extractExports(content);
    
    if (exports.length === 0) {
      // No exports - check if the file itself is imported
      const isTestFile = relPath.endsWith('.test.ts') || relPath.endsWith('.test.tsx');
      if (!isTestFile) {
        const imported = isFileImportedByOthers(filePath, allSrcFiles);
        if (!imported) {
          deadFiles.push({ file: relPath, reason: 'No exports, never imported by any other file' });
        }
      }
      continue;
    }
    
    // Check each export for usage
    for (const exp of exports) {
      // Skip known false positives
      if (FALSE_POSITIVE_NAMES.has(exp.name)) {
        aliveExports.push({ file: relPath, name: exp.name });
        continue;
      }
      
      const usages = searchUsages(exp.name, filePath);
      
      if (usages.length === 0) {
        deadExports.push({
          file: relPath,
          name: exp.name,
          type: exp.type,
          line: exp.line,
          reason: 'Never imported/referenced outside defining file'
        });
      } else {
        aliveExports.push({ file: relPath, name: exp.name });
      }
    }
  }
  
  // Also check if test files are orphans (no corresponding source file imports them)
  // Not needed for dead code detection but useful info
  
  // Print report
  console.log('\n' + '='.repeat(70));
  console.log('DEAD CODE REPORT: src/services/ + src/shared/');
  console.log('='.repeat(70) + '\n');
  
  console.log(`Files scanned: ${allTargetFiles.length}`);
  console.log(`Total exports found: ${deadExports.length + aliveExports.length}`);
  console.log(`Alive exports: ${aliveExports.length}`);
  console.log(`DEAD exports: ${deadExports.length}`);
  console.log(`DEAD files (no exports, never imported): ${deadFiles.length}\n`);
  
  // Group dead exports by directory
  const servicesDead = deadExports.filter(d => d.file.startsWith('services/'));
  const sharedDead = deadExports.filter(d => d.file.startsWith('shared/'));
  
  if (servicesDead.length > 0) {
    console.log('--- SERVICES DEAD EXPORTS ---');
    console.log('| File | Export | Type | Line |');
    console.log('|------|--------|------|------|');
    for (const d of servicesDead) {
      console.log(`| ${d.file} | ${d.name} | ${d.type} | ${d.line} |`);
    }
    console.log();
  }
  
  if (sharedDead.length > 0) {
    console.log('--- SHARED DEAD EXPORTS ---');
    console.log('| File | Export | Type | Line |');
    console.log('|------|--------|------|------|');
    for (const d of sharedDead) {
      console.log(`| ${d.file} | ${d.name} | ${d.type} | ${d.line} |`);
    }
    console.log();
  }
  
  if (deadFiles.length > 0) {
    console.log('--- DEAD FILES ---');
    for (const d of deadFiles) {
      console.log(`- ${d.file}: ${d.reason}`);
    }
    console.log();
  }
  
  // Write JSON output
  const outPath = join(import.meta.dirname, 'dead-code-report.json');
  writeFileSync(outPath, JSON.stringify({
    summary: {
      filesScanned: allTargetFiles.length,
      totalExports: deadExports.length + aliveExports.length,
      deadExports: deadExports.length,
      deadFiles: deadFiles.length,
    },
    deadExports: deadExports.sort((a, b) => a.file.localeCompare(b.file)),
    deadFiles: deadFiles.sort((a, b) => a.file.localeCompare(b.file)),
  }, null, 2), 'utf8');
  console.log(`Full JSON report: ${outPath}`);
}

main();
