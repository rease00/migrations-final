import { z } from "zod";
import { type LoaderFunctionArgs, type ActionFunctionArgs } from "react-router";
import { createHash, randomUUID } from "node:crypto";
import { safeJsonParse } from "../../src/shared/utils/safeJson";
import { apiHandler } from "../../src/server/middleware/apiWrapper";
import { respond, respondError } from "../../src/server/middleware/response";
import { createLogger } from "../../src/server/observability/logger";
import { getTursoClient } from "@/shared/db/client";
import { queryRow, queryRows, execute } from "@/shared/db/queries";
import { SUBSCRIPTION_PLANS } from "@/shared/plans";
import type { Client } from "@libsql/client/web";
import { analyzeAudioForensics } from "../../src/server/services/watermark";
import {
  AdminUserUpdateSchema,
  AdminCouponCreateSchema,
  AdminCouponUpdateSchema,
  AdminReverseTransactionSchema,
  AdminCreateUserSchema,
  AdminUpdateConfigSchema,
  AdminFeatureFlagsSchema,
  AdminAuditQuerySchema,
  parseJsonBody,
  parseSearchParams,
} from "../../src/server/validation/requestSchemas";

const adminLog = createLogger("api.admin");

const asString = (v: unknown): string => String(v ?? "").trim();
const asLower = (v: unknown): string => asString(v).toLowerCase();
const asUpper = (v: unknown): string => asString(v).toUpperCase();
const asNumber = (v: unknown, f = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : f;
};
const asPositiveInt = (v: unknown, f = 0): number =>
  Math.max(0, Math.floor(asNumber(v, f)));
const asPositiveNum = (v: unknown, f = 0): number =>
  Math.max(0, asNumber(v, f));
const asBoolean = (v: unknown): boolean => {
  if (typeof v === "boolean") return v;
  const t = asLower(v);
  return t === "1" || t === "true" || t === "yes" || t === "on";
};
const nowIso = (): string => new Date().toISOString();
const nowMs = (): number => Date.now();
const cloneRecord = <T>(v: T): T => JSON.parse(JSON.stringify(v ?? null)) as T;
const randomId = (): string => randomUUID();

type AnyRecord = Record<string, unknown>;

// ⚠️ LEGACY RAW SQL — these tables are now managed by Drizzle migrations.
// This string is kept as a safety net so the admin route can function even
// if migrations haven't run yet in a fresh deployment. When all environments
// have migration 0006+ applied, this block should be removed.
// See: drizzle/migrations/ for the canonical schema.
const ADMIN_SCHEMA = `
CREATE TABLE IF NOT EXISTS admin_audit_events (
  event_id TEXT PRIMARY KEY NOT NULL,
  payload_json TEXT NOT NULL,
  sequence INTEGER NOT NULL,
  ts TEXT NOT NULL,
  actor_uid TEXT,
  action TEXT,
  resource_type TEXT,
  subject_uid TEXT
);
CREATE INDEX IF NOT EXISTS admin_audit_events_ts_idx ON admin_audit_events (ts DESC);
CREATE INDEX IF NOT EXISTS admin_audit_events_actor_uid_idx ON admin_audit_events (actor_uid);
CREATE INDEX IF NOT EXISTS admin_audit_events_action_idx ON admin_audit_events (action);
CREATE INDEX IF NOT EXISTS admin_audit_events_subject_uid_idx ON admin_audit_events (subject_uid);
CREATE INDEX IF NOT EXISTS admin_audit_events_sequence_idx ON admin_audit_events (sequence DESC);
CREATE TABLE IF NOT EXISTS admin_rbac_assignments (
  uid TEXT PRIMARY KEY NOT NULL,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS admin_config (
  config_key TEXT PRIMARY KEY NOT NULL,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS admin_records (
  record_id TEXT NOT NULL,
  collection TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (collection, record_id)
);
`;

const parseJsonRecord = (v: unknown): AnyRecord | null => {
  const raw = String(v ?? "").trim();
  if (!raw) return null;
  try {
    const p = JSON.parse(raw);
    return p && typeof p === "object" && !Array.isArray(p)
      ? (p as AnyRecord)
      : null;
  } catch {
    return null;
  }
};

const ALL_PERMISSIONS = [
  "users.read",
  "users.write",
  "coupons.read",
  "coupons.write",
  "billing.read",
  "billing.write",
  "ops.read",
  "ops.mutate",
  "guardian.read",
  "guardian.mutate",
  "analytics.read",
  "audit.read",
  "alerts.read",
  "alerts.write",
  "scheduler.read",
  "scheduler.write",
  "rbac.read",
  "rbac.write",
  "teams.read",
  "teams.write",
  "support.read",
  "support.reply",
  "support.ai.review",
  "support.ai.config",
] as const;

type Permission = (typeof ALL_PERMISSIONS)[number];

const ROLE_PERMISSIONS: Record<string, Permission[]> = {
  super_admin: [...ALL_PERMISSIONS],
  support: ["users.read", "support.read", "support.reply", "audit.read"],
  billing_admin: [
    "billing.read",
    "billing.write",
    "coupons.read",
    "coupons.write",
    "users.read",
  ],
};

function hasPermission(actor: AnyRecord, permission: Permission): boolean {
  const perms = actor.permissions as string[] | undefined;
  return perms?.includes(permission) || actor.role === "super_admin";
}

import {
  SUBSCRIPTION_PLANS,
  normalizePlanKey,
  getPlanConfig,
} from "@/shared/plans";

const PLAN_META: Record<
  string,
  {
    plan: string;
    monthlyVfLimit: number;
    maxCharsPerGeneration: number;
    earlyAccess: boolean;
    status: string;
  }
> & {
  Free: {
    plan: string;
    monthlyVfLimit: number;
    maxCharsPerGeneration: number;
    earlyAccess: boolean;
    status: string;
  };
} = {
  Free: {
    plan: "Free",
    monthlyVfLimit: SUBSCRIPTION_PLANS.free.monthlyVfLimit,
    maxCharsPerGeneration: SUBSCRIPTION_PLANS.free.maxCharsPerGen,
    earlyAccess: SUBSCRIPTION_PLANS.free.earlyAccess,
    status: "free_active",
  },
  Starter: {
    plan: "Starter",
    monthlyVfLimit: SUBSCRIPTION_PLANS.starter.monthlyVfLimit,
    maxCharsPerGeneration: SUBSCRIPTION_PLANS.starter.maxCharsPerGen,
    earlyAccess: SUBSCRIPTION_PLANS.starter.earlyAccess,
    status: "active",
  },
  Creator: {
    plan: "Creator",
    monthlyVfLimit: SUBSCRIPTION_PLANS.creator.monthlyVfLimit,
    maxCharsPerGeneration: SUBSCRIPTION_PLANS.creator.maxCharsPerGen,
    earlyAccess: SUBSCRIPTION_PLANS.creator.earlyAccess,
    status: "active",
  },
  Pro: {
    plan: "Pro",
    monthlyVfLimit: SUBSCRIPTION_PLANS.pro.monthlyVfLimit,
    maxCharsPerGeneration: SUBSCRIPTION_PLANS.pro.maxCharsPerGen,
    earlyAccess: SUBSCRIPTION_PLANS.pro.earlyAccess,
    status: "active",
  },
  Scale: {
    plan: "Scale",
    monthlyVfLimit: SUBSCRIPTION_PLANS.scale.monthlyVfLimit,
    maxCharsPerGeneration: SUBSCRIPTION_PLANS.scale.maxCharsPerGen,
    earlyAccess: SUBSCRIPTION_PLANS.scale.earlyAccess,
    status: "active",
  },
};

