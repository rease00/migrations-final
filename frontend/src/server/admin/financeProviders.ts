// SSR/Worker safety: `node:fs` and `node:path` only exist in a Node.js
// runtime. In Cloudflare Workers they are unavailable. We lazy-import them
// inside `readModalReportPayload()` (only invoked when
// `VF_ADMIN_MODAL_BILLING_REPORT_FILE` is set, which is a local-dev /
// Node.js deployment scenario).
type FsModule = typeof import('node:fs');
type PathModule = typeof import('node:path');

const isNodeRuntime = (): boolean =>
  typeof process !== 'undefined' && !!(process as { versions?: { node?: string } }).versions?.node;

const loadNodeFs = async (): Promise<{ fs: FsModule; path: PathModule } | null> => {
  if (!isNodeRuntime()) return null;
  try {
    const [fsModule, pathModule] = await Promise.all([
      import('node:fs') as Promise<FsModule>,
      import('node:path') as Promise<PathModule>,
    ]);
    return { fs: fsModule, path: pathModule };
  } catch {
    return null;
  }
};

import { GoogleAuth } from 'google-auth-library';

import {
  getGoogleCloudAuthOptions,
  resolveGcpServiceAccount,
} from '../googleCredentials';
import { readEnvBoolean, readEnvValue } from '../../shared/runtime/env';
import { safeJsonParse } from '../../shared/utils/safeJson';

const CLOUD_PLATFORM_SCOPE = 'https://www.googleapis.com/auth/cloud-platform';
const DEFAULT_USD_TO_INR = 86;
const DEFAULT_EUR_TO_INR = 94;
const DEFAULT_GBP_TO_INR = 101;

/**
 * Resolve env bindings, preferring explicit `env` over `process.env`.
 * In Cloudflare Workers, `process.env` is NOT available — all secrets
 * must come from `ctx.env` bindings. This helper ensures both paths work.
 */
function resolveEnv(env?: Record<string, string | undefined>): Record<string, string | undefined> {
  return env || (typeof process !== 'undefined' ? (process.env as Record<string, string | undefined>) : {});
}

type ProviderSeriesPoint = {
  bucket: string;
  actualInr: number;
};

type ProviderTopDriver = {
  label: string;
  amountInr: number;
  detail?: string;
};

export type ProviderSnapshot = {
  provider: 'gcp' | 'modal' | 'razorpay';
  displayName: string;
  source: string;
  configured: boolean;
  supported: boolean;
  status: 'ok' | 'warning' | 'critical' | 'missing' | 'stale';
  stale: boolean;
  currency: string;
  actualWindows: {
    todayInr: number;
    last7dInr: number;
    monthInr: number;
    trailing30dInr: number;
  };
  series: ProviderSeriesPoint[];
  topDrivers: ProviderTopDriver[];
  providerCoverage: number;
  lastAttemptAt: string;
  lastSuccessAt?: string;
  lastProviderSyncAt?: string;
  detail?: string;
};

export type ExternalBudgetRecord = {
  budgetId: string;
  name: string;
  amountInr: number;
  warningPct: number;
  criticalPct: number;
  scopeType: 'global' | 'provider';
  scopeKey: string;
  source: 'gcp_budget_api';
  readOnly: boolean;
  externalRef: string;
  status: 'ok';
  currency: 'INR';
  metadata?: Record<string, unknown>;
};

type GcpBigQueryRow = {
  bucket: string;
  service_name: string;
  sku_name: string;
  currency: string;
  amount: string | number;
};

const asString = (value: unknown): string => String(value ?? '').trim();
const asLower = (value: unknown): string => asString(value).toLowerCase();
const asNumber = (value: unknown, fallback = 0): number => {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
};
const asPositiveNumber = (value: unknown, fallback = 0): number => Math.max(0, asNumber(value, fallback));
const nowIso = (): string => new Date().toISOString();

const roundInr = (value: number): number => Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;

