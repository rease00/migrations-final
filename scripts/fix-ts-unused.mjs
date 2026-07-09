#!/usr/bin/env node
/**
 * Fix TS6133 (unused locals/parameters) and TS6192 (unused imports) errors.
 * 
 * Reads raw tsc output from a file (first arg) or stdin.
 * Handles multiline error messages.
 * 
 * Patterns:
 * - TS6133: Prefix unused variable declarations/parameters with `_`
 *   - `const foo` → `const _foo`
 *   - `{ foo }` → `{ _foo }` (destructured)
 *   - `(foo` → `(_foo` (parameter)
 *   - `function(foo` → `function(_foo`
 * - TS6192: Remove entire unused import declaration
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';

const frontendDir = 'C:\\Users\\rease\\Desktop\\vflowai\\frontend\\';

// ── Read input ──────────────────────────────────────────────────────
let input = '';
if (process.argv[2] && existsSync(process.argv[2])) {
  input = readFileSync(process.argv[2], 'utf-8');
} else {
  const tmpPath = process.env.TEMP + '\\tsc-full-output.txt';
  if (existsSync(tmpPath)) {
    input = readFileSync(tmpPath, 'utf-8');
  } else {
    console.error('Usage: node fix-ts-unused.mjs <tsc-output-file>');
    process.exit(1);
  }
}

// ── Parse errors ──────────────────────────────────────────────────
// Handle multi-line: message continues until next file(line,col): error TS
const errorRegex = /^(.+?)\((\d+),(\d+)\):\s+error\s+(TS\d+):\s+(.+?)(?=\n.+?\(\d+,\d+\):\s+error\s+TS\d+:|$)/gms;
const errors = [];
let match;
while ((match = errorRegex.exec(input)) !== null) {
  errors.push({
    file: match[1].trim(),
    line: parseInt(match[2], 10),
    col: parseInt(match[3], 10),
    code: match[4],
    message: match[5].replace(/\n/g, ' ').trim(),
  });
}

// Fallback: per-line
if (errors.length === 0) {
  const simple = /^(.+?)\((\d+),(\d+)\):\s+error\s+(TS\d+):\s+(.+)$/gm;
  let m;
  while ((m = simple.exec(input)) !== null) {
    errors.push({
      file: m[1].trim(), line: parseInt(m[2],10), col: parseInt(m[3],10),
      code: m[4], message: m[5].trim(),
    });
  }
}

console.log(`Parsed ${errors.length} errors`);
const ts6133 = errors.filter(e => e.code === 'TS6133');
const ts6192 = errors.filter(e => e.code === 'TS6192');
console.log(`  TS6133: ${ts6133.length}, TS6192: ${ts6192.length}`);

// ── Group by file ─────────────────────────────────────────────────
const fileMap = new Map();
for (const e of errors) {
  const abs = resolvePath(e.file);
  if (!abs) continue;
  if (!fileMap.has(abs)) fileMap.set(abs, []);
  fileMap.get(abs).push(e);
}
console.log(`Across ${fileMap.size} files\n`);

// ── Fix each file ─────────────────────────────────────────────────
let fixed6133 = 0, fixed6192 = 0;
let skipped6133 = 0, skipped6192 = 0;

for (const [filePath, fileErrs] of fileMap) {
  if (!existsSync(filePath)) { console.error(`  NOT FOUND: ${filePath}`); continue; }

  let content = readFileSync(filePath, 'utf-8');
  const lines = content.split('\n');
  let modified = false;
  let f6133 = 0, f6192 = 0, s6133 = 0, s6192 = 0;
  const sorted = [...fileErrs].sort((a, b) => b.line - a.line);

  for (const e of sorted) {
    const idx = e.line - 1;
    if (idx < 0 || idx >= lines.length) continue;
    const line = lines[idx];
    if (!line) continue;

    if (e.code === 'TS6192') {
      // Remove unused import declaration
      if (/^\s*import\s/.test(line)) {
        if (line.includes('from ')) {
          lines[idx] = '';
          f6192++; modified = true;
        } else {
          // Multi-line import. Find start and end.
          let start = idx;
          while (start > 0 && !lines[start].includes('import ')) start--;
          let end = idx;
          while (end < lines.length && !lines[end].includes(';') && !lines[end].includes('from ')) end++;
          if (end < lines.length && (lines[end].includes(';') || lines[end].includes('from '))) {
            for (let i = start; i <= end; i++) lines[i] = '';
            f6192++; modified = true;
          } else { s6192++; }
        }
      } else { s6192++; }
      continue;
    }

    // ── TS6133 ──────────────────────────────────────────────────
    const varName = extractVarName(e.message);
    if (!varName) { s6133++; continue; }
    if (varName === '_' || line.includes(`_${varName}`)) continue;

    const newLine = fixLine(line, varName);
    if (newLine !== line) {
      lines[idx] = newLine;
      f6133++; modified = true;
    } else {
      s6133++;
    }
  }

  if (modified) {
    writeFileSync(filePath, lines.join('\n'), 'utf-8');
    console.log(`  OK: ${filePath.replace(frontendDir, '')} (+${f6133} TS6133, +${f6192} TS6192)` +
      (s6133 > 0 || s6192 > 0 ? ` [${s6133} skip, ${s6192} skip-imp]` : ''));
  }
  fixed6133 += f6133; fixed6192 += f6192;
  skipped6133 += s6133; skipped6192 += s6192;
}

console.log(`\n=== Summary ===`);
console.log(`TS6133 fixed: ${fixed6133}`);
console.log(`TS6192 fixed: ${fixed6192}`);
console.log(`TS6133 skipped: ${skipped6133}`);
console.log(`TS6192 skipped: ${skipped6192}`);

// ═══════════════════════════════════════════════════════════════════
//  Helpers
// ═══════════════════════════════════════════════════════════════════

function resolvePath(p) {
  p = p.trim();
  if (p.match(/^[a-zA-Z]:/) || p.startsWith('/')) return p;
  return frontendDir + p.replace(/\//g, '\\');
}

function extractVarName(msg) {
  const m = msg.match(/^'([^']+)'/);
  return m ? m[1] : null;
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function fixLine(line, varName) {
  const esc = escapeRegex(varName);

  // Pattern 1: type/interface re-export on its own line
  // "export type { Foo }" or "export { Foo }" where Foo is type-only
  if (/^\s*export\s+(type\s+)?\{\s*/.test(line) && line.includes(varName) && line.includes('}')) {
    // Remove just this identifier from the export braces
    let result = line;
    // Try `{ varName,` or `{ varName }` or `, varName` or `, varName,`
    result = result.replace(new RegExp(`\\{([^}]*?)\\b${esc}\\b([^}]*)\\}`, ''), (match, before, after) => {
      const cleaned = (before + after).replace(/,\s*,/g, ',').replace(/^\s*,\s*/, '').replace(/\s*,\s*$/, '').trim();
      if (!cleaned) return '';
      return `{ ${cleaned} }`;
    });
    if (result !== line) return result;
  }

  // Pattern 2: `const { ..., varName, ... } = ...` or `const { ..., varName: alias, ... } = ...`
  if (/const\s+\{/.test(line) || /let\s+\{/.test(line) || /var\s+\{/.test(line)) {
    return line.replace(
      new RegExp(`\\{([^}]*?)\\b${esc}\\b([^}]*(?:\\}[^}]*)?)\\}`, ''),
      (match, before, after) => {
        // Remove `varName` and clean up surrounding commas
        const cleaned = (before + after).replace(/,\s*,/g, ',').replace(/^\s*,\s*/, '').replace(/\s*,\s*$/, '').trim();
        if (!cleaned) return '{}';
        return `{ ${cleaned} }`;
      }
    );
  }

  // Pattern 3: `{ varName } = ...` (destructuring without const)
  if (/^\s*\{/.test(line) && line.includes('=')) {
    return line.replace(
      new RegExp(`\\{([^}]*?)\\b${esc}\\b([^}]*(?:\\}[^}]*)?)\\}`, ''),
      (match, before, after) => {
        const cleaned = (before + after).replace(/,\s*,/g, ',').replace(/^\s*,\s*/, '').replace(/\s*,\s*$/, '').trim();
        if (!cleaned) return '{}';
        return `{ ${cleaned} }`;
      }
    );
  }

  // Pattern 4: `const varName = ...` or `let varName = ...` or `var varName = ...`
  let result = line.replace(
    new RegExp(`\\b(const|let|var)\\s+(${esc})\\b`),
    (m, k, v) => `${k} _${v}`
  );
  if (result !== line) return result;

  // Pattern 5: `import ... { ..., varName, ... } from '...'` - remove one named import
  if (/import\s/.test(line) && /\{.*\}/.test(line) && line.includes(varName) && line.includes('from ')) {
    result = line.replace(
      new RegExp(`\\{([^}]*?)\\b${esc}\\b([^}]*(?:\\}[^}]*)?)\\}`, ''),
      (match, before, after) => {
        const cleaned = (before + after).replace(/,\s*,/g, ',').replace(/^\s*,\s*/, '').replace(/\s*,\s*$/, '').trim();
        // If all imports removed, the whole import becomes a default-only import
        if (!cleaned) {
          // import React, { Foo } from 'react' → import React from 'react'
          return line.replace(/,?\s*\{\s*\}?\s*,?/, '');
        }
        return `{ ${cleaned} }`;
      }
    );
    if (result !== line) return result;
  }

  // Pattern 6: `(varName` function parameter — use lookbehind/lookahead
  result = line.replace(
    new RegExp(`(?<=[,(]\\s*)${esc}(?=\\s*(?::|,|\\)|=>|\\s*\\())`),
    `_${varName}`
  );
  if (result !== line) return result;

  // Pattern 7: `varName:` in an object parameter pattern `{ varName: ... }`
  result = line.replace(
    new RegExp(`(?<=\\{\\s*|,\\s*)${esc}(?=\\s*:)`),
    `_${varName}`
  );
  if (result !== line) return result;

  // Pattern 8: `varName` in assignment `varName = something`
  result = line.replace(
    new RegExp(`\\b(${esc})(\\s*\\=)`),
    `_$1$2`
  );
  if (result !== line) return result;

  // Pattern 9: `import React from 'react'` → remove entire line if default import
  if (/^\s*import\s+varName\s+from\s/.test(line.replace(varName, 'UNUSED'))) {
    return '';
  }

  // Pattern 10: general identifier replacement (last resort)
  // Only use if the varName appears as a standalone identifier
  result = line.replace(new RegExp(`\\b${esc}\\b`), `_${varName}`);
  if (result !== line) return result;

  return line;
}