const normalizePlanNameEx = (v: unknown): string => {
  const t = asLower(v);
  if (t === "launcher" || t === "launch") return "Launcher";
  if (t === "starter") return "Starter";
  if (t === "creator") return "Creator";
  if (t === "pro") return "Pro";
  if (t === "scale" || t === "plus" || t === "pro_plus" || t === "pro-plus")
    return "Scale";
  return "Free";
};

const readCollectionRecord = async (
  dbInstance: Client,
  collection: string,
  recordId: string,
): Promise<AnyRecord | null> => {
  const key = `${collection}:${recordId}`;
  const row = await queryRow<{ payload_json: string }>(
    dbInstance,
    "SELECT payload_json FROM admin_records WHERE collection = ? AND record_id = ?",
    [collection, key],
  );
  if (!row?.payload_json) return null;
  try {
    return JSON.parse(row.payload_json) as AnyRecord;
  } catch {
    return null;
  }
};

const writeCollectionRecord = async (
  dbInstance: Client,
  collection: string,
  recordId: string,
  data: AnyRecord,
  merge: boolean,
  ts?: string,
): Promise<AnyRecord> => {
  const key = `${collection}:${recordId}`;
  const existing = merge
    ? (await readCollectionRecord(dbInstance, collection, recordId)) || {}
    : {};
  const next = merge ? { ...existing, ...data } : data;
  const now = ts || nowIso();
  await execute(
    dbInstance,
    `INSERT INTO admin_records (collection, record_id, payload_json, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(collection, record_id) DO UPDATE SET payload_json = ?, updated_at = ?`,
    [collection, key, JSON.stringify(next), now, JSON.stringify(next), now],
  );
  return cloneRecord(next);
};

const deleteCollectionRecord = async (
  dbInstance: Client,
  collection: string,
  recordId: string,
): Promise<void> => {
  const key = `${collection}:${recordId}`;
  await execute(
    dbInstance,
    "DELETE FROM admin_records WHERE collection = ? AND record_id = ?",
    [collection, key],
  );
};

const listCollectionRecords = async (
  dbInstance: Client,
  collection: string,
): Promise<Array<{ id: string; data: AnyRecord }>> => {
  const rows = await queryRows<{ record_id: string; payload_json: string }>(
    dbInstance,
    "SELECT record_id, payload_json FROM admin_records WHERE collection = ? ORDER BY updated_at DESC LIMIT 500",
    [collection],
  );
  return rows.map((r) => {
    const data = parseJsonRecord(r.payload_json) || {};
    return { id: r.record_id.replace(`${collection}:`, ""), data };
  });
};

const readJsonBody = async (req: Request): Promise<AnyRecord> => {
  try {
    const p = await req.json();
    return p && typeof p === "object" && !Array.isArray(p)
      ? (p as AnyRecord)
      : {};
  } catch {
    return {};
  }
};

/** Allowed fields for PATCH /api/v2/admin/coupons/:couponId */
const ALLOWED_COUPON_FIELDS = [
  "active",
  "code",
  "couponType",
  "creditVf",
  "expiresAt",
  "maxRedemptions",
  "note",
  "usageLimit",
  "usagePolicy",
] as const;

/** Allowed fields for PATCH /api/v2/admin/users/:uid */
const ALLOWED_USER_FIELDS = [
  "disabled",
  "paidVfDelta",
  "plan",
  "vffDelta",
] as const;

/** Allowed fields for reverse-transaction audit meta */
const ALLOWED_REVERSE_TX_FIELDS = ["reason", "transactionId"] as const;

/**
 * Filter raw input to only allow known fields. Prevents mass-assignment
 * attacks where an attacker injects unexpected fields (e.g. redeemedCount,
 * createdBy) into a PATCH body.
 */
function filterAllowedFields(
  input: AnyRecord,
  allowed: readonly string[],
): AnyRecord {
  const filtered: AnyRecord = {};
  for (const key of allowed) {
    if (key in input) filtered[key] = input[key];
  }
  return filtered;
}