const convertAmountToInr = (amount: number, currency: string, env?: Record<string, string | undefined>): number => {
  const e = resolveEnv(env);
  const normalized = asLower(currency || 'INR');
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (!normalized || normalized === 'inr') return roundInr(amount);
  if (normalized === 'usd') {
    return roundInr(amount * asPositiveNumber(e.VF_ADMIN_USD_TO_INR, DEFAULT_USD_TO_INR));
  }
  if (normalized === 'eur') {
    return roundInr(amount * asPositiveNumber(e.VF_ADMIN_EUR_TO_INR, DEFAULT_EUR_TO_INR));
  }
  if (normalized === 'gbp') {
    return roundInr(amount * asPositiveNumber(e.VF_ADMIN_GBP_TO_INR, DEFAULT_GBP_TO_INR));
  }
  // Razorpay settlements are in INR by default
  if (normalized === 'inr') return roundInr(amount);
  return roundInr(amount);
};

const parseBigQueryCell = (cell: unknown): unknown => {
  if (!cell || typeof cell !== 'object') return cell;
  const payload = cell as { v?: unknown; f?: unknown[] };
  if (Array.isArray(payload.f)) {
    return payload.f.map((item) => parseBigQueryCell(item));
  }
  const value = payload.v;
  if (value && typeof value === 'object') {
    const nested = value as { f?: unknown[] };
    if (Array.isArray(nested.f)) {
      return nested.f.map((item) => parseBigQueryCell(item));
    }
  }
  return value;
};

const parseBigQueryRows = (
  schemaFields: Array<{ name?: string }> | undefined,
  rows: Array<{ f?: unknown[] }> | undefined,
): GcpBigQueryRow[] => {
  if (!Array.isArray(schemaFields) || !Array.isArray(rows)) return [];
  return rows.map((row) => {
    const values = Array.isArray(row?.f) ? row.f.map((item) => parseBigQueryCell(item)) : [];
    return schemaFields.reduce((acc, field, index) => {
      if (field?.name) {
        acc[field.name] = values[index];
      }
      return acc;
    }, {} as Record<string, unknown>) as unknown as GcpBigQueryRow;
  });
};

const buildSnapshotFromRows = (
  provider: 'gcp' | 'modal' | 'razorpay',
  displayName: string,
  source: string,
  rows: Array<{ bucket: string; amountInr: number; label: string; detail?: string }>,
  options?: { detail?: string; configured?: boolean; supported?: boolean; lastAttemptAt?: string },
): ProviderSnapshot => {
  const bucketTotals = new Map<string, number>();
  const driverTotals = new Map<string, { amountInr: number; detail?: string }>();
  for (const row of rows) {
    const bucket = asString(row.bucket);
    const amountInr = asPositiveNumber(row.amountInr);
    if (!bucket || amountInr <= 0) continue;
    bucketTotals.set(bucket, roundInr((bucketTotals.get(bucket) || 0) + amountInr));
    const label = asString(row.label) || 'Unknown';
    const previous = driverTotals.get(label) || { amountInr: 0 };
    driverTotals.set(label, {
      amountInr: roundInr(previous.amountInr + amountInr),
      ...((previous.detail || row.detail) ? { detail: previous.detail || row.detail } : {}),
    });
  }

  const buckets = Array.from(bucketTotals.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([bucket, amountInr]) => ({ bucket, actualInr: amountInr }));

  const today = new Date();
  const todayBucket = today.toISOString().slice(0, 10);
  const last7Threshold = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const trailing30Threshold = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const monthThreshold = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)).toISOString().slice(0, 10);

  const sumBuckets = (threshold: string): number => roundInr(
    buckets
      .filter((item) => item.bucket >= threshold)
      .reduce((sum, item) => sum + asPositiveNumber(item.actualInr), 0)
  );

  const topDrivers = Array.from(driverTotals.entries())
    .map(([label, item]) => ({ label, amountInr: roundInr(item.amountInr), ...(item.detail ? { detail: item.detail } : {}) }))
    .sort((left, right) => right.amountInr - left.amountInr)
    .slice(0, 6);

  const latestBucket = buckets.length > 0 ? buckets[buckets.length - 1] : undefined;
  const lastAttemptAt = options?.lastAttemptAt || nowIso();
  const configured = options?.configured ?? true;
  const supported = options?.supported ?? true;
  const stale = !latestBucket || latestBucket.bucket < last7Threshold;

  return {
    provider,
    displayName,
    source,
    configured,
    supported,
    status: !configured
      ? 'missing'
      : !supported
        ? 'warning'
        : stale
          ? 'stale'
          : 'ok',
    stale,
    currency: 'INR',
    actualWindows: {
      todayInr: roundInr(bucketTotals.get(todayBucket) || 0),
      last7dInr: sumBuckets(last7Threshold),
      monthInr: sumBuckets(monthThreshold),
      trailing30dInr: sumBuckets(trailing30Threshold),
    },
    series: buckets.slice(-30),
    topDrivers,
    providerCoverage: buckets.length > 0 ? 1 : 0,
    lastAttemptAt,
    ...(latestBucket ? { lastSuccessAt: lastAttemptAt, lastProviderSyncAt: `${latestBucket.bucket}T23:59:59.000Z` } : {}),
    ...(options?.detail ? { detail: options.detail } : {}),
  };
};

