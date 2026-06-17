#!/usr/bin/env node

/**
 * R2 Lifecycle Policy Manager (Cloudflare API native)
 *
 * Replaces the legacy S3 SDK implementation. Uses Cloudflare's REST API
 * directly for lifecycle policy management — no AWS SDK dependency.
 *
 * Applies lifecycle rules to Cloudflare R2 buckets:
 *  - vf-audio-storage: Auto-delete TTS audio files after 7 days
 *  - vf-watermarks: Auto-delete expired watermark metadata after 90 days
 *  - vf-artifacts: Auto-delete artifacts after 30 days
 *
 * Usage:
 *   node scripts/r2-lifecycle-apply.mjs [--dry-run]
 *
 * Required env:
 *   CLOUDFLARE_API_TOKEN  - Cloudflare API token with R2 write permissions
 *   CLOUDFLARE_ACCOUNT_ID - Cloudflare account ID
 */

const DRY_RUN = process.argv.includes('--dry-run');
const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID;
const API_TOKEN = process.env.CLOUDFLARE_API_TOKEN;

const BUCKET_LIFECYCLES = [
  {
    bucket: 'vf-audio-storage',
    name: 'tts-7-day-ttl',
    description: 'Auto-delete TTS audio files 7 days after upload (legal compliance)',
    rules: [
      { id: 'delete-studio-audio-7-days', enabled: true, expiration: { days: 7 }, conditions: { prefix: 'audio/' } },
      { id: 'delete-tts-audio-7-days', enabled: true, expiration: { days: 7 }, conditions: { prefix: 'tts/' } },
      { id: 'delete-novel-draft-7-days', enabled: true, expiration: { days: 7 }, conditions: { prefix: 'audio/' } },
      { id: 'abort-incomplete-uploads', enabled: true, abortMultipartUploads: { daysAfterInitiation: 1 } },
    ],
  },
  {
    bucket: 'vf-watermarks',
    name: 'watermark-meta-90-day-ttl',
    description: 'Auto-delete expired watermark metadata after 90 days',
    rules: [
      { id: 'delete-watermark-meta', enabled: true, expiration: { days: 90 }, conditions: { prefix: 'watermarks/meta/' } },
    ],
  },
  {
    bucket: 'vf-artifacts',
    name: 'artifacts-30-day-ttl',
    description: 'Auto-delete voice cloning artifacts after 30 days',
    rules: [
      { id: 'delete-artifacts', enabled: true, expiration: { days: 30 }, conditions: { prefix: 'artifacts/' } },
      { id: 'delete-voice-clones-30-days', enabled: true, expiration: { days: 30 }, conditions: { prefix: 'voice-clones/' } },
    ],
  },
  {
    bucket: 'vf-billing-receipts',
    name: 'billing-receipts-compliance',
    description: 'Billing receipts and payment logs — indefinite retention (legal compliance)',
    rules: [
      { id: 'no-auto-delete-billing', enabled: false, expiration: { days: 1 }, conditions: {} },
    ],
  },
];

async function applyLifecycle(bucketConfig) {
  const url = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/r2/buckets/${bucketConfig.bucket}/lifecycle`;

  console.log(`\n📦 Bucket: ${bucketConfig.bucket}`);
  console.log(`   Policy: ${bucketConfig.name}`);

  if (DRY_RUN) {
    console.log('   🔍 DRY RUN — would apply:');
    for (const rule of bucketConfig.rules) {
      const expiry = rule.expiration?.days ?? rule.abortMultipartUploads?.daysAfterInitiation ?? '?';
      const unit = rule.expiration ? 'days' : 'days after initiation';
      console.log(`     - ${rule.id}: expire after ${expiry} ${unit}`);
    }
    return { status: 'dry-run', bucket: bucketConfig.bucket };
  }

  try {
    const response = await fetch(url, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${API_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: bucketConfig.name,
        description: bucketConfig.description,
        rules: bucketConfig.rules,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`HTTP ${response.status}: ${error}`);
    }

    console.log('   ✅ Applied successfully');
    return { status: 'applied', bucket: bucketConfig.bucket };
  } catch (error) {
    console.error(`   ❌ Failed: ${error.message}`);
    return { status: 'failed', bucket: bucketConfig.bucket, error: error.message };
  }
}

async function main() {
  if (!ACCOUNT_ID || !API_TOKEN) {
    console.error('❌ Missing required environment variables:');
    console.error('   CLOUDFLARE_ACCOUNT_ID - Your Cloudflare account ID');
    console.error('   CLOUDFLARE_API_TOKEN  - Cloudflare API token with R2 edit permissions');
    process.exit(1);
  }

  console.log('🚀 R2 Lifecycle Policy Manager');
  console.log(`   Account: ${ACCOUNT_ID}`);
  console.log(`   Mode: ${DRY_RUN ? '🔍 DRY RUN' : '⚡ APPLY'}\n`);

  const results = [];
  for (const bucket of BUCKET_LIFECYCLES) {
    const result = await applyLifecycle(bucket);
    results.push(result);
  }

  console.log('\n═══════════════════════════════════════════');
  console.log('📊 Summary:');
  console.log(`   ✅ Applied: ${results.filter(r => r.status === 'applied').length}`);
  console.log(`   🔍 Dry-run: ${results.filter(r => r.status === 'dry-run').length}`);
  console.log(`   ❌ Failed: ${results.filter(r => r.status === 'failed').length}`);

  const failed = results.filter(r => r.status === 'failed');
  if (failed.length > 0) {
    console.log('\n⚠️  Failures:');
    for (const f of failed) console.log(`   - ${f.bucket}: ${f.error}`);
    process.exit(1);
  }
  console.log('\n✅ All lifecycle policies applied successfully.');
}

main().catch(console.error);