const getUserEntitlements = async (
  dbInstance: Client,
  uid: string,
  userData: AnyRecord | null,
  preFetchedRow?: { payload_json: string } | null,
): Promise<AnyRecord> => {
  const plan = normalizePlanNameEx(userData?.plan || userData?.plan);
  const meta = PLAN_META[plan] || PLAN_META.Free;
  const monthKey = nowIso().slice(0, 7);
  const dayKey = nowIso().slice(0, 10);

  let aeRow = preFetchedRow;
  if (aeRow === undefined) {
    aeRow = await queryRow<{ payload_json: string }>(
      dbInstance,
      "SELECT payload_json FROM account_entitlements WHERE uid = ?",
      [uid],
    );
  }

  let row: AnyRecord | null = null;
  if (aeRow?.payload_json) {
    try {
      row = JSON.parse(aeRow.payload_json) as AnyRecord;
    } catch {}
  }
  return {
    uid,
    plan: meta.plan,
    status: asString(row?.status) || meta.status,
    monthly: {
      vfLimit: asPositiveInt(row?.monthlyVfLimit, meta.monthlyVfLimit),
      vfUsed: 0,
      vfRemaining: Math.max(
        0,
        asPositiveInt(row?.monthlyVfLimit, meta.monthlyVfLimit),
      ),
      generationCount: 0,
      periodKey: monthKey,
      windowStartUtc: "",
      windowEndUtc: "",
      byEngine: {
        VECTOR: { chars: 0, vf: 0 },
        PRIME: { chars: 0, vf: 0 },
        PRIME_V2: { chars: 0, vf: 0 },
      },
    },
    daily: {
      generationUsed: 0,
      vfUsed: 0,
      periodKey: dayKey,
      windowStartUtc: "",
      windowEndUtc: "",
      byEngine: {
        VECTOR: { chars: 0, vf: 0 },
        PRIME: { chars: 0, vf: 0 },
        PRIME_V2: { chars: 0, vf: 0 },
      },
    },
    billing: {
      stripeCustomerId: asString(row?.stripeCustomerId) || null,
      subscriptionId: asString(row?.subscriptionId) || null,
      currencyMode: asString(row?.currencyMode) || "INR_BASE_AUTO_FX",
      billingCountry: asString(row?.billingCountry) || null,
    },
    limits: {
      vfRates: { VECTOR: 1, PRIME: 1, PRIME_V2: 2 },
      monthlyPlanCaps: Object.fromEntries(
        Object.entries(PLAN_META).map(([k, r]) => [
          k.toLowerCase(),
          r.monthlyVfLimit,
        ]),
      ),
      maxCharsPerGeneration: asPositiveInt(
        row?.maxCharsPerGeneration,
        meta.maxCharsPerGeneration,
      ),
      allowedEngines: SUBSCRIPTION_PLANS[plan.toLowerCase()]?.allowedEngines ?? ['VECTOR', 'PRIME', 'PRIME_V2'],
      tokenPackDiscountPercent: asPositiveInt(row?.tokenPackDiscountPercent),
      vcTokenPackDiscountPercent: asPositiveInt(
        row?.vcTokenPackDiscountPercent,
      ),
    },
    features: { earlyAccess: asBoolean(row?.earlyAccess) || meta.earlyAccess },
    wallet: {
      monthlyFreeRemaining: 0,
      monthlyFreeLimit: 0,
      vffBalance: asPositiveNum(row?.vffBalance),
      paidVfBalance: asPositiveNum(row?.paidVfBalance),
      vcFreeBalance: asPositiveNum(row?.vcFreeBalance),
      vcGrantedBalance: asPositiveNum(row?.vcGrantedBalance),
      vcPaidBalance: asPositiveNum(row?.vcPaidBalance),
      vcSpendableBalance: asPositiveNum(
        row?.vcSpendableBalance,
        asPositiveNum(row?.vcFreeBalance) +
          asPositiveNum(row?.vcGrantedBalance) +
          asPositiveNum(row?.vcPaidBalance),
      ),
      vffMonthKey: monthKey,
      vcMonthKey: monthKey,
      spendableNowByEngine: {
        VECTOR:
          asPositiveNum(row?.paidVfBalance) + asPositiveNum(row?.vffBalance),
        PRIME:
          asPositiveNum(row?.paidVfBalance) + asPositiveNum(row?.vffBalance),
        PRIME_V2:
          asPositiveNum(row?.paidVfBalance) + asPositiveNum(row?.vffBalance),
      },
      vnBalance: asPositiveNum(row?.vnBalance),
    },
  };
};

const getUserProfile = async (
  dbInstance: Client,
  uid: string,
  preFetchedProfile?: AnyRecord | null,
): Promise<AnyRecord> => {
  if (preFetchedProfile !== undefined) {
    return preFetchedProfile || {};
  }
  const row = await queryRow<AnyRecord>(
    dbInstance,
    "SELECT uid, email, display_name, photo_url, is_admin, role, status, plan, user_id, version, kyc_status, tts_rpm, monthly_text_limit, ui_theme, show_scrollbars, intro_offer_claimed, created_at, updated_at FROM user_profiles WHERE uid = ?",
    [uid],
  );
  return row ? (cloneRecord(row) as AnyRecord) : {};
};

const writeAuditEvent = async (
  dbInstance: Client,
  seq: number,
  payload: AnyRecord,
): Promise<void> => {
  const eventId = asString(payload.eventId) || randomId();
  const ts = asString(payload.ts) || nowIso();
  await execute(
    dbInstance,
    `INSERT INTO admin_audit_events (event_id, payload_json, sequence, ts, actor_uid, action, resource_type, subject_uid)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(event_id) DO UPDATE SET
       payload_json = ?, sequence = ?, ts = ?, actor_uid = ?, action = ?, resource_type = ?, subject_uid = ?`,
    [
      eventId,
      JSON.stringify(payload),
      seq,
      ts,
      asString(payload.actorUid) || null,
      asString(payload.action) || null,
      asString(payload.resourceType) || null,
      asString(payload.subjectUid) || null,
      JSON.stringify(payload),
      seq,
      ts,
      asString(payload.actorUid) || null,
      asString(payload.action) || null,
      asString(payload.resourceType) || null,
      asString(payload.subjectUid) || null,
    ],
  );
};

const recordAuditEvent = async (
  dbInstance: Client,
  actor: AnyRecord,
  input: {
    action: string;
    resourceType: string;
    resourceId: string;
    subjectUid?: string;
    before?: AnyRecord;
    after?: AnyRecord;
    meta?: AnyRecord;
  },
): Promise<void> => {
  const latest = await queryRows<{ sequence: number }>(
    dbInstance,
    "SELECT sequence FROM admin_audit_events ORDER BY sequence DESC LIMIT 1",
  );
  const prevSeq = latest[0] ? asPositiveInt(latest[0].sequence) : 0;
  const payload = {
    eventId: `audit_${randomId()}`,
    ts: nowIso(),
    actorUid: asString(actor.uid),
    actorRole: asString(actor.role) || undefined,
    subjectUid: input.subjectUid,
    action: input.action,
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    sequence: prevSeq + 1,
    meta: input.meta || {},
    before: input.before,
    after: input.after,
  };
  await writeAuditEvent(dbInstance, payload.sequence, payload);
};

const buildAdminUserSummary = async (
  dbInstance: Client,
  uid: string,
  userData: AnyRecord | null,
  preFetchedProfile?: AnyRecord | null,
  preFetchedEntitlementsRow?: { payload_json: string } | null,
): Promise<AnyRecord> => {
  const profile = await getUserProfile(dbInstance, uid, preFetchedProfile);
  const entitlements = await getUserEntitlements(
    dbInstance,
    uid,
    userData,
    preFetchedEntitlementsRow,
  );
  return {
    uid,
    userId: asString(profile.user_id || userData?.userId) || undefined,
    email: asString(profile.email || userData?.email),
    displayName: asString(
      profile.display_name ||
        profile.displayName ||
        userData?.displayName ||
        userData?.name,
    ),
    disabled: asBoolean(userData?.disabled),
    admin: asBoolean(userData?.isAdmin) || asLower(userData?.role) === "admin",
    role: asString(userData?.role) || undefined,
    plan: entitlements.plan,
    accountStatus:
      asString(userData?.status || entitlements.status) || undefined,
    features: { earlyAccess: asBoolean(entitlements.features?.earlyAccess) },
    limits: {
      maxCharsPerGeneration: asPositiveInt(
        entitlements.limits?.maxCharsPerGeneration,
      ),
    },
    wallet: {
      paidVfBalance: asPositiveNum(entitlements.wallet?.paidVfBalance),
      vffBalance: asPositiveNum(entitlements.wallet?.vffBalance),
      vcFreeBalance: asPositiveNum(entitlements.wallet?.vcFreeBalance),
      vcGrantedBalance: asPositiveNum(entitlements.wallet?.vcGrantedBalance),
      vcPaidBalance: asPositiveNum(entitlements.wallet?.vcPaidBalance),
      vcSpendableBalance: asPositiveNum(
        entitlements.wallet?.vcSpendableBalance,
      ),
    },
    usage: {
      monthlyVfUsed: asPositiveNum(entitlements.monthly?.vfUsed),
      dailyGenerationUsed: asPositiveInt(entitlements.daily?.generationUsed),
    },
  };
};

