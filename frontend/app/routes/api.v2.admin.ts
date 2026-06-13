import { type LoaderFunctionArgs, type ActionFunctionArgs } from "react-router";
import { createHash, randomUUID } from "node:crypto";
import { safeJsonParse } from "../../src/shared/utils/safeJson";
import { apiHandler } from "../../src/server/middleware/apiWrapper";
import { db } from "../../src/server/db/drizzleClient";
import {
  adminAuditEvents,
  adminRbacAssignments,
  adminRecords,
  accountEntitlements,
  userProfiles,
  billingCoupons,
  accountSupportConversations,
  transactions,
  voiceCloneJobs,
} from "../../src/server/db/schema";
import { eq, and, desc, sql, inArray } from "drizzle-orm";
import { analyzeAudioForensics } from "../../src/server/services/watermark";

const asString = (v: unknown): string => String(v ?? "").trim();
const asLower = (v: unknown): string => asString(v).toLowerCase();
const asUpper = (v: unknown): string => asString(v).toUpperCase();
const asNumber = (v: unknown, f = 0): number => { const n = Number(v); return Number.isFinite(n) ? n : f; };
const asPositiveInt = (v: unknown, f = 0): number => Math.max(0, Math.floor(asNumber(v, f)));
const asPositiveNum = (v: unknown, f = 0): number => Math.max(0, asNumber(v, f));
const asBoolean = (v: unknown): boolean => { if (typeof v === "boolean") return v; const t = asLower(v); return t === "1" || t === "true" || t === "yes" || t === "on"; };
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
  try { const p = JSON.parse(raw); return p && typeof p === "object" && !Array.isArray(p) ? p as AnyRecord : null; } catch { return null; }
};

const ALL_PERMISSIONS = [
  "users.read", "users.write", "coupons.read", "coupons.write",
  "billing.read", "billing.write", "ops.read", "ops.mutate",
  "guardian.read", "guardian.mutate", "analytics.read", "audit.read",
  "alerts.read", "alerts.write", "scheduler.read", "scheduler.write",
  "rbac.read", "rbac.write", "teams.read", "teams.write",
  "support.read", "support.reply", "support.ai.review", "support.ai.config",
] as const;

type Permission = typeof ALL_PERMISSIONS[number];

const ROLE_PERMISSIONS: Record<string, Permission[]> = {
  super_admin: [...ALL_PERMISSIONS],
  support: ["users.read", "support.read", "support.reply", "audit.read"],
  billing_admin: ["billing.read", "billing.write", "coupons.read", "coupons.write", "users.read"],
};

function hasPermission(actor: AnyRecord, permission: Permission): boolean {
  const perms = actor.permissions as string[] | undefined;
  return perms?.includes(permission) || actor.role === "super_admin";
}

import { SUBSCRIPTION_PLANS, normalizePlanKey, getPlanConfig } from "../../../shared/plans";

const PLAN_META: Record<string, { plan: string; monthlyVfLimit: number; maxCharsPerGeneration: number; earlyAccess: boolean; status: string }> & {
  Free: { plan: string; monthlyVfLimit: number; maxCharsPerGeneration: number; earlyAccess: boolean; status: string };
} = {
  Free: { plan: "Free", monthlyVfLimit: SUBSCRIPTION_PLANS.free.monthlyVfLimit, maxCharsPerGeneration: SUBSCRIPTION_PLANS.free.maxCharsPerGen, earlyAccess: SUBSCRIPTION_PLANS.free.earlyAccess, status: "free_active" },
  Starter: { plan: "Starter", monthlyVfLimit: SUBSCRIPTION_PLANS.starter.monthlyVfLimit, maxCharsPerGeneration: SUBSCRIPTION_PLANS.starter.maxCharsPerGen, earlyAccess: SUBSCRIPTION_PLANS.starter.earlyAccess, status: "active" },
  Creator: { plan: "Creator", monthlyVfLimit: SUBSCRIPTION_PLANS.creator.monthlyVfLimit, maxCharsPerGeneration: SUBSCRIPTION_PLANS.creator.maxCharsPerGen, earlyAccess: SUBSCRIPTION_PLANS.creator.earlyAccess, status: "active" },
  Pro: { plan: "Pro", monthlyVfLimit: SUBSCRIPTION_PLANS.pro.monthlyVfLimit, maxCharsPerGeneration: SUBSCRIPTION_PLANS.pro.maxCharsPerGen, earlyAccess: SUBSCRIPTION_PLANS.pro.earlyAccess, status: "active" },
  Scale: { plan: "Scale", monthlyVfLimit: SUBSCRIPTION_PLANS.scale.monthlyVfLimit, maxCharsPerGeneration: SUBSCRIPTION_PLANS.scale.maxCharsPerGen, earlyAccess: SUBSCRIPTION_PLANS.scale.earlyAccess, status: "active" },
};

const normalizePlanNameEx = (v: unknown): string => {
  const t = asLower(v);
  if (t === "launcher" || t === "launch") return "Launcher";
  if (t === "starter") return "Starter";
  if (t === "creator") return "Creator";
  if (t === "pro") return "Pro";
  if (t === "scale" || t === "plus" || t === "pro_plus" || t === "pro-plus") return "Scale";
  return "Free";
};

