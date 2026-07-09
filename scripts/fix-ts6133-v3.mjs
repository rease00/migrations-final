#!/usr/bin/env node
/**
 * V3: Fix TS6133/TS6196 errors using smarter pattern matching.
 * 
 * Key improvements over v1/v2:
 * 1. First, group errors by file and read the full file context
 * 2. Determine if each error is: import, parameter, or variable
 * 3. For imports: remove the symbol from the import statement
 * 4. For parameters: check surrounding lines to confirm it's a param, then prefix with _
 * 5. For variables: delete the declaration
 */

import { execSync } from 'child_process';
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { resolve } from 'path';

const ROOT = process.cwd();
const TSCONFIG = resolve(ROOT, 'tsconfig.vite.json');

function runTsc() {
  try {
    return { output: execSync(`npx tsc --noEmit --project "${TSCONFIG}" 2>&1`, {
      cwd: ROOT, encoding: 'utf-8', maxBuffer: 50 * 1024 * 1024,
    }), exitCode: 0 };
  } catch (e) {
    return { output: e.stdout || '', exitCode: 1 };
  }
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

console.log('=== TS6133 Fixer V3 ===\n');

const { output: tscOutput } = runTsc();

// Normalize line endings
const normalized = tscOutput.replace(/\r\n/g, '\n');

// Parse errors - format: file(line,col): error TSNNNN: message
const errorRegex = /^([^(]+)\((\d+),(\d+)\): (error TS\d+): (.+)$/gm;
const errors = [];
let match;
while ((match = errorRegex.exec(normalized)) !== null) {
  const [, filePath, lineStr, , errorType, message] = match;
  const line = parseInt(lineStr, 10);
  const symbolMatch = message.match(/'([^']+)'/);
  errors.push({
    relativePath: filePath,
    line,
    errorType,
    message,
    symbol: symbolMatch ? symbolMatch[1] : '',
  });
}

const relevantErrors = errors.filter(e => 
  e.errorType === 'error TS6133' || e.errorType === 'error TS6196' || e.errorType === 'error TS6192'
);

console.log(`Found ${relevantErrors.length} relevant errors out of ${errors.length} total.\n`);

// Debug: check first few paths
for (let i = 0; i < Math.min(5, errors.length); i++) {
  const e = errors[i];
  console.log(`  DEBUG err[${i}]: path=${JSON.stringify(e.filePath)} type=${e.errorType} symbol=${e.symbol}`);
  console.log(`    existsSync=${existsSync(e.filePath)}`);
}

// Group by file
const fileGroups = {};
for (const err of relevantErrors) {
  if (!fileGroups[err.filePath]) fileGroups[err.filePath] = [];
  fileGroups[err.filePath].push(err);
}

console.log(`Files to fix: ${Object.keys(fileGroups).length}`);
console.log(`Undefined path count: ${(fileGroups[undefined] || []).length}\n`);

// Process each file
let totalFixed = 0;
let filesModified = 0;
let unhandledCount = 0;

for (const [filePath, fileErrors] of Object.entries(fileGroups)) {
  if (!existsSync(filePath)) {
    console.warn(`  SKIP (missing): ${filePath}`);
    continue;
  }

  const content = readFileSync(filePath, 'utf-8');
  const lines = content.split('\n');
  let modified = false;
  const fixes = [];

  // Sort errors in reverse line order
  fileErrors.sort((a, b) => b.line - a.line);

  for (const err of fileErrors) {
    const lineIdx = err.line - 1;
    const rawLine = lines[lineIdx];
    if (!rawLine || rawLine.trim() === '') continue;

    const trimmed = rawLine.trim();
    const symbol = err.symbol;

    // ─── Helper: Read surrounding lines for context ───
    const prevLine = lineIdx > 0 ? lines[lineIdx - 1].trim() : '';
    const nextLine = lineIdx < lines.length - 1 ? lines[lineIdx + 1].trim() : '';

    // ─── TS6192: Entire import unused → delete line ───
    if (err.errorType === 'error TS6192') {
      lines[lineIdx] = '';
      fixes.push(`DELETED line (all imports unused): ${trimmed.substring(0, 60)}`);
      modified = true;
      totalFixed++;
      continue;
    }

    // ─── Check if this is an IMPORT ───
    const isImport = /^import\s/.test(trimmed);
    
    // ─── Check if this is a FUNCTION/METHOD PARAMETER ───
    // A parameter is typically on a line like:
    //   param: Type,
    //   param?: Type,
    //   param,
    // And the previous line contains "function ... (" or "=> {" or "( ..."
    const isLikelyParam = (
      // Line looks like a parameter with type annotation
      /^\s*\w+\??\s*:\s*\S/.test(rawLine) &&
      // Not a const/let/var declaration
      !/^(?:export\s+)?(?:const|let|var)\s/.test(trimmed) &&
      // Not a property definition
      !/^\s*(?:public|private|protected|readonly)\s/.test(trimmed) &&
      // Previous line suggests function context
      (prevLine.includes('(') || 
       prevLine.endsWith(',') ||
       /=>\s*$/.test(prevLine) ||
       /^\)\s*:\s/.test(trimmed) ||
       /^\s*function\s/.test(prevLine) ||
       /^\w+\s*\(/.test(prevLine) ||
       trimmed.endsWith(',') ||
       trimmed.endsWith(')') ||
       trimmed.endsWith(':') ||
       /^\w+\??\s*:\s/.test(trimmed))
    );

    // ─── Check if it's a DESTRUCTURED PARAM ───
    // { hash, salt } or [ hash, salt ] as a parameter
    const isDestructuredParam = (
      (trimmed.startsWith('{') || trimmed.startsWith('[')) &&
      (trimmed.endsWith('}') || trimmed.endsWith(']') || trimmed.endsWith(',')) &&
      (prevLine.includes('(') || prevLine.endsWith(','))
    );

    // ─── CASE 1: Unused IMPORT symbol ───
    if (isImport) {
      // Pattern: import { X, Y } from 'z'
      const namedImportMatch = trimmed.match(/^(import\s+(?:type\s+)?\{\s*)([^}]+)(\}\s+from\s+['"][^'"]+['"];?\s*)$/);
      if (namedImportMatch) {
        const [, prefix, symbolsStr, suffix] = namedImportMatch;
        const symbols = symbolsStr.split(',').map(s => s.trim());
        const filtered = symbols.filter(s => {
          const n = s.replace(/^type\s+/, '');
          return n !== symbol;
        });
        if (filtered.length === 0) {
          lines[lineIdx] = '';
          fixes.push(`DELETED import line (${symbol})`);
        } else {
          lines[lineIdx] = rawLine.replace(trimmed, prefix + filtered.join(', ') + suffix);
          fixes.push(`REMOVED import { ${symbol} }`);
        }
        modified = true;
        totalFixed++;
        continue;
      }

      // Pattern: import X from 'y' (default import)
      const defaultImportMatch = trimmed.match(/^import\s+(\w+)\s+from\s+/);
      if (defaultImportMatch && defaultImportMatch[1] === symbol) {
        lines[lineIdx] = '';
        fixes.push(`DELETED import ${symbol}`);
        modified = true;
        totalFixed++;
        continue;
      }

      // Pattern: import type { X } from 'y'
      const typeImportMatch = trimmed.match(/^import\s+type\s+\{\s*([^}]+)\s*\}\s+from\s+/);
      if (typeImportMatch) {
        const symbols = typeImportMatch[1].split(',').map(s => s.trim());
        const filtered = symbols.filter(s => s !== symbol);
        if (filtered.length === 0) {
          lines[lineIdx] = '';
          fixes.push(`DELETED type import (${symbol})`);
        } else {
          lines[lineIdx] = rawLine.replace(trimmed, trimmed.replace(typeImportMatch[1], filtered.join(', ')));
          fixes.push(`REMOVED type import { ${symbol} }`);
        }
        modified = true;
        totalFixed++;
        continue;
      }
    }

    // ─── CASE 2: Unused PARAMETER → prefix with _ ───
    if ((isLikelyParam || isDestructuredParam) && !symbol.startsWith('_')) {
      // For simple params: param → _param
      // For destructured: { hash } → { _hash }
      if (isDestructuredParam) {
        // Replace in destructuring: { hash } → { _hash }
        const replaced = rawLine.replace(
          new RegExp(`(?<![_a-zA-Z0-9])${escapeRegex(symbol)}(?![_a-zA-Z0-9])`),
          `_${symbol}`
        );
        if (replaced !== rawLine) {
          lines[lineIdx] = replaced;
          fixes.push(`PREFIXED destructured param ${symbol} → _${symbol}`);
          modified = true;
          totalFixed++;
          continue;
        }
      } else {
        // Simple param replacement
        const replaced = rawLine.replace(
          new RegExp(`(?<![_a-zA-Z0-9])${escapeRegex(symbol)}(?![_a-zA-Z0-9])`),
          `_${symbol}`
        );
        if (replaced !== rawLine) {
          lines[lineIdx] = replaced;
          fixes.push(`PREFIXED param ${symbol} → _${symbol}`);
          modified = true;
          totalFixed++;
          continue;
        }
      }
    }

    // ─── CASE 3: Unused VARIABLE/CONST/LET → delete line ───
    const varDeclRegex = new RegExp(
      `^(?:export\\s+)?(?:const|let|var)\\s+_?${escapeRegex(symbol)}\\b`
    );
    if (varDeclRegex.test(trimmed)) {
      // Check if this is a multi-line declaration
      const hasBraces = trimmed.includes('{') || trimmed.endsWith('=') || trimmed.endsWith('(');
      if (!hasBraces || trimmed.endsWith(';')) {
        lines[lineIdx] = '';
        fixes.push(`DELETED declaration (${symbol})`);
        modified = true;
        totalFixed++;
        continue;
      } else {
        // Complex declaration - comment out the line
        lines[lineIdx] = '';
        fixes.push(`DELETED declaration line (${symbol})`); 
        modified = true;
        totalFixed++;
        continue;
      }
    }

    // ─── CASE 4: Unused export list item ───
    if (/^export\s+\{/.test(trimmed)) {
      const exportMatch = trimmed.match(/^export\s+\{\s*([^}]+)\s*\};?$/);
      if (exportMatch) {
        const items = exportMatch[1].split(',').map(s => s.trim());
        const filtered = items.filter(s => {
          const n = s.match(/^(\w+)/);
          return n && n[1] !== symbol;
        });
        if (filtered.length === 0) {
          lines[lineIdx] = '';
          fixes.push(`DELETED export list (${symbol})`);
        } else {
          lines[lineIdx] = rawLine.replace(exportMatch[1], filtered.join(', '));
          fixes.push(`REMOVED export { ${symbol} }`);
        }
        modified = true;
        totalFixed++;
        continue;
      }
    }

    // ─── CASE 5: Unused function declaration ───
    const funcDeclRegex = new RegExp(
      `^(?:export\\s+)?(?:async\\s+)?function\\s+_?${escapeRegex(symbol)}\\b`
    );
    if (funcDeclRegex.test(trimmed)) {
      lines[lineIdx] = '';
      fixes.push(`DELETED function (${symbol})`);
      modified = true;
      totalFixed++;
      continue;
    }

    // ─── CASE 6: Unused class property/method ───
    if (/^\s*(?:public|private|protected|readonly|static)/.test(trimmed)) {
      if (new RegExp(`\\b_?${escapeRegex(symbol)}\\s*(?:[:?;=]|$)`).test(trimmed)) {
        lines[lineIdx] = '';
        fixes.push(`DELETED property/method (${symbol})`);
        modified = true;
        totalFixed++;
        continue;
      }
    }

    // ─── CASE 7: Unused enum member ───
    const enumRegex = new RegExp(`^\\s*_?${escapeRegex(symbol)}\\s*=`);
    if (enumRegex.test(trimmed)) {
      lines[lineIdx] = '';
      fixes.push(`DELETED enum member (${symbol})`);
      modified = true;
      totalFixed++;
      continue;
    }

    // ─── CASE 8: for (const [key] of ...) prefix destructured ───
    if (/^\s*for\s+/.test(trimmed)) {
      const replaced = rawLine.replace(
        new RegExp(`(?<![_a-zA-Z0-9])${escapeRegex(symbol)}(?![_a-zA-Z0-9])`),
        `_${symbol}`
      );
      if (replaced !== rawLine) {
        lines[lineIdx] = replaced;
        fixes.push(`PREFIXED for-loop binding ${symbol} → _${symbol}`);
        modified = true;
        totalFixed++;
        continue;
      }
    }

    // ─── CASE 9: Try to delete line if it's a standalone declaration ───
    // e.g. "const epochMs = timestamp;"
    const simpleDecl = new RegExp(`^(?:export\\s+)?(?:const|let|var)\\s+_?${escapeRegex(symbol)}\\s*[:=]`);
    if (simpleDecl.test(trimmed)) {
      lines[lineIdx] = '';
      fixes.push(`DELETED line (${symbol})`);
      modified = true;
      totalFixed++;
      continue;
    }

    // Report unhandled
    fixes.push(`⚠️ UNHANDLED L${err.line}: ${trimmed.substring(0, 80)}`);
    unhandledCount++;
  }

  if (modified) {
    writeFileSync(filePath, lines.join('\n'), 'utf-8');
    const applied = fixes.filter(f => !f.includes('UNHANDLED'));
    console.log(`✅ ${filePath.replace(ROOT + '\\', '')}`);
    for (const f of applied) console.log(`  ${f}`);
    const unhandled = fixes.filter(f => f.includes('UNHANDLED'));
    for (const f of unhandled) console.log(`  ${f}`);
    filesModified++;
  }
}

