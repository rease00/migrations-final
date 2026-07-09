#!/usr/bin/env node
/**
 * Auto-fix TS6133 errors (unused declarations) and TS6196 (unused type imports).
 * 
 * Usage: node scripts/fix-ts6133.mjs
 * 
 * This script:
 * 1. Runs tsc --noEmit and parses TS6133/TS6196 errors
 * 2. For unused imports: removes them from import statements
 * 3. For unused parameters: prefixes with underscore
 * 4. For unused variables: removes the declaration
 * 5. For unused destructured bindings: prefixes with underscore
 */

import { execSync } from 'child_process';
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { resolve, relative } from 'path';

const ROOT = process.cwd();
const TSCONFIG = resolve(ROOT, 'tsconfig.vite.json');

console.log('=== TS6133 Auto-Fixer ===\n');

// Step 1: Run tsc and capture errors
console.log('Running tsc to find errors...');
let tscOutput;
try {
  tscOutput = execSync(`npx tsc --noEmit --project "${TSCONFIG}" 2>&1`, {
    cwd: ROOT,
    encoding: 'utf-8',
    maxBuffer: 50 * 1024 * 1024,
  });
} catch (e) {
  tscOutput = e.stdout || e.stderr || '';
}

// Step 2: Parse TS6133 and TS6196 errors
const errorRegex = /^([^(]+)\((\d+),(\d+)\): (error TS6133|error TS6196): (.+)$/gm;
const errors = [];
let match;

while ((match = errorRegex.exec(tscOutput)) !== null) {
  const [, filePath, lineStr, colStr, errorType, message] = match;
  const line = parseInt(lineStr, 10);
  const col = parseInt(colStr, 10);
  
  // Extract the symbol name from the error message
  const symbolMatch = message.match(/'([^']+)'/);
  const symbol = symbolMatch ? symbolMatch[1] : '';
  
  const isTypeImport = message.includes('is declared but never used') || 
                       message.includes('All imports in import declaration are unused') ||
                       message.includes('is declared but its value is never read');
  
  errors.push({
    filePath: resolve(ROOT, filePath),
    relativePath: filePath,
    line,
    col,
    errorType,
    message,
    symbol,
    isTypeImport,
  });
}

console.log(`Found ${errors.length} errors.\n`);

// Group errors by file
const fileGroups = {};
for (const err of errors) {
  if (!fileGroups[err.filePath]) {
    fileGroups[err.filePath] = [];
  }
  fileGroups[err.filePath].push(err);
}

const fileCount = Object.keys(fileGroups).length;
console.log(`Files to fix: ${fileCount}\n`);

// Step 3: Fix each file
let fixedCount = 0;
let skippedCount = 0;

