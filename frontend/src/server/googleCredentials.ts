/**
 * Google Cloud Credentials — Environment Variable Shim
 *
 * Provides Google Cloud service account credentials from environment variables
 * instead of file-based service account JSON. Compatible with google-auth-library
 * for BigQuery and Vertex AI access in Cloudflare Workers.
 *
 * Environment variables:
 *   GOOGLE_SERVICE_ACCOUNT_EMAIL    — Service account email
 *   GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY — Service account private key (PEM)
 *   GOOGLE_PROJECT_ID               — GCP project ID
 *   GOOGLE_CLOUD_LOCATION           — GCP location/region (default: us-central1)
 */

export interface GoogleServiceAccount {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

function readEnv(key: string): string {
  return String(process.env[key] || '').trim();
}

function readOptionalEnv(key: string, fallback: string): string {
  const val = readEnv(key);
  return val || fallback;
}

export function getGoogleCloudAuthOptions(
  credentials?: GoogleServiceAccount,
): Record<string, unknown> {
  if (credentials) {
    return {
      credentials: {
        client_email: credentials.clientEmail,
        private_key: credentials.privateKey,
      },
    };
  }
  return {};
}

export function resolveGoogleCloudLocation(): string {
  return readOptionalEnv('GOOGLE_CLOUD_LOCATION', 'us-central1');
}

export function resolveGoogleCloudProjectId(fallback?: string): string {
  return readEnv('GOOGLE_PROJECT_ID') || fallback || '';
}

export async function resolveVertexServiceAccountPool(): Promise<GoogleServiceAccount[]> {
  const email = readEnv('GOOGLE_SERVICE_ACCOUNT_EMAIL');
  const key = readEnv('GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY');
  const project = readEnv('GOOGLE_PROJECT_ID');

  if (!email || !key || !project) {
    // Return empty pool — callers will fall back gracefully
    return [];
  }

  return [{
    projectId: project,
    clientEmail: email,
    privateKey: key.replace(/\\n/g, '\n'),
  }];
}

export async function resolveGcpServiceAccount(): Promise<GoogleServiceAccount | null> {
  const pool = await resolveVertexServiceAccountPool();
  return pool[0] ?? null;
}
