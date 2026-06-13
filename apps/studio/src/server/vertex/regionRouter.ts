/**
 * Vertex AI Region Router
 *
 * Routes incoming Cloudflare request to the optimal GCP region and API key
 * based on geo-location data from the CF request context.
 *
 * Supports:
 *  - Cloudflare `request.cf.region` (state/territory code, e.g. "CA" for California)
 *  - Lat/lng fallback when `cf.iata` is not available
 *  - 3 GCP project API keys with per-key RPM tracking
 *  - Automatic failover between keys
 *
 * Usage:
 *   const region = resolveGcpRegion(request.cf?.region, request.cf?.latitude, request.cf?.longitude);
 *   const keys = createGcpKeyRing(env);
 *   const key = selectBestKey(keys, region);
 */

// ─── Cloudflare region → GCP region mapping ──────────────────────────
//
// Maps CF `request.cf.region` (ISO 3166-2 state/territory codes for US/CA,
// or FIPS codes elsewhere) to the nearest GCP Vertex AI region.
//
// See: https://developers.cloudflare.com/workers/runtime-apis/request/#cf-properties

const REGION_TO_GCP: Record<string, string> = {
  // ── North America ──────────────────────────────────────────────────
  US: 'us-central1',
  CA: 'us-central1',
  MX: 'us-central1',
  // US States (ISO 3166-2:US)
  'US-AL': 'us-central1',
  'US-AK': 'us-west1',
  'US-AZ': 'us-west1',
  'US-AR': 'us-central1',
  'US-CA': 'us-west1',
  'US-CO': 'us-west1',
  'US-CT': 'us-east1',
  'US-DE': 'us-east1',
  'US-FL': 'us-east1',
  'US-GA': 'us-east1',
  'US-HI': 'us-west1',
  'US-ID': 'us-west1',
  'US-IL': 'us-central1',
  'US-IN': 'us-central1',
  'US-IA': 'us-central1',
  'US-KS': 'us-central1',
  'US-KY': 'us-central1',
  'US-LA': 'us-central1',
  'US-ME': 'us-east1',
  'US-MD': 'us-east1',
  'US-MA': 'us-east1',
  'US-MI': 'us-central1',
  'US-MN': 'us-central1',
  'US-MS': 'us-central1',
  'US-MO': 'us-central1',
  'US-MT': 'us-west1',
  'US-NE': 'us-central1',
  'US-NV': 'us-west1',
  'US-NH': 'us-east1',
  'US-NJ': 'us-east1',
  'US-NM': 'us-west1',
  'US-NY': 'us-east1',
  'US-NC': 'us-east1',
  'US-ND': 'us-central1',
  'US-OH': 'us-central1',
  'US-OK': 'us-central1',
  'US-OR': 'us-west1',
  'US-PA': 'us-east1',
  'US-RI': 'us-east1',
  'US-SC': 'us-east1',
  'US-SD': 'us-central1',
  'US-TN': 'us-central1',
  'US-TX': 'us-central1',
  'US-UT': 'us-west1',
  'US-VT': 'us-east1',
  'US-VA': 'us-east1',
  'US-WA': 'us-west1',
  'US-WV': 'us-east1',
  'US-WI': 'us-central1',
  'US-WY': 'us-west1',
  'US-DC': 'us-east1',
  // Canadian provinces (ISO 3166-2:CA)
  'CA-AB': 'us-west1',
  'CA-BC': 'us-west1',
  'CA-MB': 'us-central1',
  'CA-NB': 'us-east1',
  'CA-NL': 'us-east1',
  'CA-NS': 'us-east1',
  'CA-ON': 'us-east1',
  'CA-PE': 'us-east1',
  'CA-QC': 'us-east1',
  'CA-SK': 'us-central1',
  // ── Europe ─────────────────────────────────────────────────────────
  GB: 'europe-west1',
  DE: 'europe-west1',
  FR: 'europe-west1',
  IT: 'europe-west1',
  ES: 'europe-west1',
  NL: 'europe-west1',
  BE: 'europe-west1',
  CH: 'europe-west1',
  AT: 'europe-west1',
  SE: 'europe-west1',
  NO: 'europe-west1',
  DK: 'europe-west1',
  FI: 'europe-west1',
  IE: 'europe-west1',
  PT: 'europe-west1',
  PL: 'europe-west1',
  CZ: 'europe-west1',
  HU: 'europe-west1',
  RO: 'europe-west1',
  GR: 'europe-west1',
  BG: 'europe-west1',
  SK: 'europe-west1',
  HR: 'europe-west1',
  LT: 'europe-west1',
  SI: 'europe-west1',
  LV: 'europe-west1',
  EE: 'europe-west1',
  // ── Asia ───────────────────────────────────────────────────────────
  IN: 'asia-east1',
  JP: 'asia-east1',
  KR: 'asia-east1',
  SG: 'asia-east1',
  CN: 'asia-east1',
  HK: 'asia-east1',
  TW: 'asia-east1',
  TH: 'asia-east1',
  VN: 'asia-east1',
  PH: 'asia-east1',
  MY: 'asia-east1',
  ID: 'asia-east1',
  // ── Middle East ────────────────────────────────────────────────────
  AE: 'me-central1',
  SA: 'me-central1',
  IL: 'me-central1',
  QA: 'me-central1',
  KW: 'me-central1',
  OM: 'me-central1',
  BH: 'me-central1',
  // ── South America ──────────────────────────────────────────────────
  BR: 'southamerica-east1',
  AR: 'southamerica-east1',
  CL: 'southamerica-east1',
  CO: 'southamerica-east1',
  PE: 'southamerica-east1',
  UY: 'southamerica-east1',
  // ── Oceania ────────────────────────────────────────────────────────
  AU: 'australia-southeast1',
  NZ: 'australia-southeast1',
  // ── Africa ─────────────────────────────────────────────────────────
  ZA: 'africa-south1',
  NG: 'africa-south1',
  KE: 'africa-south1',
  EG: 'europe-west1',
};

