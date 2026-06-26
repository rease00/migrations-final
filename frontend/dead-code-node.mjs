/**
 * Dead Code Scanner v2 — Pure Node.js (no rg dependency)
 * Reads ALL .ts/.tsx files in src/, extracts exports, checks usages.
 */
import fs from 'fs';
import path from 'path';

const SRC_DIR = path.resolve('src');
const FEATURES_DIR = path.resolve('src/features');

// ---------------------------------------------------------------------------
// 1. Collect all source files (excluding test files)
// ---------------------------------------------------------------------------
function collectFiles(dir) {
  const results = [];
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const e of entries) {
      const fp = path.join(dir, e.name);
      if (e.isDirectory()) results.push(...collectFiles(fp));
      else if (/\.(ts|tsx)$/.test(e.name) && !e.name.endsWith('.test.ts') && !e.name.endsWith('.test.tsx'))
        results.push(fp);
    }
  } catch { /* skip unreadable */ }
  return results;
}

// ---------------------------------------------------------------------------
// 2. Extract exports from a file's content
// ---------------------------------------------------------------------------
function extractExports(filePath, content) {
  const exports = [];
  const lines = content.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();

    if (!line || line.startsWith('//')) continue;

    // export const/let/var/function/class/interface/type/enum Name
    const m1 = line.match(/^export\s+(?:const|let|var|function|class|interface|type|enum)\s+(\w+)/);
    if (m1) { exports.push({ name: m1[1], line: i + 1, type: inferType(line) }); continue; }

    // export default class/function Name
    const m2 = line.match(/^export\s+default\s+(?:class|function)\s+(\w+)/);
    if (m2) { exports.push({ name: m2[1], line: i + 1, type: 'default' }); continue; }

    // export default <id>; or export default <id>\n
    const m3 = line.match(/^export\s+default\s+(\w+)\s*[;{(\s]/);
    if (m3 && !/^(?:class|function|const|let|var)\b/.test(m3[1])) {
      exports.push({ name: `default(${m3[1]})`, line: i + 1, type: 'default-ref' });
      continue;
    }

    // export { X, Y as Z }  (bare re-export)
    const m4 = line.match(/^export\s*\{\s*([^}]+)\s*\}(?:\s*;)?$/);
    if (m4) {
      for (const s of m4[1].split(',')) {
        const parts = s.trim().split(/\s+as\s+/);
        exports.push({ name: (parts[1] || parts[0]).trim(), line: i + 1, type: 'named-re-export' });
      }
      continue;
    }

    // export { X } from '...'
    const m5 = line.match(/^export\s*\{\s*([^}]+)\s*\}\s*from\s/);
    if (m5) {
      for (const s of m5[1].split(',')) {
        const parts = s.trim().split(/\s+as\s+/);
        exports.push({ name: (parts[1] || parts[0]).trim(), line: i + 1, type: 're-export' });
      }
      continue;
    }

    // export * from '...' (barrel wildcard — we flag the barrel file, not individual names)
    if (/^export\s+\*\s+from\s/.test(line)) {
      exports.push({ name: '*', line: i + 1, type: 'barrel-wildcard' });
      continue;
    }
  }

  // export default anon function/class
  if (/^export\s+default\s*(?:function|class)\s*[\(\{]/m.test(content)) {
    const bn = path.basename(filePath, path.extname(filePath));
    if (!exports.some(e => e.name === `default(${bn})` || e.name === 'default(anonymous)'))
      exports.push({ name: 'default(anonymous)', line: -1, type: 'default-anon' });
  }

  return exports;
}

function inferType(line) {
  if (/const\s/.test(line)) return 'const';
  if (/let\s/.test(line)) return 'let';
  if (/var\s/.test(line)) return 'var';
  if (/function\s/.test(line)) return 'function';
  if (/class\s/.test(line)) return 'class';
  if (/interface\s/.test(line)) return 'interface';
  if (/type\s/.test(line)) return 'type';
  if (/enum\s/.test(line)) return 'enum';
  return 'unknown';
}

// ---------------------------------------------------------------------------
// 3. Build content index of ALL src/ files (excluding current file)
// ---------------------------------------------------------------------------
function buildFileIndex(allSrcFiles) {
  const index = {}; // relativePath -> content
  for (const fp of allSrcFiles) {
    const rel = path.relative(SRC_DIR, fp);
    try {
      index[rel] = fs.readFileSync(fp, 'utf8');
    } catch { /* skip */ }
  }
  return index;
}

// ---------------------------------------------------------------------------
// 4. Check if an export is used outside its own file
// ---------------------------------------------------------------------------
function isExportUsedElsewhere(exportName, ownFilePath, allSrcFiles, fileIndex, allExportsCache) {
  // Build regex — escape special regex chars
  const esc = exportName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Match: import {..., X, ...} or from '.../X' or '...X' or require or `X` in template usage
  // We look for the name as a standalone identifier (word boundary)
  const regex = new RegExp(`\\b${esc}\\b`);

  for (const relPath of Object.keys(fileIndex)) {
    // Skip the file itself
    const absPath = path.resolve(SRC_DIR, relPath);
    if (absPath === ownFilePath) continue;
    // Skip test files
    if (relPath.includes('.test.')) continue;

    const content = fileIndex[relPath];
    if (regex.test(content)) {
      // Found a usage — but make sure it's NOT just the export declaration itself
      // or a comment mentioning it. Check if it's in an import statement.
      const lines = content.split('\n');
      for (const line of lines) {
        if (regex.test(line)) {
          // Skip export definitions and comments
          const trimmed = line.trim();
          if (trimmed.startsWith('//') || trimmed.startsWith('/*')) continue;
          if (/^export\s/.test(trimmed) && !/^export\s+type\s/.test(trimmed)) continue;
          // This looks like a real usage
          return true;
        }
      }
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// 5. Main
// ---------------------------------------------------------------------------
function main() {
  console.log('🔍 DEAD CODE SCANNER v2 — Pure Node.js');
  console.log('='.repeat(60));

  // Collect ALL src/ files (for usage checking)
  const allSrcFiles = collectFiles(SRC_DIR);
  console.log(`\n📁 Total src/ files: ${allSrcFiles.length}`);

  // Collect feature files specifically
  const featureFiles = allSrcFiles.filter(f => f.startsWith(FEATURES_DIR));
  console.log(`📁 Feature files: ${featureFiles.length}`);

  // Build content index (all src/ files)
  console.log('📖 Building file content index...');
  const fileIndex = buildFileIndex(allSrcFiles);
  console.log(`📖 Indexed ${Object.keys(fileIndex).length} files`);

  // Group features
  const featureGroups = {};
  for (const f of featureFiles) {
    const feat = path.relative(FEATURES_DIR, f).split(path.sep)[0];
    if (!featureGroups[feat]) featureGroups[feat] = [];
    featureGroups[feat].push(f);
  }

  const featureNames = Object.keys(featureGroups).sort();
  console.log(`\nFeatures: ${featureNames.length}`);
  for (const feat of featureNames)
    console.log(`  ${feat}: ${featureGroups[feat].length} files`);

  // Analyze each feature file
  const deadExports = [];
  let totalExports = 0;

  for (const filePath of featureFiles) {
    const content = fileIndex[path.relative(SRC_DIR, filePath)];
    if (!content) continue;

    const exports = extractExports(filePath, content);
    if (exports.length === 0) continue;

    const relPath = path.relative(FEATURES_DIR, filePath);
    totalExports += exports.length;

    for (const exp of exports) {
      // Skip barrel wildcards — they're structural
      if (exp.name === '*') continue;

      const used = isExportUsedElsewhere(exp.name, filePath, allSrcFiles, fileIndex);
      if (!used) {
        deadExports.push({
          file: relPath,
          feature: path.relative(FEATURES_DIR, filePath).split(path.sep)[0],
          exportName: exp.name,
          type: exp.type,
          reason: `Export '${exp.name}' is never imported/used outside its own file in src/`
        });
      }
    }
  }

  // Find orphaned files
  console.log('\n🔎 Checking for orphaned files...');
  const orphans = [];
  for (const filePath of featureFiles) {
    const fileName = path.basename(filePath);
    if (fileName === 'index.ts') continue;

    const relPath = path.relative(SRC_DIR, filePath);
    const importPath = relPath.replace(/\\/g, '/').replace(/\.(ts|tsx)$/, '');
    const fileNameNoExt = fileName.replace(/\.(ts|tsx)$/, '');

    let found = false;
    for (const [otherRel, otherContent] of Object.entries(fileIndex)) {
      const otherAbs = path.resolve(SRC_DIR, otherRel);
      if (otherAbs === filePath) continue;
      if (otherRel.includes('.test.')) continue;

      // Check for import of this file
      if (otherContent.includes(`'${importPath}'`) || otherContent.includes(`"${importPath}"`) ||
          otherContent.includes(`'./${fileNameNoExt}'`) || otherContent.includes(`"./${fileNameNoExt}"`) ||
          otherContent.includes(`'../${fileNameNoExt}'`) || otherContent.includes(`"../${fileNameNoExt}"`)) {
        found = true;
        break;
      }
    }

    if (!found) {
      orphans.push({
        file: path.relative(FEATURES_DIR, filePath),
        feature: path.relative(FEATURES_DIR, filePath).split(path.sep)[0]
      });
    }
  }

  // --- OUTPUT ---
  console.log('\n' + '='.repeat(60));
  console.log('📊 DEAD CODE REPORT');
  console.log('='.repeat(60));

  const deadByFeature = {};
  for (const d of deadExports) {
    if (!deadByFeature[d.feature]) deadByFeature[d.feature] = [];
    deadByFeature[d.feature].push(d);
  }

  const deadFeatureNames = Object.keys(deadByFeature).sort();
  console.log(`\n### Per-Feature Breakdown\n`);

  for (const feature of deadFeatureNames) {
    const items = deadByFeature[feature];
    console.log(`#### features/${feature}`);
    console.log(`| File | Export Name | Type | Reason Dead |`);
    console.log(`|------|-------------|------|-------------|`);
    for (const item of items) {
      console.log(`| ${item.file} | \`${item.exportName}\` | ${item.type} | ${item.reason} |`);
    }
    console.log(`\n  → ${items.length} dead exports\n`);
  }

  const featuresWithDead = new Set(deadExports.map(d => d.feature));
  const cleanFeatures = featureNames.filter(f => !featuresWithDead.has(f));
  if (cleanFeatures.length > 0) {
    console.log('#### Features with ZERO dead exports ✅');
    for (const f of cleanFeatures) console.log(`- features/${f}`);
    console.log();
  }

  console.log('### Entirely Dead Files (zero imports from anywhere in src/)');
  console.log('| File Path | Feature | Reason |');
  console.log('|-----------|---------|--------|');
  for (const o of orphans) {
    console.log(`| ${o.file} | ${o.feature} | No file in src/ imports this file |`);
  }

  console.log('\n### Summary');
  console.log(`- Feature directories scanned: ${featureNames.length}`);
  console.log(`- Total files scanned: ${featureFiles.length}`);
  console.log(`- Total exports found: ${totalExports}`);
  console.log(`- Total dead exports: ${deadExports.length}`);
  console.log(`- Total dead files (orphaned): ${orphans.length}`);

  if (deadExports.length > 0) {
    let worstFeature = '', worstCount = 0;
    for (const [feat, items] of Object.entries(deadByFeature)) {
      if (items.length > worstCount) { worstCount = items.length; worstFeature = feat; }
    }
    console.log(`- Worst offender (most dead code): **${worstFeature}** (${worstCount} dead exports)`);
  }

  // Write JSON
  const outputPath = path.resolve('dead-code-result.json');
  fs.writeFileSync(outputPath, JSON.stringify({
    deadExports,
    orphans,
    summary: {
      featuresScanned: featureNames.length,
      filesScanned: featureFiles.length,
      totalExports,
      deadExports: deadExports.length,
      deadFiles: orphans.length,
      worstFeature: deadExports.length > 0
        ? Object.entries(deadByFeature).sort((a, b) => b[1].length - a[1].length)[0][0]
        : 'none'
    }
  }, null, 2));

  console.log(`\n📄 JSON report: ${outputPath}`);
}

main();
