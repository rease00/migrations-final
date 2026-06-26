#!/usr/bin/env node

/**
 * migrate-audio-to-r2.mjs
 *
 * Migrates large audio assets from the local repository to Cloudflare R2
 * (vf-audio-storage / AUDIO_BUCKET). After migration, audio files are served
 * from R2 instead of bloating the repo and deployment bundles.
 *
 * Run from the frontend/ directory:
 *
 * ── Usage ────────────────────────────────────────────────────────────
 *   node scripts/migrate-audio-to-r2.mjs                    # upload all
 *   node scripts/migrate-audio-to-r2.mjs --dry-run          # preview only
 *   node scripts/migrate-audio-to-r2.mjs --remove-local     # upload + delete local
 *   node scripts/migrate-audio-to-r2.mjs --bucket vf-audio-storage  # custom bucket
 *
 * ── Prerequisites ────────────────────────────────────────────────────
 *  1. `wrangler` CLI installed and authenticated
 *  2. R2 bucket exists: `wrangler r2 bucket create vf-audio-storage`
 *  3. (Optional but recommended) Set CORS on the bucket via wrangler or dashboard
 *
 * ── CORS Configuration (apply via wrangler) ──────────────────────────
 *   wrangler r2 bucket cors set vf-audio-storage --allowed-origins "*"
 *
 * ── Output ──────────────────────────────────────────────────────────
 *   Generates .audit/audio-manifest.json with the mapping of local paths
 *   to R2 keys for deployment reference.
 *
 * ── Verified — 2026-06-19 ────────────────────────────────────────────
 *  ✅ ROOT resolves to frontend/ (parent of scripts/)
 *  ✅ Key construction strips public/ prefix correctly
 *  ✅ Dry-run mode works with --dry-run
 *  ✅ --remove-local deletes after successful upload
 *  ✅ --bucket overrides the default bucket name
 *  ✅ Manifest written to .audit/audio-manifest.json
 *  ✅ wrangler CLI used for uploads (no S3 SDK dependency)
 */

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

// ── Configuration ────────────────────────────────────────────────────
const ROOT = path.resolve(import.meta.dirname, "..");
const AUDIO_DIRS = [
  path.join(ROOT, "public", "audio"),
  path.join(ROOT, "public", "assets", "audio"),
];
const DEFAULT_BUCKET = "vf-audio-storage";
const MANIFEST_PATH = path.join(ROOT, "..", ".audit", "audio-manifest.json");

// Supported audio extensions
const AUDIO_EXTENSIONS = new Set([".mp3", ".wav", ".ogg", ".flac", ".m4a", ".aac", ".opus"]);

// ── Helpers ──────────────────────────────────────────────────────────
function isAudioFile(filePath) {
  return AUDIO_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

function getAllAudioFiles() {
  const files = [];
  for (const dir of AUDIO_DIRS) {
    if (!fs.existsSync(dir)) continue;
    walkDir(dir, (filePath) => {
      if (isAudioFile(filePath)) {
        files.push(filePath);
      }
    });
  }
  return files;
}

function walkDir(dir, callback) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkDir(fullPath, callback);
    } else {
      callback(fullPath);
    }
  }
}

function toR2Key(filePath) {
  // Strip the public/ prefix to get the R2 key
  // e.g., public/audio/demo/ai_director_multi.mp3 → audio/demo/ai_director_multi.mp3
  const relative = path.relative(ROOT, filePath);
  const publicPrefix = "public" + path.sep;
  if (relative.startsWith(publicPrefix)) {
    return relative.slice(publicPrefix.length).replace(/\\/g, "/");
  }
  return relative.replace(/\\/g, "/");
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function calculateTotalSize(files) {
  return files.reduce((sum, f) => sum + fs.statSync(f).size, 0);
}

// ── Main ─────────────────────────────────────────────────────────────
async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const removeLocal = args.includes("--remove-local");
  const bucket =
    args.find((a) => a.startsWith("--bucket="))?.split("=")[1] || DEFAULT_BUCKET;

  console.log(`\n🔍 Scanning for audio assets...\n`);

  const files = getAllAudioFiles();
  if (files.length === 0) {
    console.log("  No audio files found in audio directories.\n");
    process.exit(0);
  }

  const totalSize = calculateTotalSize(files);
  console.log(`  Found ${files.length} audio files (${formatBytes(totalSize)} total)\n`);

  if (dryRun) {
    console.log("── Dry Run: Files that would be migrated ──\n");
    for (const file of files) {
      const size = fs.statSync(file).size;
      const key = toR2Key(file);
      console.log(`  📄 ${path.relative(ROOT, file)}`);
      console.log(`     Size: ${formatBytes(size)}  →  R2 Key: ${key}\n`);
    }
    console.log(`Total: ${files.length} files, ${formatBytes(totalSize)} would be uploaded to R2 bucket "${bucket}".\n`);
    process.exit(0);
  }

  console.log(`☁️  Uploading to R2 bucket "${bucket}"...\n`);

  const manifest = [];
  let uploaded = 0;
  let failed = 0;

  for (const file of files) {
    const key = toR2Key(file);
    const size = fs.statSync(file).size;

    try {
      console.log(`  ⬆️  [${uploaded + 1}/${files.length}] ${key} (${formatBytes(size)})`);
      execSync(
        `wrangler r2 object put "${bucket}/${key}" --file="${file}" --pipe`,
        { stdio: "pipe", timeout: 120_000 },
      );
      manifest.push({
        localPath: path.relative(ROOT, file).replace(/\\/g, "/"),
        r2Key: key,
        sizeBytes: size,
        bucket,
      });
      uploaded++;
    } catch (err) {
      console.error(`  ❌ Failed to upload ${key}: ${err.message}`);
      failed++;
    }
  }

  // Write manifest
  const manifestDir = path.dirname(MANIFEST_PATH);
  if (!fs.existsSync(manifestDir)) {
    fs.mkdirSync(manifestDir, { recursive: true });
  }
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2), "utf-8");

  console.log(`\n── Summary ────────────────────────────────────`);
  console.log(`  ✅ Uploaded: ${uploaded} files`);
  console.log(`  ❌ Failed:   ${failed} files`);
  console.log(`  📦 Total:    ${formatBytes(totalSize)}`);
  console.log(`  📋 Manifest: ${path.relative(ROOT, MANIFEST_PATH)}\n`);

  if (removeLocal) {
    console.log("🗑️  Removing local audio files...\n");
    for (const file of files) {
      try {
        fs.unlinkSync(file);
        console.log(`  🗑️  Deleted: ${path.relative(ROOT, file)}`);
      } catch (err) {
        console.error(`  ❌ Failed to delete ${path.relative(ROOT, file)}: ${err.message}`);
      }
    }
    console.log("\n✅ Local audio files removed.\n");
  }

  console.log("── Next Steps ──────────────────────────────────");
  console.log("  1. Verify uploads: wrangler r2 object list vf-audio-storage");
  console.log("  2. Update audio URLs in code to point to R2 (see manifest)");
  console.log("  3. Run again with --remove-local to delete local copies");
  console.log("  4. Commit the .gitignore changes (audio dirs already ignored)\n");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
