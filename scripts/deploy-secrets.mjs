#!/usr/bin/env node
/**
 * deploy-secrets.mjs
 *
 * Validates and deploys all required Cloudflare Pages secrets.
 * Reads from .env.production (gitignored) and runs `wrangler pages secret put`.
 *
 * Usage:
 *   node scripts/deploy-secrets.mjs              # Deploy all secrets
 *   node scripts/deploy-secrets.mjs --dry-run    # Validate only (no deploy)
 *   node scripts/deploy-secrets.mjs --list       # List configured secrets
 *
 * Environment:
 *   CLOUDFLARE_API_TOKEN   — Required for wrangler auth
 *   CLOUDFLARE_ACCOUNT_ID  — Required for wrangler auth
 *
 * Prerequisites:
 *   1. Create .env.production in the project root with all required keys
 *   2. Ensure wrangler is authenticated: `wrangler whoami`
 */

import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = resolve(__dirname, '..');
const FRONTEND_DIR = resolve(PROJECT_ROOT, 'frontend');
const ENV_FILE = resolve(PROJECT_ROOT, '.env.production');

// ── Required Secrets ──────────────────────────────────────────────
// These MUST exist in Cloudflare Pages for the app to function.
const REQUIRED_SECRETS = [
  { key: 'TURSO_DB_URL',              description: 'Turso database URL' },
  { key: 'TURSO_DB_TOKEN',            description: 'Turso auth token' },
  { key: 'BETTER_AUTH_SECRET',        description: 'Better Auth session secret' },
  { key: 'RAZORPAY_KEY_ID',           description: 'Razorpay API key ID' },
  { key: 'RAZORPAY_KEY_SECRET',       description: 'Razorpay API key secret' },
  { key: 'RAZORPAY_WEBHOOK_SECRET',   description: 'Razorpay webhook signature secret' },
  { key: 'GEMINI_API_KEY',            description: 'Google Gemini API key' },
  { key: 'GOOGLE_CLIENT_ID',          description: 'Google OAuth client ID' },
  { key: 'GOOGLE_CLIENT_SECRET',      description: 'Google OAuth client secret' },
  { key: 'TURNSTILE_SECRET_KEY',      description: 'Cloudflare Turnstile secret key' },
  { key: 'VF_PII_ENCRYPTION_SECRET',  description: 'PII encryption key' },
  { key: 'GOOGLE_SERVICE_ACCOUNT_EMAIL',    description: 'GCP service account email (Gmail API)' },
  { key: 'GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY', description: 'GCP service account private key (Gmail API)' },
  { key: 'RAZORPAY_PLAN_STARTER',    description: 'Razorpay plan ID for Starter (e.g. plan_starter_450)' },
  { key: 'RAZORPAY_PLAN_CREATOR',    description: 'Razorpay plan ID for Creator (e.g. plan_creator_1424)' },
  { key: 'RAZORPAY_PLAN_PRO',        description: 'Razorpay plan ID for Pro (e.g. plan_pro_2849)' },
  { key: 'RAZORPAY_PLAN_SCALE',      description: 'Razorpay plan ID for Scale (e.g. plan_scale_4749)' },
  { key: 'SENTRY_DSN',               description: 'Sentry error tracking DSN (optional but recommended)' },
];

// ── Optional Secrets ──────────────────────────────────────────────
// These enhance functionality but aren't strictly required.
const OPTIONAL_SECRETS = [
  { key: 'GCP_PROJECT_1_API_KEY',     description: 'GCP project 1 API key (Vertex AI)' },
  { key: 'GCP_PROJECT_2_API_KEY',     description: 'GCP project 2 API key (Vertex AI fallback)' },
  { key: 'GCP_PROJECT_3_API_KEY',     description: 'GCP project 3 API key (Vertex AI fallback)' },
  { key: 'VF_GEMINI_API_KEY',         description: 'Alternative Gemini API key' },
  { key: 'TURNSTILE_SITE_KEY',        description: 'Cloudflare Turnstile site key' },
  { key: 'VITE_SENTRY_DSN',           description: 'Sentry client-side DSN (build-time)' },
  { key: 'VF_VOICE_CLONE_RUNTIME_URL', description: 'Voice clone runtime URL' },
  { key: 'VF_VOICE_CLONE_RUNTIME_TOKEN', description: 'Voice clone runtime token' },
];

// ── Helpers ───────────────────────────────────────────────────────