const DEFAULT_GCP_REGION = 'us-central1';

// ─── Lat/Lng Fallback ────────────────────────────────────────────────
//
// Broad-brush fallback when no region/state code is available but lat/lng
// from the CF request context is. These quadrants are intentionally wide
// to avoid thrashing.

function resolveRegionByLatLng(latitude: number, longitude: number): string {
  // Northern hemisphere, Americas / Atlantic
  if (latitude > 20 && longitude < -60) return 'us-central1';
  // Northern hemisphere, Western Europe / Africa
  if (latitude > 20 && longitude < 20) return 'europe-west1';
  // Northern hemisphere, Eastern Europe / Asia
  if (latitude > 20 && longitude < 80) return 'europe-west1';
  if (latitude > 20 && longitude >= 80) return 'asia-east1';
  // Tropics (20°S – 20°N)
  if (latitude >= -20 && longitude < -60) return 'us-central1';
  if (latitude >= -20 && longitude < 60) return 'europe-west1';
  if (latitude >= -20 && longitude >= 60) return 'asia-east1';
  // Southern hemisphere, Americas
  if (latitude < -20 && longitude < -30) return 'southamerica-east1';
  // Southern hemisphere, Africa / Europe
  if (latitude < -20 && longitude < 60) return 'europe-west1';
  // Southern hemisphere, Asia / Oceania
  if (latitude < -20 && longitude >= 60) return 'australia-southeast1';
  // Default: US central
  return DEFAULT_GCP_REGION;
}

// ─── Public API ──────────────────────────────────────────────────────

/**
 * Resolve the closest GCP Vertex AI region from Cloudflare request context.
 *
 * Priority order:
 *  1. `region` (CF `request.cf.region`, e.g. "US-CA" or "CA-ON")
 *  2. `country` code (CF `request.cf.country`, e.g. "US")
 *  3. Lat/lng coordinates (CF `request.cf.latitude` / `longitude`)
 *  4. Default: "us-central1"
 *
 * @param region  CF region code (state/territory, e.g. "US-CA", "CA-ON")
 * @param country  CF country code (e.g. "US", "GB", "IN")
 * @param latitude  CF latitude
 * @param longitude  CF longitude
 */
export function resolveGcpRegion(
  region?: string | null,
  country?: string | null,
  latitude?: number | null,
  longitude?: number | null,
): string {
  // 1. Try CF region code (most precise: state/territory level)
  if (region) {
    // Try exact match first (e.g. "US-CA")
    const exact = REGION_TO_GCP[region];
    if (exact) return exact;
    // If region is a state/province code, try extracting country part
    // (CF sometimes returns just the subdivision code)
    const countryPrefix = country ? REGION_TO_GCP[country] : null;
    if (countryPrefix) return countryPrefix;
  }

  // 2. Try country code
  if (country) {
    const mapped = REGION_TO_GCP[country.toUpperCase()];
    if (mapped) return mapped;
  }

  // 3. Try lat/lng fallback
  if (latitude != null && longitude != null && !isNaN(latitude) && !isNaN(longitude)) {
    return resolveRegionByLatLng(latitude, longitude);
  }

  // 4. Default
  return DEFAULT_GCP_REGION;
}