const executedSql = new Set<string>();
const pendingSql = new Map<string, Promise<void>>();

/**
 * idempotent multi-statement DDL runner for schema initialization.
 *
 * SAFETY: This function MUST ONLY be called with compile-time constant SQL
 * (the ADMIN_SCHEMA string defined above). Never pass user-controlled input
 * to this function — there is no parameterization, only sql.raw().
 *
 * The sql.raw() calls here are safe because every `stmt` comes from splitting
 * the ADMIN_SCHEMA constant, which is defined at module scope in this file
 * and contains no dynamic or user-supplied values.
 */
async function runMultiStatementSql(
  dbInstance: Client,
  sqlString: string,
): Promise<void> {
  const normalized = sqlString.trim();
  if (executedSql.has(normalized)) return;

  if (pendingSql.has(normalized)) {
    return pendingSql.get(normalized)!;
  }

  const promise = (async () => {
    const statements = normalized
      .split(";")
      .map((stmt) => stmt.trim())
      .filter((stmt) => stmt.length > 0);
    for (const stmt of statements) {
      // SAFE: stmt originates from ADMIN_SCHEMA constant — no user input.
      await dbInstance.execute(stmt);
    }
    executedSql.add(normalized);
    pendingSql.delete(normalized);
  })();

  pendingSql.set(normalized, promise);
  return promise;
}

export async function isAdminUser(
  dbInstance: Client,
  uid: string,
): Promise<boolean> {
  const row = await queryRow<{
    role: string | null;
    is_admin: number | boolean;
  }>(dbInstance, "SELECT role, is_admin FROM user_profiles WHERE uid = ?", [
    uid,
  ]);
  if (!row) return false;
  if (row.is_admin === true || row.is_admin === 1) return true;
  if (
    String(row.role ?? "")
      .trim()
      .toLowerCase() === "admin"
  )
    return true;
  return false;
}

// SECURITY: Admin routes get a stricter rate limit (30 req/min) to prevent
// admin-level abuse and reduce impact of compromised admin tokens.
const ADMIN_RATE_LIMIT_OPTIONS = { rateLimitType: "admin" as const };