const getGoogleAuthClient = async () => {
  const credentials = await resolveGcpServiceAccount();
  const auth = new GoogleAuth({
    ...getGoogleCloudAuthOptions(credentials ?? undefined),
    scopes: [CLOUD_PLATFORM_SCOPE],
  });
  return auth.getClient();
};

const fetchGoogleAccessToken = async (): Promise<string> => {
  const client = await getGoogleAuthClient();
  const token = await client.getAccessToken();
  const accessToken = typeof token === 'string' ? token : token?.token;
  if (!accessToken) {
    throw new Error('Unable to acquire Google Cloud access token.');
  }
  return accessToken;
};

const normalizeBigQueryProjectId = async (env?: Record<string, string | undefined>): Promise<string> => {
  const e = resolveEnv(env);
  const explicit = asString(
    readEnvValue(
      e.VF_ADMIN_GCP_BILLING_PROJECT_ID,
      e.VF_GOOGLE_CLOUD_PROJECT,
      e.VF_GEMINI_VERTEX_PROJECT,
      e.GOOGLE_CLOUD_PROJECT,
    ),
  );
  if (explicit) return explicit;
  const credentials = await resolveGcpServiceAccount();
  if (!credentials) throw new Error('No GCP service account credentials found');
  return credentials.projectId;
};

const executeBigQueryQuery = async (projectId: string, query: string): Promise<GcpBigQueryRow[]> => {
  const accessToken = await fetchGoogleAccessToken();
  const response = await fetch(`https://bigquery.googleapis.com/bigquery/v2/projects/${encodeURIComponent(projectId)}/queries`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      query,
      useLegacySql: false,
      timeoutMs: 20000,
      maxResults: 5000,
    }),
  });
  if (!response.ok) {
    throw new Error(`BigQuery query failed (${response.status})`);
  }
  const payload = await response.json() as { schema?: { fields?: Array<{ name?: string }> }; rows?: Array<{ f?: unknown[] }> };
  return parseBigQueryRows(payload.schema?.fields, payload.rows);
};

const normalizeBillingAccountId = (env?: Record<string, string | undefined>): string => {
  const e = resolveEnv(env);
  const raw = asString(e.VF_ADMIN_GCP_BILLING_ACCOUNT_ID);
  if (!raw) return '';
  return raw.startsWith('billingAccounts/') ? raw : `billingAccounts/${raw}`;
};

const moneyToSpecifiedAmount = (amountInr: number) => {
  const normalized = Math.max(0, asNumber(amountInr));
  const units = Math.trunc(normalized);
  const nanos = Math.round((normalized - units) * 1_000_000_000);
  return {
    currencyCode: 'INR',
    units: String(units),
    nanos,
  };
};