// ─── GCP Key Ring ────────────────────────────────────────────────────
//
// Manages up to 3 GCP project API keys with per-key RPM tracking.

export interface GcpProjectKey {
  /** GCP project number (numeric ID). */
  projectId: string;
  /** Vertex AI API key for this project. */
  apiKey: string;
  /** Primary GCP region for this key. */
  region: string;
  /** RPM counter for the current 1-minute window. */
  rpmUsed: number;
  /** Timestamp (ms) when the current RPM window started. */
  lastRpmReset: number;
}

/**
 * Create a key ring from environment variables.
 *
 * Reads `GCP_PROJECT_1_NUMBER`, `GCP_PROJECT_1_API_KEY`, `GCP_PROJECT_1_REGION`,
 * `GCP_PROJECT_2_*`, `GCP_PROJECT_3_*` etc. from the Worker env bindings.
 *
 * Falls back to `GOOGLE_PROJECT_ID` / `VERTEX_SA_SERVICE_ACCOUNT_JSON` if no
 * numbered keys are configured.
 */
export function createGcpKeyRing(env: Record<string, string>): GcpProjectKey[] {
  const keys: GcpProjectKey[] = [];

  for (let i = 1; i <= 3; i++) {
    const projectId = env[`GCP_PROJECT_${i}_NUMBER`] || '';
    const apiKey = env[`GCP_PROJECT_${i}_API_KEY`] || '';
    const region = env[`GCP_PROJECT_${i}_REGION`] || DEFAULT_GCP_REGION;

    if (projectId && apiKey) {
      keys.push({
        projectId,
        apiKey,
        region,
        rpmUsed: 0,
        lastRpmReset: Date.now(),
      });
    }
  }

  return keys.length > 0 ? keys : fallbackKeys(env);
}

function fallbackKeys(env: Record<string, string>): GcpProjectKey[] {
  const projectId = env.GOOGLE_PROJECT_ID || 'v-flow-ai-546c3';
  const apiKey = env.VERTEX_SA_SERVICE_ACCOUNT_JSON || env.GCP_PROJECT_1_API_KEY || '';
  return [
    {
      projectId,
      apiKey,
      region: env.VF_GEMINI_VERTEX_LOCATION || DEFAULT_GCP_REGION,
      rpmUsed: 0,
      lastRpmReset: Date.now(),
    },
  ];
}

/**
 * Select the best GCP project key for the preferred region.
 *
 * Selection strategy (in order):
 *  1. Prefer keys whose region matches `preferredRegion`
 *  2. Among matching keys, pick the one with lowest RPM usage
 *  3. Never exceed 60 RPM per key (conservative safety margin)
 *  4. If all keys are at capacity, return the least-loaded anyway
 *
 * Resets RPM counters that have rolled past their 1-minute window.
 */
export function selectBestKey(
  keys: GcpProjectKey[],
  preferredRegion: string,
): GcpProjectKey | null {
  if (keys.length === 0) return null;

  // Reset RPM counters for windows that have expired
  const now = Date.now();
  for (const key of keys) {
    if (now - key.lastRpmReset > 60_000) {
      key.rpmUsed = 0;
      key.lastRpmReset = now;
    }
  }

  // Sort: same region first, then by RPM ascending
  const sorted = [...keys].sort((a, b) => {
    const aSameRegion = a.region === preferredRegion ? 0 : 1;
    const bSameRegion = b.region === preferredRegion ? 0 : 1;
    if (aSameRegion !== bSameRegion) return aSameRegion - bSameRegion;
    return a.rpmUsed - b.rpmUsed;
  });

  // Prefer keys under conservative RPM limit
  const underLimit = sorted.filter((k) => k.rpmUsed < 60);
  if (underLimit.length > 0) return underLimit[0] ?? null;

  // All keys exhausted — return least-used (will still work, just risk 429)
  return sorted[0] ?? null;
}

/**
 * Get the current RPM usage snapshot across all keys.
 */
export function getRpmUsageSnapshot(keys: GcpProjectKey[]): Record<string, { rpmUsed: number; timeLeftMs: number }> {
  const now = Date.now();
  const result: Record<string, { rpmUsed: number; timeLeftMs: number }> = {};

  for (const key of keys) {
    const timeLeftMs = Math.max(0, 60_000 - (now - key.lastRpmReset));
    result[`${key.projectId}:${key.region}`] = {
      rpmUsed: key.rpmUsed,
      timeLeftMs,
    };
  }

  return result;
}
