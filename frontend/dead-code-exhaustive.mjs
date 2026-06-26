/**
 * Dead Code Scanner — Exhaustive Feature Module Analysis
 * Scans ALL 21 feature directories, finds every export, and checks
 * if it's used anywhere outside its own file across the entire src/.
 */
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const FEATURES_DIR = path.resolve('src/features');
const SRC_DIR = path.resolve('src');

function getAllFeatureFiles() {
  const results = [];
  function walk(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(fullPath);
      else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.test.ts') && !entry.name.endsWith('.test.tsx')) {
        results.push(fullPath);
      }
    }
  }
  walk(FEATURES_DIR);
  return results;
}

function getFeatureName(filePath) {
  return path.relative(FEATURES_DIR, filePath).split(path.sep)[0];
}

function extractExports(content) {
  const exports = [];
  const lines = content.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Skip comments
    if (trimmed.startsWith('//') || trimmed.startsWith('/*')) continue;

    // export const/let/var/function/class/interface/type/enum Name
    const namedMatch = line.match(/^export\s+(?:const|let|var|function|class|interface|type|enum)\s+(\w+)/);
    if (namedMatch) {
      exports.push({ name: namedMatch[1], line: i + 1, type: inferType(line) });
      continue;
    }

    // export default class/function Name
    const defaultNamed = line.match(/^export\s+default\s+(?:class|function)\s+(\w+)/);
    if (defaultNamed) {
      exports.push({ name: defaultNamed[1], line: i + 1, type: 'default' });
      continue;
    }

    // export default <identifier>;  OR  export default <identifier> (no semicolon)
    const defaultRef = line.match(/^export\s+default\s+(\w+)\s*[;{]?\s*(?:\/\/|\/\*|$)/);
    if (defaultRef && !/^(?:class|function|const|let|var)\b/.test(defaultRef[1])) {
      exports.push({ name: `default (${defaultRef[1]})`, line: i + 1, type: 'default-ref' });
      continue;
    }

    // export { X, Y as Z }  (bare named re-export without from)
    const bracketMatch = line.match(/^export\s*\{\s*([^}]+)\s*\}(?:\s*;)?$/);
    if (bracketMatch) {
      const names = bracketMatch[1].split(',').map(s => {
        const part = s.trim().split(/\s+as\s+/);
        return part[1] ? part[1].trim() : part[0].trim();
      });
      for (const n of names) exports.push({ name: n, line: i + 1, type: 'named-re-export' });
      continue;
    }

    // export { X, Y } from '...'
    const reExportMatch = line.match(/^export\s*\{\s*([^}]+)\s*\}\s*from\s*['"]/);
    if (reExportMatch) {
      const names = reExportMatch[1].split(',').map(s => {
        const part = s.trim().split(/\s+as\s+/);
        return part[1] ? part[1].trim() : part[0].trim();
      });
      for (const n of names) exports.push({ name: n, line: i + 1, type: 're-export' });
      continue;
    }
  }

  // Catch default export of anonymous at end of file
  if (/^export\s+default\s*(?:function|class)\s*[\(\{]/m.test(content)) {
    if (!exports.find(e => e.name === 'default (anonymous)')) {
      exports.push({ name: 'default (anonymous)', line: -1, type: 'default-anon' });
    }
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

function isDeadExport(filePath, exportName) {
  const escapedName = exportName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  try {
    const result = execSync(
      `rg -n --no-heading "\\b${escapedName}\\b" "${SRC_DIR}" --type-add 'web:*.ts' --type-add 'web:*.tsx' --type web -g '!**/node_modules/**' 2>nul`,
      { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024, windowsHide: true, timeout: 15000 }
    );
    const lines = result.trim().split('\n').filter(Boolean);
    const otherUsages = lines.filter(line => {
      const [file] = line.split(':');
      if (!file) return false;
      if (file.includes('.test.')) return false;
      if (path.resolve(file) === filePath) return false;
      return true;
    });
    return otherUsages.length === 0;
  } catch {
    return true;
  }
}

function findOrphanedFiles(allFiles) {
  const orphans = [];
  for (const filePath of allFiles) {
    const fileName = path.basename(filePath);
    if (fileName === 'index.ts') continue;
    
    const relativePath = path.relative(SRC_DIR, filePath);
    const importPath = relativePath.replace(/\\/g, '/').replace(/\.(ts|tsx)$/, '');
    const fileNameNoExt = fileName.replace(/\.(ts|tsx)$/, '');
    
    // Strategy 1: Check import path
    let found = false;
    try {
      const r1 = execSync(
        `rg -n --no-heading "${importPath}" "${SRC_DIR}" --type-add 'web:*.ts' --type-add 'web:*.tsx' --type web -g '!**/node_modules/**' -g '!${relativePath}' 2>nul`,
        { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024, windowsHide: true, timeout: 15000 }
      );
      const l1 = r1.trim().split('\n').filter(Boolean);
      for (const ln of l1) {
        const [f] = ln.split(':');
        if (f && !f.includes('.test.')) { found = true; break; }
      }
    } catch {}

    if (!found) {
      // Strategy 2: Check filename without extension (for dynamic imports)
      try {
        const r2 = execSync(
          `rg -n --no-heading "${fileNameNoExt}" "${SRC_DIR}" --type-add 'web:*.ts' --type-add 'web:*.tsx' --type web -g '!**/node_modules/**' -g '!${relativePath}' 2>nul`,
          { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024, windowsHide: true, timeout: 15000 }
        );
        const l2 = r2.trim().split('\n').filter(Boolean);
        for (const ln of l2) {
          const [f] = ln.split(':');
          const content = ln.substring(ln.indexOf(':') + 1);
          if (f && !f.includes('.test.') && /import|from|require|import\s*\(/.test(content)) {
            found = true; break;
          }
        }
      } catch {}
    }

    if (!found) orphans.push(filePath);
  }
  return orphans;
}

function main() {
  console.log('🔍 DEAD CODE SCANNER — Feature Modules (Exhaustive)');
  console.log('='.repeat(60));
  
  const allFiles = getAllFeatureFiles();
  console.log(`\n📁 Found ${allFiles.length} source files in features/\n`);
  
  const featureGroups = {};
  for (const f of allFiles) {
    const feat = getFeatureName(f);
    if (!featureGroups[feat]) featureGroups[feat] = [];
    featureGroups[feat].push(f);
  }
  
  console.log(`Features: ${Object.keys(featureGroups).length}`);
  for (const [feat, files] of Object.entries(featureGroups).sort()) {
    console.log(`  ${feat}: ${files.length} files`);
  }
  
  // Analyze each file
  const deadExports = [];
  let totalExports = 0;
  const exportCounts = {};
  
  for (const filePath of allFiles) {
    const content = fs.readFileSync(filePath, 'utf8');
    const exports = extractExports(content);
    if (exports.length === 0) continue;
    
    const relativePath = path.relative(FEATURES_DIR, filePath);
    totalExports += exports.length;
    
    for (const exp of exports) {
      if (!exportCounts[exp.name]) exportCounts[exp.name] = 0;
      exportCounts[exp.name]++;
      
      const dead = isDeadExport(filePath, exp.name);
      if (dead) {
        deadExports.push({
          file: relativePath,
          feature: getFeatureName(filePath),
          exportName: exp.name,
          type: exp.type,
          reason: `Export '${exp.name}' never imported outside its own file in src/`
        });
      }
    }
  }
  
  // Orphaned files
  const orphans = findOrphanedFiles(allFiles);
  
  // --- OUTPUT ---
  console.log('\n' + '='.repeat(60));
  console.log('📊 DEAD CODE REPORT');
  console.log('='.repeat(60));
  
  const deadByFeature = {};
  for (const d of deadExports) {
    if (!deadByFeature[d.feature]) deadByFeature[d.feature] = [];
    deadByFeature[d.feature].push(d);
  }
  
  console.log('\n### Per-Feature Breakdown\n');
  
  const sortedFeatures = Object.keys(deadByFeature).sort();
  for (const feature of sortedFeatures) {
    const items = deadByFeature[feature];
    console.log(`\n#### features/${feature}`);
    console.log(`| File | Export Name | Type | Reason Dead |`);
    console.log(`|------|-------------|------|-------------|`);
    
    for (const item of items) {
      console.log(`| ${item.file} | \`${item.exportName}\` | ${item.type} | ${item.reason} |`);
    }
    console.log(`\n  → ${items.length} dead exports`);
  }
  
  const featuresWithDead = new Set(deadExports.map(d => d.feature));
  const allFeatures = Object.keys(featureGroups).sort();
  const cleanFeatures = allFeatures.filter(f => !featuresWithDead.has(f));
  
  if (cleanFeatures.length > 0) {
    console.log('\n#### Features with ZERO dead exports ✅');
    for (const f of cleanFeatures) console.log(`- features/${f}`);
  }
  
  // Orphaned files
  console.log('\n### Entirely Dead Files (zero imports from anywhere in src/)');
  console.log('| File Path | Feature | Reason |');
  console.log('|-----------|---------|--------|');
  
  for (const filePath of orphans) {
    const relativePath = path.relative(FEATURES_DIR, filePath);
    const feature = getFeatureName(filePath);
    console.log(`| ${relativePath} | ${feature} | No file in src/ imports this file |`);
  }
  
  console.log('\n### Summary');
  console.log(`- Feature directories scanned: ${allFeatures.length}`);
  console.log(`- Total files scanned: ${allFiles.length}`);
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
  const outputPath = path.resolve(process.cwd(), 'dead-code-result.json');
  fs.writeFileSync(outputPath, JSON.stringify({
    deadExports,
    orphans: orphans.map(f => ({ file: path.relative(FEATURES_DIR, f), feature: getFeatureName(f) })),
    summary: {
      featuresScanned: allFeatures.length,
      filesScanned: allFiles.length,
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
