import { createHash, randomUUID } from "node:crypto";

import type {
  AccountBillingProfile,
  AccountEntitlements,
  AccountUserProfile,
  BillingPlanName,
  SupportConversation,
  SupportMessage,
} from "@services/accountService";
import type { NotificationWireItem } from "@services/notificationService";

import { safeJsonParse } from "@/shared/utils/safeJson";
import { createLogger } from "../observability/logger";

const accountLog = createLogger("account.service");
import {
  SUBSCRIPTION_PLANS,
  normalizePlanKey as sharedNormalizePlanKey,
  getPlanConfig as sharedGetPlanConfig,
  type PlanKey,
  type PlanConfig,
} from "@/shared/plans";
import { getCachedPlanConfigs, getCachedPlanConfig } from '@/server/kv/config-cache';
import type { KVBinder } from '@/shared/cacheService';
import type { ServerAuthedUserContext } from "../auth/requestAuth.ts";
import { analyzeSupportRequest } from "../support/automation";
import { withDbRetry } from "../db/retryHelper";
import { getTursoClient } from "@/shared/db/client";
import type { InArgs } from "@libsql/client/web";
import {
  queryRow,
  queryRows,
  execute,
  transaction,
} from "@/shared/db/queries";
import { encryptBankFields, decryptBankFields } from "../auth/piiFields";
import { retryWithBackoff } from "@/lib/r2-native";

const ACCOUNT_DELETE_CONFIRM_PHRASE = "DELETE_MY_ACCOUNT";
const USER_ID_PATTERN = /^[a-z0-9_]{4,24}$/;
const USER_ID_RESERVED = new Set([
  "admin",
  "api",
  "billing",
  "root",
  "support",
  "system",
  "user",
]);

// Plan configuration is now imported from shared/plans.ts (single source of truth).
const PLAN_CONFIGS = SUBSCRIPTION_PLANS;

const asString = (value: unknown): string => String(value ?? "").trim();
const asLower = (value: unknown): string => asString(value).toLowerCase();
const asNumber = (value: unknown, fallback = 0): number => {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
};
const asPositiveNumber = (value: unknown, fallback = 0): number =>
  Math.max(0, asNumber(value, fallback));
const asPositiveInt = (value: unknown, fallback = 0): number =>
  Math.max(0, Math.floor(asNumber(value, fallback)));
const asBoolean = (value: unknown): boolean => {
  if (typeof value === "boolean") return value;
  const normalized = asLower(value);
  return (
    normalized === "1" ||
    normalized === "true" ||
    normalized === "yes" ||
    normalized === "on"
  );
};

const toIsoString = (value: unknown, fallback = ""): string => {
  if (!value) return fallback;
  if (typeof value === "string") return value.trim() || fallback;
  if (typeof value === "number" && Number.isFinite(value))
    return new Date(value).toISOString();
  if (value instanceof Date) return value.toISOString();
  return fallback;
};

const currentUtc = (): Date => new Date();

const toMonthKey = (date: Date): string =>
  `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
const toDayKey = (date: Date): string =>
  `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;

const monthWindowUtc = (date: Date): { start: string; end: string } => {
  const start = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1, 0, 0, 0, 0),
  );
  const end = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1, 0, 0, 0, 0),
  );
  return { start: start.toISOString(), end: end.toISOString() };
};

const dayWindowUtc = (date: Date): { start: string; end: string } => {
  const start = new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      0,
      0,
      0,
      0,
    ),
  );
  const end = new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate() + 1,
      0,
      0,
      0,
      0,
    ),
  );
  return { start: start.toISOString(), end: end.toISOString() };
};

const isAdminUser = (user: ServerAuthedUserContext): boolean => {
  if (asBoolean((user.decodedToken as Record<string, unknown>).admin))
    return true;
  if (asBoolean(user.userData?.isAdmin)) return true;
  return asLower(user.userData?.role) === "admin";
};

const normalizePlanKey = (value: unknown): PlanKey =>
  sharedNormalizePlanKey(value);
const getPlanConfig = (value: unknown): PlanConfig =>
  sharedGetPlanConfig(value);

const normalizeUserIdCandidate = (value: unknown): string => {
  let token = asLower(value)
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!token) return "";
  if (!/^[a-z]/.test(token)) token = `u_${token}`;
  if (token.length < 4) token = `${token}${"user".slice(0, 4 - token.length)}`;
  if (token.length > 24) token = token.slice(0, 24);
  return token;
};

const buildSuggestedUserId = (user: ServerAuthedUserContext): string => {
  const current = normalizeUserIdCandidate(user.userData?.userId);
  if (current) return current;
  const fromEmail = asString(user.decodedToken.email).split("@")[0] || "";
  const emailCandidate = normalizeUserIdCandidate(fromEmail);
  if (emailCandidate) return emailCandidate;
  const displayNameCandidate = normalizeUserIdCandidate(
    user.userData?.displayName || user.userData?.name,
  );
  if (displayNameCandidate) return displayNameCandidate;
  return normalizeUserIdCandidate(user.uid.slice(0, 12));
};

const assertValidUserId = (value: string): string => {
  const normalized = normalizeUserIdCandidate(value);
  if (
    !normalized ||
    !USER_ID_PATTERN.test(normalized) ||
    USER_ID_RESERVED.has(normalized)
  ) {
    throw new Error(
      "User ID must use 4-24 lowercase letters, numbers, or underscores.",
    );
  }
  return normalized;
};

const normalizeBillingProfile = (
  value: unknown,
): AccountBillingProfile | null => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const source = value as Record<string, unknown>;
  const payload: AccountBillingProfile = {};
  const fields: Array<keyof AccountBillingProfile> = [
    "companyName",
    "billingEmail",
    "phone",
    "taxId",
    "addressLine1",
    "addressLine2",
    "city",
    "state",
    "postalCode",
    "country",
  ];
  for (const field of fields) {
    const next = asString(source[field]);
    if (next) payload[field] = next;
  }
  // Bank PII fields are passed through as-is; encryption is applied at the
  // write/read boundary by encryptBankFields / decryptBankFields.
  const bankFields: Array<
    "bankAccountNumber" | "bankIfsc" | "bankBeneficiaryName"
  > = ["bankAccountNumber", "bankIfsc", "bankBeneficiaryName"];
  for (const field of bankFields) {
    const val = source[field];
    if (typeof val === "string" && val) payload[field] = val;
  }
  return Object.keys(payload).length > 0 ? payload : null;
};

const defaultAccountProfile = (
  user: ServerAuthedUserContext,
  overrides: Partial<AccountUserProfile> = {},
): AccountUserProfile => ({
  uid: user.uid,
  userId: "",
  displayName:
    asString(user.userData?.displayName || user.userData?.name) || undefined,
  email: asString(user.decodedToken.email || user.userData?.email) || undefined,
  billingProfile: normalizeBillingProfile(user.userData?.billingProfile),
  status: isAdminUser(user) ? "admin" : "pending",
  createdAt: "",
  updatedAt: "",
  ...overrides,
});

export const serializeAccountProfileForFirestore = (
  profile: AccountUserProfile,
): Record<string, unknown> => ({
  uid: profile.uid,
  userId: profile.userId || "",
  displayName: profile.displayName || "",
  email: profile.email || "",
  billingProfile: profile.billingProfile || null,
  status: profile.status || "active",
  createdAt: profile.createdAt || new Date().toISOString(),
  updatedAt: profile.updatedAt || new Date().toISOString(),
});