for (const [filePath, fileErrors] of Object.entries(fileGroups)) {
  if (!existsSync(filePath)) {
    console.warn(`  SKIP (not found): ${filePath}`);
    skippedCount++;
    continue;
  }

  const content = readFileSync(filePath, 'utf-8');
  const lines = content.split('\n');
  let modified = false;
  const appliedFixes = [];

  // Sort errors in reverse line order so we don't mess up line numbers
  fileErrors.sort((a, b) => b.line - a.line);

  for (const err of fileErrors) {
    const lineIdx = err.line - 1;
    const rawLine = lines[lineIdx];
    if (!rawLine) continue;

    const trimmed = rawLine.trim();
    const symbol = err.symbol;

    // CASE 1: Unused import - remove the symbol from the import statement
    if (trimmed.includes('import') && (err.message.includes('is declared but its value is never read') || err.message.includes('is declared but never used'))) {
      // Check if this is a type import removal (single unused symbol)
      // Patterns:
      //   import { Foo, Bar } from 'x';  // remove Foo or Bar
      //   import type { Foo } from 'x';  // remove entire line if single
      //   import Foo from 'x';           // remove entire line if single

      const importRegex = /^(import\s+(?:type\s+)?\{\s*)([^}]+)(\}\s+from\s+['"].+['"];\s*)$/;
      const importMatch = trimmed.match(importRegex);

      if (importMatch) {
        const [, prefix, symbolsStr, suffix] = importMatch;
        const symbols = symbolsStr.split(',').map(s => s.trim());
        const filtered = symbols.filter(s => {
          const nameMatch = s.match(/^type\s+(\S+)/);
          const name = nameMatch ? nameMatch[1] : s;
          return name !== symbol;
        });

        if (filtered.length === 0) {
          // Remove the entire import line
          lines[lineIdx] = '';
          appliedFixes.push(`  REMOVED entire import line (${symbol})`);
        } else {
          const newLine = prefix + filtered.join(', ') + suffix;
          lines[lineIdx] = rawLine.replace(trimmed, newLine);
          appliedFixes.push(`  REMOVED import { ${symbol} }`);
        }
        modified = true;
        continue;
      }

      // Check for `import X from 'y'` pattern (single default import)
      const defaultImportRegex = /^import\s+(\S+)\s+from\s+['"]/;
      const defaultMatch = trimmed.match(defaultImportRegex);
      if (defaultMatch && defaultMatch[1] === symbol) {
        lines[lineIdx] = '';
        appliedFixes.push(`  REMOVED default import (${symbol})`);
        modified = true;
        continue;
      }
    }

    // CASE 2: All imports in import declaration are unused (TS6192)
    if (err.errorType === 'error TS6192') {
      lines[lineIdx] = '';
      appliedFixes.push(`  REMOVED entire import declaration (all unused)`);
      modified = true;
      continue;
    }

    // CASE 3: Unused binding in destructuring - prefix with underscore
    // Pattern: for (const [hash] of ...)
    if (trimmed.includes('const [') && trimmed.includes('] of ')) {
      // Check if the destructured binding matches the unused symbol
      const destructureMatch = trimmed.match(/const\s*\[\s*([^\]]+)\s*\]/);
      if (destructureMatch) {
        const bindings = destructureMatch[1].split(',').map(s => s.trim());
        const bindingIdx = bindings.findIndex(b => {
          const nameMatch = b.match(/^(\w+)/);
          return nameMatch && nameMatch[1] === symbol;
        });
        if (bindingIdx >= 0) {
          const current = bindings[bindingIdx];
          bindings[bindingIdx] = '_' + current;
          const newTrimmed = trimmed.replace(destructureMatch[1], bindings.join(', '));
          lines[lineIdx] = rawLine.replace(trimmed, newTrimmed);
          appliedFixes.push(`  PREFIXED destructured binding ${symbol} -> _${symbol}`);
          modified = true;
          continue;
        }
      }
    }

    // CASE 4: Unused function parameter - prefix with underscore
    // Check if the symbol is a parameter in a function/arrow/method
    const paramRegex = new RegExp(`\\b${escapeRegex(symbol)}\\s*(?:\\?\\s*)?:\\s`);
    
    // Try to find if this line is a parameter definition
    if (rawLine.includes(symbol) && !trimmed.startsWith('import')) {
      // Check if it's a parameter in a function signature
      const funcParamMatch = rawLine.match(/^\s*(\w+)\s*(\??)\s*:\s*\S/);
      
      // For object method parameters or arrow function params
      if (trimmed.startsWith(symbol + '?') || trimmed.startsWith(symbol + ':') || 
          trimmed === symbol + ',' || trimmed.endsWith(',' + symbol) ||
          funcParamMatch && funcParamMatch[1] === symbol) {
        
        // Prefix this specific occurrence on the line
        const replacedLine = rawLine.replace(
          new RegExp(`(?<![_a-zA-Z0-9])${escapeRegex(symbol)}(?![_a-zA-Z0-9])`),
          (match) => {
            // Don't prefix if it already starts with _
            if (match.startsWith('_')) return match;
            return '_' + match;
          }
        );
        
        if (replacedLine !== rawLine) {
          lines[lineIdx] = replacedLine;
          appliedFixes.push(`  PREFIXED param ${symbol} -> _${symbol}`);
          modified = true;
          continue;
        }
      }
    }

    // CASE 5: Unused function declaration - prefix with underscore
    // Pattern: const fn = (...) or function fn(...)
    const funcRegex = new RegExp(`^(?:export\\s+)?(?:const|function)\\s+${escapeRegex(symbol)}\\b`);
    if (funcRegex.test(trimmed)) {
      const replacedLine = rawLine.replace(
        new RegExp(`\\bconst\\s+${escapeRegex(symbol)}\\b`),
        `const _${symbol}`
      ).replace(
        new RegExp(`\\bfunction\\s+${escapeRegex(symbol)}\\b`),
        `function _${symbol}`
      ).replace(
        new RegExp(`\\bexport\\s+const\\s+${escapeRegex(symbol)}\\b`),
        `export const _${symbol}`
      );
      
      if (replacedLine !== rawLine) {
        lines[lineIdx] = replacedLine;
        appliedFixes.push(`  PREFIXED declaration ${symbol} -> _${symbol}`);
        modified = true;
        continue;
      }
    }

    // CASE 6: Unused class property - prefix with underscore
    const propRegex = new RegExp(`^(?:public|private|protected|readonly|static|\\s)*\\s*${escapeRegex(symbol)}\\s*(?:[?:]\\s|;|=|$)`);
    if (propRegex.test(trimmed)) {
      const replacedLine = rawLine.replace(
        new RegExp(`(?<![_a-zA-Z0-9])${escapeRegex(symbol)}(?![_a-zA-Z0-9])\\s*(:|=|;|\\?|\\s)`),
        `_${symbol}$1`
      );
      if (replacedLine !== rawLine) {
        lines[lineIdx] = replacedLine;
        appliedFixes.push(`  PREFIXED property ${symbol} -> _${symbol}`);
        modified = true;
        continue;
      }
    }

    // CASE 7: Unused variable declaration (const/let/var) - remove if side-effect free
    // Be very careful here - only remove if it's a simple const declaration without side effects
    const varRegex = new RegExp(`^(?:export\\s+)?(?:const|let|var)\\s+${escapeRegex(symbol)}\\s*(?::[^=]+)?=\\s*(?:\\{|String\\.raw|\\d|true|false|null|'|\"|\`)`);
    if (varRegex.test(trimmed)) {
      lines[lineIdx] = '';
      appliedFixes.push(`  REMOVED declaration (${symbol})`);
      modified = true;
      continue;
    }

    // CASE 8: export { ... } with unused export
    const exportListRegex = new RegExp(`^export\\s+\\{\\s*([^}]+)\\s*\\};`);
    const exportListMatch = trimmed.match(exportListRegex);
    if (exportListMatch) {
      const items = exportListMatch[1].split(',').map(s => s.trim());
      const filtered = items.filter(s => {
        const nameMatch = s.match(/^(\w+)/);
        return nameMatch && nameMatch[1] !== symbol;
      });
      if (filtered.length === 0) {
        lines[lineIdx] = '';
        appliedFixes.push(`  REMOVED entire export list (${symbol})`);
      } else {
        const newTrimmed = trimmed.replace(exportListMatch[1], filtered.join(', '));
        lines[lineIdx] = rawLine.replace(trimmed, newTrimmed);
        appliedFixes.push(`  REMOVED export { ${symbol} }`);
      }
      modified = true;
      continue;
    }

    // CASE 9: Fallback - remove the entire line if it's just a declaration
    // Only do this for "const symbol = " patterns where the value is simple
    const declRegex = new RegExp(`^(?:export\\s+)?(?:const|let|var)\\s+${escapeRegex(symbol)}\\b`);
    if (declRegex.test(trimmed) && !trimmed.includes('{') && !trimmed.includes('=>')) {
      // Check next line for continuation
      const nextLine = lines[lineIdx + 1]?.trim() || '';
      if (nextLine === '' || nextLine.startsWith('//') || nextLine.startsWith('/*') || nextLine.endsWith(';') || nextLine.endsWith('}')) {
        lines[lineIdx] = '';
        appliedFixes.push(`  REMOVED declaration line (${symbol})`);
        modified = true;
        continue;
      }
    }

    // If we get here, we couldn't handle this error automatically
    appliedFixes.push(`  ⚠️  UNHANDLED: ${err.message} (line ${err.line})`);
  }

  if (modified) {
    writeFileSync(filePath, lines.join('\n'), 'utf-8');
    console.log(`✅ ${filePath.replace(ROOT + '\\', '')}`);
    for (const fix of appliedFixes) {
      console.log(fix);
    }
    fixedCount++;
  } else {
    console.log(`⏭️  No auto-fixes applied: ${filePath.replace(ROOT + '\\', '')}`);
    for (const fix of appliedFixes) {
      if (fix.includes('UNHANDLED')) console.log(fix);
    }
  }
}

console.log(`\n=== Summary ===`);
console.log(`Total errors: ${errors.length}`);
console.log(`Files fixed: ${fixedCount}/${fileCount}`);
console.log(`Files skipped: ${skippedCount}`);

// Step 4: Run tsc again to verify
console.log(`\n=== Re-running tsc to verify ===`);
let verifyOutput;
try {
  verifyOutput = execSync(`npx tsc --noEmit --project "${TSCONFIG}" 2>&1`, {
    cwd: ROOT,
    encoding: 'utf-8',
    maxBuffer: 50 * 1024 * 1024,
  });
  console.log('✅ tsc passed with 0 errors!');
} catch (e) {
  const output = e.stdout || e.stderr || '';
  const remainingCount = (output.match(/error TS6133/g) || []).length + (output.match(/error TS6196/g) || []).length;
  if (remainingCount > 0) {
    console.log(`❌ ${remainingCount} TS6133/TS6196 errors remain.`);
    // Print remaining errors
    const remainingErrors = [];
    let m;
    while ((m = errorRegex.exec(output)) !== null) {
      remainingErrors.push(`  ${m[1]}:${m[2]}:${m[3]} - ${m[5]}`);
    }
    // Group by file
    const fileErrs = {};
    for (const e of remainingErrors) {
      const file = e.split(':')[0];
      if (!fileErrs[file]) fileErrs[file] = [];
      fileErrs[file].push(e);
    }
    for (const [file, errs] of Object.entries(fileErrs)) {
      console.log(`\n${file}:`);
      for (const err of errs) {
        console.log(`  ${err}`);
      }
    }
  } else {
    const totalErrors = (output.match(/error TS/g) || []).length;
    console.log(`❌ ${totalErrors} non-TS6133 errors remain.`);
  }
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
