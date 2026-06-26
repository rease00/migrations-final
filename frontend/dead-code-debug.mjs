/**
 * Quick debug: test if export detection finds real usages
 */
import fs from 'fs';
import path from 'path';

const SRC_DIR = path.resolve('src');
const FEATURES_DIR = path.resolve('src/features');

// Collect files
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
  } catch (e) {
    console.error(`ERROR reading ${dir}: ${e.message}`);
  }
  return results;
}

const allFiles = collectFiles(SRC_DIR);
console.log(`Total source files: ${allFiles.length}`);

// Check a few specific exports that should definitely be used
const testCases = [
  // Export name, file that defines it, file that should use it
  ['NotificationCenter', 'features/notifications/NotificationCenter.tsx'],
  ['Onboarding', 'features/onboarding/Onboarding.tsx'],
  ['CookieConsent', 'features/landing/CookieConsent.tsx'],
  ['VoicesWorkspace', 'features/voices/VoicesWorkspace.tsx'],
  ['WalletView', 'features/wallet/WalletView.tsx'],
  ['UserIdSetup', 'features/user-id-setup/UserIdSetup.tsx'],
];

// Build index
const fileIndex = {};
for (const fp of allFiles) {
  const rel = path.relative(SRC_DIR, fp);
  try {
    fileIndex[rel] = fs.readFileSync(fp, 'utf8');
  } catch (e) {
    console.error(`ERROR reading ${rel}: ${e.message}`);
  }
}
console.log(`Indexed ${Object.keys(fileIndex).length} files\n`);

// Test each case
for (const [exportName, definingFile] of testCases) {
  const definingAbs = path.resolve(SRC_DIR, definingFile);
  const esc = exportName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`\\b${esc}\\b`);
  
  console.log(`\n--- Checking '${exportName}' (defined in ${definingFile}) ---`);
  
  let usageCount = 0;
  const usages = [];
  
  for (const [relPath, content] of Object.entries(fileIndex)) {
    const absPath = path.resolve(SRC_DIR, relPath);
    if (absPath === definingAbs) continue;
    if (relPath.includes('.test.')) continue;
    
    if (regex.test(content)) {
      // Find the specific lines
      const lines = content.split('\n');
      for (let i = 0; i < lines.length; i++) {
        const trimmed = lines[i].trim();
        if (trimmed.startsWith('//') || trimmed.startsWith('/*')) continue;
        if (lines[i].includes(exportName)) {
          usageCount++;
          usages.push(`  ${relPath}:${i+1}: ${trimmed.substring(0, 120)}`);
        }
      }
    }
  }
  
  if (usageCount > 0) {
    console.log(`✅ FOUND ${usageCount} usages:`);
    for (const u of usages.slice(0, 5)) console.log(u);
    if (usages.length > 5) console.log(`  ... and ${usages.length - 5} more`);
  } else {
    console.log(`❌ NO usages found!`);
    
    // Let's check if the export file exists and read it
    if (fs.existsSync(definingAbs)) {
      const defContent = fs.readFileSync(definingAbs, 'utf8');
      console.log(`  Export file exists (${defContent.length} bytes)`);
      // Show the export line
      for (const line of defContent.split('\n')) {
        if (line.includes(exportName)) console.log(`  Def line: ${line.trim()}`);
      }
    } else {
      console.log(`  Export file does NOT exist!`);
    }
  }
}