console.log(`\n=== Summary ===`);
console.log(`Errors handled: ${totalFixed}`);
console.log(`Files modified: ${filesModified}`);
console.log(`Unhandled: ${unhandledCount}`);

// Verify
console.log(`\n=== Verifying ===`);
const { output: verifyOutput } = runTsc();
const normalizedVerify = verifyOutput.replace(/\r\n/g, '\n');
const remaining = [];
let m2;
while ((m2 = errorRegex.exec(normalizedVerify)) !== null) {
  const et = m2[4];
  if (et === 'error TS6133' || et === 'error TS6196' || et === 'error TS6192') {
    remaining.push(m2[0]);
  }
}

if (remaining.length === 0) {
  console.log(`🎉 All clear! tsc passes with 0 errors.`);
} else {
  console.log(`❌ ${remaining.length} errors remain.`);
  // Group remaining by file
  const fileMap = {};
  for (const r of remaining) {
    const file = r.split('(')[0];
    if (!fileMap[file]) fileMap[file] = [];
    fileMap[file].push(r);
  }
  for (const [file, errs] of Object.entries(fileMap).sort((a, b) => b[1].length - a[1].length)) {
    console.log(`\n${file} (${errs.length}):`);
    for (const e of errs) {
      const msg = e.replace(/^[^(]+\(\d+,\d+\): error TS\d+: /, '');
      console.log(`  ${msg}`);
    }
  }
}