const normalizeGcpBudget = (budget: Record<string, unknown>, env?: Record<string, string | undefined>): ExternalBudgetRecord => {
  const e = resolveEnv(env);
  const specified = (budget.amount as { specifiedAmount?: { units?: string; nanos?: number } } | undefined)?.specifiedAmount || {};
  const units = asNumber(specified.units);
  const nanos = asNumber(specified.nanos) / 1_000_000_000;
  const thresholdRules = Array.isArray(budget.thresholdRules) ? budget.thresholdRules as Array<Record<string, unknown>> : [];
  const sortedThresholds = thresholdRules
    .map((item) => asPositiveNumber(item.thresholdPercent) * 100)
    .filter((value) => value > 0)
    .sort((left, right) => left - right);
  const externalRef = asString(budget.name);
  const suffix = externalRef.split('/').pop() || asString(budget.displayName) || 'gcp-budget';
  return {
    budgetId: `gcp_${suffix}`,
    name: asString(budget.displayName) || suffix,
    amountInr: roundInr(units + nanos),
    warningPct: sortedThresholds[0] || 80,
    criticalPct: sortedThresholds[sortedThresholds.length - 1] || 100,
    scopeType: 'provider',
    scopeKey: 'gcp',
    source: 'gcp_budget_api',
    readOnly: !(readEnvBoolean(e.VF_ADMIN_GCP_BILLING_BUDGET_WRITE) ?? false),
    externalRef,
    status: 'ok',
    currency: 'INR',
    metadata: {
      budgetFilter: budget.budgetFilter || null,
    },
  };
};

export const listGcpBudgetRecords = async (env?: Record<string, string | undefined>): Promise<ExternalBudgetRecord[]> => {
  const billingAccountId = normalizeBillingAccountId(env);
  if (!billingAccountId) return [];
  const accessToken = await fetchGoogleAccessToken();
  const response = await fetch(`https://billingbudgets.googleapis.com/v1/${billingAccountId}/budgets`, {
    headers: {
      authorization: `Bearer ${accessToken}`,
    },
  });
  if (!response.ok) {
    throw new Error(`GCP Budget API request failed (${response.status})`);
  }
  const payload = await response.json() as { budgets?: Array<Record<string, unknown>> };
  return Array.isArray(payload.budgets) ? payload.budgets.map((b) => normalizeGcpBudget(b, env)) : [];
};

export const createOrUpdateGcpBudgetRecord = async (
  input: {
    budgetId?: string;
    name: string;
    amountInr: number;
    warningPct: number;
    criticalPct: number;
    externalRef?: string;
  },
  env?: Record<string, string | undefined>,
): Promise<ExternalBudgetRecord> => {
  const e = resolveEnv(env);
  const billingAccountId = normalizeBillingAccountId(env);
  if (!billingAccountId) {
    throw new Error('VF_ADMIN_GCP_BILLING_ACCOUNT_ID is required to manage GCP budgets.');
  }
  if (!(readEnvBoolean(e.VF_ADMIN_GCP_BILLING_BUDGET_WRITE) ?? false)) {
    throw new Error('GCP budget write mode is disabled. Set VF_ADMIN_GCP_BILLING_BUDGET_WRITE=1 to enable live budget writes.');
  }

  const accessToken = await fetchGoogleAccessToken();
  const normalizedWarning = Math.max(1, Math.min(99, asPositiveNumber(input.warningPct)));
  const normalizedCritical = Math.max(normalizedWarning, Math.min(200, asPositiveNumber(input.criticalPct || 100)));
  const body = {
    displayName: asString(input.name) || 'V-Flow AI budget',
    amount: {
      specifiedAmount: moneyToSpecifiedAmount(asPositiveNumber(input.amountInr)),
    },
    budgetFilter: {
      calendarPeriod: 'MONTH',
    },
    thresholdRules: [
      { thresholdPercent: normalizedWarning / 100 },
      { thresholdPercent: normalizedCritical / 100 },
    ],
  };

  const endpoint = input.externalRef
    ? `https://billingbudgets.googleapis.com/v1/${input.externalRef}?updateMask=displayName,amount,thresholdRules,budgetFilter`
    : `https://billingbudgets.googleapis.com/v1/${billingAccountId}/budgets`;
  const response = await fetch(endpoint, {
    method: input.externalRef ? 'PATCH' : 'POST',
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(input.externalRef ? { name: input.externalRef, ...body } : body),
  });
  if (!response.ok) {
    throw new Error(`GCP budget ${input.externalRef ? 'update' : 'create'} failed (${response.status})`);
  }
  const payload = await response.json() as Record<string, unknown>;
  return normalizeGcpBudget(payload, env);
};