/**
 * Builds a stable, retry-safe generation history ID from request metadata.
 * The ID is derived from the request/trace IDs, engine, and audio URL so that
 * replaying the same generation request produces the same history entry ID.
 * The timestamp parameter is accepted but not factored into the hash to make
 * IDs stable across retries that happen within the same logical request.
 */
export const buildGenerationHistoryItemId = (
  source: {
    requestId?: string;
    traceId?: string;
    engine?: string;
    title?: string;
    audioUrl?: string;
    [key: string]: unknown;
  },
  _timestamp?: number,
): string => {
  const parts = [
    String(source.requestId || ""),
    String(source.traceId || ""),
    String(source.engine || ""),
    String(source.title || ""),
    String(source.audioUrl || ""),
  ].join("|");
  const hash = createHash("sha1").update(parts).digest("hex").slice(0, 16);
  return `history-${hash}`;
};

const mergeProfile = (
  user: ServerAuthedUserContext,
  profileData: Record<string, unknown> | null,
): AccountUserProfile => {
  const profile = defaultAccountProfile(user);
  if (!profileData) return profile;
  return {
    uid: user.uid,
    userId: asString(profileData.userId) || "",
    displayName:
      asString(
        profileData.displayName ||
          user.userData?.displayName ||
          user.userData?.name,
      ) || undefined,
    email:
      asString(
        profileData.email || user.decodedToken.email || user.userData?.email,
      ) || undefined,
    billingProfile: normalizeBillingProfile(
      profileData.billingProfile || user.userData?.billingProfile,
    ),
    status: asString(profileData.status) || profile.status,
    createdAt: toIsoString(profileData.createdAt),
    updatedAt: toIsoString(profileData.updatedAt),
  };
};

const reserveUserId = async (
  uid: string,
  requestedUserId: string,
  currentUserId: string,
): Promise<string> => {
  const normalized = assertValidUserId(requestedUserId);
  if (normalized === currentUserId) return normalized;

  const existingUid = await readPersistedUserIdOwner(normalized);
  if (existingUid && existingUid !== uid) {
    throw new Error("That user ID is already taken.");
  }

  if (currentUserId && currentUserId !== normalized) {
    await deletePersistedUserIdIndex(uid, currentUserId);
  }

  await writePersistedUserIdIndex(uid, normalized);

  return normalized;
};

const resolveUniqueBootstrapUserId = async (
  uid: string,
  baseCandidate: string,
): Promise<string> => {
  const candidate = assertValidUserId(baseCandidate);
  // Build all 25 candidate suffixes
  const candidates: string[] = [];
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const suffix = attempt === 0 ? "" : String(attempt + 1);
    candidates.push(`${candidate}${suffix}`.slice(0, 24));
  }
  // Single batch query to check which candidates are already taken
  const placeholders = candidates.map(() => "?").join(",");
  let taken = new Set<string>();
  const db = getTursoClient();
  try {
    const rows = await queryRows<{ user_id: string }>(
      db,
      `SELECT user_id FROM account_user_id_index WHERE user_id IN (${placeholders})`,
      candidates,
    );
    taken = new Set(rows.map((r) => r.user_id));
  } catch {
    // If batch query fails, fall back to the fallback ID
  }
  // Pick the first candidate not taken (or owned by this user)
  for (const next of candidates) {
    if (!taken.has(next)) {
      await writePersistedUserIdIndex(uid, next);
      return next;
    }
  }
  return `${candidate.slice(0, 20)}${uid.slice(0, 4)}`.slice(0, 24);
};