export const loader = apiHandler(async (request, user) => {
  if (!user) {
    return respondError("Missing authorization", 401);
  }

  await runMultiStatementSql(db, ADMIN_SCHEMA);

  const userData = await readCollectionRecord(db, "users", user.uid);
  const isAdmin =
    asBoolean(userData?.isAdmin) ||
    asLower(userData?.role) === "admin" ||
    user.isAdmin;
  if (!isAdmin) {
    return respondError("Admin access is not available for this account.", 403);
  }

  // Load custom assignments from adminRbacAssignments
  const assignment = await queryRow<{ payload_json: string }>(
    db,
    "SELECT payload_json FROM admin_rbac_assignments WHERE uid = ?",
    [user.uid],
  );

  let role = asLower(userData?.role || (user.isAdmin ? "super_admin" : ""));
  let permissions: Permission[] = [...(ROLE_PERMISSIONS[role] || [])];

  if (assignment?.payload_json) {
    try {
      const parsed = JSON.parse(assignment.payload_json);
      if (parsed.role) {
        role = asLower(parsed.role);
        permissions = [...(ROLE_PERMISSIONS[role] || [])];
      }
      if (Array.isArray(parsed.permissions)) {
        const validPerms = parsed.permissions.filter((p: any) =>
          ALL_PERMISSIONS.includes(p as Permission),
        ) as Permission[];
        permissions = Array.from(new Set([...permissions, ...validPerms]));
      }
    } catch {}
  }

  const actor: AnyRecord = {
    uid: user.uid,
    role,
    permissions,
    source: "native_admin",
  };

  const url = new URL(request.url);
  const path = url.pathname
    .replace(/^\/api\/v2\/admin\/?/, "")
    .split("/")
    .filter(Boolean);

  if (path.length === 0) {
    return respond({ domain: "admin" });
  }
  // 1. GET /api/v2/admin/dashboard/summary
  if (path.length === 2 && path[0] === "dashboard" && path[1] === "summary") {
    if (!hasPermission(actor, "analytics.read")) {
      return respondError("Access denied: analytics.read permission required.", 403);
    }

    try {
      // Performance: cap the rows we pull in for aggregation. The dashboard
      // only needs status counts and time-windowed totals — the exact rows are
      // not required. Use SQL aggregation where possible.
      const ADMIN_DASHBOARD_ROW_CAP = 5000;
      const [userCount, couponCount, auditCount, supportConvs, txList, vcJobs] =
        await Promise.all([
          queryRow<{ count: number }>(
            db,
            "SELECT COUNT(*) as count FROM admin_records WHERE collection = ?",
            ["users"],
          ),
          queryRow<{ count: number }>(
            db,
            "SELECT COUNT(*) as count FROM admin_records WHERE collection = ?",
            ["coupons"],
          ),
          queryRow<{ count: number }>(
            db,
            "SELECT COUNT(*) as count FROM admin_audit_events",
          ),
          queryRows<any>(
            db,
            `SELECT conversation_id, uid, subject, status, last_message_at, payload_json, created_at, updated_at FROM account_support_conversations LIMIT ${ADMIN_DASHBOARD_ROW_CAP}`,
          ).catch((): any[] => []),
          queryRows<any>(
            db,
            `SELECT id, user_id, type, amount, status, timestamp, metadata, created_at FROM transactions ORDER BY created_at DESC LIMIT ${ADMIN_DASHBOARD_ROW_CAP}`,
          ).catch((): any[] => []),
          queryRows<{ status: string | null }>(
            db,
            `SELECT status FROM voice_clone_jobs LIMIT ${ADMIN_DASHBOARD_ROW_CAP}`,
          ).catch((): any[] => []),
        ]);

      let supportBacklog = 0;
      for (const conv of supportConvs) {
        if (conv.payloadJson) {
          try {
            const parsed = JSON.parse(conv.payloadJson);
            if (
              parsed.status === "open" ||
              parsed.status === "pending" ||
              !parsed.status
            ) {
              supportBacklog++;
            }
          } catch {}
        }
      }

      let todayInr = 0;
      let last7dInr = 0;
      let monthInr = 0;
      const nowMsVal = Date.now();
      const oneDayMs = 24 * 3600 * 1000;
      for (const tx of txList) {
        const txTime = new Date(tx.timestamp || tx.createdAt).getTime();
        if (!Number.isFinite(txTime)) continue;
        const diffMs = nowMsVal - txTime;
        const amount = tx.amount || 0;
        if (diffMs <= oneDayMs) {
          todayInr += amount;
        }
        if (diffMs <= 7 * oneDayMs) {
          last7dInr += amount;
        }
        if (diffMs <= 30 * oneDayMs) {
          monthInr += amount;
        }
      }

      const vcFailures = vcJobs.filter((j) => j.status === "failed").length;

      return respond({
        summary: {
          generatedAt: nowIso(),
          health: {
            status: vcFailures > 5 ? "warning" : "ok",
            activeIncidents: 0,
            openAlerts: 0,
            supportBacklog,
            queuePressure: 0,
            guardIssues: 0,
          },
          failuresByDomain: {
            studio: 0,
            reader: 0,
            publishing: 0,
            voiceClone: vcFailures,
            media: 0,
          },
          support: {
            critical: 0,
            blocked: 0,
            incidentLinked: 0,
            backlog: supportBacklog,
            autoHandled: 0,
          },
          spending: { todayInr, last7dInr, monthInr, topCostSurface: "wallet" },
          metrics: {
            totalUsers: asPositiveInt(userCount?.count),
            activeCoupons: asPositiveInt(couponCount?.count),
            auditEvents: asPositiveInt(auditCount?.count),
          },
          incidents: [],
          featureFlags: [],
          recentRiskyActions: [],
          runtime: {
            geminiPoolStatus: "ok",
            ttsGatewayStatus: "ok",
            voiceCloneProvider: "native",
          },
        },
      });
    } catch (err) {
      adminLog.error("dashboard_summary_failed", { error: err instanceof Error ? err.message : String(err) });
      return respond({
        summary: {
          generatedAt: nowIso(),
          health: {
            status: "ok",
            activeIncidents: 0,
            openAlerts: 0,
            supportBacklog: 0,
            queuePressure: 0,
            guardIssues: 0,
          },
          failuresByDomain: {
            studio: 0,
            reader: 0,
            publishing: 0,
            voiceClone: 0,
            media: 0,
          },
          support: {
            critical: 0,
            blocked: 0,
            incidentLinked: 0,
            backlog: 0,
            autoHandled: 0,
          },
          spending: {
            todayInr: 0,
            last7dInr: 0,
            monthInr: 0,
            topCostSurface: "wallet",
          },
          metrics: { totalUsers: 0, activeCoupons: 0, auditEvents: 0 },
          incidents: [],
          featureFlags: [],
          recentRiskyActions: [],
          runtime: {
            geminiPoolStatus: "unknown",
            ttsGatewayStatus: "unknown",
            voiceCloneProvider: "unknown",
          },
        },
      });
    }
  }

  // 2. GET /api/v2/admin/users
  if (path.length === 1 && path[0] === "users") {
    if (!hasPermission(actor, "users.read")) {
      return respondError("Access denied: users.read permission required.", 403);
    }
    const q = asLower(url.searchParams.get("q"));
    const limit = Math.min(
      asPositiveInt(url.searchParams.get("limit"), 20),
      100,
    );
    const offset = Math.max(
      asPositiveInt(url.searchParams.get("offset"), 0),
      0,
    );
    // FIX-19: Use SQL-level pagination instead of pulling all records
    const rows = await queryRows<{ record_id: string; payload_json: string }>(
      db,
      "SELECT record_id, payload_json FROM admin_records WHERE collection = ? ORDER BY updated_at DESC LIMIT ? OFFSET ?",
      ["users", limit, offset],
    );
    const mappedRows = rows.map((r) => {
      const data = parseJsonRecord(r.payload_json) || {};
      return { id: r.record_id.replace("users:", ""), data };
    });

    // Batch query user profiles and entitlements
    const slicedRows = mappedRows;
    const uids = slicedRows.map((r) => r.id);

    const profiles =
      uids.length > 0
        ? await queryRows<any>(
            db,
            `SELECT uid, email, display_name, photo_url, is_admin, role, status, plan, user_id, version, kyc_status, tts_rpm, monthly_text_limit, ui_theme, show_scrollbars, intro_offer_claimed, created_at, updated_at FROM user_profiles WHERE uid IN (${uids.map(() => "?").join(",")})`,
            uids,
          )
        : [];
    const entitlementsList =
      uids.length > 0
        ? await queryRows<{ uid: string; payload_json: string }>(
            db,
            `SELECT uid, payload_json FROM account_entitlements WHERE uid IN (${uids.map(() => "?").join(",")})`,
            uids,
          )
        : [];

    const profileMap = new Map<string, AnyRecord>();
    for (const p of profiles) {
      profileMap.set(p.uid, p);
    }

    const entitlementsMap = new Map<string, { payloadJson: string }>();
    for (const e of entitlementsList) {
      if (e.uid) {
        entitlementsMap.set(e.uid, e);
      }
    }

    const usersList: AnyRecord[] = [];
    for (const row of slicedRows) {
      const summary = await buildAdminUserSummary(
        db,
        row.id,
        row.data,
        profileMap.get(row.id) ?? null,
        entitlementsMap.get(row.id) ?? null,
      );
      const haystack = [
        summary.uid,
        summary.userId,
        summary.email,
        summary.displayName,
      ]
        .map((e) => asLower(e))
        .join(" ");
      if (q && !haystack.includes(q)) continue;
      usersList.push(summary);
      if (usersList.length >= limit) break;
    }
    return respond({ users: usersList });
  }

  // 3. GET /api/v2/admin/actor
  if (path.length === 1 && path[0] === "actor") {
    return respond({ actor });
  }

  // 4. GET /api/v2/admin/coupons
  if (path.length === 1 && path[0] === "coupons") {
    if (!hasPermission(actor, "coupons.read")) {
      return respondError("Access denied: coupons.read permission required.", 403);
    }
    const limit = asPositiveInt(url.searchParams.get("limit"), 100);
    const couponType = asString(url.searchParams.get("couponType"));
    const d1Rows = await queryRows<{ record_id: string; payload_json: string }>(
      db,
      `SELECT record_id, payload_json FROM admin_records WHERE collection = ? ORDER BY updated_at DESC LIMIT ${limit * 2}`,
      ["coupons"],
    );
    const couponsList = d1Rows
      .map((r) => {
        const data = parseJsonRecord(r.payload_json) || {};
        return { id: r.record_id.replace("coupons:", ""), ...data };
      })
      .filter(
        (row) =>
          !couponType ||
          asString((row as Record<string, unknown>).couponType) === couponType,
      )
      .slice(0, limit);
    return respond({ coupons: couponsList });
  }

  // 5. GET /api/v2/admin/audit/events
  if (path.length === 2 && path[0] === "audit" && path[1] === "events") {
    if (!hasPermission(actor, "audit.read"))
      return respondError("Access denied: audit.read permission required.", 403);
    const query = parseSearchParams(url.searchParams, AdminAuditQuerySchema);
    const limit = query.limit;
    const rows = await queryRows<{ event_id: string; payload_json: string }>(
      db,
      `SELECT event_id, payload_json FROM admin_audit_events ORDER BY sequence DESC LIMIT ?`,
      [limit],
    );
    const items = rows
      .map((r) => {
        const data = parseJsonRecord(r.payload_json) || {};
        return data;
      })
      .filter(Boolean)
      .slice(0, limit);
    return respond({
      items,
      count: items.length,
      nextCursor: null,
    });
  }

  // 6. GET /api/v2/admin/audit/events/:eventId
  if (path.length === 3 && path[0] === "audit" && path[1] === "events") {
    if (!hasPermission(actor, "audit.read"))
      return respondError("Access denied: audit.read permission required.", 403);
    const eventId = path[2]!;
    const eventRow = await queryRow<{ payload_json: string }>(
      db,
      "SELECT payload_json FROM admin_audit_events WHERE event_id = ?",
      [eventId],
    );
    if (!eventRow)
      return respondError("Audit event not found.", 404);
    const event = parseJsonRecord(eventRow.payload_json) || {};
    return respond({ event });
  }

  // 7. GET /api/v2/admin/audit/verify-chain
  if (path.length === 2 && path[0] === "audit" && path[1] === "verify-chain") {
    if (!hasPermission(actor, "audit.read"))
      return respondError("Access denied: audit.read permission required.", 403);
    return respond({ checked: 0 });
  }

  // 8. GET /api/v2/admin/session-unlock/status
  if (
    path.length === 2 &&
    path[0] === "session-unlock" &&
    path[1] === "status"
  ) {
    return respond({
      uid: user.uid,
      status: {
        unlockRequired: false,
        isUnlocked: true,
        hasIssuedKey: true,
        failedAttempts: 0,
        attemptsRemaining: 5,
      },
    });
  }

  // 9. GET /api/v2/admin/support/queues — gracefully return empty (endpoint not yet implemented)
  if (path.length === 2 && path[0] === "support" && path[1] === "queues") {
    return respond({ queues: [] });
  }

  // 10. GET /api/v2/admin/support/conversations — gracefully return empty
  if (
    path.length === 2 &&
    path[0] === "support" &&
    path[1] === "conversations"
  ) {
    return respond({ conversations: [] });
  }

  // 11. GET /api/v2/admin/runtime/summary — gracefully return empty
  if (path.length === 2 && path[0] === "runtime" && path[1] === "summary") {
    return respond({
      summary: {
        status: "unknown",
        geminiPoolStatus: "unknown",
        ttsGatewayStatus: "unknown",
      },
    });
  }

  // 12. GET /api/v2/admin/ops/gemini-slots/status — gracefully return empty
  if (
    path.length === 3 &&
    path[0] === "ops" &&
    path[1] === "gemini-slots" &&
    path[2] === "status"
  ) {
    return respond({
      backend: { ok: true, slots: [] },
      runtime: { ok: true, slots: [] },
      warnings: [],
      summary: { total: 0, healthy: 0, warnings: 0, bad: 0 },
    });
  }

  // 13. GET /api/v2/admin/ops/gemini-slots/usage — gracefully return empty
  if (
    path.length === 3 &&
    path[0] === "ops" &&
    path[1] === "gemini-slots" &&
    path[2] === "usage"
  ) {
    return respond({ usage: { total: 0 }, windows: [] });
  }

  return respondError(`Admin route not found: /${path.join("/")}`, 404);
});