export const syncGcpProviderSnapshot = async (env?: Record<string, string | undefined>): Promise<{ snapshot: ProviderSnapshot; budgets: ExternalBudgetRecord[] }> => {
  const e = resolveEnv(env);
  const exportTable = asString(e.VF_ADMIN_GCP_BILLING_EXPORT_TABLE);
  const lastAttemptAt = nowIso();
  if (!exportTable) {
    return {
      snapshot: {
        provider: 'gcp',
        displayName: 'Google Cloud',
        source: 'gcp_bigquery_export',
        configured: false,
        supported: true,
        status: 'missing',
        stale: true,
        currency: 'INR',
        actualWindows: { todayInr: 0, last7dInr: 0, monthInr: 0, trailing30dInr: 0 },
        series: [],
        topDrivers: [],
        providerCoverage: 0,
        lastAttemptAt,
        detail: 'Configure VF_ADMIN_GCP_BILLING_EXPORT_TABLE to sync actual GCP billing.',
      },
      budgets: [],
    };
  }

  try {
    const projectId = await normalizeBigQueryProjectId(env);
    const rows = await executeBigQueryQuery(projectId, `
      WITH base AS (
        SELECT
          FORMAT_DATE('%Y-%m-%d', DATE(usage_start_time)) AS bucket,
          COALESCE(service.description, 'Unknown') AS service_name,
          COALESCE(sku.description, 'Unknown') AS sku_name,
          ANY_VALUE(currency) AS currency,
          SUM(CAST(cost AS FLOAT64) + IFNULL((SELECT SUM(CAST(c.amount AS FLOAT64)) FROM UNNEST(credits) c), 0)) AS amount
        FROM \`${exportTable}\`
        WHERE usage_start_time >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 35 DAY)
        GROUP BY 1, 2, 3
      )
      SELECT bucket, service_name, sku_name, currency, ROUND(amount, 4) AS amount
      FROM base
      WHERE amount != 0
      ORDER BY bucket DESC, amount DESC
    `);

    const snapshotRows = rows.map((row) => {
      const amountInr = convertAmountToInr(asNumber(row.amount), asString(row.currency) || 'INR');
      return {
        bucket: asString(row.bucket),
        amountInr,
        label: asString(row.service_name) || 'Google Cloud',
        detail: asString(row.sku_name),
      };
    });
    const resolvedBudgets = normalizeBillingAccountId()
      ? await listGcpBudgetRecords().catch(() => [])
      : [];
    return {
      snapshot: buildSnapshotFromRows('gcp', 'Google Cloud', 'gcp_bigquery_export', snapshotRows, {
        configured: true,
        supported: true,
        lastAttemptAt,
        detail: `Synced ${snapshotRows.length.toLocaleString()} billing rows from BigQuery export.`,
      }),
      budgets: resolvedBudgets,
    };
  } catch (error) {
    return {
      snapshot: {
        provider: 'gcp',
        displayName: 'Google Cloud',
        source: 'gcp_bigquery_export',
        configured: true,
        supported: true,
        status: 'warning',
        stale: true,
        currency: 'INR',
        actualWindows: { todayInr: 0, last7dInr: 0, monthInr: 0, trailing30dInr: 0 },
        series: [],
        topDrivers: [],
        providerCoverage: 0,
        lastAttemptAt,
        detail: `GCP billing sync failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      },
      budgets: [],
    };
  }
};

const readModalReportPayload = async (env?: Record<string, string | undefined>): Promise<Record<string, unknown> | null> => {
  const e = resolveEnv(env);
  const reportFile = asString(e.VF_ADMIN_MODAL_BILLING_REPORT_FILE);
  if (reportFile) {
    const nodeModules = await loadNodeFs();
    if (!nodeModules) {
      throw new Error(
        `Cannot read VF_ADMIN_MODAL_BILLING_REPORT_FILE ("${reportFile}"): node:fs is not available in this runtime. ` +
        'Use VF_ADMIN_MODAL_BILLING_REPORT_URL or run the worker in a Node.js environment.'
      );
    }
    const resolved = nodeModules.path.resolve(reportFile);
    const raw = nodeModules.fs.readFileSync(resolved, 'utf8');
    return safeJsonParse(raw, {}) as Record<string, unknown>;
  }

  const e2 = resolveEnv(env);
  const reportUrl = asString(e2.VF_ADMIN_MODAL_BILLING_REPORT_URL);
  if (!reportUrl) return null;

  const headers = new Headers();
  const token = asString(readEnvValue(
    e2.VF_ADMIN_MODAL_BILLING_TOKEN,
    e2.VF_VOICE_CLONE_MODAL_RUNTIME_TOKEN,
  ));
  if (token) {
    headers.set('authorization', `Bearer ${token}`);
  }
  const response = await fetch(reportUrl, { headers });
  if (!response.ok) {
    throw new Error(`Modal billing report request failed (${response.status})`);
  }
  return response.json() as Promise<Record<string, unknown>>;
};

const normalizeModalRows = (payload: Record<string, unknown>): Array<{ bucket: string; amountInr: number; label: string; detail?: string }> => {
  const candidates = (
    Array.isArray(payload.items) ? payload.items
      : Array.isArray(payload.rows) ? payload.rows
        : Array.isArray(payload.entries) ? payload.entries
          : Array.isArray(payload.series) ? payload.series
            : []
  ) as Array<Record<string, unknown>>;

  return candidates.map((item) => {
    const currency = asString(item.currency || payload.currency || 'USD');
    const bucket = asString(
      item.bucket
      || item.date
      || item.day
      || item.periodStart
      || item.timestamp,
    ).slice(0, 10);
    const label = asString(
      item.label
      || item.service
      || item.app
      || item.function
      || item.tag
      || item.sku,
    ) || 'Modal';
    const detail = asString(item.detail || item.environment || item.workspace || item.project) || undefined;
    const rawAmount = asNumber(
      item.amountInr
      ?? item.amount
      ?? item.cost
      ?? item.total
      ?? item.spend
      ?? item.totalUsd
      ?? item.usd,
    );
    return {
      bucket,
      amountInr: convertAmountToInr(rawAmount, currency),
      label,
      ...(detail ? { detail } : {}),
    };
  }).filter((item) => item.bucket);
};

/**
 * ═══════════════════════════════════════════════════════════════════════
 * Razorpay Settlement Tracking
 * ═══════════════════════════════════════════════════════════════════════
 *
 * Razorpay Settlements API: GET /v1/settlements
 * Returns settlement transactions for payout tracking.
 * Razorpay auto-settles funds to the merchant's bank account periodically.
 *
 * Settlement fields used:
 *   - id: settlement ID (stl_XXXX)
 *   - amount: settled amount in paise
 *   - utr: Unique Transaction Reference (bank reference)
 *   - status: pending | settled | failed
 *   - settlement_time: ISO date of settlement
 *   - onhold_amount: amount held by Razorpay
 *   - fees: gateway fees charged
 *   - tax: GST on fees
 */

/**
 * Fetch Razorpay settlements for the given period and return a ProviderSnapshot.
 * Calls the Razorpay Settlements API and normalizes the response.
 */
export async function syncRazorpaySettlements(
  env?: Record<string, string | undefined>,
): Promise<{ snapshot: ProviderSnapshot }> {
  const e = resolveEnv(env);
  const lastAttemptAt = nowIso();
  const keySecret = asString(e.RAZORPAY_KEY_SECRET);
  const keyId = asString(e.RAZORPAY_KEY_ID);
  const hasConfig = Boolean(keySecret && keyId);

  if (!hasConfig) {
    return {
      snapshot: {
        provider: 'razorpay',
        displayName: 'Razorpay',
        source: 'razorpay_settlements_api',
        configured: false,
        supported: true,
        status: 'missing',
        stale: true,
        currency: 'INR',
        actualWindows: { todayInr: 0, last7dInr: 0, monthInr: 0, trailing30dInr: 0 },
        series: [],
        topDrivers: [],
        providerCoverage: 0,
        lastAttemptAt,
        detail: 'Configure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to sync Razorpay settlements.',
      },
    };
  }

  try {
    const auth = btoa(`${keyId}:${keySecret}`);
    const response = await fetch('https://api.razorpay.com/v1/settlements', {
      headers: {
        authorization: `Basic ${auth}`,
        accept: 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`Razorpay settlements API failed (${response.status})`);
    }

    const payload = await response.json() as {
      items?: Array<{
        id: string;
        amount: number;
        fee: number;
        tax: number;
        utr?: string;
        status: string;
        settlement_time?: string;
        onhold_amount?: number;
      }>;
    };

    const items = Array.isArray(payload.items) ? payload.items : [];
    const rows = items.map((item) => {
      const settlementDate = item.settlement_time?.slice(0, 10) || lastAttemptAt.slice(0, 10);
      // amount is in paise; convert to INR
      const amountInr = roundInr(asPositiveNumber(item.amount) / 100);
      return {
        bucket: settlementDate,
        amountInr,
        label: `Settlement ${item.status}`,
        detail: `UTR: ${item.utr || 'N/A'}, Fee: ₹${(asPositiveNumber(item.fee) / 100).toFixed(2)}, Tax: ₹${(asPositiveNumber(item.tax) / 100).toFixed(2)}`,
      };
    });

    return {
      snapshot: buildSnapshotFromRows('razorpay', 'Razorpay', 'razorpay_settlements_api', rows, {
        configured: true,
        supported: true,
        lastAttemptAt,
        detail: rows.length > 0
          ? `Synced ${rows.length.toLocaleString()} Razorpay settlement entries.`
          : 'Razorpay settlements sync completed with no entries.',
      }),
    };
  } catch (error) {
    return {
      snapshot: {
        provider: 'razorpay',
        displayName: 'Razorpay',
        source: 'razorpay_settlements_api',
        configured: true,
        supported: true,
        status: 'warning',
        stale: true,
        currency: 'INR',
        actualWindows: { todayInr: 0, last7dInr: 0, monthInr: 0, trailing30dInr: 0 },
        series: [],
        topDrivers: [],
        providerCoverage: 0,
        lastAttemptAt,
        detail: `Razorpay settlements sync failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      },
    };
  }
}

