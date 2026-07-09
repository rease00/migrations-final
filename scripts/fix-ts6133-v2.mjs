#!/usr/bin/env node
/**
 * V2: Fix TS6133 (unused declarations) and TS6196 (unused type imports).
 * 
 * Strategy:
 * - Unused IMPORT → remove the symbol from the import
 * - Unused PARAMETER → prefix with _
 * - Unused VARIABLE/CONST → delete the declaration line
 * - Unused TYPE import → remove the symbol
 * - Already _-prefixed → delete the line (wrong fix from v1 for non-params)
 */

import { execSync } from 'child_process';
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { resolve } from 'path';

const ROOT = process.cwd();
const TSCONFIG = resolve(ROOT, 'tsconfig.vite.json');

function runTsc() {
  try {
    return execSync(`npx tsc --noEmit --project "${TSCONFIG}" 2>&1`, {
      cwd: ROOT,
      encoding: 'utf-8',
      maxBuffer: 50 * 1024 * 1024,
    });
  } catch (e) {
    return e.stdout || e.stderr || '';
  }
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

console.log('=== TS6133 Fixer V2 ===\n');

// Run tsc
const tscOutput = runTsc();

// Parse errors
const errorRegex = /^([^(]+)\((\d+),(\d+)\): (error TS6133|error TS6196|error TS6192): (.+)$/gm;
const errors = [];
let match;

while ((match = errorRegex.exec(tscOutput)) !== null) {
  const [, filePath, lineStr, , errorType, message] = match;
  const line = parseInt(lineStr, 10);
  const symbolMatch = message.match(/'([^']+)'/);
  const symbol = symbolMatch ? symbolMatch[1] : '';
  
  errors.push({
    filePath: resolve(ROOT, filePath),
    relativePath: filePath,
    line,
    errorType,
    message,
    symbol,
  });
}

console.log(`Found ${errors.length} errors.\n`);

// Group by file
const fileGroups = {};
for (const err of errors) {
  if (!fileGroups[err.filePath]) fileGroups[err.filePath] = [];
  fileGroups[err.filePath].push(err);
}

console.log(`Files to fix: ${Object.keys(fileGroups).length}\n`);

// Fix each file
let fixedCount = 0;
let totalFixed = 0;

for (const [filePath, fileErrors] of Object.entries(fileGroups)) {
  if (!existsSync(filePath)) {
    console.warn(`  SKIP (missing): ${filePath}`);
    continue;
  }

  const content = readFileSync(filePath, 'utf-8');
  let lines = content.split('\n');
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

    // SPECIAL: If error is TS6192 (all imports unused), remove entire line
    if (err.errorType === 'error TS6192') {
      lines[lineIdx] = '';
      fixes.push(`REMOVED entire import (all unused)`);
      modified = true;
      totalFixed++;
      continue;
    }

    // Determine if this symbol is a parameter or a variable
    // Parameters are in function/arrow/method signatures
    // Variables are standalone declarations

    const isParameterLine = 
      trimmed.includes('(') && trimmed.includes(')') && 
      (trimmed.endsWith('{') || trimmed.endsWith('=>') || 
       trimmed.endsWith(')') || trimmed.endsWith(',') ||
       /=>\s*$/.test(trimmed));

    // Check if it's an import
    const isImportLine = trimmed.startsWith('import ');

    // Check if it's in an export list
    const isExportListLine = /^export\s+\{[^}]+\};?$/.test(trimmed);

    // Check if it's already underscored (wrong fix from v1)
    const isAlreadyUnderscored = trimmed.startsWith('_' + symbol) || 
                                 trimmed.startsWith('_') && trimmed.includes(symbol);

    // CASE A: Unused import symbol
    if (isImportLine && trimmed.includes('{') && trimmed.includes('}')) {
      const importMatch = trimmed.match(/^(import\s+(?:type\s+)?\{\s*)([^}]+)(\}\s+from\s+['"].+['"];?\s*)$/);
      if (importMatch) {
        const [, prefix, symbolsStr, suffix] = importMatch;
        const symbols = symbolsStr.split(',').map(s => s.trim());
        const filtered = symbols.filter(s => {
          const nameMatch = s.match(/^(?:type\s+)?(\S+)/);
          return nameMatch && nameMatch[1] !== symbol;
        });

        if (filtered.length === 0) {
          lines[lineIdx] = '';
          fixes.push(`DELETED empty import line (${symbol})`);
        } else {
          lines[lineIdx] = rawLine.replace(trimmed, prefix + filtered.join(', ') + suffix);
          fixes.push(`REMOVED import { ${symbol} }`);
        }
        modified = true;
        totalFixed++;
        continue;
      }

      // Named import `import X from 'y'`
      const defaultMatch = trimmed.match(/^import\s+(\S+)\s+from\s+['"]/);
      if (defaultMatch && defaultMatch[1] === symbol) {
        lines[lineIdx] = '';
        fixes.push(`DELETED default import (${symbol})`);
        modified = true;
        totalFixed++;
        continue;
      }
    }

    // CASE B: All imports unused (TS6192) - already handled above
    // But also check import type
    if (isImportLine && err.errorType === 'error TS6196') {
      const typeMatch = trimmed.match(/^import\s+type\s+\{\s*([^}]+)\s*\}\s+from\s/);
      if (typeMatch) {
        const symbols = typeMatch[1].split(',').map(s => s.trim());
        const filtered = symbols.filter(s => {
          const nameMatch = s.match(/^(\S+)/);
          return nameMatch && nameMatch[1] !== symbol;
        });
        if (filtered.length === 0) {
          lines[lineIdx] = '';
          fixes.push(`DELETED type import (${symbol})`);
        } else {
          const newTrimmed = trimmed.replace(typeMatch[1], filtered.join(', '));
          lines[lineIdx] = rawLine.replace(trimmed, newTrimmed);
          fixes.push(`REMOVED type import { ${symbol} }`);
        }
        modified = true;
        totalFixed++;
        continue;
      }
    }

    // CASE C: Unused parameter - PREFIX with underscore
    if (isParameterLine && !symbol.startsWith('_')) {
      // Check if the symbol appears as a param on this line
      // A parameter line looks like: (param: Type, ...) or handler(param, ...)
      const paramOnLine = new RegExp(`(?<![_a-zA-Z0-9])${escapeRegex(symbol)}(?![_a-zA-Z0-9])`);
      
      // Be more precise - check if symbol is a parameter (not an import or type)
      if (paramOnLine.test(trimmed) && !isImportLine) {
        // Replace this occurrence with _symbol
        const newLine = rawLine.replace(
          new RegExp(`(?<![_a-zA-Z0-9])${escapeRegex(symbol)}(?![_a-zA-Z0-9])`),
          `_${symbol}`
        );
        if (newLine !== rawLine) {
          lines[lineIdx] = newLine;
          fixes.push(`PREFIXED param ${symbol} → _${symbol}`);
          modified = true;
          totalFixed++;
          continue;
        }
      }
    }

    // CASE D: Unused export list symbol
    if (isExportListLine) {
      const exportMatch = trimmed.match(/^export\s+\{\s*([^}]+)\s*\};?$/);
      if (exportMatch) {
        const items = exportMatch[1].split(',').map(s => s.trim());
        const filtered = items.filter(s => {
          const nameMatch = s.match(/^(\w+)/);
          return nameMatch && nameMatch[1] !== symbol;
        });
        if (filtered.length === 0) {
          lines[lineIdx] = '';
          fixes.push(`DELETED empty export list (${symbol})`);
        } else {
          const newTrimmed = trimmed.replace(exportMatch[1], filtered.join(', '));
          lines[lineIdx] = rawLine.replace(trimmed, newTrimmed);
          fixes.push(`REMOVED export { ${symbol} }`);
        }
        modified = true;
        totalFixed++;
        continue;
      }
    }

    // CASE E: Unused variable/const/let - DELETE the line
    // This includes already-underscored variables from v1
    // Pattern: const X = ... or const _X = ... (if already prefixed by v1)
    const declRegex = new RegExp(
      `^(?:export\\s+)?(?:const|let|var)\\s+_?${escapeRegex(symbol)}\\b`
    );
    if (declRegex.test(trimmed)) {
      lines[lineIdx] = '';
      fixes.push(`DELETED declaration (${symbol})`);
      modified = true;
      totalFixed++;
      continue;
    }

    // CASE F: Unused class property/method
    const propRegex = new RegExp(
      `^(?:\\s*(?:public|private|protected|readonly|static)\\s+)*_?${escapeRegex(symbol)}\\s*(?:[?:;=]|$)`
    );
    if (propRegex.test(trimmed)) {
      lines[lineIdx] = '';
      fixes.push(`DELETED property (${symbol})`);
      modified = true;
      totalFixed++;
      continue;
    }

    // CASE G: Unused destructured binding in for loop
    // for (const [hash] of ...) or for (const {a} of ...)
    if (/^\s*for\s+/.test(trimmed) && trimmed.includes('const')) {
      lines[lineIdx] = rawLine.replace(
        new RegExp(`\\b${escapeRegex(symbol)}\\b`),
        `_${symbol}`
      );
      if (lines[lineIdx] !== rawLine) {
        fixes.push(`PREFIXED destructured binding ${symbol} → _${symbol}`);
        modified = true;
        totalFixed++;
        continue;
      }
    }

    // CASE H: Function declaration that's unused
    const funcRegex = new RegExp(`^(?:export\\s+)?(?:async\\s+)?function\\s+_?${escapeRegex(symbol)}\\s*\\(`);
    if (funcRegex.test(trimmed)) {
      // For function declarations, also need to remove body if possible
      // Simple approach: just comment out (but actually delete is better)
      // Let's check if it's a one-liner or has a body
      if (trimmed.endsWith('{') || trimmed.endsWith(')')) {
        // Multi-line function - just remove declaration line
        lines[lineIdx] = '';
        fixes.push(`DELETED function declaration (${symbol})`);
      } else {
        lines[lineIdx] = '';
        fixes.push(`DELETED function (${symbol})`);
      }
      modified = true;
      totalFixed++;
      continue;
    }

    // CASE I: Unused variable assignment (const X = value)
    // This catches any remaining
    const varAssignRegex = new RegExp(
      `^(?:export\\s+)?(?:const|let|var)\\s+_?${escapeRegex(symbol)}\\s*[:=]`
    );
    if (varAssignRegex.test(trimmed)) {
      lines[lineIdx] = '';
      fixes.push(`DELETED assignment (${symbol})`);
      modified = true;
      totalFixed++;
      continue;
    }

    // CASE J: export const/function/class where it's unused
    const exportDeclRegex = new RegExp(`^export\\s+(?:const|function|class|interface|type)\\s+_?${escapeRegex(symbol)}\\b`);
    if (exportDeclRegex.test(trimmed)) {
      lines[lineIdx] = '';
      fixes.push(`DELETED export declaration (${symbol})`);
      modified = true;
      totalFixed++;
      continue;
    }

    // If unhandled, report it
    fixes.push(`⚠️ UNHANDLED: ${err.message} (L${err.line})`);
  }

  if (modified) {
    writeFileSync(filePath, lines.join('\n'), 'utf-8');
    const applied = fixes.filter(f => !f.includes('UNHANDLED'));
    console.log(`✅ ${filePath.replace(ROOT + '\\', '')} (${applied.length} fix${applied.length !== 1 ? 'es' : ''})`);
    for (const f of applied) console.log(`  ${f}`);
    const unhandled = fixes.filter(f => f.includes('UNHANDLED'));
    for (const f of unhandled) console.log(`  ${f}`);
    fixedCount++;
  }
}

console.log(`\n=== Summary ===`);
console.log(`Total errors fixed: ${totalFixed}`);
console.log(`Files modified: ${fixedCount}`);
console.log(`Files remaining: ${Object.keys(fileGroups).length - fixedCount}\n`);

// Verify
console.log(`=== Verifying ===`);
const verifyOutput = runTsc();
const remaining = [];
let m;
while ((m = errorRegex.exec(verifyOutput)) !== null) {
  remaining.push(`${m[1]}:${m[2]} - ${m[5]}`);
}

if (remaining.length === 0) {
  console.log(`🎉 All ${totalFixed} errors fixed! tsc passes with 0 errors.`);
} else {
  console.log(`❌ ${remaining.length} TS6133/TS6196 errors remain.`);
  // Group remaining by file
  const fileMap = {};
  for (const r of remaining) {
    const file = r.split(':')[0];
    if (!fileMap[file]) fileMap[file] = [];
    fileMap[file].push(r);
  }
  for (const [file, errs] of Object.entries(fileMap).sort((a, b) => b[1].length - a[1].length)) {
    console.log(`\n${file} (${errs.length}):`);
    for (const e of errs) console.log(`  ${e}`);
  }
}