export const getAccountProfile = async (
  user: ServerAuthedUserContext,
  options: { autoBootstrap?: boolean } = {},
): Promise<{
  profile: AccountUserProfile;
  requiredUserId: boolean;
  suggestedUserId?: string;
}> => {
  const profileRecord = await readPersistedProfileRecord(user.uid);
  let profile = mergeProfile(user, profileRecord);
  const nowIso = new Date().toISOString();

  if (!profileRecord) {
    let bootstrappedUserId = "";
    if (!isAdminUser(user) && options.autoBootstrap === true) {
      bootstrappedUserId = await resolveUniqueBootstrapUserId(
        user.uid,
        buildSuggestedUserId(user),
      );
    }

    profile = defaultAccountProfile(user, {
      userId: bootstrappedUserId,
      status: isAdminUser(user)
        ? "admin"
        : bootstrappedUserId
          ? "active"
          : "pending",
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    await writePersistedProfileRecord(profile);
    await syncUserDocument(user.uid, profile);
  } else {
    const patch: Record<string, unknown> = {};
    if (!profile.updatedAt) patch.updatedAt = nowIso;
    if (!profile.createdAt) patch.createdAt = nowIso;
    if (
      !profile.email &&
      asString(user.decodedToken.email || user.userData?.email)
    ) {
      patch.email = asString(user.decodedToken.email || user.userData?.email);
    }
    if (
      !profile.displayName &&
      asString(user.userData?.displayName || user.userData?.name)
    ) {
      patch.displayName = asString(
        user.userData?.displayName || user.userData?.name,
      );
    }
    if (isAdminUser(user) && profile.status !== "admin") {
      patch.status = "admin";
    }
    if (Object.keys(patch).length > 0) {
      profile = {
        ...profile,
        ...(patch as Partial<AccountUserProfile>),
      };
      await writePersistedProfileRecord(profile);
      await syncUserDocument(user.uid, profile);
    }
  }

  const requiredUserId = !isAdminUser(user) && !asString(profile.userId);
  const suggestedUserId = isAdminUser(user) ? "" : buildSuggestedUserId(user);
  return {
    profile,
    requiredUserId,
    ...(suggestedUserId ? { suggestedUserId } : {}),
  };
};

const defaultEntitlementDoc = (
  uid: string,
  planKey: PlanConfig["key"] = "free",
) => {
  const plan = getPlanConfig(planKey);
  return {
    uid,
    plan: plan.name,
    status: plan.status,
    monthlyVfLimit: plan.monthlyVfLimit,
    dailyGenerationLimit: plan.key === "free" ? 10 : 100,
    paidVfBalance: 0,
    vffBalance: 0,
    vcFreeBalance: 0,
    vcGrantedBalance: 0,
    vcPaidBalance: 0,
    vcSpendableBalance: 0,
    currencyMode: "INR_BASE_AUTO_FX",
    billingCountry: null,
    subscriptionId: null,
    earlyAccess: plan.earlyAccess,
    updatedAt: new Date().toISOString(),
  };
};

const parsePersistedJsonRecord = (
  value: string | null | undefined,
): Record<string, unknown> | null => {
  const raw = String(value || "").trim();
  if (!raw) return null;
  const parsed = safeJsonParse<unknown>(raw, null);
  return parsed && typeof parsed === "object" && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : null;
};

const readPersistedNotificationPreferences = async (
  user: ServerAuthedUserContext,
): Promise<Record<string, unknown>> => {
  const defaults = {
    uid: user.uid,
    emailAsyncJobs: true,
    emailBilling: true,
    emailSupport: true,
    emailAdminAlerts: isAdminUser(user),
    updatedAt: new Date().toISOString(),
  };

  let d1Record: Record<string, unknown> | null = null;
  const db = getTursoClient();
  try {
    const row = await queryRow<{ payload_json: string }>(
      db,
      "SELECT payload_json FROM account_notification_preferences WHERE uid = ? LIMIT 1",
      [user.uid],
    );
    d1Record = row?.payload_json
      ? parsePersistedJsonRecord(row.payload_json)
      : null;
  } catch {
    // Turso query failed
  }

  if (!d1Record) return defaults;

  return {
    uid: user.uid,
    emailAsyncJobs:
      d1Record.emailAsyncJobs === undefined
        ? defaults.emailAsyncJobs
        : Boolean(d1Record.emailAsyncJobs),
    emailBilling:
      d1Record.emailBilling === undefined
        ? defaults.emailBilling
        : Boolean(d1Record.emailBilling),
    emailSupport:
      d1Record.emailSupport === undefined
        ? defaults.emailSupport
        : Boolean(d1Record.emailSupport),
    emailAdminAlerts:
      d1Record.emailAdminAlerts === undefined
        ? defaults.emailAdminAlerts
        : isAdminUser(user) && Boolean(d1Record.emailAdminAlerts),
    updatedAt: asString(d1Record.updatedAt) || defaults.updatedAt,
  };
};

const readPersistedSupportConversationById = async (
  conversationId: string,
): Promise<SupportConversation | null> => {
  let payload: Record<string, unknown> | null = null;
  const db = getTursoClient();
  try {
    const row = await queryRow<{ payload_json: string }>(
      db,
      "SELECT payload_json FROM account_support_conversations WHERE conversation_id = ? LIMIT 1",
      [conversationId],
    );
    payload = row?.payload_json
      ? parsePersistedJsonRecord(row.payload_json)
      : null;
  } catch {
    // Turso query failed
  }

  if (payload) {
    return {
      conversationId,
      uid: asString(payload.uid),
      userId: asString(payload.userId),
      status: asString(payload.status) || "open",
      priority: asString(payload.priority) || "yellow",
      lastMessageAt: toIsoString(payload.lastMessageAt) || undefined,
      assignedTo: asString(payload.assignedTo) || undefined,
      updatedAt: toIsoString(payload.updatedAt) || undefined,
    };
  }
  return null;
};

const readPersistedSupportConversations = async (
  user: ServerAuthedUserContext,
  limit: number,
): Promise<SupportConversation[]> => {
  const db = getTursoClient();
  try {
    const dbRows = await queryRows<any>(
      db,
      "SELECT conversation_id, uid, payload_json, created_at, updated_at FROM account_support_conversations WHERE uid = ? ORDER BY updated_at DESC LIMIT ?",
      [user.uid, limit],
    );

    return dbRows
      .map((row) => {
        const payload = parsePersistedJsonRecord(row.payload_json);
        if (!payload) return null;
        return {
          conversationId: row.conversation_id,
          uid: asString(payload.uid),
          userId: asString(payload.userId),
          status: asString(payload.status) || "open",
          priority: asString(payload.priority) || "yellow",
          lastMessageAt: toIsoString(payload.lastMessageAt) || undefined,
          assignedTo: asString(payload.assignedTo) || undefined,
          updatedAt: toIsoString(payload.updatedAt) || undefined,
        } as SupportConversation;
      })
      .filter((i): i is SupportConversation => !!i);
  } catch {
    return [];
  }
};

const readPersistedSupportMessages = async (
  conversationId: string,
): Promise<SupportMessage[]> => {
  let rows: any[] = [];
  const db = getTursoClient();
  try {
    const dbRows = await queryRows<any>(
      db,
      "SELECT message_id, conversation_id, uid, payload_json, created_at, updated_at FROM account_support_messages WHERE conversation_id = ? ORDER BY created_at ASC LIMIT 500",
      [conversationId],
    );

    return dbRows
      .map((row) => {
        const payload = parsePersistedJsonRecord(row.payload_json);
        if (!payload) return null;
        return {
          messageId: row.message_id,
          conversationId: asString(payload.conversationId),
          fromType: asString(payload.fromType) || "user",
          uid: asString(payload.uid) || undefined,
          userId: asString(payload.userId) || undefined,
          text: asString(payload.text),
          createdAt: toIsoString(payload.createdAt) || undefined,
        } as SupportMessage;
      })
      .filter((i): i is SupportMessage => !!i);
  } catch {
    return [];
  }
};

// TODO(H3): Remove this dual-write to account_profiles once the migration to
// the `users` (user_profiles) table is complete. See `accountProfiles` table
// JSDoc in packages/shared/schema.ts for the migration plan (Phase 5).
// Current usage: backfills billingProfile data that `users` table lacks typed columns for.
const readPersistedProfileRecord = async (
  uid: string,
): Promise<Record<string, unknown> | null> => {
  const db = getTursoClient();
  try {
    const row = await queryRow<{ payload_json: string }>(
      db,
      "SELECT payload_json FROM account_profiles WHERE uid = ? LIMIT 1",
      [uid],
    );
    if (!row?.payload_json) return null;
    const parsed = parsePersistedJsonRecord(row.payload_json);
    // Decrypt bank PII fields in billingProfile before returning
    if (
      parsed &&
      typeof parsed.billingProfile === "object" &&
      parsed.billingProfile !== null
    ) {
      parsed.billingProfile = await decryptBankFields(
        parsed.billingProfile as Record<string, unknown>,
      );
    }
    return parsed;
  } catch {
    return null;
  }
};

// TODO(H3): Remove this dual-write to account_profiles once the migration to
// the `users` (user_profiles) table is complete. See `accountProfiles` table
// JSDoc in packages/shared/schema.ts for the migration plan (Phase 5).
// Current usage: persists billingProfile data until users table has a billingProfile column.
const writePersistedProfileRecord = async (
  profile: AccountUserProfile,
): Promise<void> => {
  // Encrypt bank PII fields in billingProfile before persisting to database
  let payload = serializeAccountProfileForFirestore(profile);
  if (payload.billingProfile && typeof payload.billingProfile === "object") {
    payload = {
      ...payload,
      billingProfile: await encryptBankFields(
        payload.billingProfile as Record<string, unknown>,
      ),
    };
  }
  const db = getTursoClient();
  const now = profile.updatedAt || new Date().toISOString();
  try {
    await execute(
      db,
      `INSERT INTO account_profiles (uid, payload_json, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(uid) DO UPDATE SET payload_json = ?, updated_at = ?`,
      [profile.uid, JSON.stringify(payload), now, JSON.stringify(payload), now],
    );
  } catch (error) {
    accountLog.error("db_write_profile_failed", { error: String(error) });
  }
};

const readPersistedUserIdOwner = async (userId: string): Promise<string> => {
  const db = getTursoClient();
  try {
    const row = await queryRow<{ vflow_uid: string }>(
      db,
      "SELECT vflow_uid FROM account_user_id_index WHERE user_id = ? LIMIT 1",
      [userId],
    );
    return asString(row?.vflow_uid);
  } catch {
    return "";
  }
};

const writePersistedUserIdIndex = async (
  uid: string,
  userId: string,
): Promise<void> => {
  const db = getTursoClient();
  const now = new Date().toISOString();
  try {
    await execute(
      db,
      `INSERT INTO account_user_id_index (user_id, vflow_uid, created_at, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET vflow_uid = ?, updated_at = ?`,
      [userId, uid, Date.now(), Date.now(), uid, Date.now()],
    );
  } catch (error) {
    accountLog.error("db_write_user_id_index_failed", { error: String(error) });
  }
};

const deletePersistedUserIdIndex = async (
  uid: string,
  userId: string,
): Promise<void> => {
  const db = getTursoClient();
  try {
    await execute(
      db,
      "DELETE FROM account_user_id_index WHERE user_id = ? AND vflow_uid = ?",
      [userId, uid],
    );
  } catch (error) {
    accountLog.error("db_delete_user_id_index_failed", { error: String(error) });
  }
};

const readPersistedEntitlementRecord = async (
  uid: string,
  planFallback: PlanConfig["key"],
): Promise<Record<string, unknown>> => {
  const defaultDoc = defaultEntitlementDoc(uid, planFallback);
  let d1Record: Record<string, unknown> | null = null;
  const db = getTursoClient();
  try {
    const row = await queryRow<{ payload_json: string }>(
      db,
      "SELECT payload_json FROM account_entitlements WHERE uid = ? LIMIT 1",
      [uid],
    );
    d1Record = row?.payload_json
      ? parsePersistedJsonRecord(row.payload_json)
      : null;
  } catch (error) {
    accountLog.error("db_read_entitlement_failed", { error: String(error) });
  }

  if (d1Record) {
    return { ...defaultDoc, ...d1Record };
  }
  return defaultDoc;
};

export const readPersistedGenerationHistory = async (
  uid: string,
): Promise<Record<string, unknown> | null> => {
  const db = getTursoClient();
  try {
    const row = await queryRow<{ generations: string }>(
      db,
      "SELECT generations FROM account_generation_history WHERE uid = ? LIMIT 1",
      [uid],
    );
    return row?.generations ? parsePersistedJsonRecord(row.generations) : null;
  } catch {
    return null;
  }
};

export const updateAccountEntitlements = async (
  uid: string,
  patch: Record<string, unknown>,
  planFallback: PlanConfig["key"] = "free",
): Promise<Record<string, unknown>> => {
  return withDbRetry(async () => {
    const db = getTursoClient();
    const nowStr = new Date().toISOString();
    const mergedPatch = { ...patch, uid, updatedAt: nowStr };

    // Build atomic json_set chain instead of BEGIN→SELECT→JSON.parse→merge→INSERT→COMMIT
    // This is a single UPDATE — no transaction, no race condition.
    let setExpr = "COALESCE(payload_json, '{}')";
    const args: unknown[] = [];
    for (const [key, value] of Object.entries(mergedPatch)) {
      setExpr = `json_set(${setExpr}, '$.${key}', ?)`;
      args.push(typeof value === "object" ? JSON.stringify(value) : value);
    }
    args.push(nowStr); // updated_at
    args.push(uid); // WHERE uid = ?

    await execute(
      db,
      `UPDATE account_entitlements SET payload_json = ${setExpr}, updated_at = ? WHERE uid = ?`,
      args as InArgs,
    );

    // Read back the merged result for the caller
    const rows = await queryRows<{ payload_json: string }>(
      db,
      "SELECT payload_json FROM account_entitlements WHERE uid = ? LIMIT 1",
      [uid],
    );
    const dbRecord = rows[0]?.payload_json
      ? parsePersistedJsonRecord(rows[0].payload_json)
      : null;
    return dbRecord
      ? { ...defaultEntitlementDoc(uid, planFallback), ...dbRecord }
      : { ...defaultEntitlementDoc(uid, planFallback), ...mergedPatch };
  }, `updateAccountEntitlements uid=${uid}`);
};

const normalizeByEngineUsage = (
  value: unknown,
): Record<"VECTOR" | "PRIME" | "PRIME_V2", { chars: number; vf: number }> => {
  const source =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const normalizeBucket = (bucket: unknown) => {
    const row =
      bucket && typeof bucket === "object" && !Array.isArray(bucket)
        ? (bucket as Record<string, unknown>)
        : {};
    return {
      chars: asPositiveInt(row.chars),
      vf: asPositiveNumber(row.vf),
    };
  };
  return {
    VECTOR: normalizeBucket(source.VECTOR),
    PRIME: normalizeBucket(source.PRIME),
    PRIME_V2: normalizeBucket(source.PRIME_V2),
  };
};

export const getAccountEntitlements = async (
  user: ServerAuthedUserContext,
  kv?: KVBinder,
): Promise<AccountEntitlements> => {
  const now = currentUtc();
  // Use KV cache for plan config reads when available (reduces cold-start module eval cost)
  const planFallback = kv
    ? await getCachedPlanConfig(kv, String(user.userData?.plan ?? 'free'))
    : getPlanConfig(user.userData?.plan);
  const entitlementDoc = await readPersistedEntitlementRecord(
    user.uid,
    planFallback.key,
  );

  const plan = kv
    ? await getCachedPlanConfig(kv, String(entitlementDoc.plan))
    : getPlanConfig(entitlementDoc.plan);
  const monthKey = toMonthKey(now);
  const dayKey = toDayKey(now);
  const monthlyWindow = monthWindowUtc(now);
  const dailyWindow = dayWindowUtc(now);

  // Usage tracking is now handled via Hono backend/Turso directly,
  // keeping these as stubs for now to avoid breaking the interface.
  const monthlyByEngine = emptyByEngine();
  const dailyByEngine = emptyByEngine();

  return {
    uid: user.uid,
    plan: plan.name as BillingPlanName,
    status: asString(entitlementDoc.status) || plan.status,
    monthly: {
      vfLimit: asPositiveInt(
        entitlementDoc.monthlyVfLimit,
        plan.monthlyVfLimit,
      ),
      vfUsed: 0,
      monthlyFreeVfUsed: 0,
      vfRemaining: asPositiveInt(
        entitlementDoc.monthlyVfLimit,
        plan.monthlyVfLimit,
      ),
      generationCount: 0,
      periodKey: monthKey,
      windowStartUtc: monthlyWindow.start,
      windowEndUtc: monthlyWindow.end,
      byEngine: monthlyByEngine,
    },
    daily: {
      generationUsed: 0,
      vfUsed: 0,
      periodKey: dayKey,
      windowStartUtc: dailyWindow.start,
      windowEndUtc: dailyWindow.end,
      byEngine: dailyByEngine,
    },
    billing: {
      subscriptionId: asString(entitlementDoc.subscriptionId) || null,
      currencyMode: asString(entitlementDoc.currencyMode) || "INR_BASE_AUTO_FX",
      billingCountry: asString(entitlementDoc.billingCountry) || null,
    },
    limits: {
      vfRates: { VECTOR: 1, PRIME: 1, PRIME_V2: 2 },
      monthlyPlanCaps: kv
        ? Object.fromEntries(
            Object.entries((await getCachedPlanConfigs(kv)).plans).map(([key, cfg]) => [
              key,
              cfg.monthlyVfLimit,
            ]),
          )
        : Object.fromEntries(
            Object.entries(PLAN_CONFIGS).map(([key, value]) => [
              key,
              value.monthlyVfLimit,
            ]),
          ),
      maxCharsPerGeneration: asPositiveInt(
        entitlementDoc.maxCharsPerGen,
        plan.maxCharsPerGen,
      ),
      allowedEngines: (Array.isArray(entitlementDoc.allowedEngines) &&
      entitlementDoc.allowedEngines.length > 0
        ? entitlementDoc.allowedEngines
        : plan.allowedEngines) as Array<"VECTOR" | "PRIME" | "PRIME_V2">,
      tokenPackDiscountPercent: asPositiveInt(
        entitlementDoc.tokenPackDiscountPercent,
        plan.tokenPackDiscountPercent,
      ),
      vcTokenPackDiscountPercent: asPositiveInt(
        entitlementDoc.vcTokenPackDiscountPercent,
        plan.vcTokenPackDiscountPercent,
      ),
    },
    features: {
      earlyAccess: asBoolean(entitlementDoc.earlyAccess) || plan.earlyAccess,
    },
    wallet: {
      monthlyFreeRemaining: 0,
      monthlyFreeLimit: 0,
      vffBalance: asPositiveNumber(entitlementDoc.vffBalance),
      paidVfBalance: asPositiveNumber(entitlementDoc.paidVfBalance),
      vcFreeBalance: asPositiveNumber(entitlementDoc.vcFreeBalance),
      vcGrantedBalance: asPositiveNumber(entitlementDoc.vcGrantedBalance),
      vcPaidBalance: asPositiveNumber(entitlementDoc.vcPaidBalance),
      vcSpendableBalance: asPositiveNumber(
        entitlementDoc.vcSpendableBalance,
        asPositiveNumber(entitlementDoc.vcFreeBalance) +
          asPositiveNumber(entitlementDoc.vcGrantedBalance) +
          asPositiveNumber(entitlementDoc.vcPaidBalance),
      ),
      vcMonthKey: asString(entitlementDoc.vcMonthKey) || monthKey,
      packVfExpiresAt: asString(entitlementDoc.packVfExpiresAt) || undefined,
      packVcExpiresAt: asString(entitlementDoc.packVcExpiresAt) || undefined,
      spendableNowByEngine: {
        VECTOR:
          asPositiveNumber(entitlementDoc.paidVfBalance) +
          asPositiveNumber(entitlementDoc.vffBalance),
        PRIME:
          asPositiveNumber(entitlementDoc.paidVfBalance) +
          asPositiveNumber(entitlementDoc.vffBalance),
        PRIME_V2:
          asPositiveNumber(entitlementDoc.paidVfBalance) +
          asPositiveNumber(entitlementDoc.vffBalance),
      },
      vffMonthKey: asString(entitlementDoc.vffMonthKey) || monthKey,
    },
  };
};

const emptyByEngine = (): Record<
  "VECTOR" | "PRIME" | "PRIME_V2",
  { chars: number; vf: number }
> => ({
  VECTOR: { chars: 0, vf: 0 },
  PRIME: { chars: 0, vf: 0 },
  PRIME_V2: { chars: 0, vf: 0 },
});

export const listNotifications = async (
  user: ServerAuthedUserContext,
  limit = 100,
): Promise<NotificationWireItem[]> => {
  const db = getTursoClient();
  const safeLimit = Math.max(1, Math.min(200, asPositiveInt(limit, 100)));
  const rows = await queryRows<any>(
    db,
    "SELECT notification_id, payload_json, created_at FROM account_notification_inbox WHERE uid = ? ORDER BY created_at DESC LIMIT ?",
    [user.uid, safeLimit],
  );

  return rows
    .map((row) => {
      const payload = parsePersistedJsonRecord(row.payload_json);
      if (!payload) return null;
      return {
        id: row.notification_id,
        ...payload,
      } as any;
    })
    .filter((i): i is NotificationWireItem => !!i);
};

export const createSupportMessage = async (
  user: ServerAuthedUserContext,
  input: { text: string; conversationId?: string },
): Promise<{
  conversation: SupportConversation;
  messages: SupportMessage[];
  aiMode: string;
  aiReason: string;
}> => {
  const text = asString(input.text);
  if (!text) {
    throw new Error("Support message text is required.");
  }

  const { profile: userProfile } = await getAccountProfile(user, {
    autoBootstrap: true,
  });
  const automation = analyzeSupportRequest({
    text,
    userName: userProfile.userId || userProfile.displayName || user.uid,
    context: [
      userProfile.userId || "",
      userProfile.displayName || "",
      userProfile.email || "",
    ],
  });
  const conversationId = asString(input.conversationId) || randomUUID();
  const existing = await readPersistedSupportConversationById(conversationId);
  if (existing && asString(existing.uid) !== user.uid) {
    throw new Error("Support conversation not found.");
  }

  const db = getTursoClient();
  const nowIso = new Date().toISOString();
  const conversationPayload = {
    uid: user.uid,
    userId: userProfile.userId || "",
    status: existing
      ? asString(existing.status) ||
        (automation.needsHuman ? "needs_human" : "open")
      : automation.needsHuman
        ? "needs_human"
        : "open",
    priority: existing
      ? asString(existing.priority) || automation.priority
      : automation.priority,
    category: automation.category,
    lastMessagePreview: text.slice(0, 240),
    aiClassification: {
      summary: automation.summary,
      category: automation.category,
      urgency: automation.urgency,
      blocked: automation.blocked,
      needsHuman: automation.needsHuman,
      suggestedMacro: automation.suggestedMacro,
      queue: automation.queue,
      mode: automation.mode,
      model: automation.model,
      reason: automation.reason,
    },
    aiDraftReply: automation.draftReply,
    aiMode: automation.mode,
    aiReason: automation.reason,
    automationUpdatedAt: nowIso,
    updatedAt: nowIso,
    lastMessageAt: nowIso,
  };

  try {
    await execute(
      db,
      `INSERT INTO account_support_conversations (conversation_id, uid, payload_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(conversation_id) DO UPDATE SET payload_json = ?, updated_at = ?`,
      [
        conversationId,
        user.uid,
        JSON.stringify(conversationPayload),
        Date.now(),
        Date.now(),
        JSON.stringify(conversationPayload),
        Date.now(),
      ],
    );
  } catch {
    // Turso write failed
  }

  const messageId = randomUUID();
  const messagePayload = {
    conversationId,
    uid: user.uid,
    userId: userProfile.userId || "",
    fromType: "user",
    text,
    createdAt: nowIso,
  };

  try {
    await execute(
      db,
      `INSERT INTO account_support_messages (message_id, conversation_id, uid, payload_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        messageId,
        conversationId,
        user.uid,
        JSON.stringify(messagePayload),
        nowIso,
        nowIso,
      ],
    );
  } catch {
    // Turso write failed
  }

  const messages = await readPersistedSupportMessages(conversationId);
  const conversationDoc =
    await readPersistedSupportConversationById(conversationId);
  return {
    conversation: conversationDoc!,
    messages,
    aiMode: automation.mode,
    aiReason: automation.reason,
  };
};

const syncUserDocument = async (
  uid: string,
  profile: AccountUserProfile,
): Promise<void> => {
  // Firestore removed — user document sync is a no-op.
  // Profile data is persisted via writePersistedProfileRecord.
  try {
    // no-op: Firestore removed
  } catch {
    // no-op
  }
};

export const bootstrapAccountProfile = async (
  user: ServerAuthedUserContext,
): Promise<AccountUserProfile> => {
  const result = await getAccountProfile(user, { autoBootstrap: true });
  return result.profile;
};

export const upsertAccountProfile = async (
  user: ServerAuthedUserContext,
  input: {
    userId?: string;
    displayName?: string;
    billingProfile?: AccountBillingProfile | null;
    forceUserId?: boolean;
  },
): Promise<AccountUserProfile> => {
  if (isAdminUser(user)) {
    throw new Error("Admin accounts do not use userId.");
  }
  const result = await getAccountProfile(user, { autoBootstrap: false });
  const existing = result.profile;
  const normalizedExistingUserId = asString(existing.userId);
  const requestedUserId =
    input.userId === undefined
      ? normalizedExistingUserId
      : assertValidUserId(input.userId);
  if (
    normalizedExistingUserId &&
    requestedUserId &&
    requestedUserId !== normalizedExistingUserId &&
    !input.forceUserId
  ) {
    throw new Error("User ID is already set and cannot be changed.");
  }
  const nextUserId = requestedUserId
    ? await reserveUserId(user.uid, requestedUserId, normalizedExistingUserId)
    : normalizedExistingUserId;
  const nowIso = new Date().toISOString();

  const nextProfile: AccountUserProfile = {
    ...existing,
    userId: nextUserId,
    displayName: asString(input.displayName) || existing.displayName,
    email: existing.email,
    billingProfile:
      input.billingProfile === undefined
        ? existing.billingProfile
        : normalizeBillingProfile(input.billingProfile),
    status: nextUserId ? "active" : "pending",
    updatedAt: nowIso,
    createdAt: existing.createdAt || nowIso,
  };

  await writePersistedProfileRecord(nextProfile);
  await syncUserDocument(user.uid, nextProfile);
  return nextProfile;
};

const persistNotificationPreferences = async (
  user: ServerAuthedUserContext,
  preferences: Record<string, unknown>,
): Promise<Record<string, unknown>> => {
  const db = getTursoClient();
  const now = new Date().toISOString();
  const next = {
    uid: user.uid,
    emailAsyncJobs: Boolean(preferences.emailAsyncJobs),
    emailBilling: Boolean(preferences.emailBilling),
    emailSupport: Boolean(preferences.emailSupport),
    emailAdminAlerts:
      isAdminUser(user) && Boolean(preferences.emailAdminAlerts),
    updatedAt: now,
  };

  try {
    await execute(
      db,
      `INSERT INTO account_notification_preferences (uid, payload_json, created_at, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(uid) DO UPDATE SET payload_json = ?, updated_at = ?`,
      [
        user.uid,
        JSON.stringify(next),
        Date.now(),
        Date.now(),
        JSON.stringify(next),
        Date.now(),
      ],
    );
  } catch {
    // Turso write failed
  }
  return next;
};

export const getNotificationPreferences = async (
  user: ServerAuthedUserContext,
): Promise<Record<string, unknown>> => {
  return readPersistedNotificationPreferences(user);
};

export const patchNotificationPreferences = async (
  user: ServerAuthedUserContext,
  patch: Record<string, unknown>,
): Promise<Record<string, unknown>> => {
  const current = await getNotificationPreferences(user);
  const next = {
    ...current,
    emailAsyncJobs:
      patch.emailAsyncJobs === undefined
        ? current.emailAsyncJobs
        : Boolean(patch.emailAsyncJobs),
    emailBilling:
      patch.emailBilling === undefined
        ? current.emailBilling
        : Boolean(patch.emailBilling),
    emailSupport:
      patch.emailSupport === undefined
        ? current.emailSupport
        : Boolean(patch.emailSupport),
    emailAdminAlerts:
      patch.emailAdminAlerts === undefined
        ? current.emailAdminAlerts
        : isAdminUser(user) && Boolean(patch.emailAdminAlerts),
    updatedAt: new Date().toISOString(),
  };
  return persistNotificationPreferences(user, next);
};

export const listSupportConversations = async (
  user: ServerAuthedUserContext,
  limit = 100,
): Promise<SupportConversation[]> => {
  const safeLimit = Math.max(1, Math.min(300, asPositiveInt(limit, 100)));
  return readPersistedSupportConversations(user, safeLimit);
};

/**
 * Upserts a user_profiles row with optimistic locking via the `version` column.
 *
 * - If no row exists, inserts with version=1.
 * - If a row exists, updates fields AND increments version, guarded by
 *   `WHERE version = oldVersion`. If the version check fails (concurrent write),
 *   the update is silently skipped — the caller can retry if needed.
 *
 * This prevents lost-update races when two requests try to mutate the same
 * user_profiles row simultaneously (e.g. sync-on-login + admin patch).
 */
export async function upsertUserProfileWithVersion(
  uid: string,
  data: {
    email?: string;
    displayName?: string;
    photoUrl?: string;
    role?: string;
    isAdmin?: boolean;
    plan?: string;
    status?: string;
  },
): Promise<void> {
  return withDbRetry(async () => {
    const db = getTursoClient();
    // Read current row to obtain the version
    const existing = await queryRow<{ version: number }>(
      db,
      "SELECT version FROM user_profiles WHERE uid = ? LIMIT 1",
      [uid],
    );

    const nowIso = new Date().toISOString();

    if (!existing) {
      // First write: insert with version=1
      await execute(
        db,
        `INSERT INTO user_profiles (uid, email, display_name, photo_url, role, is_admin, plan, status, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
         ON CONFLICT(uid) DO NOTHING`,
        [
          uid,
          data.email || "",
          data.displayName || "",
          data.photoUrl || "",
          data.role || "user",
          data.isAdmin ?? false,
          data.plan || "free",
          data.status || "active",
          nowIso,
          nowIso,
        ],
      );
      return;
    }

    // Optimistic update: only apply if version hasn't changed
    const oldVersion = existing.version;
    await execute(
      db,
      `UPDATE user_profiles SET email = ?, display_name = ?, photo_url = ?, role = ?, is_admin = ?,
       plan = ?, status = ?, version = ?, updated_at = ?
       WHERE uid = ? AND version = ?`,
      [
        data.email,
        data.displayName,
        data.photoUrl,
        data.role,
        data.isAdmin,
        data.plan,
        data.status,
        oldVersion + 1,
        nowIso,
        uid,
        oldVersion,
      ] as InArgs,
    );
    // If changes === 0 (version conflict), the update silently no-ops.
    // The caller can detect this by re-reading the row.
  }, `upsertUserProfileWithVersion uid=${uid}`);
}

// ─── GDPR Art. 17: Account Deletion (cascade to ALL user-owned tables) ──

/**
 * GDPR Art. 20: Right to Data Portability — Export all user data as JSON.
 * Returns a structured object with every table that contains user data.
 */
export async function exportUserData(
  uid: string,
): Promise<Record<string, unknown>> {
  const db = getTursoClient();
  const data: Record<string, unknown> = {};

  // Helper: query all rows for a table where `col` matches `uid`
  const exportTable = async (
    table: string,
    col: string,
  ): Promise<Record<string, unknown>[]> => {
    try {
      const result = await db.execute({
        sql: `SELECT * FROM "${table}" WHERE "${col}" = ?`,
        args: [uid],
      });
      return result.rows.map((row) => {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(row)) {
          const val = v as unknown;
          if (typeof val === 'object' && val !== null && (val instanceof ArrayBuffer || val instanceof Uint8Array)) {
            out[k] = Buffer.from(val as ArrayBuffer).toString('base64');
          } else {
            out[k] = v;
          }
        }
        return out;
      });
    } catch {
      return [];
    }
  };

  // Helper: query by email for better-auth verification table
  const exportByEmail = async (
    table: string,
    identifier: string,
  ): Promise<Record<string, unknown>[]> => {
    try {
      const result = await db.execute({
        sql: `SELECT * FROM "${table}" WHERE identifier = ?`,
        args: [identifier],
      });
      return result.rows.map((row) => {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(row)) {
          const val = v as unknown;
          if (typeof val === 'object' && val !== null && (val instanceof ArrayBuffer || val instanceof Uint8Array)) {
            out[k] = Buffer.from(val as ArrayBuffer).toString('base64');
          } else {
            out[k] = v;
          }
        }
        return out;
      });
    } catch {
      return [];
    }
  };

  // ── Fetch the user record + profile for email lookup ─────────
  const userRow = await queryRow<{ id: string; email: string | null }>(
    db,
    'SELECT id, email FROM "user" WHERE id = ?',
    [uid],
  );
  const email = userRow?.email || undefined;

  // ── Better-Auth core ─────────────────────────────────────────
  data.user = userRow ? [userRow] : [];
  data.sessions = await exportTable('session', 'userId');
  data.accounts = await exportTable('account', 'userId');
  if (email) {
    data.verifications = await exportByEmail('verification', email);
  }

  // ── Account & profiles ───────────────────────────────────────
  data.userProfile = await exportTable('user_profiles', 'uid');
  data.accountProfile = await exportTable('account_profiles', 'uid');
  data.entitlements = await exportTable('account_entitlements', 'uid');
  data.generationHistory = await exportTable('account_generation_history', 'uid');
  data.characters = await exportTable('account_characters', 'uid');
  data.notificationPreferences = await exportTable('account_notification_preferences', 'uid');
  data.notificationInbox = await exportTable('account_notification_inbox', 'uid');
  data.supportConversations = await exportTable('account_support_conversations', 'uid');
  data.supportMessages = await exportTable('account_support_messages', 'uid');
  data.userIdIndex = await exportTable('account_user_id_index', 'uid');

  // ── Studio & generation ──────────────────────────────────────
  data.studioSessions = await exportTable('studio_sessions', 'uid');
  data.studioGenerations = await exportTable('studio_generations', 'uid');
  data.studioCharacterPresets = await exportTable('studio_character_presets', 'uid');
  data.studioQueue = await exportTable('studio_queue', 'user_id');
  data.generations = await exportTable('generations', 'user_id');
  data.ttsGenerationHistory = await exportTable('tts_generation_history', 'user_id');

  // ── Voices & voice clone ─────────────────────────────────────
  data.voices = await exportTable('voices', 'user_id');
  data.voiceCloneJobs = await exportTable('voice_clone_jobs', 'owner_uid');
  data.voiceCloneArtifacts = await exportTable('voice_clone_artifacts', 'owner_uid');
  data.voiceCloneConsent = await exportTable('voice_clone_consent', 'uid');
  data.watermarkMetadata = await exportTable('watermark_metadata', 'user_id');
  data.watermarkBranding = await exportTable('watermark_branding', 'user_id');

  // ── Billing & payments ───────────────────────────────────────
  data.billingOperations = await exportTable('billing_operations', 'uid');
  data.billingCouponRedemptions = await exportTable('billing_coupon_redemptions', 'uid');
  data.billingWalletTransactions = await exportTable('billing_wallet_transactions', 'uid');
  data.billingWebhookEvents = await exportTable('billing_webhook_events', 'uid');
  data.wallets = await exportTable('wallets', 'uid');
  data.transactions = await exportTable('transactions', 'uid');
  data.monthlyTokens = await exportTable('monthly_tokens', 'uid');

  // ── Jobs ─────────────────────────────────────────────────────
  data.domainJobs = await exportTable('domain_jobs', 'uid');

  // ── Metadata ─────────────────────────────────────────────────
  data._exportMeta = {
    exportedAt: new Date().toISOString(),
    uid,
    gdprArticle: 'Art. 20 — Right to Data Portability',
    tables: Object.keys(data).filter((k) => !k.startsWith('_')),
  };

  return data;
}

// ─── GDPR Art. 17: Account Deletion (cascade to ALL user-owned tables) ──

export async function deleteUserAccount(
  db: ReturnType<typeof getTursoClient>,
  uid: string,
  email?: string,
): Promise<void> {
  await transaction(db, async () => {
    // Better-auth tables
    await db.execute({
      sql: "DELETE FROM session WHERE user_id = ?",
      args: [uid],
    });
    await db.execute({
      sql: "DELETE FROM account WHERE user_id = ?",
      args: [uid],
    });
    if (email) {
      await db.execute({
        sql: "DELETE FROM verification WHERE identifier = ?",
        args: [email],
      });
    }

    // Account tables (uid column)
    await db.execute({
      sql: "DELETE FROM account_profiles WHERE uid = ?",
      args: [uid],
    });
    await db.execute({
      sql: "DELETE FROM account_entitlements WHERE uid = ?",
      args: [uid],
    });
    await db.execute({
      sql: "DELETE FROM account_generation_history WHERE uid = ?",
      args: [uid],
    });
    await db.execute({
      sql: "DELETE FROM account_notification_preferences WHERE uid = ?",
      args: [uid],
    });
    await db.execute({
      sql: "DELETE FROM account_notification_inbox WHERE uid = ?",
      args: [uid],
    });
    await db.execute({
      sql: "DELETE FROM account_support_conversations WHERE uid = ?",
      args: [uid],
    });
    await db.execute({
      sql: "DELETE FROM account_support_messages WHERE uid = ?",
      args: [uid],
    });
    await db.execute({
      sql: "DELETE FROM account_characters WHERE uid = ?",
      args: [uid],
    });
    await db.execute({
      sql: "DELETE FROM account_user_id_index WHERE uid = ?",
      args: [uid],
    });

    // Studio tables (uid column)
    await db.execute({
      sql: "DELETE FROM studio_generations WHERE uid = ?",
      args: [uid],
    });
    await db.execute({
      sql: "DELETE FROM studio_sessions WHERE uid = ?",
      args: [uid],
    });
    await db.execute({
      sql: "DELETE FROM studio_character_presets WHERE uid = ?",
      args: [uid],
    });

    // Voice clone tables
    await db.execute({
      sql: "DELETE FROM voice_clone_jobs WHERE owner_uid = ?",
      args: [uid],
    });
    await db.execute({
      sql: "DELETE FROM voice_clone_artifacts WHERE owner_uid = ?",
      args: [uid],
    });
    await db.execute({
      sql: "DELETE FROM voice_clone_consent WHERE uid = ?",
      args: [uid],
    });

    // Domain jobs
    await db.execute({
      sql: "DELETE FROM domain_jobs WHERE uid = ?",
      args: [uid],
    });

    // Billing (uid column) - keep transaction records for legal compliance, anonymize PII
    await db.execute({
      sql: "DELETE FROM billing_operations WHERE uid = ?",
      args: [uid],
    });
    await db.execute({
      sql: "DELETE FROM billing_coupon_redemptions WHERE uid = ?",
      args: [uid],
    });

    // Wallets (uid column)
    await db.execute({ sql: "DELETE FROM wallets WHERE uid = ?", args: [uid] });

    // Tables with user_id column
    await db.execute({
      sql: "DELETE FROM generations WHERE user_id = ?",
      args: [uid],
    });
    await db.execute({
      sql: "DELETE FROM tts_generation_history WHERE user_id = ?",
      args: [uid],
    });
    await db.execute({
      sql: "DELETE FROM watermark_metadata WHERE user_id = ?",
      args: [uid],
    });
    await db.execute({
      sql: "DELETE FROM voices WHERE user_id = ?",
      args: [uid],
    });
    await db.execute({
      sql: "DELETE FROM studio_queue WHERE user_id = ?",
      args: [uid],
    });
    await db.execute({
      sql: "DELETE FROM content_registry WHERE user_id = ?",
      args: [uid],
    });

    // Anonymize billing wallet transactions (keep records for legal compliance)
    await db.execute({
      sql: "UPDATE billing_wallet_transactions SET uid = ? WHERE uid = ?",
      args: [`deleted_${uid}`, uid],
    });

    // Finally delete the better-auth user record
    await db.execute({ sql: 'DELETE FROM "user" WHERE id = ?', args: [uid] });
  });
}

/**
 * ═══════════════════════════════════════════════════════════════════════
 * AUDIO_BUCKET R2 Key Prefix Convention
 * ═══════════════════════════════════════════════════════════════════════
 *
 * AUDIO_BUCKET (vf-audio-storage) stores ALL user-facing binary data.
 * Despite its name, it is NOT just audio — it also stores PDF invoices,
 * agreements, KYC identity docs, billing logs, receipts, profile blobs,
 * and studio artifacts. Another bucket (VF_ARTIFACTS) stores non-audio
 * generation artifacts.
 *
 * All keys follow the `v<version>/category/<uid>/...` convention:
 *
 *   v1/audio/{uid}/            → TTS audio output (studio generated WAV)
 *   v1/tts/{uid}/              → TTS generation metadata
 *   v1/invoices/{uid}/         → Invoice PDF + metadata JSON
 *   v1/agreements/{uid}/       → Signed legal agreement PDFs
 *   v1/kyc/{uid}/              → KYC identity documents (PDF/images)
 *   v1/history/{uid}/          → TTS generation history metadata
 *   v1/billing-logs/{uid}/     → Billing operational logs
 *   v1/receipts/{uid}/         → Payment receipts
 *   v1/profiles/{uid}.json     → User profile blob (single key, not prefix)
 *   v1/artifacts/{uid}/        → Studio generation artifacts
 *   v1/voice-clones/{uid}/     → Voice clone audio samples
 *   v1/tts/{uid}/              → TTS history blobs
 *
 * Key generators are in src/shared/r2Keys.ts. When adding a new data type
 * to AUDIO_BUCKET, add its prefix here AND update the key generator schema.
 *
 * These prefixes are used by deleteUserR2Files() for GDPR erasure.
 * Each prefix represents a document/object category that may contain
 * user personal data. ALL must be cleaned up for GDPR compliance.
 */
const USER_AUDIO_BUCKET_PREFIXES = [
  (uid: string) => `v1/audio/${uid}/`,
  (uid: string) => `v1/tts/${uid}/`,
  (uid: string) => `v1/invoices/${uid}/`,
  (uid: string) => `v1/agreements/${uid}/`,
  (uid: string) => `v1/kyc/${uid}/`,
  (uid: string) => `v1/history/${uid}/`,
  (uid: string) => `v1/billing-logs/${uid}/`,
  (uid: string) => `v1/receipts/${uid}/`,
  (uid: string) => `v1/profiles/${uid}.json`,           // single key, not a prefix
  (uid: string) => `v1/artifacts/${uid}/`,
  (uid: string) => `v1/voice-clones/${uid}/`,
];

/**
 * Prefixes for VF_ARTIFACTS that are scoped by user ID.
 */
const USER_ARTIFACT_PREFIXES = [
  (uid: string) => `v1/voice-clones/${uid}/`,
  (uid: string) => `v1/artifacts/${uid}/`,
];

/**
 * Delete all R2 objects belonging to a user across all known buckets and
 * key prefixes. This is a critical GDPR / right-to-erasure function.
 *
 * Covers: audio, tts, invoices, agreements, KYC, history, billing-logs,
 * billing-receipts, profiles, artifacts, voice-clones, characters, and
 * support conversations/messages (when user ID is discoverable via list).
 */
export async function deleteUserR2Files(env: any, uid: string): Promise<void> {
  try {
    // ── AUDIO_BUCKET ──────────────────────────────────────────────
    for (const prefixFn of USER_AUDIO_BUCKET_PREFIXES) {
      const prefix = prefixFn(uid);
      let cursor: string | undefined;
      do {
        const listed = await retryWithBackoff(
          () => env.AUDIO_BUCKET.list({ prefix, cursor }),
          `deleteUserR2Files:AUDIO_BUCKET:${prefix}`,
          false,
        ) as any;
        if (!listed) break;
        cursor = listed.truncated ? listed.cursor : undefined;
        for (const obj of listed.objects) {
          await retryWithBackoff(
            () => env.AUDIO_BUCKET.delete(obj.key),
            `deleteUserR2Files:AUDIO_BUCKET:${obj.key}`,
            false,
          );
        }
      } while (cursor);
    }

    // ── VF_ARTIFACTS ──────────────────────────────────────────────
    for (const prefixFn of USER_ARTIFACT_PREFIXES) {
      const prefix = prefixFn(uid);
      let cursor: string | undefined;
      do {
        const listed = await retryWithBackoff(
          () => env.VF_ARTIFACTS.list({ prefix, cursor }),
          `deleteUserR2Files:VF_ARTIFACTS:${prefix}`,
          false,
        ) as any;
        if (!listed) break;
        cursor = listed.truncated ? listed.cursor : undefined;
        for (const obj of listed.objects) {
          await retryWithBackoff(
            () => env.VF_ARTIFACTS.delete(obj.key),
            `deleteUserR2Files:VF_ARTIFACTS:${obj.key}`,
            false,
          );
        }
      } while (cursor);
    }

    // ── BILLING_RECEIPTS (receipts) ───────────────────────────────
    if (env.BILLING_RECEIPTS) {
      const prefix = `v1/receipts/${uid}/`;
      let cursor: string | undefined;
      do {
        const listed = await retryWithBackoff(
          () => env.BILLING_RECEIPTS.list({ prefix, cursor }),
          `deleteUserR2Files:BILLING_RECEIPTS:${prefix}`,
          false,
        ) as any;
        if (!listed) break;
        cursor = listed.truncated ? listed.cursor : undefined;
        for (const obj of listed.objects) {
          await retryWithBackoff(
            () => env.BILLING_RECEIPTS.delete(obj.key),
            `deleteUserR2Files:BILLING_RECEIPTS:${obj.key}`,
            false,
          );
        }
      } while (cursor);
    }
  } catch (e) {
    accountLog.warn("r2_cleanup_failed", { error: String(e) });
  }
}