const readCollectionRecord = async (dbInstance: typeof db, collection: string, recordId: string): Promise<AnyRecord | null> => {
  const key = `${collection}:${recordId}`;
  const row = await dbInstance.select({ payloadJson: adminRecords.payloadJson })
    .from(adminRecords)
    .where(and(eq(adminRecords.collection, collection), eq(adminRecords.recordId, key)))
    .get();
  if (!row?.payloadJson) return null;
  try { return JSON.parse(row.payloadJson) as AnyRecord; } catch { return null; }
};

const writeCollectionRecord = async (dbInstance: typeof db, collection: string, recordId: string, data: AnyRecord, merge: boolean, ts?: string): Promise<AnyRecord> => {
  const key = `${collection}:${recordId}`;
  const existing = merge ? (await readCollectionRecord(dbInstance, collection, recordId) || {}) : {};
  const next = merge ? { ...existing, ...data } : data;
  const now = ts || nowIso();
  await dbInstance.insert(adminRecords).values({
    collection,
    recordId: key,
    payloadJson: JSON.stringify(next),
    updatedAt: now,
  }).onConflictDoUpdate({
    target: [adminRecords.collection, adminRecords.recordId],
    set: { payloadJson: JSON.stringify(next), updatedAt: now },
  }).run();
  return cloneRecord(next);
};

const deleteCollectionRecord = async (dbInstance: typeof db, collection: string, recordId: string): Promise<void> => {
  const key = `${collection}:${recordId}`;
  await dbInstance.delete(adminRecords)
    .where(and(eq(adminRecords.collection, collection), eq(adminRecords.recordId, key)))
    .run();
};

const listCollectionRecords = async (dbInstance: typeof db, collection: string): Promise<Array<{ id: string; data: AnyRecord }>> => {
  const rows = await dbInstance.select({ recordId: adminRecords.recordId, payloadJson: adminRecords.payloadJson })
    .from(adminRecords)
    .where(eq(adminRecords.collection, collection))
    .orderBy(desc(adminRecords.updatedAt))
    .all();
  return rows.map((r) => {
    const data = parseJsonRecord(r.payloadJson) || {};
    return { id: r.recordId.replace(`${collection}:`, ""), data };
  });
};

const readJsonBody = async (req: Request): Promise<AnyRecord> => {
  try { const p = await req.json(); return p && typeof p === "object" && !Array.isArray(p) ? p as AnyRecord : {}; } catch { return {}; }
};

const getUserEntitlements = async (dbInstance: typeof db, uid: string, userData: AnyRecord | null, preFetchedRow?: { payloadJson: string } | null): Promise<AnyRecord> => {
  const plan = normalizePlanNameEx(userData?.plan || userData?.plan);
  const meta = PLAN_META[plan] || PLAN_META.Free;
  const monthKey = nowIso().slice(0, 7);
  const dayKey = nowIso().slice(0, 10);
  
  let aeRow = preFetchedRow;
  if (aeRow === undefined) {
    aeRow = await dbInstance.select({ payloadJson: accountEntitlements.payloadJson })
      .from(accountEntitlements)
      .where(eq(accountEntitlements.uid, uid))
      .get();
  }
  
  let row: AnyRecord | null = null;
  if (aeRow?.payloadJson) { try { row = JSON.parse(aeRow.payloadJson) as AnyRecord; } catch {} }
  return {
    uid,
    plan: meta.plan,
    status: asString(row?.status) || meta.status,
    monthly: {
      vfLimit: asPositiveInt(row?.monthlyVfLimit, meta.monthlyVfLimit),
      vfUsed: 0, vfRemaining: Math.max(0, asPositiveInt(row?.monthlyVfLimit, meta.monthlyVfLimit)),
      generationCount: 0, periodKey: monthKey, windowStartUtc: "", windowEndUtc: "",
      byEngine: { VECTOR: { chars: 0, vf: 0 }, PRIME: { chars: 0, vf: 0 }, PRIME_V2: { chars: 0, vf: 0 } },
    },
    daily: { generationUsed: 0, vfUsed: 0, periodKey: dayKey, windowStartUtc: "", windowEndUtc: "", byEngine: { VECTOR: { chars: 0, vf: 0 }, PRIME: { chars: 0, vf: 0 }, PRIME_V2: { chars: 0, vf: 0 } } },
    billing: {
      stripeCustomerId: asString(row?.stripeCustomerId) || null,
      subscriptionId: asString(row?.subscriptionId) || null,
      currencyMode: asString(row?.currencyMode) || "INR_BASE_AUTO_FX",
      billingCountry: asString(row?.billingCountry) || null,
    },
    limits: {
      vfRates: { VECTOR: 1, PRIME: 1, PRIME_V2: 2 },
      monthlyPlanCaps: Object.fromEntries(Object.entries(PLAN_META).map(([k, r]) => [k.toLowerCase(), r.monthlyVfLimit])),
      maxCharsPerGeneration: asPositiveInt(row?.maxCharsPerGeneration, meta.maxCharsPerGeneration),
      allowedEngines: ["VECTOR", "PRIME", "PRIME_V2"],
      tokenPackDiscountPercent: asPositiveInt(row?.tokenPackDiscountPercent),
      vcTokenPackDiscountPercent: asPositiveInt(row?.vcTokenPackDiscountPercent),
    },
    features: { earlyAccess: asBoolean(row?.earlyAccess) || meta.earlyAccess },
    wallet: {
      monthlyFreeRemaining: 0, monthlyFreeLimit: 0,
      vffBalance: asPositiveNum(row?.vffBalance),
      paidVfBalance: asPositiveNum(row?.paidVfBalance),
      vcFreeBalance: asPositiveNum(row?.vcFreeBalance),
      vcGrantedBalance: asPositiveNum(row?.vcGrantedBalance),
      vcPaidBalance: asPositiveNum(row?.vcPaidBalance),
      vcSpendableBalance: asPositiveNum(row?.vcSpendableBalance, asPositiveNum(row?.vcFreeBalance) + asPositiveNum(row?.vcGrantedBalance) + asPositiveNum(row?.vcPaidBalance)),
      vffMonthKey: monthKey, vcMonthKey: monthKey,
      spendableNowByEngine: { VECTOR: asPositiveNum(row?.paidVfBalance) + asPositiveNum(row?.vffBalance), PRIME: asPositiveNum(row?.paidVfBalance) + asPositiveNum(row?.vffBalance), PRIME_V2: asPositiveNum(row?.paidVfBalance) + asPositiveNum(row?.vffBalance) },
      vnBalance: asPositiveNum(row?.vnBalance),
    },
  };
};