export const syncModalProviderSnapshot = async (env?: Record<string, string | undefined>): Promise<{ snapshot: ProviderSnapshot }> => {
  const e = resolveEnv(env);
  const lastAttemptAt = nowIso();
  const hasConfig = Boolean(
    asString(e.VF_ADMIN_MODAL_BILLING_REPORT_URL)
    || asString(e.VF_ADMIN_MODAL_BILLING_REPORT_FILE)
  );
  if (!hasConfig) {
    return {
      snapshot: {
        provider: 'modal',
        displayName: 'Modal',
        source: 'modal_billing_report',
        configured: false,
        supported: true,
        status: 'missing',
        stale: true,
        currency: 'INR',
        actualWindows: { todayInr: 0, last7dInr: 0, monthInr: 0, trailing30dInr: 0 },
        series: [],
        topDrivers: [],
        providerCoverage: 0,
        lastAttemptAt,
        detail: 'Configure VF_ADMIN_MODAL_BILLING_REPORT_URL or VF_ADMIN_MODAL_BILLING_REPORT_FILE to sync actual Modal billing.',
      },
    };
  }

  try {
    const payload = await readModalReportPayload(env);
    const rows = payload ? normalizeModalRows(payload) : [];
    return {
      snapshot: buildSnapshotFromRows('modal', 'Modal', 'modal_billing_report', rows, {
        configured: true,
        supported: true,
        lastAttemptAt,
        detail: rows.length > 0
          ? `Synced ${rows.length.toLocaleString()} Modal billing entries.`
          : 'Modal billing sync completed with no billable rows.',
      }),
    };
  } catch (error) {
    return {
      snapshot: {
        provider: 'modal',
        displayName: 'Modal',
        source: 'modal_billing_report',
        configured: true,
        supported: true,
        status: 'warning',
        stale: true,
        currency: 'INR',
        actualWindows: { todayInr: 0, last7dInr: 0, monthInr: 0, trailing30dInr: 0 },
        series: [],
        topDrivers: [],
        providerCoverage: 0,
        lastAttemptAt,
        detail: `Modal billing sync failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      },
    };
  }
};

/**
 * Fetch Razorpay payouts for the given period and return a ProviderSnapshot.
 * Calls the Razorpay Payouts API and normalizes the response.
 * Payouts are transfers from the Razorpay merchant account to vendors/contractors.
 */
export async function syncRazorpayPayouts(
  env?: Record<string, string | undefined>,
): Promise<{ snapshot: ProviderSnapshot }> {
  const e = resolveEnv(env);
  const lastAttemptAt = nowIso();
  const keySecret = asString(e.RAZORPAY_KEY_SECRET);
  const keyId = asString(e.RAZORPAY_KEY_ID);
  const hasConfig = Boolean(keySecret && keyId);

  if (!hasConfig) {
    return {
      snapshot: {
        provider: 'razorpay',
        displayName: 'Razorpay Payouts',
        source: 'razorpay_payouts_api',
        configured: false,
        supported: true,
        status: 'missing',
        stale: true,
        currency: 'INR',
        actualWindows: { todayInr: 0, last7dInr: 0, monthInr: 0, trailing30dInr: 0 },
        series: [],
        topDrivers: [],
        providerCoverage: 0,
        lastAttemptAt,
        detail: 'Configure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to sync Razorpay payouts.',
      },
    };
  }

  try {
    const auth = btoa(`${keyId}:${keySecret}`);
    const response = await fetch('https://api.razorpay.com/v1/payouts', {
      headers: {
        authorization: `Basic ${auth}`,
        accept: 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`Razorpay payouts API failed (${response.status})`);
    }

    const payload = await response.json() as {
      items?: Array<{
        id: string;
        amount: number;
        fee: number;
        tax: number;
        status: string;
        utr?: string;
        created_at: number;
        purpose?: string;
        description?: string;
      }>;
    };

    const items = Array.isArray(payload.items) ? payload.items : [];
    const rows = items.map((item) => {
      const payoutDate = new Date((item.created_at || 0) * 1000).toISOString().slice(0, 10) || lastAttemptAt.slice(0, 10);
      // amount is in paise; convert to INR
      const amountInr = roundInr(asPositiveNumber(item.amount) / 100);
      return {
        bucket: payoutDate,
        amountInr,
        label: `Payout ${item.status}`,
        detail: `UTR: ${item.utr || 'N/A'}, Purpose: ${item.purpose || item.description || 'N/A'}, Fee: ₹${(asPositiveNumber(item.fee) / 100).toFixed(2)}`,
      };
    });

    return {
      snapshot: buildSnapshotFromRows('razorpay', 'Razorpay Payouts', 'razorpay_payouts_api', rows, {
        configured: true,
        supported: true,
        lastAttemptAt,
        detail: rows.length > 0
          ? `Synced ${rows.length.toLocaleString()} Razorpay payout entries.`
          : 'Razorpay payouts sync completed with no entries.',
      }),
    };
  } catch (error) {
    return {
      snapshot: {
        provider: 'razorpay',
        displayName: 'Razorpay Payouts',
        source: 'razorpay_payouts_api',
        configured: true,
        supported: true,
        status: 'warning',
        stale: true,
        currency: 'INR',
        actualWindows: { todayInr: 0, last7dInr: 0, monthInr: 0, trailing30dInr: 0 },
        series: [],
        topDrivers: [],
        providerCoverage: 0,
        lastAttemptAt,
        detail: `Razorpay payouts sync failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      },
    };
  }
}