function log(emoji, msg) {
  console.log(`${emoji}  ${msg}`);
}

function loadEnvFile(filePath) {
  if (!existsSync(filePath)) {
    return null;
  }
  const content = readFileSync(filePath, 'utf-8');
  const env = {};
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let value = trimmed.slice(eqIdx + 1).trim();
    // Remove surrounding quotes
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

function runCommand(cmd, opts = {}) {
  try {
    const result = execSync(cmd, { encoding: 'utf-8', stdio: 'pipe', ...opts });
    return { success: true, stdout: result.trim() };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// ── Main ──────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const isDryRun = args.includes('--dry-run');
const isList = args.includes('--list');

console.log('');
log('🔐', `V-Flow AI — Secret Deployment ${isDryRun ? '(DRY RUN)' : ''}`);
console.log('═'.repeat(60));

// Load .env.production
const envFile = loadEnvFile(ENV_FILE);
if (!envFile) {
  log('❌', `.env.production not found at: ${ENV_FILE}`);
  log('💡', 'Create .env.production with your secret values:');
  log('💡', '  TURSO_DB_URL=libsql://...');
  log('💡', '  TURSO_DB_TOKEN=eyJ...');
  log('💡', '  BETTER_AUTH_SECRET=<random-64-chars>');
  process.exit(1);
}

log('✅', `Loaded .env.production (${Object.keys(envFile).length} keys)`);

// Check wrangler auth
if (!isDryRun && !isList) {
  const authCheck = runCommand('wrangler whoami');
  if (!authCheck.success) {
    log('❌', 'wrangler not authenticated. Run: `wrangler login`');
    process.exit(1);
  }
  log('✅', 'wrangler authenticated');
}

console.log('');

// Process secrets
const allSecrets = [
  ...REQUIRED_SECRETS.map(s => ({ ...s, required: true })),
  ...OPTIONAL_SECRETS.map(s => ({ ...s, required: false })),
];

let configured = 0;
let missing = 0;
let placeholder = 0;
let deployed = 0;
let errors = 0;

for (const secret of allSecrets) {
  const value = envFile[secret.key];
  const isPlaceholder = value && (
    value.includes('placeholder') ||
    value.includes('YOUR_') ||
    value.includes('TODO') ||
    value === 'changeme' ||
    value === 'xxx'
  );

  if (!value || value.trim() === '') {
    if (secret.required) {
      log('🔴', `${secret.key} — MISSING (required)`);
      missing++;
    } else {
      log('⚪', `${secret.key} — not set (optional)`);
    }
    continue;
  }

  if (isPlaceholder) {
    log('🟡', `${secret.key} — PLACEHOLDER detected (not a real value)`);
    placeholder++;
    continue;
  }

  if (isList) {
    log('✅', `${secret.key} — configured (${secret.description})`);
    configured++;
    continue;
  }

  if (isDryRun) {
    log('✅', `${secret.key} — ready to deploy (${secret.description})`);
    configured++;
    continue;
  }

  // Deploy the secret
  log('🚀', `Deploying ${secret.key}...`);
  const result = runCommand(
    `wrangler pages secret put ${secret.key} --project-name v-flow-ai`,
    { input: value }
  );
  if (result.success) {
    log('✅', `${secret.key} — deployed`);
    deployed++;
  } else {
    log('❌', `${secret.key} — FAILED: ${result.error}`);
    errors++;
  }
}

// Summary
console.log('');
console.log('═'.repeat(60));
log('📊', 'Summary');
console.log(`   Configured: ${configured}`);
console.log(`   Deployed:   ${deployed}`);
console.log(`   Missing:    ${missing}`);
console.log(`   Placeholders: ${placeholder}`);
console.log(`   Errors:     ${errors}`);
console.log('═'.repeat(60));

if (missing > 0) {
  console.log('');
  log('❌', `${missing} required secrets are missing!`);
  log('💡', 'Add them to .env.production and re-run this script.');
  process.exit(1);
}

if (placeholder > 0) {
  console.log('');
  log('⚠️', `${placeholder} secrets have placeholder values — replace with real values.`);
}

if (deployed > 0) {
  console.log('');
  log('🎉', `${deployed} secrets deployed successfully!`);
  log('💡', 'Run `npm run deploy` to deploy the app with the new secrets.');
}

if (isDryRun) {
  console.log('');
  log('💡', 'This was a dry run. Remove --dry-run to deploy secrets.');
}