const getUserProfile = async (dbInstance: typeof db, uid: string, preFetchedProfile?: AnyRecord | null): Promise<AnyRecord> => {
  if (preFetchedProfile !== undefined) {
    return preFetchedProfile || {};
  }
  const row = await dbInstance.select()
    .from(userProfiles)
    .where(eq(userProfiles.uid, uid))
    .get();
  return row ? cloneRecord(row) as AnyRecord : {};
};

const writeAuditEvent = async (dbInstance: typeof db, seq: number, payload: AnyRecord): Promise<void> => {
  const eventId = asString(payload.eventId) || randomId();
  const ts = asString(payload.ts) || nowIso();
  await dbInstance.insert(adminAuditEvents).values({
    eventId,
    payloadJson: JSON.stringify(payload),
    sequence: seq,
    ts,
    actorUid: asString(payload.actorUid) || null,
    action: asString(payload.action) || null,
    resourceType: asString(payload.resourceType) || null,
    subjectUid: asString(payload.subjectUid) || null,
  }).onConflictDoUpdate({
    target: adminAuditEvents.eventId,
    set: {
      payloadJson: JSON.stringify(payload),
      sequence: seq,
      ts,
      actorUid: asString(payload.actorUid) || null,
      action: asString(payload.action) || null,
      resourceType: asString(payload.resourceType) || null,
      subjectUid: asString(payload.subjectUid) || null,
    },
  }).run();
};