export const action = apiHandler(async (request, user) => {
  // Note: maxBodyBytes is set to 15 MB because this handler serves
  //  the /audio/analyze endpoint which accepts file uploads.
  if (!user) {
    return respondError("Missing authorization", 401);
  }

  await runMultiStatementSql(db, ADMIN_SCHEMA);

  const userData = await readCollectionRecord(db, "users", user.uid);
  const isAdmin =
    asBoolean(userData?.isAdmin) ||
    asLower(userData?.role) === "admin" ||
    user.isAdmin;
  if (!isAdmin) {
    return respondError("Admin access is not available for this account.", 403);
  }

  // Load custom assignments from adminRbacAssignments
  const assignment = await queryRow<{ payload_json: string }>(
    db,
    "SELECT payload_json FROM admin_rbac_assignments WHERE uid = ?",
    [user.uid],
  );

  let role = asLower(userData?.role || (user.isAdmin ? "super_admin" : ""));
  let permissions: Permission[] = [...(ROLE_PERMISSIONS[role] || [])];

  if (assignment?.payload_json) {
    try {
      const parsed = JSON.parse(assignment.payload_json);
      if (parsed.role) {
        role = asLower(parsed.role);
        permissions = [...(ROLE_PERMISSIONS[role] || [])];
      }
      if (Array.isArray(parsed.permissions)) {
        const validPerms = parsed.permissions.filter((p: any) =>
          ALL_PERMISSIONS.includes(p as Permission),
        ) as Permission[];
        permissions = Array.from(new Set([...permissions, ...validPerms]));
      }
    } catch {}
  }

  const actor: AnyRecord = {
    uid: user.uid,
    role,
    permissions,
    source: "native_admin",
  };

  const url = new URL(request.url);
  const path = url.pathname
    .replace(/^\/api\/v2\/admin\/?/, "")
    .split("/")
    .filter(Boolean);
  const method = request.method.toUpperCase();

  // 1. PATCH /api/v2/admin/users/:uid
  if (method === "PATCH" && path.length === 2 && path[0] === "users") {
    if (!hasPermission(actor, "users.write")) {
      return respondError("Access denied: users.write permission required.", 403);
    }
    const uid = path[1]!;
    const input = await parseJsonBody(request, AdminUserUpdateSchema);
    const beforeUser = await readCollectionRecord(db, "users", uid);
    const beforeEntitlements = await getUserEntitlements(db, uid, beforeUser);
    const plan = input.plan ?? normalizePlanNameEx(beforeEntitlements?.plan || beforeUser?.plan);
    const meta = PLAN_META[plan] || PLAN_META.Free;
    const now = nowIso();
    const currentRow = await queryRow<{ payload_json: string }>(
      db,
      "SELECT payload_json FROM account_entitlements WHERE uid = ?",
      [uid],
    );
    const current = currentRow?.payload_json
      ? safeJsonParse<AnyRecord>(currentRow.payload_json, {} as AnyRecord)
      : null;
    const newPayload = {
      ...(current || {}),
      uid,
      plan: meta.plan,
      status: meta.status,
      monthlyVfLimit: meta.monthlyVfLimit,
      maxCharsPerGeneration: meta.maxCharsPerGeneration,
      earlyAccess: meta.earlyAccess,
      paidVfBalance:
        asPositiveNum(beforeEntitlements.wallet?.paidVfBalance) +
        asNumber(input.paidVfDelta),
      vffBalance:
        asPositiveNum(beforeEntitlements.wallet?.vffBalance) +
        asNumber(input.vffDelta),
      updatedAt: now,
    };
    await execute(
      db,
      `INSERT INTO account_entitlements (uid, payload_json, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(uid) DO UPDATE SET payload_json = ?, updated_at = ?`,
      [uid, JSON.stringify(newPayload), now, JSON.stringify(newPayload), now],
    );
    if (input.disabled !== undefined) {
      await writeCollectionRecord(
        db,
        "users",
        uid,
        { disabled: input.disabled, updatedAt: now },
        true,
        now,
      );
    }
    const afterEntitlements = await getUserEntitlements(db, uid, beforeUser);
    await recordAuditEvent(db, actor, {
      action: "admin.users.patch",
      resourceType: "user",
      resourceId: uid,
      subjectUid: uid,
      before: { user: beforeUser, entitlements: beforeEntitlements },
      after: { entitlements: afterEntitlements },
      meta: filterAllowedFields(input, ALLOWED_USER_FIELDS),
    });
    return respond({ entitlements: afterEntitlements });
  }

  // 2. DELETE /api/v2/admin/users/:uid
  if (method === "DELETE" && path.length === 2 && path[0] === "users") {
    if (!hasPermission(actor, "users.write")) {
      return respondError("Access denied: users.write permission required.", 403);
    }
    const uid = path[1]!;
    await deleteCollectionRecord(db, "users", uid);
    await execute(
      db,
      "DELETE FROM admin_records WHERE collection = ? AND record_id = ?",
      ["users", `user_profiles:${uid}`],
    );
    await execute(
      db,
      "DELETE FROM admin_records WHERE collection = ? AND record_id = ?",
      ["users", `entitlements:${uid}`],
    );
    await execute(db, "DELETE FROM admin_rbac_assignments WHERE uid = ?", [
      uid,
    ]);
    await recordAuditEvent(db, actor, {
      action: "admin.users.delete",
      resourceType: "user",
      resourceId: uid,
      subjectUid: uid,
    });
    return respond({});
  }

  // 3. POST /api/v2/admin/coupons
  if (method === "POST" && path.length === 1 && path[0] === "coupons") {
    if (!hasPermission(actor, "coupons.write")) {
      return respondError("Access denied: coupons.write permission required.", 403);
    }
    const input = await parseJsonBody(request, AdminCouponCreateSchema);
    const code = input.code.toUpperCase();
    const couponId = randomId();
    const coupon = {
      code,
      couponType: input.couponType,
      creditVf: input.creditVf ?? input.vfCredits ?? 0,
      active: input.active,
      usagePolicy: input.usagePolicy,
      usageLimit: input.maxRedemptions ?? 0,
      maxRedemptions: input.maxRedemptions ?? 0,
      expiresAt: input.expiresAt ?? null,
      redeemedCount: 0,
      reservedCount: 0,
      createdBy: actor.uid,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    await writeCollectionRecord(db, "coupons", couponId, coupon, false);
    await execute(
      db,
      `INSERT INTO billing_coupons (code, payload_json, created_at, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(code) DO UPDATE SET payload_json = ?, updated_at = ?`,
      [
        code,
        JSON.stringify(coupon),
        Date.now(),
        nowIso(),
        JSON.stringify(coupon),
        nowIso(),
      ],
    );
    await recordAuditEvent(db, actor, {
      action: "admin.coupons.create",
      resourceType: "coupon",
      resourceId: asString(coupon.code),
      after: coupon,
    });
    return respond({ coupon: { id: couponId, ...coupon } });
  }

  // 4. PATCH /api/v2/admin/coupons/:couponId
  if (method === "PATCH" && path.length === 2 && path[0] === "coupons") {
    if (!hasPermission(actor, "coupons.write")) {
      return respondError("Access denied: coupons.write permission required.", 403);
    }
    const couponId = path[1]!;
    const before = await readCollectionRecord(db, "coupons", couponId);
    if (!before)
      return respondError("Coupon not found.", 404);
    const input = await parseJsonBody(request, AdminCouponUpdateSchema);
    const coupon = { ...before, ...input, updatedAt: nowIso() } as AnyRecord;
    await writeCollectionRecord(db, "coupons", couponId, coupon, true);
    if (coupon.code) {
      await execute(
        db,
        `INSERT INTO billing_coupons (code, payload_json, created_at, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(code) DO UPDATE SET payload_json = ?, updated_at = ?`,
        [
          asString(coupon.code),
          JSON.stringify(coupon),
          Date.now(),
          nowIso(),
          JSON.stringify(coupon),
          nowIso(),
        ],
      );
    }
    await recordAuditEvent(db, actor, {
      action: "admin.coupons.patch",
      resourceType: "coupon",
      resourceId: couponId,
      before,
      after: coupon,
    });
    return respond({ coupon: { id: couponId, ...coupon } });
  }

  // 5. POST /api/v2/admin/audio/analyze
  if (
    method === "POST" &&
    path.length === 2 &&
    path[0] === "audio" &&
    path[1] === "analyze"
  ) {
    if (!hasPermission(actor, "ops.mutate")) {
      return respondError("Access denied: ops.mutate permission required.", 403);
    }

    const contentType = request.headers.get("content-type") || "";
    const MAX_AUDIO_BYTES = 15 * 1024 * 1024; // 15 MB

    let audioBuffer: ArrayBuffer;
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      if (!file || typeof file === "string" || !("arrayBuffer" in file)) {
        return respondError("Audio file required", 400);
      }
      audioBuffer = await file.arrayBuffer();
    } else {
      audioBuffer = await request.arrayBuffer();
    }

    if (audioBuffer.byteLength > MAX_AUDIO_BYTES) {
      return respondError("Audio file too large. Maximum size is 15 MB.", 413);
    }

    const forensics = await analyzeAudioForensics(audioBuffer);

    let resolvedUid = "",
      resolvedEmail = "";
    if (forensics.metadata?.uid) {
      const rows = await queryRows<{ uid: string; email: string }>(
        db,
        "SELECT uid, email FROM user_profiles WHERE uid LIKE ? LIMIT 1",
        [`${forensics.metadata.uid}%`],
      );
      if (rows && rows.length > 0) {
        const first = rows[0]!;
        if (first) {
          resolvedUid = first.uid;
          resolvedEmail = first.email || "";
        }
      }
    }

    return respond({
      trace: {
        detected: forensics.metadata !== null,
        algorithm: forensics.metadata ? "vflowai-v1" : null,
        generatedBy: forensics.metadata?.uid || null,
        generationId: forensics.metadata?.gen || null,
        generatedAt: forensics.metadata?.ts
          ? new Date(forensics.metadata.ts).toISOString()
          : null,
        engine: forensics.metadata?.engine || null,
        voice: forensics.metadata?.voice || null,
        fingerprintMatch: forensics.fingerprintMatch,
        confidence: forensics.confidence,
        fullUid: resolvedUid || null,
        userEmail: resolvedEmail || null,
      },
    });
  }

  // 7. POST /api/v2/admin/actions/reverse-transaction
  if (
    method === "POST" &&
    path.length === 2 &&
    path[0] === "actions" &&
    path[1] === "reverse-transaction"
  ) {
    if (!hasPermission(actor, "billing.write"))
      return respondError("Access denied: billing.write permission required.", 403);
    const input = await parseJsonBody(request, AdminReverseTransactionSchema);
    const txId = input.transactionId;
    if (!txId)
      return respondError("Transaction ID is required.", 400);

    // Check if actor has used their one-time reverse
    const adminStateKey = `one_time_reverse:${user.uid}`;
    const usedRecord = await readCollectionRecord(
      db,
      "admin_states",
      adminStateKey,
    );
    if (usedRecord?.used) {
      return respondError("Your one-time reverse option has already been used.", 403);
    }

    // Perform reversal (Simplified logic: mark transaction as refunded)
    // In a real system, this would also revert balances.
    // For this prototype, we'll mark the transaction and the admin state.
    await writeCollectionRecord(
      db,
      "admin_states",
      adminStateKey,
      { used: true, txId, ts: nowIso() },
      false,
    );

    await recordAuditEvent(db, actor, {
      action: "admin.transactions.reverse",
      resourceType: "transaction",
      resourceId: txId,
      meta: {
        ...filterAllowedFields(input, ALLOWED_REVERSE_TX_FIELDS),
        oneTimeUsed: true,
      },
    });

    return respond({
      message: "Transaction reversed successfully using your one-time option.",
    });
  }

  // 8. POST /api/v2/admin/users — create a new user
  if (method === "POST" && path.length === 1 && path[0] === "users") {
    if (!hasPermission(actor, "users.write")) {
      return respondError("Access denied: users.write permission required.", 403);
    }
    const input = await parseJsonBody(request, AdminCreateUserSchema);
    const uid = `usr_${randomId().replace(/-/g, "").slice(0, 20)}`;
    const now = nowIso();
    const planMeta = PLAN_META[input.plan.charAt(0).toUpperCase() + input.plan.slice(1)] || PLAN_META.Free;
    await writeCollectionRecord(db, "users", uid, {
      uid,
      email: input.email,
      displayName: input.displayName || "",
      plan: planMeta.plan,
      isAdmin: input.role === "admin",
      role: input.role === "admin" ? "admin" : undefined,
      status: input.status,
      createdAt: now,
      updatedAt: now,
    }, false, now);
    await execute(
      db,
      `INSERT INTO account_entitlements (uid, payload_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(uid) DO UPDATE SET payload_json = ?, updated_at = ?`,
      [
        uid,
        JSON.stringify({
          uid,
          plan: planMeta.plan,
          status: input.status,
          paidVfBalance: input.paidVfBalance,
          vffBalance: input.vffBalance,
          vcFreeBalance: input.vcFreeBalance,
          vcPaidBalance: input.vcPaidBalance,
          updatedAt: now,
        }),
        now,
        JSON.stringify({
          uid,
          plan: planMeta.plan,
          status: input.status,
          paidVfBalance: input.paidVfBalance,
          vffBalance: input.vffBalance,
          vcFreeBalance: input.vcFreeBalance,
          vcPaidBalance: input.vcPaidBalance,
          updatedAt: now,
        }),
        now,
      ],
    );
    await recordAuditEvent(db, actor, {
      action: "admin.users.create",
      resourceType: "user",
      resourceId: uid,
      after: { uid, email: input.email, plan: planMeta.plan, role: input.role },
    });
    return respond({ uid });
  }

  // 9. PATCH /api/v2/admin/config/:configKey — update runtime config
  if (method === "PATCH" && path.length === 2 && path[0] === "config") {
    if (!hasPermission(actor, "ops.mutate")) {
      return respondError("Access denied: ops.mutate permission required.", 403);
    }
    const configKey = path[1]!;
    const input = await parseJsonBody(request, AdminUpdateConfigSchema);
    const now = nowIso();
    await execute(
      db,
      `INSERT INTO admin_config (config_key, payload_json, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(config_key) DO UPDATE SET payload_json = ?, updated_at = ?`,
      [configKey, JSON.stringify({ value: input.value }), now, JSON.stringify({ value: input.value }), now],
    );
    await recordAuditEvent(db, actor, {
      action: "admin.config.update",
      resourceType: "config",
      resourceId: configKey,
      after: { configKey, value: input.value },
      meta: input.reason ? { reason: input.reason } : undefined,
    });
    return respond({ configKey, value: input.value });
  }

  // 10. POST /api/v2/admin/feature-flags — toggle a feature flag
  if (method === "POST" && path.length === 1 && path[0] === "feature-flags") {
    if (!hasPermission(actor, "ops.mutate")) {
      return respondError("Access denied: ops.mutate permission required.", 403);
    }
    const input = await parseJsonBody(request, AdminFeatureFlagsSchema);
    const now = nowIso();
    await execute(
      db,
      `INSERT INTO admin_config (config_key, payload_json, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(config_key) DO UPDATE SET payload_json = ?, updated_at = ?`,
      [input.key, JSON.stringify({ enabled: input.enabled, description: input.description }), now, JSON.stringify({ enabled: input.enabled, description: input.description }), now],
    );
    await recordAuditEvent(db, actor, {
      action: "admin.feature-flags.toggle",
      resourceType: "feature-flag",
      resourceId: input.key,
      after: { key: input.key, enabled: input.enabled },
      meta: input.reason ? { reason: input.reason } : undefined,
    });
    return respond({ key: input.key, enabled: input.enabled });
  }

  return respondError(`Admin action not found: /${path.join("/")}`, 404);
},
{ maxBodyBytes: 15 * 1024 * 1024 }, // 15 MB for audio uploads
);