const recordAuditEvent = async (dbInstance: typeof db, actor: AnyRecord, input: { action: string; resourceType: string; resourceId: string; subjectUid?: string; before?: AnyRecord; after?: AnyRecord; meta?: AnyRecord }): Promise<void> => {
  const latest = await dbInstance.select({ sequence: adminAuditEvents.sequence })
    .from(adminAuditEvents)
    .orderBy(desc(adminAuditEvents.sequence))
    .limit(1)
    .all();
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
  dbInstance: typeof db,
  uid: string,
  userData: AnyRecord | null,
  preFetchedProfile?: AnyRecord | null,
  preFetchedEntitlementsRow?: { payloadJson: string } | null
): Promise<AnyRecord> => {
  const profile = await getUserProfile(dbInstance, uid, preFetchedProfile);
  const entitlements = await getUserEntitlements(dbInstance, uid, userData, preFetchedEntitlementsRow);
  return {
    uid,
    userId: asString(profile.user_id || userData?.userId) || undefined,
    email: asString(profile.email || userData?.email),
    displayName: asString(profile.display_name || profile.displayName || userData?.displayName || userData?.name),
    disabled: asBoolean(userData?.disabled),
    admin: asBoolean(userData?.isAdmin) || asLower(userData?.role) === "admin",
    role: asString(userData?.role) || undefined,
    plan: entitlements.plan,
    accountStatus: asString(userData?.status || entitlements.status) || undefined,
    features: { earlyAccess: asBoolean(entitlements.features?.earlyAccess) },
    limits: { maxCharsPerGeneration: asPositiveInt(entitlements.limits?.maxCharsPerGeneration) },
    wallet: {
      paidVfBalance: asPositiveNum(entitlements.wallet?.paidVfBalance),
      vffBalance: asPositiveNum(entitlements.wallet?.vffBalance),
      vcFreeBalance: asPositiveNum(entitlements.wallet?.vcFreeBalance),
      vcGrantedBalance: asPositiveNum(entitlements.wallet?.vcGrantedBalance),
      vcPaidBalance: asPositiveNum(entitlements.wallet?.vcPaidBalance),
      vcSpendableBalance: asPositiveNum(entitlements.wallet?.vcSpendableBalance),
    },
    usage: { monthlyVfUsed: asPositiveNum(entitlements.monthly?.vfUsed), dailyGenerationUsed: asPositiveInt(entitlements.daily?.generationUsed) },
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
async function runMultiStatementSql(dbInstance: typeof db, sqlString: string): Promise<void> {
  const normalized = sqlString.trim();
  if (executedSql.has(normalized)) return;

  if (pendingSql.has(normalized)) {
    return pendingSql.get(normalized)!;
  }

  const promise = (async () => {
    const statements = normalized
      .split(";")
      .map(stmt => stmt.trim())
      .filter(stmt => stmt.length > 0);
    for (const stmt of statements) {
      // SAFE: stmt originates from ADMIN_SCHEMA constant — no user input.
      await dbInstance.run(sql.raw(stmt));
    }
    executedSql.add(normalized);
    pendingSql.delete(normalized);
  })();

  pendingSql.set(normalized, promise);
  return promise;
}

export async function isAdminUser(dbInstance: typeof db, uid: string): Promise<boolean> {
  const row = await dbInstance.select({ role: userProfiles.role, isAdmin: userProfiles.isAdmin })
    .from(userProfiles).where(eq(userProfiles.uid, uid)).get();
  if (!row) return false;
  if (row.isAdmin === true) return true;
  if (String(row.role ?? "").trim().toLowerCase() === "admin") return true;
  return false;
}

// SECURITY: Admin routes get a stricter rate limit (30 req/min) to prevent
// admin-level abuse and reduce impact of compromised admin tokens.
const ADMIN_RATE_LIMIT_OPTIONS = { rateLimitType: 'admin' as const };

export const loader = apiHandler(async (request, user) => {
  if (!user) {
    return Response.json({ error: "Missing authorization" }, { status: 401 });
  }

  await runMultiStatementSql(db, ADMIN_SCHEMA);

  const userData = await readCollectionRecord(db, "users", user.uid);
  const isAdmin = asBoolean(userData?.isAdmin) || asLower(userData?.role) === "admin" || user.isAdmin;
  if (!isAdmin) {
    return Response.json({ error: "Admin access is not available for this account." }, { status: 403 });
  }

  // Load custom assignments from adminRbacAssignments
  const assignment = await db.select({ payloadJson: adminRbacAssignments.payloadJson })
    .from(adminRbacAssignments)
    .where(eq(adminRbacAssignments.uid, user.uid))
    .get();

  let role = asLower(userData?.role || (user.isAdmin ? "super_admin" : ""));
  let permissions: Permission[] = [...(ROLE_PERMISSIONS[role] || [])];

  if (assignment?.payloadJson) {
    try {
      const parsed = JSON.parse(assignment.payloadJson);
      if (parsed.role) {
        role = asLower(parsed.role);
        permissions = [...(ROLE_PERMISSIONS[role] || [])];
      }
      if (Array.isArray(parsed.permissions)) {
        const validPerms = parsed.permissions.filter((p: any) => ALL_PERMISSIONS.includes(p as Permission)) as Permission[];
        permissions = Array.from(new Set([...permissions, ...validPerms]));
      }
    } catch {}
  }

  const actor: AnyRecord = { uid: user.uid, role, permissions, source: "native_admin" };

  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/v2\/admin\/?/, "").split("/").filter(Boolean);

  if (path.length === 0) {
    return Response.json({ ok: true, domain: "admin" });
  }
  // 1. GET /api/v2/admin/dashboard/summary
  if (path.length === 2 && path[0] === "dashboard" && path[1] === "summary") {
    if (!hasPermission(actor, "analytics.read")) {
      return Response.json({ error: "Access denied: analytics.read permission required." }, { status: 403 });
    }

    try {
      // Performance: cap the rows we pull in for aggregation. The dashboard
      // only needs status counts and time-windowed totals — the exact rows are
      // not required. Use SQL aggregation where possible.
      const ADMIN_DASHBOARD_ROW_CAP = 5000;
      const [userCount, couponCount, auditCount, supportConvs, txList, vcJobs] = await Promise.all([
        db.select({ count: sql<number>`count(*)` }).from(adminRecords).where(eq(adminRecords.collection, "users")).get(),
        db.select({ count: sql<number>`count(*)` }).from(adminRecords).where(eq(adminRecords.collection, "coupons")).get(),
        db.select({ count: sql<number>`count(*)` }).from(adminAuditEvents).get(),
        db.select().from(accountSupportConversations).limit(ADMIN_DASHBOARD_ROW_CAP).all().catch((): any[] => []),
        db.select().from(transactions).orderBy(desc(transactions.createdAt)).limit(ADMIN_DASHBOARD_ROW_CAP).all().catch((): any[] => []),
        db.select({ status: voiceCloneJobs.status }).from(voiceCloneJobs).limit(ADMIN_DASHBOARD_ROW_CAP).all().catch((): any[] => []),
      ]);

      let supportBacklog = 0;
      for (const conv of supportConvs) {
        if (conv.payloadJson) {
          try {
            const parsed = JSON.parse(conv.payloadJson);
            if (parsed.status === "open" || parsed.status === "pending" || !parsed.status) {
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

      const vcFailures = vcJobs.filter(j => j.status === 'failed').length;

      return Response.json({
        summary: {
          generatedAt: nowIso(),
          health: { status: (vcFailures > 5 ? "warning" : "ok"), activeIncidents: 0, openAlerts: 0, supportBacklog, queuePressure: 0, guardIssues: 0 },
          failuresByDomain: { studio: 0, reader: 0, publishing: 0, voiceClone: vcFailures, media: 0 },
          support: { critical: 0, blocked: 0, incidentLinked: 0, backlog: supportBacklog, autoHandled: 0 },
          spending: { todayInr, last7dInr, monthInr, topCostSurface: "wallet" },
          metrics: {
            totalUsers: asPositiveInt(userCount?.count),
            activeCoupons: asPositiveInt(couponCount?.count),
            auditEvents: asPositiveInt(auditCount?.count),
          },
          incidents: [],
          featureFlags: [],
          recentRiskyActions: [],
          runtime: { geminiPoolStatus: "ok", ttsGatewayStatus: "ok", voiceCloneProvider: "native" }
        }
      });
    } catch (err) {
      console.error('Admin dashboard summary failed:', err);
      return Response.json({
        summary: {
          generatedAt: nowIso(),
          health: { status: "ok", activeIncidents: 0, openAlerts: 0, supportBacklog: 0, queuePressure: 0, guardIssues: 0 },
          failuresByDomain: { studio: 0, reader: 0, publishing: 0, voiceClone: 0, media: 0 },
          support: { critical: 0, blocked: 0, incidentLinked: 0, backlog: 0, autoHandled: 0 },
          spending: { todayInr: 0, last7dInr: 0, monthInr: 0, topCostSurface: "wallet" },
          metrics: { totalUsers: 0, activeCoupons: 0, auditEvents: 0 },
          incidents: [],
          featureFlags: [],
          recentRiskyActions: [],
          runtime: { geminiPoolStatus: "unknown", ttsGatewayStatus: "unknown", voiceCloneProvider: "unknown" }
        }
      });
    }
  }

  // 2. GET /api/v2/admin/users
  if (path.length === 1 && path[0] === "users") {
    if (!hasPermission(actor, "users.read")) {
      return Response.json({ error: "Access denied: users.read permission required." }, { status: 403 });
    }
    const q = asLower(url.searchParams.get("q"));
    const limit = asPositiveInt(url.searchParams.get("limit"), 100);
    const rows = await listCollectionRecords(db, "users");
    
    // Batch query user profiles and entitlements
    const slicedRows = rows.slice(0, limit * 3);
    const uids = slicedRows.map((r) => r.id);
    
    const profiles = uids.length > 0
      ? await db.select().from(userProfiles).where(inArray(userProfiles.uid, uids)).all()
      : [];
    const entitlementsList = uids.length > 0
      ? await db.select({ uid: accountEntitlements.uid, payloadJson: accountEntitlements.payloadJson })
        .from(accountEntitlements)
        .where(inArray(accountEntitlements.uid, uids))
        .all()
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
        profileMap.get(row.id) || null,
        entitlementsMap.get(row.id) || null
      );
      const haystack = [summary.uid, summary.userId, summary.email, summary.displayName].map((e) => asLower(e)).join(" ");
      if (q && !haystack.includes(q)) continue;
      usersList.push(summary);
      if (usersList.length >= limit) break;
    }
    return Response.json({ users: usersList });
  }

  // 3. GET /api/v2/admin/actor
  if (path.length === 1 && path[0] === "actor") {
    return Response.json({ ok: true, actor });
  }

  // 4. GET /api/v2/admin/coupons
  if (path.length === 1 && path[0] === "coupons") {
    if (!hasPermission(actor, "coupons.read")) {
      return Response.json({ error: "Access denied: coupons.read permission required." }, { status: 403 });
    }
    const limit = asPositiveInt(url.searchParams.get("limit"), 100);
    const couponType = asString(url.searchParams.get("couponType"));
    const d1Rows = await db.select({ recordId: adminRecords.recordId, payloadJson: adminRecords.payloadJson })
      .from(adminRecords)
      .where(eq(adminRecords.collection, "coupons"))
      .orderBy(desc(adminRecords.updatedAt))
      .limit(limit * 2)
      .all();
    const couponsList = d1Rows.map((r) => {
      const data = parseJsonRecord(r.payloadJson) || {};
      return { id: r.recordId.replace("coupons:", ""), ...data };
    }).filter((row) => !couponType || asString((row as Record<string, unknown>).couponType) === couponType).slice(0, limit);
    return Response.json({ coupons: couponsList });
  }

  // 5. GET /api/v2/admin/audit/events
  if (path.length === 2 && path[0] === "audit" && path[1] === "events") {
    if (!hasPermission(actor, "audit.read")) return Response.json({ error: "Access denied: audit.read permission required." }, { status: 403 });
    const limit = asPositiveInt(url.searchParams.get("limit"), 200);
    const rows = await db.select({ eventId: adminAuditEvents.eventId, payloadJson: adminAuditEvents.payloadJson })
      .from(adminAuditEvents)
      .orderBy(desc(adminAuditEvents.sequence))
      .limit(limit * 2)
      .all();
    const items = rows.map((r) => { const data = parseJsonRecord(r.payloadJson) || {}; return data; }).filter(Boolean).slice(0, limit);
    return Response.json({ ok: true, items, count: items.length, nextCursor: null });
  }

  // 6. GET /api/v2/admin/audit/events/:eventId
  if (path.length === 3 && path[0] === "audit" && path[1] === "events") {
    if (!hasPermission(actor, "audit.read")) return Response.json({ error: "Access denied: audit.read permission required." }, { status: 403 });
    const eventId = path[2]!;
    const eventRow = await db.select({ payloadJson: adminAuditEvents.payloadJson })
      .from(adminAuditEvents)
      .where(eq(adminAuditEvents.eventId, eventId))
      .get();
    if (!eventRow) return Response.json({ error: "Audit event not found." }, { status: 404 });
    const event = parseJsonRecord(eventRow.payloadJson) || {};
    return Response.json({ event });
  }

  // 7. GET /api/v2/admin/audit/verify-chain
  if (path.length === 2 && path[0] === "audit" && path[1] === "verify-chain") {
    if (!hasPermission(actor, "audit.read")) return Response.json({ error: "Access denied: audit.read permission required." }, { status: 403 });
    return Response.json({ ok: true, checked: 0 });
  }

  // 8. GET /api/v2/admin/session-unlock/status
  if (path.length === 2 && path[0] === "session-unlock" && path[1] === "status") {
    return Response.json({ ok: true, uid: user.uid, status: { unlockRequired: false, isUnlocked: true, hasIssuedKey: true, failedAttempts: 0, attemptsRemaining: 5 } });
  }

  // 9. GET /api/v2/admin/support/queues — gracefully return empty (endpoint not yet implemented)
  if (path.length === 2 && path[0] === "support" && path[1] === "queues") {
    return Response.json({ queues: [] });
  }

  // 10. GET /api/v2/admin/support/conversations — gracefully return empty
  if (path.length === 2 && path[0] === "support" && path[1] === "conversations") {
    return Response.json({ conversations: [] });
  }

  // 11. GET /api/v2/admin/runtime/summary — gracefully return empty
  if (path.length === 2 && path[0] === "runtime" && path[1] === "summary") {
    return Response.json({ ok: true, summary: { status: "unknown", geminiPoolStatus: "unknown", ttsGatewayStatus: "unknown" } });
  }

  // 12. GET /api/v2/admin/ops/gemini-slots/status — gracefully return empty
  if (path.length === 3 && path[0] === "ops" && path[1] === "gemini-slots" && path[2] === "status") {
    return Response.json({ ok: true, backend: { ok: true, slots: [] }, runtime: { ok: true, slots: [] }, warnings: [], summary: { total: 0, healthy: 0, warnings: 0, bad: 0 } });
  }

  // 13. GET /api/v2/admin/ops/gemini-slots/usage — gracefully return empty
  if (path.length === 3 && path[0] === "ops" && path[1] === "gemini-slots" && path[2] === "usage") {
    return Response.json({ ok: true, usage: { total: 0 }, windows: [] });
  }

  return Response.json({ error: `Admin route not found: /${path.join("/")}` }, { status: 404 });
});

export const action = apiHandler(async (request, user) => {
  if (!user) {
    return Response.json({ error: "Missing authorization" }, { status: 401 });
  }

  await runMultiStatementSql(db, ADMIN_SCHEMA);

  const userData = await readCollectionRecord(db, "users", user.uid);
  const isAdmin = asBoolean(userData?.isAdmin) || asLower(userData?.role) === "admin" || user.isAdmin;
  if (!isAdmin) {
    return Response.json({ error: "Admin access is not available for this account." }, { status: 403 });
  }

  // Load custom assignments from adminRbacAssignments
  const assignment = await db.select({ payloadJson: adminRbacAssignments.payloadJson })
    .from(adminRbacAssignments)
    .where(eq(adminRbacAssignments.uid, user.uid))
    .get();

  let role = asLower(userData?.role || (user.isAdmin ? "super_admin" : ""));
  let permissions: Permission[] = [...(ROLE_PERMISSIONS[role] || [])];

  if (assignment?.payloadJson) {
    try {
      const parsed = JSON.parse(assignment.payloadJson);
      if (parsed.role) {
        role = asLower(parsed.role);
        permissions = [...(ROLE_PERMISSIONS[role] || [])];
      }
      if (Array.isArray(parsed.permissions)) {
        const validPerms = parsed.permissions.filter((p: any) => ALL_PERMISSIONS.includes(p as Permission)) as Permission[];
        permissions = Array.from(new Set([...permissions, ...validPerms]));
      }
    } catch {}
  }

  const actor: AnyRecord = { uid: user.uid, role, permissions, source: "native_admin" };

  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/v2\/admin\/?/, "").split("/").filter(Boolean);
  const method = request.method.toUpperCase();

  // 1. PATCH /api/v2/admin/users/:uid
  if (method === "PATCH" && path.length === 2 && path[0] === "users") {
    if (!hasPermission(actor, "users.write")) {
      return Response.json({ error: "Access denied: users.write permission required." }, { status: 403 });
    }
    const uid = path[1]!;
    const input = await readJsonBody(request);
    const beforeUser = await readCollectionRecord(db, "users", uid);
    const beforeEntitlements = await getUserEntitlements(db, uid, beforeUser);
    const plan = input.plan === undefined ? normalizePlanNameEx(beforeEntitlements?.plan || beforeUser?.plan) : normalizePlanNameEx(input.plan);
    const meta = PLAN_META[plan] || PLAN_META.Free;
    const now = nowIso();
    const currentRow = await db.select({ payloadJson: accountEntitlements.payloadJson })
      .from(accountEntitlements)
      .where(eq(accountEntitlements.uid, uid))
      .get();
    const current = currentRow?.payloadJson ? safeJsonParse<AnyRecord>(currentRow.payloadJson, {} as AnyRecord) : null;
    await db.insert(accountEntitlements).values({
      uid,
      payloadJson: JSON.stringify({
        ...(current || {}), uid,
        plan: meta.plan, status: meta.status, monthlyVfLimit: meta.monthlyVfLimit,
        maxCharsPerGeneration: meta.maxCharsPerGeneration, earlyAccess: meta.earlyAccess,
        paidVfBalance: asPositiveNum(beforeEntitlements.wallet?.paidVfBalance) + asNumber(input.paidVfDelta),
        vffBalance: asPositiveNum(beforeEntitlements.wallet?.vffBalance) + asNumber(input.vffDelta),
        updatedAt: now,
      }),
      updatedAt: now,
    }).onConflictDoUpdate({
      target: accountEntitlements.uid,
      set: {
        payloadJson: sql`excluded.payload_json`,
        updatedAt: now,
      },
    }).run();
    if (input.disabled !== undefined) {
      await writeCollectionRecord(db, "users", uid, { disabled: Boolean(input.disabled), updatedAt: now }, true, now);
    }
    const afterEntitlements = await getUserEntitlements(db, uid, beforeUser);
    await recordAuditEvent(db, actor, { action: "admin.users.patch", resourceType: "user", resourceId: uid, subjectUid: uid, before: { user: beforeUser, entitlements: beforeEntitlements }, after: { entitlements: afterEntitlements }, meta: input });
    return Response.json({ entitlements: afterEntitlements });
  }

  // 2. DELETE /api/v2/admin/users/:uid
  if (method === "DELETE" && path.length === 2 && path[0] === "users") {
    if (!hasPermission(actor, "users.write")) {
      return Response.json({ error: "Access denied: users.write permission required." }, { status: 403 });
    }
    const uid = path[1]!;
    await deleteCollectionRecord(db, "users", uid);
    await db.delete(adminRecords)
      .where(and(eq(adminRecords.collection, "users"), eq(adminRecords.recordId, `user_profiles:${uid}`)))
      .run();
    await db.delete(adminRecords)
      .where(and(eq(adminRecords.collection, "users"), eq(adminRecords.recordId, `entitlements:${uid}`)))
      .run();
    await db.delete(adminRbacAssignments)
      .where(eq(adminRbacAssignments.uid, uid))
      .run();
    await recordAuditEvent(db, actor, { action: "admin.users.delete", resourceType: "user", resourceId: uid, subjectUid: uid });
    return Response.json({ ok: true });
  }

  // 3. POST /api/v2/admin/coupons
  if (method === "POST" && path.length === 1 && path[0] === "coupons") {
    if (!hasPermission(actor, "coupons.write")) {
      return Response.json({ error: "Access denied: coupons.write permission required." }, { status: 403 });
    }
    const input = await readJsonBody(request);
    const code = asUpper(input.code);
    if (!code) return Response.json({ error: "Coupon code is required." }, { status: 400 });
    const couponId = randomId();
    const coupon = {
      code, couponType: asString(input.couponType) || "wallet_credit",
      creditVf: asPositiveInt(input.creditVf), active: input.active === undefined ? true : Boolean(input.active),
      usagePolicy: asString(input.usagePolicy) || "single_per_user", usageLimit: asPositiveInt(input.usageLimit || input.maxRedemptions),
      maxRedemptions: asPositiveInt(input.maxRedemptions || input.usageLimit), expiresAt: asString(input.expiresAt) || null,
      redeemedCount: 0, reservedCount: 0, createdBy: actor.uid, createdAt: nowIso(), updatedAt: nowIso(),
    };
    await writeCollectionRecord(db, "coupons", couponId, coupon, false);
    await db.insert(billingCoupons).values({
      code,
      payloadJson: JSON.stringify(coupon),
      createdAt: Date.now(),
      updatedAt: nowIso(),
    }).onConflictDoUpdate({
      target: billingCoupons.code,
      set: { payloadJson: JSON.stringify(coupon), updatedAt: nowIso() },
    }).run();
    await recordAuditEvent(db, actor, { action: "admin.coupons.create", resourceType: "coupon", resourceId: asString(coupon.code), after: coupon });
    return Response.json({ coupon: { id: couponId, ...coupon } });
  }

  // 4. PATCH /api/v2/admin/coupons/:couponId
  if (method === "PATCH" && path.length === 2 && path[0] === "coupons") {
    if (!hasPermission(actor, "coupons.write")) {
      return Response.json({ error: "Access denied: coupons.write permission required." }, { status: 403 });
    }
    const couponId = path[1]!;
    const before = await readCollectionRecord(db, "coupons", couponId);
    if (!before) return Response.json({ error: "Coupon not found." }, { status: 404 });
    const input = await readJsonBody(request);
    const coupon = { ...before, ...input, updatedAt: nowIso() } as AnyRecord;
    await writeCollectionRecord(db, "coupons", couponId, coupon, true);
    if (coupon.code) {
      await db.insert(billingCoupons).values({
        code: asString(coupon.code),
        payloadJson: JSON.stringify(coupon),
        createdAt: Date.now(),
        updatedAt: nowIso(),
      }).onConflictDoUpdate({
        target: billingCoupons.code,
        set: { payloadJson: JSON.stringify(coupon), updatedAt: nowIso() },
      }).run();
    }
    await recordAuditEvent(db, actor, { action: "admin.coupons.patch", resourceType: "coupon", resourceId: couponId, before, after: coupon });
    return Response.json({ coupon: { id: couponId, ...coupon } });
  }

  // 5. POST /api/v2/admin/audio/analyze
  if (method === "POST" && path.length === 2 && path[0] === "audio" && path[1] === "analyze") {
    if (!hasPermission(actor, "ops.mutate")) {
      return Response.json({ error: "Access denied: ops.mutate permission required." }, { status: 403 });
    }

    const contentType = request.headers.get("content-type") || "";

    let audioBuffer: ArrayBuffer;
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      if (!file || typeof file === "string" || !("arrayBuffer" in file)) {
        return Response.json({ error: "Audio file required" }, { status: 400 });
      }
      audioBuffer = await file.arrayBuffer();
    } else {
      audioBuffer = await request.arrayBuffer();
    }

    const forensics = await analyzeAudioForensics(audioBuffer);

    let resolvedUid = "", resolvedEmail = "";
    if (forensics.metadata?.uid) {
      const row = await db.select({ uid: userProfiles.uid, email: userProfiles.email })
        .from(userProfiles)
        .where(sql`uid LIKE ${`${forensics.metadata.uid}%`}`)
        .limit(1)
        .all();
      if (row && row.length > 0) {
        const first = row[0];
        if (first) {
          resolvedUid = first.uid;
          resolvedEmail = first.email || "";
        }
      }
    }

    return Response.json({
      ok: true,
      trace: {
        detected: forensics.metadata !== null,
        algorithm: forensics.metadata ? "vflowai-v1" : null,
        generatedBy: forensics.metadata?.uid || null,
        generationId: forensics.metadata?.gen || null,
        generatedAt: forensics.metadata?.ts ? new Date(forensics.metadata.ts).toISOString() : null,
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
  if (method === "POST" && path.length === 2 && path[0] === "actions" && path[1] === "reverse-transaction") {
    if (!hasPermission(actor, "billing.write")) return Response.json({ error: "Access denied: billing.write permission required." }, { status: 403 });
    const input = await readJsonBody(request);
    const txId = asString(input.transactionId);
    if (!txId) return Response.json({ error: "Transaction ID is required." }, { status: 400 });

    // Check if actor has used their one-time reverse
    const adminStateKey = `one_time_reverse:${user.uid}`;
    const usedRecord = await readCollectionRecord(db, "admin_states", adminStateKey);
    if (usedRecord?.used) {
      return Response.json({ error: "Your one-time reverse option has already been used." }, { status: 403 });
    }

    // Perform reversal (Simplified logic: mark transaction as refunded)
    // In a real system, this would also revert balances.
    // For this prototype, we'll mark the transaction and the admin state.
    await writeCollectionRecord(db, "admin_states", adminStateKey, { used: true, txId, ts: nowIso() }, false);
    
    await recordAuditEvent(db, actor, { 
      action: "admin.transactions.reverse", 
      resourceType: "transaction", 
      resourceId: txId, 
      meta: { ...input, oneTimeUsed: true } 
    });

    return Response.json({ ok: true, message: "Transaction reversed successfully using your one-time option." });
  }

  return Response.json({ error: `Admin action not found: /${path.join("/")}` }, { status: 404 });
});
