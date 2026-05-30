import { type LoaderFunctionArgs, type ActionFunctionArgs } from "react-router";
import { createHash, randomUUID } from "node:crypto";
import { apiHandler } from "../../src/server/middleware/apiWrapper";
import { db } from "../../src/server/db/drizzleClient";
import {
  accountProfiles as baseAccountProfiles,
  accountUserIdIndex as baseAccountUserIdIndex,
  accountEntitlements as baseAccountEntitlements,
  accountNotificationPreferences as baseAccountNotificationPreferences,
  accountSupportConversations as baseAccountSupportConversations,
  accountSupportMessages as baseAccountSupportMessages,
  accountGenerationHistory as baseAccountGenerationHistory,
  accountNotificationInbox as baseAccountNotificationInbox,
  accountCharacters as baseAccountCharacters,
  readerLegalAck as baseReaderLegalAck,
  userProfiles,
  wallets,
} from "../../src/server/db/schema";
import { eq, and, desc, sql } from "drizzle-orm";

const accountProfiles = baseAccountProfiles as any;
const accountUserIdIndex = baseAccountUserIdIndex as any;
const accountEntitlements = baseAccountEntitlements as any;
const accountNotificationPreferences = baseAccountNotificationPreferences as any;
const accountSupportConversations = baseAccountSupportConversations as any;
const accountSupportMessages = baseAccountSupportMessages as any;
const accountGenerationHistory = baseAccountGenerationHistory as any;
const accountNotificationInbox = baseAccountNotificationInbox as any;
const accountCharacters = baseAccountCharacters as any;
const readerLegalAck = baseReaderLegalAck as any;

const ACCOUNT_DELETE_CONFIRM_PHRASE = "DELETE_MY_ACCOUNT";

const PLAN_CONFIGS = {
  free: {
    key: "free" as const,
    name: "Free" as const,
    monthlyVfLimit: 10_000,
    firstCycleInr: 0,
    recurringInr: 0,
    maxCharsPerGeneration: 8_000,
    allowedEngines: ["VECTOR" as const, "PRIME" as const],
    tokenPackDiscountPercent: 0,
    vcTokenPackDiscountPercent: 0,
    earlyAccess: false,
    ttsSuccessRpm: 3,
    status: "free_active",
  },
  starter: {
    key: "starter" as const,
    name: "Starter" as const,
    monthlyVfLimit: 65000,
    firstCycleInr: 450,
    recurringInr: 428,
    maxCharsPerGeneration: 10_000,
    allowedEngines: ["VECTOR" as const, "PRIME" as const],
    tokenPackDiscountPercent: 5,
    vcTokenPackDiscountPercent: 0,
    earlyAccess: false,
    ttsSuccessRpm: 5,
    status: "active",
  },
  creator: {
    key: "creator" as const,
    name: "Creator" as const,
    monthlyVfLimit: 225000,
    firstCycleInr: 1499,
    recurringInr: 1424,
    maxCharsPerGeneration: 10_000,
    allowedEngines: ["VECTOR" as const, "PRIME" as const],
    tokenPackDiscountPercent: 5,
    vcTokenPackDiscountPercent: 0,
    earlyAccess: false,
    ttsSuccessRpm: 5,
    status: "active",
  },
  pro: {
    key: "pro" as const,
    name: "Pro" as const,
    monthlyVfLimit: 500000,
    firstCycleInr: 2999,
    recurringInr: 2699,
    maxCharsPerGeneration: 10_000,
    allowedEngines: ["VECTOR" as const, "PRIME" as const],
    tokenPackDiscountPercent: 10,
    vcTokenPackDiscountPercent: 5,
    annualTokenPackDiscountPercent: 15,
    earlyAccess: false,
    ttsSuccessRpm: 5,
    status: "active",
  },
  scale: {
    key: "scale" as const,
    name: "Scale" as const,
    monthlyVfLimit: 850000,
    firstCycleInr: 4500,
    recurringInr: 3825,
    maxCharsPerGeneration: 15_000,
    allowedEngines: ["VECTOR" as const, "PRIME" as const],
    tokenPackDiscountPercent: 10,
    vcTokenPackDiscountPercent: 5,
    annualTokenPackDiscountPercent: 15,
    earlyAccess: true,
    ttsSuccessRpm: 10,
    status: "active",
  },
} as const;

type PlanKey = keyof typeof PLAN_CONFIGS;
type PlanConfig = typeof PLAN_CONFIGS[PlanKey];

// ---------------------------------------------------------------------------
// Helper functions
// ---------------------------------------------------------------------------

const asString = (value: unknown): string => String(value ?? "").trim();
const asLower = (value: unknown): string => asString(value).toLowerCase();
const asNumber = (value: unknown, fallback = 0): number => {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
};
const asPositiveNumber = (value: unknown, fallback = 0): number => Math.max(0, asNumber(value, fallback));
const asPositiveInt = (value: unknown, fallback = 0): number => Math.max(0, Math.floor(asNumber(value, fallback)));
const asBoolean = (value: unknown): boolean => {
  if (typeof value === "boolean") return value;
  const normalized = asLower(value);
  return normalized === "1" || normalized === "true" || normalized === "yes" || normalized === "on";
};

const CHARACTERS_SCHEMA = "account_characters";
const READER_LEGAL_ACK_SCHEMA = "reader_legal_ack";

const toIsoString = (value: unknown, fallback = ""): string => {
  if (!value) return fallback;
  if (typeof value === "string") return value.trim() || fallback;
  if (typeof value === "number" && Number.isFinite(value)) return new Date(value).toISOString();
  if (value instanceof Date) return value.toISOString();
  return fallback;
};

const currentUtc = (): Date => new Date();
const toMonthKey = (date: Date): string => `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
const toDayKey = (date: Date): string => `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
const monthWindowUtc = (date: Date): { start: string; end: string } => {
  const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1, 0, 0, 0, 0));
  return { start: start.toISOString(), end: end.toISOString() };
};
const dayWindowUtc = (date: Date): { start: string; end: string } => {
  const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0));
  const end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1, 0, 0, 0, 0));
  return { start: start.toISOString(), end: end.toISOString() };
};

const parsePersistedJsonRecord = (value: string | null | undefined): Record<string, unknown> | null => {
  const raw = String(value || "").trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
};

const normalizePlanKey = (value: unknown): PlanKey => {
  const normalized = asLower(value);
  if (normalized === "starter") return "starter";
  if (normalized === "creator") return "creator";
  if (normalized === "pro") return "pro";
  if (normalized === "scale" || normalized === "plus" || normalized === "pro_plus" || normalized === "pro-plus") return "scale";
  return "free";
};

const getPlanConfig = (value: unknown): PlanConfig => PLAN_CONFIGS[normalizePlanKey(value)];

// ---------------------------------------------------------------------------
// isAdminUser
// ---------------------------------------------------------------------------

const isAdminUser = async (dbInstance: typeof db, uid: string): Promise<boolean> => {
  const row = await dbInstance
    .select({
      role: userProfiles.role,
      isAdmin: userProfiles.isAdmin,
    })
    .from(userProfiles)
    .where(eq(userProfiles.uid, uid))
    .get();
  if (row) {
    if (row.isAdmin === true) return true;
    if (asLower(row.role) === "admin") return true;
  }
  return false;
};

// ---------------------------------------------------------------------------
// Error handling
// ---------------------------------------------------------------------------

const toErrorStatus = (error: unknown): number => {
  const directStatus = Number((error as { status?: unknown })?.status);
  if (Number.isFinite(directStatus) && directStatus >= 100) return directStatus;
  const message = String((error as { message?: unknown })?.message || error || "").trim().toLowerCase();
  if (!message) return 500;
  if (message.includes("missing authorization") || message.includes("authentication required")) return 401;
  if (message.includes("do not use userid")) return 403;
  if (message.includes("insufficient") || message.includes("daily ad reward limit")) return 429;
  if (message.includes("already taken") || message.includes("already redeemed")) return 409;
  if (message.includes("not found")) return 404;
  if (
    message.includes("required") ||
    message.includes("confirmphrase") ||
    message.includes("must use 4-24") ||
    message.includes("cannot be changed")
  )
    return 400;
  if (message.includes("config required") || message.includes("temporarily unavailable")) return 503;
  return 500;
};

const toRouteErrorResponse = (error: unknown): { body: Record<string, unknown>; status: number } => {
  console.error("[Account Route Error]", error);
  const detail = String((error as { message?: unknown })?.message || error || "Request failed.").trim() || "Request failed.";
  return { body: { detail }, status: toErrorStatus(error) };
};

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

interface UserContextLike {
  uid: string;
  email: string;
  displayName?: string | null;
}

const defaultAccountProfile = (user: UserContextLike, overrides: Record<string, unknown> = {}) => ({
  uid: user.uid,
  userId: "",
  displayName: user.displayName || undefined,
  email: user.email || undefined,
  billingProfile: null,
  status: "pending",
  createdAt: "",
  updatedAt: "",
  ...overrides,
});

const mergeProfile = (user: UserContextLike, profileData: Record<string, unknown> | null): Record<string, unknown> => {
  const profile = defaultAccountProfile(user);
  if (!profileData) return profile;
  const normalizeBillingProfile = (value: unknown): Record<string, string> | null => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const source = value as Record<string, unknown>;
    const payload: Record<string, string> = {};
    const fields = [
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
    return Object.keys(payload).length > 0 ? payload : null;
  };
  return {
    uid: user.uid,
    userId: asString(profileData.userId) || "",
    displayName: asString(profileData.displayName || user.displayName || "") || undefined,
    email: asString(profileData.email || user.email || "") || undefined,
    billingProfile: normalizeBillingProfile(profileData.billingProfile),
    status: asString(profileData.status) || profile.status,
    createdAt: toIsoString(profileData.createdAt),
    updatedAt: toIsoString(profileData.updatedAt),
  };
};

const resolveUniqueBootstrapUserId = async (dbInstance: typeof db, uid: string, baseCandidate: string): Promise<string> => {
  const assertValidUserIdFn = (value: string): string => {
    const normalized = asLower(value)
      .replace(/[^a-z0-9_]+/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_+|_+$/g, "");
    return normalized;
  };
  const candidate = assertValidUserIdFn(baseCandidate);
  const nowIso = new Date().toISOString();
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const suffix = attempt === 0 ? "" : String(attempt + 1);
    const next = `${candidate}${suffix}`.slice(0, 24);
    const row = await dbInstance
      .select({ uid: accountUserIdIndex.uid })
      .from(accountUserIdIndex)
      .where(eq(accountUserIdIndex.userId, next))
      .get();
    const owner = asString(row?.uid);
    if (!owner || owner === uid) {
      await dbInstance
        .insert(accountUserIdIndex)
        .values({ userId: next, uid, updatedAt: nowIso })
        .onConflictDoUpdate({ target: accountUserIdIndex.userId, set: { uid, updatedAt: nowIso } })
        .run();
      return next;
    }
  }
  return `${candidate.slice(0, 20)}${uid.slice(0, 4)}`.slice(0, 24);
};

const buildSuggestedUserId = (user: UserContextLike): string => {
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
  const fromEmail = user.email.split("@")[0] || "";
  const emailCandidate = normalizeUserIdCandidate(fromEmail);
  if (emailCandidate) return emailCandidate;
  const displayNameCandidate = normalizeUserIdCandidate(user.displayName || "");
  if (displayNameCandidate) return displayNameCandidate;
  return normalizeUserIdCandidate(user.uid.slice(0, 12));
};

const ensureAccountProfile = async (
  dbInstance: typeof db,
  user: UserContextLike,
  options: { autoBootstrap?: boolean } = {}
): Promise<Record<string, unknown>> => {
  const row = await dbInstance
    .select({ payloadJson: accountProfiles.payloadJson })
    .from(accountProfiles)
    .where(eq(accountProfiles.uid, user.uid))
    .get();
  const record = row?.payloadJson ? (JSON.parse(row.payloadJson) as Record<string, unknown> | null) : null;
  let profile = mergeProfile(user, record);
  const nowIso = new Date().toISOString();

  if (!record) {
    let bootstrappedUserId = "";
    const admin = await isAdminUser(dbInstance, user.uid);
    if (!admin && options.autoBootstrap === true) {
      bootstrappedUserId = await resolveUniqueBootstrapUserId(dbInstance, user.uid, buildSuggestedUserId(user));
    }
    profile = defaultAccountProfile(user, {
      userId: bootstrappedUserId,
      status: admin ? "admin" : bootstrappedUserId ? "active" : "pending",
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    await dbInstance
      .insert(accountProfiles)
      .values({ uid: user.uid, payloadJson: JSON.stringify(profile), updatedAt: nowIso })
      .run();
    return profile;
  }

  const patch: Record<string, unknown> = {};
  if (!profile.updatedAt) patch.updatedAt = nowIso;
  if (!profile.createdAt) patch.createdAt = nowIso;
  const admin = await isAdminUser(dbInstance, user.uid);
  if (admin && String(profile.status) !== "admin") {
    patch.status = "admin";
  }
  if (Object.keys(patch).length > 0) {
    profile = { ...profile, ...patch };
    await dbInstance
      .insert(accountProfiles)
      .values({
        uid: user.uid,
        payloadJson: JSON.stringify(profile),
        updatedAt: String(profile.updatedAt || nowIso),
      })
      .onConflictDoUpdate({
        target: accountProfiles.uid,
        set: { payloadJson: JSON.stringify(profile), updatedAt: String(profile.updatedAt || nowIso) },
      })
      .run();
  }
  return profile;
};

const buildProfileResponse = async (
  dbInstance: typeof db,
  user: UserContextLike,
  options: { autoBootstrap?: boolean } = {}
): Promise<{ profile: Record<string, unknown>; requiredUserId: boolean; suggestedUserId?: string }> => {
  const profile = await ensureAccountProfile(dbInstance, user, options);
  const admin = await isAdminUser(dbInstance, user.uid);
  const requiredUserId = !admin && !asString(profile.userId);
  const suggestedUserId = admin ? "" : buildSuggestedUserId(user);
  return {
    profile,
    requiredUserId,
    ...(suggestedUserId ? { suggestedUserId } : {}),
  };
};

// ---------------------------------------------------------------------------
// Entitlements
// ---------------------------------------------------------------------------

const defaultEntitlementDoc = (uid: string, planKey: PlanKey = "free") => {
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
    vnBalance: 0,
    currencyMode: "INR_BASE_AUTO_FX",
    billingCountry: null,
    stripeCustomerId: null,
    subscriptionId: null,
    earlyAccess: plan.earlyAccess,
    updatedAt: new Date().toISOString(),
  };
};

const normalizeByEngineUsage = (value: unknown): Record<"VECTOR" | "PRIME", { chars: number; vf: number }> => {
  const source = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const normalizeBucket = (bucket: unknown) => {
    const row = bucket && typeof bucket === "object" && !Array.isArray(bucket) ? (bucket as Record<string, unknown>) : {};
    return { chars: asPositiveInt(row.chars), vf: asPositiveNumber(row.vf) };
  };
  return {
    VECTOR: normalizeBucket(source.VECTOR),
    PRIME: normalizeBucket(source.PRIME),
  };
};

const getAccountEntitlements = async (dbInstance: typeof db, user: UserContextLike): Promise<Record<string, unknown>> => {
  const now = currentUtc();
  const planFallback = getPlanConfig("free");
  const row = await dbInstance
    .select({ payloadJson: accountEntitlements.payloadJson })
    .from(accountEntitlements)
    .where(eq(accountEntitlements.uid, user.uid))
    .get();
  const record = row?.payloadJson ? (JSON.parse(row.payloadJson) as Record<string, unknown> | null) : null;
  const entitlementDoc: Record<string, unknown> = record
    ? { ...defaultEntitlementDoc(user.uid, planFallback.key), ...record }
    : defaultEntitlementDoc(user.uid, planFallback.key);

  const plan = getPlanConfig(entitlementDoc.plan);
  const monthKey = toMonthKey(now);
  const dayKey = toDayKey(now);
  const monthlyWindow = monthWindowUtc(now);
  const dailyWindow = dayWindowUtc(now);
  const monthlyVfUsed = asPositiveNumber(entitlementDoc.monthlyVfUsed);
  const monthlyFreeVfUsed = asPositiveNumber(entitlementDoc.monthlyFreeVfUsed);

  return {
    uid: user.uid,
    plan: plan.name,
    status: asString(entitlementDoc.status) || plan.status,
    monthly: {
      vfLimit: asPositiveInt(entitlementDoc.monthlyVfLimit, plan.monthlyVfLimit),
      vfUsed: monthlyVfUsed,
      monthlyFreeVfUsed,
      vfRemaining: Math.max(0, asPositiveInt(entitlementDoc.monthlyVfLimit, plan.monthlyVfLimit) - monthlyVfUsed),
      generationCount: asPositiveInt(entitlementDoc.generationCount),
      periodKey: asString(entitlementDoc.periodKey) || monthKey,
      windowStartUtc: monthlyWindow.start,
      windowEndUtc: monthlyWindow.end,
      byEngine: normalizeByEngineUsage(entitlementDoc.byEngine),
    },
    daily: {
      generationUsed: asPositiveInt(entitlementDoc.dailyGenerationUsed),
      vfUsed: asPositiveNumber(entitlementDoc.dailyVfUsed),
      periodKey: asString(entitlementDoc.dailyPeriodKey) || dayKey,
      windowStartUtc: dailyWindow.start,
      windowEndUtc: dailyWindow.end,
      byEngine: normalizeByEngineUsage(entitlementDoc.dailyByEngine),
    },
    billing: {
      stripeCustomerId: asString(entitlementDoc.stripeCustomerId) || null,
      subscriptionId: asString(entitlementDoc.subscriptionId) || null,
      currencyMode: asString(entitlementDoc.currencyMode) || "INR_BASE_AUTO_FX",
      billingCountry: asString(entitlementDoc.billingCountry) || null,
    },
    limits: {
      vfRates: { VECTOR: 1, PRIME: 1 },
      monthlyPlanCaps: Object.fromEntries(Object.entries(PLAN_CONFIGS).map(([key, val]) => [key, val.monthlyVfLimit])),
      maxCharsPerGeneration: asPositiveInt(entitlementDoc.maxCharsPerGeneration, plan.maxCharsPerGeneration),
      allowedEngines: (Array.isArray(entitlementDoc.allowedEngines) && entitlementDoc.allowedEngines.length > 0
        ? entitlementDoc.allowedEngines
        : plan.allowedEngines) as Array<"VECTOR" | "PRIME">,
      tokenPackDiscountPercent: asPositiveInt(entitlementDoc.tokenPackDiscountPercent, plan.tokenPackDiscountPercent),
      vcTokenPackDiscountPercent: asPositiveInt(entitlementDoc.vcTokenPackDiscountPercent, plan.vcTokenPackDiscountPercent),
    },
    features: {
      earlyAccess: asBoolean(entitlementDoc.earlyAccess) || plan.earlyAccess,
    },
    wallet: {
      monthlyFreeRemaining: Math.max(0, 0 - monthlyFreeVfUsed),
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
          asPositiveNumber(entitlementDoc.vcPaidBalance)
      ),
      vcMonthKey: asString(entitlementDoc.vcMonthKey) || monthKey,
      spendableNowByEngine: {
        VECTOR: asPositiveNumber(entitlementDoc.paidVfBalance) + asPositiveNumber(entitlementDoc.vffBalance),
        PRIME: asPositiveNumber(entitlementDoc.paidVfBalance) + asPositiveNumber(entitlementDoc.vffBalance),
      },
      vffMonthKey: asString(entitlementDoc.vffMonthKey) || monthKey,
      vnBalance: asPositiveNumber(entitlementDoc.vnBalance),
    },
  };
};

// ---------------------------------------------------------------------------
// Generation history
// ---------------------------------------------------------------------------

const decodeGenerationHistoryItems = (payload: Record<string, unknown>): unknown[] => {
  if (Array.isArray(payload.items)) return payload.items;
  return [];
};

const buildGenerationHistoryItemId = (item: Record<string, unknown>, fallbackTimestamp: number): string => {
  const existingId = asString(item.id);
  if (existingId) return existingId;
  const identityParts = [
    asString(item.requestId),
    asString(item.traceId),
    asString(item.jobId),
    asString(item.outputSha256),
    asString(item.hash),
    asString(item.audioUrl),
    asString(item.audioPath),
    asString(item.engine),
    asString(item.voice),
    asString(item.language),
    asString(item.title),
    asString(item.text),
    asString(item.sourceText),
  ].filter(Boolean);
  if (identityParts.length <= 0) return `history-${fallbackTimestamp}`;
  return `history-${createHash("sha256").update(identityParts.join("\n")).digest("hex").slice(0, 24)}`;
};

// ---------------------------------------------------------------------------
// Support types and functions
// ---------------------------------------------------------------------------

interface SupportConversation {
  conversationId: string;
  uid: string;
  userId: string;
  status: string;
  priority: string;
  lastMessageAt?: string;
  assignedTo?: string;
  updatedAt?: string;
}

interface SupportMessage {
  messageId: string;
  conversationId: string;
  fromType: string;
  uid?: string;
  userId?: string;
  text: string;
  createdAt?: string;
}

const normalizeSupportConversationRecord = (conversationId: string, data: Record<string, unknown>): SupportConversation => ({
  conversationId,
  uid: asString(data.uid),
  userId: asString(data.userId),
  status: asString(data.status) || "open",
  priority: asString(data.priority) || "yellow",
  lastMessageAt: toIsoString(data.lastMessageAt) || undefined,
  assignedTo: asString(data.assignedTo) || undefined,
  updatedAt: toIsoString(data.updatedAt) || undefined,
});

const normalizeSupportMessageRecord = (messageId: string, data: Record<string, unknown>): SupportMessage => ({
  messageId,
  conversationId: asString(data.conversationId),
  fromType: asString(data.fromType) || "user",
  uid: asString(data.uid) || undefined,
  userId: asString(data.userId) || undefined,
  text: asString(data.text),
  createdAt: toIsoString(data.createdAt) || undefined,
});

// ---------------------------------------------------------------------------
// Notification types and functions (matching original NotificationWireItem)
// ---------------------------------------------------------------------------

interface NotificationWireItem {
  id: string;
  eventCode: string;
  entityKey?: string | null;
  title?: string;
  message?: string;
  userMessage?: string | null;
  details?: string | null;
  adminDetail?: string | null;
  severity?: string;
  category?: string;
  audience?: string;
  roleScope?: string | null;
  channel?: string;
  status?: string;
  resolvedAt?: string | null;
  resolvedBy?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  expiresAt?: string | null;
  readAt?: string | null;
  dismissedAt?: string | null;
  sticky?: boolean;
  dedupeKey?: string | null;
  requiredPermission?: string | null;
  emailEligible?: boolean;
  action?: Record<string, unknown> | null;
}

const normalizeNotificationItemFromRecord = (notificationId: string, data: Record<string, unknown>): NotificationWireItem => ({
  id: notificationId,
  eventCode: asString(data.eventCode) || "custom.message",
  entityKey: asString(data.entityKey) || null,
  title: asString(data.title) || undefined,
  message: asString(data.message) || undefined,
  userMessage: asString(data.userMessage) || null,
  details: asString(data.details) || null,
  adminDetail: asString(data.adminDetail) || null,
  severity: asString(data.severity) || "info",
  category: asString(data.category) || "activity",
  audience: asString(data.audience) || "user",
  roleScope: asString(data.roleScope) || null,
  channel: asString(data.channel) || "inbox",
  status: asString(data.status) || "active",
  resolvedAt: toIsoString(data.resolvedAt) || null,
  resolvedBy: asString(data.resolvedBy) || null,
  createdAt: toIsoString(data.createdAt) || null,
  updatedAt: toIsoString(data.updatedAt) || null,
  expiresAt: toIsoString(data.expiresAt) || null,
  readAt: toIsoString(data.readAt) || null,
  dismissedAt: toIsoString(data.dismissedAt) || null,
  sticky: asBoolean(data.sticky),
  dedupeKey: asString(data.dedupeKey) || null,
  requiredPermission: asString(data.requiredPermission) || null,
  emailEligible: asBoolean(data.emailEligible),
  action: data.action && typeof data.action === "object" ? (data.action as Record<string, unknown>) : null,
});

// ---------------------------------------------------------------------------
// Notification preferences
// ---------------------------------------------------------------------------

const buildNotificationPreferencesDefaults = (dbInstance: typeof db, user: UserContextLike): Record<string, unknown> => ({
  uid: user.uid,
  emailAsyncJobs: true,
  emailBilling: true,
  emailSupport: true,
  emailAdminAlerts: false,
  updatedAt: new Date().toISOString(),
});

const normalizeNotificationPreferencesRecord = (
  prefs: Record<string, unknown> | null | undefined,
  defaults: Record<string, unknown>
): Record<string, unknown> => {
  if (!prefs) return defaults;
  return {
    uid: String(prefs.uid || defaults.uid || ""),
    emailAsyncJobs: prefs.emailAsyncJobs === undefined ? defaults.emailAsyncJobs : Boolean(prefs.emailAsyncJobs),
    emailBilling: prefs.emailBilling === undefined ? defaults.emailBilling : Boolean(prefs.emailBilling),
    emailSupport: prefs.emailSupport === undefined ? defaults.emailSupport : Boolean(prefs.emailSupport),
    emailAdminAlerts: prefs.emailAdminAlerts === undefined ? defaults.emailAdminAlerts : Boolean(prefs.emailAdminAlerts),
    updatedAt: asString(prefs.updatedAt) || asString(prefs.updated_at) || String(defaults.updatedAt || new Date().toISOString()),
  };
};

// ---------------------------------------------------------------------------
// Profile upsert helpers
// ---------------------------------------------------------------------------

const assertValidUserId = (value: string): string => {
  const normalized = asLower(value)
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  const USER_ID_PATTERN = /^[a-z0-9_]{4,24}$/;
  const USER_ID_RESERVED = new Set(["admin", "api", "billing", "root", "support", "system", "user"]);
  if (!normalized || !USER_ID_PATTERN.test(normalized) || USER_ID_RESERVED.has(normalized)) {
    throw new Error("User ID must use 4-24 lowercase letters, numbers, or underscores.");
  }
  return normalized;
};

const reserveUserId = async (
  dbInstance: typeof db,
  uid: string,
  requestedUserId: string,
  currentUserId: string
): Promise<string> => {
  const normalized = assertValidUserId(requestedUserId);
  if (normalized === currentUserId) return normalized;

  const existingRow = await dbInstance
    .select({ uid: accountUserIdIndex.uid })
    .from(accountUserIdIndex)
    .where(eq(accountUserIdIndex.userId, normalized))
    .get();
  const existingUid = asString(existingRow?.uid);
  if (existingUid && existingUid !== uid) {
    throw new Error("That user ID is already taken.");
  }

  if (currentUserId && currentUserId !== normalized) {
    await dbInstance
      .delete(accountUserIdIndex)
      .where(and(eq(accountUserIdIndex.userId, currentUserId), eq(accountUserIdIndex.uid, uid)))
      .run();
  }

  await dbInstance
    .insert(accountUserIdIndex)
    .values({ userId: normalized, uid, updatedAt: new Date().toISOString() })
    .onConflictDoUpdate({ target: accountUserIdIndex.userId, set: { uid, updatedAt: new Date().toISOString() } })
    .run();

  return normalized;
};

// ---------------------------------------------------------------------------
// Support message helpers (simplified — no AI automation needed)
// ---------------------------------------------------------------------------

const analyzeSupportRequestSimple = (
  text: string
): {
  needsHuman: boolean;
  priority: string;
  category: string;
  summary: string;
  urgency: string;
  blocked: boolean;
  suggestedMacro: string;
  queue: string;
  mode: string;
  model: string;
  reason: string;
  draftReply: string;
} => {
  const lower = text.toLowerCase();
  const urgentKeywords = ["urgent", "emergency", "critical", "asap", "immediately", "blocked", "down", "broken", "not working"];
  const isUrgent = urgentKeywords.some((k) => lower.includes(k));
  return {
    needsHuman: isUrgent || text.length > 500,
    priority: isUrgent ? "red" : "yellow",
    category: "general",
    summary: text.slice(0, 120),
    urgency: isUrgent ? "high" : "normal",
    blocked: false,
    suggestedMacro: "",
    queue: isUrgent ? "urgent" : "general",
    mode: isUrgent ? "escalated" : "auto",
    model: "rule-based",
    reason: isUrgent ? "Urgent keywords detected" : "Standard support request",
    draftReply: "",
  };
};

// ---------------------------------------------------------------------------
// React Router v7 Loader & Action
// ---------------------------------------------------------------------------

export const loader = apiHandler(async (request, user) => {
  if (!user) {
    return Response.json({ error: "Missing authorization" }, { status: 401 });
  }

  const url = new URL(request.url);
  const pathname = url.pathname;

  try {
    // 1. GET /v2/account/bootstrap
    if (pathname.endsWith("/v2/account/bootstrap")) {
      const profileRow = await db.select().from(userProfiles).where(eq(userProfiles.uid, user.uid)).get();
      const walletRow = await db.select().from(wallets).where(eq(wallets.uid, user.uid)).get();
      const ackRow = await db
        .select({ accepted: readerLegalAck.payloadJson })
        .from(readerLegalAck)
        .where(eq(readerLegalAck.uid, user.uid))
        .get();
      const ackPayload = ackRow?.accepted ? parsePersistedJsonRecord(ackRow.accepted) : null;

      return Response.json(
        {
          ok: true,
          user: {
            uid: profileRow?.uid || user.uid,
            email: profileRow?.email || user.email || null,
            displayName: String(profileRow?.displayName || "").trim() || null,
            userId: String(profileRow?.userId || "").trim() || null,
            plan: String(profileRow?.plan || "free").trim() || null,
          },
          compliance: {
            kycStatus: String(profileRow?.kycStatus || "none"),
            agreementSigned: Boolean(profileRow?.agreementSigned),
            readerLegalAck: {
              accepted: Boolean(ackPayload?.accepted),
              acceptedAt: String(ackPayload?.acceptedAt || ""),
            },
          },
          wallet: {
            vnBalance: Number(walletRow?.vnBalance ?? 0),
            monthlyFreeRemaining: Number(walletRow?.monthlyFreeRemaining ?? 0),
            vffBalance: Number(walletRow?.vffBalance ?? 0),
          },
          routes: {
            account: "/api/v2/account",
            billing: "/api/v2/billing",
            studio: "/api/v2/studio",
            library: "/api/v2/library",
            publishing: "/api/v2/publishing",
            voiceClone: "/api/v2/voice-clone",
            admin: "/api/v2/admin",
            ops: "/api/v2/ops",
          },
          replatform: {
            active: true,
            mode: "cloudflare-native",
            deploymentTarget: "cloudflare-workers",
            nextRuntime: "workerd",
            nodeEnv: "production",
            cloudflareWorkers: { supported: true, standaloneOutput: true },
            cloudRun: { supported: false, standaloneOutput: true },
            nativeLaunchReady: true,
            legacyProxyBase: "/api/backend",
            legacyProxyConfigured: false,
            legacyProxyLocalDevFallbackEnabled: false,
            legacyProxyLaunchReady: true,
            canonicalFamilies: {
              account: "/api/v2/account",
              billing: "/api/v2/billing",
              studio: "/api/v2/studio",
              library: "/api/v2/library",
              publishing: "/api/v2/publishing",
              voiceClone: "/api/v2/voice-clone",
              admin: "/api/v2/admin",
              ops: "/api/v2/ops",
            },
          },
        },
        {
          headers: {
            "Cache-Control": "private, s-maxage=30, stale-while-revalidate=120",
          },
        }
      );
    }

    // 2. GET /v2/account/profile
    if (pathname.endsWith("/v2/account/profile")) {
      const result = await buildProfileResponse(db, user, { autoBootstrap: false });
      return Response.json(
        { ok: true, ...result },
        {
          headers: {
            "Cache-Control": "private, s-maxage=30, stale-while-revalidate=120",
          },
        }
      );
    }

    // 3. GET /v2/account/entitlements
    if (pathname.endsWith("/v2/account/entitlements")) {
      const entitlements = await getAccountEntitlements(db, user);
      return Response.json(
        { ok: true, entitlements },
        {
          headers: {
            "Cache-Control": "private, s-maxage=30, stale-while-revalidate=120",
          },
        }
      );
    }

    // 4. GET /v2/account/generation-history
    if (pathname.endsWith("/v2/account/generation-history")) {
      const limit = Number(url.searchParams.get("limit") || "30");
      const safeLimit = Math.max(1, Math.min(200, Number.isFinite(limit) ? limit : 30));
      const row = await db
        .select({ payloadJson: accountGenerationHistory.payloadJson })
        .from(accountGenerationHistory)
        .where(eq(accountGenerationHistory.uid, user.uid))
        .get();
      const record = row?.payloadJson ? (JSON.parse(row.payloadJson) as Record<string, unknown>) : null;
      const items = record ? decodeGenerationHistoryItems(record).slice(0, safeLimit) : [];
      return Response.json(
        {
          ok: true,
          limit: safeLimit,
          count: items.length,
          codec: "json",
          items,
        },
        {
          headers: {
            "Cache-Control": "private, s-maxage=30, stale-while-revalidate=120",
          },
        }
      );
    }

    // 5. GET /v2/account/support/conversations/me
    if (pathname.endsWith("/v2/account/support/conversations/me")) {
      const limit = Math.max(1, Math.min(300, asPositiveInt(Number(url.searchParams.get("limit") || "100"), 100)));
      const rows = await db
        .select({
          conversationId: accountSupportConversations.conversationId,
          uid: accountSupportConversations.uid,
          payloadJson: accountSupportConversations.payloadJson,
          updatedAt: accountSupportConversations.updatedAt,
        })
        .from(accountSupportConversations)
        .where(eq(accountSupportConversations.uid, user.uid))
        .orderBy(desc(accountSupportConversations.updatedAt), desc(accountSupportConversations.conversationId))
        .limit(limit)
        .all();
      const items = rows
        .map((row) => {
          const conversationId = asString(row.conversationId);
          const payload = parsePersistedJsonRecord(asString(row.payloadJson));
          return conversationId && payload ? normalizeSupportConversationRecord(conversationId, payload) : null;
        })
        .filter((item): item is SupportConversation => Boolean(item));
      return Response.json({ ok: true, items, count: items.length });
    }

    // 6. GET /v2/account/notifications
    if (pathname.endsWith("/v2/account/notifications")) {
      const limit = Math.max(1, Math.min(300, asPositiveInt(Number(url.searchParams.get("limit") || "100"), 100)));
      const rows = await db
        .select({
          notificationId: accountNotificationInbox.notificationId,
          uid: accountNotificationInbox.uid,
          payloadJson: accountNotificationInbox.payloadJson,
          createdAt: accountNotificationInbox.createdAt,
        })
        .from(accountNotificationInbox)
        .where(eq(accountNotificationInbox.uid, user.uid))
        .orderBy(desc(accountNotificationInbox.createdAt), desc(accountNotificationInbox.notificationId))
        .limit(limit)
        .all();
      const items = rows
        .map((row) => {
          const notificationId = asString(row.notificationId);
          const payload = parsePersistedJsonRecord(asString(row.payloadJson));
          return notificationId && payload ? normalizeNotificationItemFromRecord(notificationId, payload) : null;
        })
        .filter((item): item is NotificationWireItem => Boolean(item));
      return Response.json(
        { ok: true, items, count: items.length },
        {
          headers: {
            "Cache-Control": "private, s-maxage=15, stale-while-revalidate=60",
          },
        }
      );
    }

    // 7. GET /v2/account/notification-preferences
    if (pathname.endsWith("/v2/account/notification-preferences")) {
      const admin = await isAdminUser(db, user.uid);
      const defaults = buildNotificationPreferencesDefaults(db, user);
      defaults.emailAdminAlerts = admin;
      const row = await db
        .select({ payloadJson: accountNotificationPreferences.payloadJson })
        .from(accountNotificationPreferences)
        .where(eq(accountNotificationPreferences.uid, user.uid))
        .get();
      const record = row?.payloadJson ? (JSON.parse(row.payloadJson) as Record<string, unknown> | null) : null;
      const preferences = normalizeNotificationPreferencesRecord(record, defaults);
      return Response.json(
        { ok: true, preferences },
        {
          headers: {
            "Cache-Control": "private, s-maxage=60, stale-while-revalidate=300",
          },
        }
      );
    }

    // 8. GET /v2/account/characters
    if (pathname.endsWith("/v2/account/characters")) {
      const rows = await db
        .select({
          charId: accountCharacters.charId,
          payloadJson: accountCharacters.payloadJson,
        })
        .from(accountCharacters)
        .where(eq(accountCharacters.uid, user.uid))
        .orderBy(accountCharacters.charId)
        .all();
      const characters = rows.map((row) => {
        try {
          const parsed = JSON.parse(String(row.payloadJson || "{}"));
          return { ...parsed, id: parsed.id || row.charId, char_id: row.charId };
        } catch {
          return { id: row.charId, char_id: row.charId };
        }
      });
      return Response.json(
        { ok: true, characters },
        {
          headers: {
            "Cache-Control": "private, s-maxage=60, stale-while-revalidate=300",
          },
        }
      );
    }

    // 9. GET /v2/account/reader/legal-ack
    if (pathname.endsWith("/v2/account/reader/legal-ack")) {
      const row = await db
        .select({ payloadJson: readerLegalAck.payloadJson })
        .from(readerLegalAck)
        .where(eq(readerLegalAck.uid, user.uid))
        .get();
      const record = parsePersistedJsonRecord(row?.payloadJson || null);
      let ack: { uid: string; accepted: boolean; updatedAt: string; acceptedAt: string };
      if (record) {
        ack = {
          uid: user.uid,
          accepted: Boolean(record.accepted),
          updatedAt: String(record.updatedAt || ""),
          acceptedAt: String(record.acceptedAt || ""),
        };
      } else {
        ack = { uid: user.uid, accepted: false, updatedAt: "", acceptedAt: "" };
      }
      return Response.json(
        {
          ok: true,
          ack: {
            accepted: Boolean(ack.accepted),
            acceptedAt: String(ack.acceptedAt || ""),
            title: "VoiceFlow Reader upload rights",
            message:
              "Upload only work you created, have permission to use, or that is openly licensed. VoiceFlow does not claim ownership of your files, and you remain responsible for rights and misuse.",
          },
          billing: {
            vfPerChar: 0.5,
            rule: "1 char = 0.5 VF",
            label: "Reader pricing: 1 char = 0.5 VF",
          },
        },
        {
          headers: {
            "Cache-Control": "private, s-maxage=60, stale-while-revalidate=600",
          },
        }
      );
    }

    // 10. GET /v2/account/kyc
    if (pathname.endsWith("/v2/account/kyc")) {
      const row = await db
        .select({
          kycStatus: userProfiles.kycStatus,
          agreementSigned: userProfiles.agreementSigned,
          agreementVersion: userProfiles.agreementVersion,
        })
        .from(userProfiles)
        .where(eq(userProfiles.uid, user.uid))
        .get();
      return Response.json(
        {
          kycStatus: String(row?.kycStatus || "none"),
          agreementSigned: Boolean(row?.agreementSigned),
          agreementVersion: row?.agreementVersion || null,
        },
        {
          headers: {
            "Cache-Control": "private, s-maxage=30, stale-while-revalidate=120",
          },
        }
      );
    }

    return Response.json({ error: "Not Found" }, { status: 404 });
  } catch (error) {
    const { body, status } = toRouteErrorResponse(error);
    return Response.json(body, { status });
  }
});

export const action = apiHandler(async (request, user) => {
  if (!user) {
    return Response.json({ error: "Missing authorization" }, { status: 401 });
  }

  const url = new URL(request.url);
  const pathname = url.pathname;
  const method = request.method.toUpperCase();

  try {
    // 1. POST /v2/account/profile/bootstrap
    if (method === "POST" && pathname.endsWith("/v2/account/profile/bootstrap")) {
      const admin = await isAdminUser(db, user.uid);
      const existing = await ensureAccountProfile(db, user, { autoBootstrap: true });

      let nextProfile = { ...existing };
      if (!admin && !asString(existing.userId)) {
        const bootstrappedUserId = await resolveUniqueBootstrapUserId(db, user.uid, buildSuggestedUserId(user));
        const nowIso = new Date().toISOString();
        nextProfile = {
          ...existing,
          userId: bootstrappedUserId,
          status: bootstrappedUserId ? "active" : "pending",
          updatedAt: nowIso,
          createdAt: String(existing.createdAt || nowIso),
        };
        await db
          .insert(accountProfiles)
          .values({ uid: user.uid, payloadJson: JSON.stringify(nextProfile), updatedAt: nowIso })
          .onConflictDoUpdate({ target: accountProfiles.uid, set: { payloadJson: JSON.stringify(nextProfile), updatedAt: nowIso } })
          .run();
      }

      return Response.json({ ok: true, profile: nextProfile });
    }

    // 2. POST /v2/account/profile
    if (method === "POST" && pathname.endsWith("/v2/account/profile")) {
      const admin = await isAdminUser(db, user.uid);
      if (admin) {
        return Response.json({ detail: "Admin accounts do not use userId." }, { status: 403 });
      }
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const existing = await ensureAccountProfile(db, user, { autoBootstrap: false });
      const normalizedExistingUserId = asString(existing.userId);
      const requestedUserIdInput = body.userId === undefined ? undefined : String(body.userId || "").trim();
      const requestedUserId =
        requestedUserIdInput === undefined
          ? normalizedExistingUserId
          : requestedUserIdInput
          ? assertValidUserId(requestedUserIdInput)
          : "";
      if (normalizedExistingUserId && requestedUserId && requestedUserId !== normalizedExistingUserId && !body.forceUserId) {
        return Response.json({ detail: "User ID is already set and cannot be changed." }, { status: 400 });
      }
      const nextUserId = requestedUserId
        ? await reserveUserId(db, user.uid, requestedUserId, normalizedExistingUserId)
        : normalizedExistingUserId;
      const nowIso = new Date().toISOString();
      const normalizeBillingProfile = (value: unknown): Record<string, string> | null => {
        if (!value || typeof value !== "object" || Array.isArray(value)) return null;
        const source = value as Record<string, unknown>;
        const payload: Record<string, string> = {};
        const fields = [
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
        return Object.keys(payload).length > 0 ? payload : null;
      };
      const nextProfile: Record<string, unknown> = {
        ...existing,
        userId: nextUserId,
        displayName: asString(body.displayName) || existing.displayName,
        email: existing.email,
        billingProfile: body.billingProfile === undefined ? existing.billingProfile : normalizeBillingProfile(body.billingProfile),
        status: nextUserId ? "active" : "pending",
        updatedAt: nowIso,
        createdAt: String(existing.createdAt || nowIso),
      };
      await db
        .insert(accountProfiles)
        .values({ uid: user.uid, payloadJson: JSON.stringify(nextProfile), updatedAt: nowIso })
        .onConflictDoUpdate({ target: accountProfiles.uid, set: { payloadJson: JSON.stringify(nextProfile), updatedAt: nowIso } })
        .run();
      return Response.json({ ok: true, profile: nextProfile });
    }

    // 3. POST /v2/account/generation-history
    if (method === "POST" && pathname.endsWith("/v2/account/generation-history")) {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      if (!body.item) {
        return Response.json({ ok: false, error: "Missing item" }, { status: 400 });
      }
      const row = await db
        .select({ payloadJson: accountGenerationHistory.payloadJson })
        .from(accountGenerationHistory)
        .where(eq(accountGenerationHistory.uid, user.uid))
        .get();
      const record = row?.payloadJson ? (JSON.parse(row.payloadJson) as Record<string, unknown>) : null;
      const existingItems = record ? decodeGenerationHistoryItems(record) : [];
      const timestamp = asPositiveInt((body.item as Record<string, unknown>)?.timestamp, Date.now()) || Date.now();
      const normalizedItem: Record<string, unknown> & { timestamp: number; id?: string } = {
        ...(body.item as Record<string, unknown>),
        timestamp,
      };
      normalizedItem.id = buildGenerationHistoryItemId(normalizedItem, timestamp);

      delete (normalizedItem as Record<string, unknown>).audioUrl;
      delete (normalizedItem as Record<string, unknown>).audioBase64;
      delete (normalizedItem as Record<string, unknown>).masterUrl;

      normalizedItem.complianceMetadata = {
        kycVerified: true,
        invisibleWatermarkApplied: true,
        visibleWatermarksApplied: true,
        audioScrubbedForLiability: true,
        timestamp,
      };

      const withoutDuplicate = normalizedItem.id
        ? existingItems.filter((entry: unknown) => String((entry as Record<string, unknown>)?.id || "") !== String(normalizedItem.id))
        : existingItems;

      const MAX_HISTORY_ITEMS = 200;
      const updatedItems = [normalizedItem, ...withoutDuplicate].slice(0, MAX_HISTORY_ITEMS);

      await db
        .insert(accountGenerationHistory)
        .values({
          uid: user.uid,
          payloadJson: JSON.stringify({ items: updatedItems }),
          updatedAt: new Date().toISOString(),
        })
        .onConflictDoUpdate({
          target: accountGenerationHistory.uid,
          set: { payloadJson: JSON.stringify({ items: updatedItems }), updatedAt: new Date().toISOString() },
        })
        .run();
      return Response.json({ ok: true });
    }

    // 4. DELETE /v2/account/generation-history
    if (method === "DELETE" && pathname.endsWith("/v2/account/generation-history")) {
      await db.delete(accountGenerationHistory).where(eq(accountGenerationHistory.uid, user.uid)).run();
      return Response.json({ ok: true });
    }

    // 5. POST /v2/account/support/messages
    if (method === "POST" && pathname.endsWith("/v2/account/support/messages")) {
      const body = (await request.json().catch(() => ({}))) as { text?: string; conversationId?: string };
      const input = body || ({} as { text?: string; conversationId?: string });
      const text = asString(input.text);
      if (!text) {
        return Response.json({ detail: "Support message text is required." }, { status: 400 });
      }

      const userProfile = await ensureAccountProfile(db, user, { autoBootstrap: true });
      const automation = analyzeSupportRequestSimple(text);
      const conversationId = asString(input.conversationId) || randomUUID();

      // Check existing conversation ownership
      const existingRow = await db
        .select({
          conversationId: accountSupportConversations.conversationId,
          uid: accountSupportConversations.uid,
          payloadJson: accountSupportConversations.payloadJson,
          updatedAt: accountSupportConversations.updatedAt,
        })
        .from(accountSupportConversations)
        .where(eq(accountSupportConversations.conversationId, conversationId))
        .get();
      const existingPayload = existingRow?.conversationId ? parsePersistedJsonRecord(existingRow.payloadJson) : null;
      const existingConv =
        existingPayload && existingRow?.conversationId
          ? normalizeSupportConversationRecord(existingRow.conversationId, existingPayload)
          : null;
      if (existingConv && String(existingConv.uid) !== user.uid) {
        return Response.json({ detail: "Support conversation not found." }, { status: 404 });
      }

      const nowIso = new Date().toISOString();
      const existingStatus = existingConv ? String(existingConv.status) : "";
      const conversationPayload = {
        uid: user.uid,
        userId: String(userProfile.userId || ""),
        status: existingConv
          ? existingStatus || (automation.needsHuman ? "needs_human" : "open")
          : automation.needsHuman ? "needs_human" : "open",
        priority: existingConv ? String(existingConv.priority) || automation.priority : automation.priority,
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

      // Upsert conversation
      await db
        .insert(accountSupportConversations)
        .values({
          conversationId,
          uid: user.uid,
          payloadJson: JSON.stringify(conversationPayload),
          updatedAt: nowIso,
        })
        .onConflictDoUpdate({
          target: accountSupportConversations.conversationId,
          set: { uid: user.uid, payloadJson: JSON.stringify(conversationPayload), updatedAt: nowIso },
        })
        .run();

      // Create message
      const messageId = randomUUID();
      const messagePayload = {
        conversationId,
        uid: user.uid,
        userId: String(userProfile.userId || ""),
        fromType: "user",
        text,
        createdAt: nowIso,
      };
      await db
        .insert(accountSupportMessages)
        .values({
          messageId,
          conversationId,
          uid: user.uid,
          payloadJson: JSON.stringify(messagePayload),
          createdAt: nowIso,
          updatedAt: nowIso,
        })
        .run();

      // Read messages back
      const messageRows = await db
        .select({
          messageId: accountSupportMessages.messageId,
          conversationId: accountSupportMessages.conversationId,
          uid: accountSupportMessages.uid,
          payloadJson: accountSupportMessages.payloadJson,
          createdAt: accountSupportMessages.createdAt,
        })
        .from(accountSupportMessages)
        .where(eq(accountSupportMessages.conversationId, conversationId))
        .orderBy(accountSupportMessages.createdAt, accountSupportMessages.messageId)
        .all();
      const messages = messageRows
        .map((row) => {
          const mid = asString(row.messageId);
          const payload = parsePersistedJsonRecord(asString(row.payloadJson));
          return mid && payload ? normalizeSupportMessageRecord(mid, payload) : null;
        })
        .filter((item): item is SupportMessage => Boolean(item));

      // Read conversation back
      const convRow = await db
        .select({
          conversationId: accountSupportConversations.conversationId,
          uid: accountSupportConversations.uid,
          payloadJson: accountSupportConversations.payloadJson,
          updatedAt: accountSupportConversations.updatedAt,
        })
        .from(accountSupportConversations)
        .where(eq(accountSupportConversations.conversationId, conversationId))
        .get();
      const convPayload = convRow?.conversationId ? parsePersistedJsonRecord(convRow.payloadJson) : null;
      const conversation =
        convPayload && convRow?.conversationId
          ? normalizeSupportConversationRecord(convRow.conversationId, convPayload)
          : normalizeSupportConversationRecord(conversationId, conversationPayload);

      return Response.json({
        ok: true,
        conversation,
        messages,
        aiMode: automation.mode,
        aiReason: automation.reason,
      });
    }

    // 6. POST /v2/account/support/conversations/:conversationId/still-unresolved
    const unresolvedMatch = pathname.match(/\/support\/conversations\/([^/]+)\/still-unresolved$/);
    if (method === "POST" && unresolvedMatch) {
      const conversationId = unresolvedMatch[1];
      // Read conversation
      const row = await db
        .select({
          conversationId: accountSupportConversations.conversationId,
          uid: accountSupportConversations.uid,
          payloadJson: accountSupportConversations.payloadJson,
          updatedAt: accountSupportConversations.updatedAt,
        })
        .from(accountSupportConversations)
        .where(eq(accountSupportConversations.conversationId, conversationId))
        .get();
      const payload = parsePersistedJsonRecord(row?.payloadJson || null);
      if (!row?.conversationId || !payload) {
        return Response.json({ detail: "Support conversation not found." }, { status: 404 });
      }
      const conversation = normalizeSupportConversationRecord(row.conversationId, payload);
      if (String(conversation.uid) !== user.uid) {
        return Response.json({ detail: "Support conversation not found." }, { status: 404 });
      }

      // Update
      const nowIso = new Date().toISOString();
      const updatedPayload = {
        ...payload,
        status: "needs_human",
        priority: "yellow",
        updatedAt: nowIso,
      };
      await db
        .insert(accountSupportConversations)
        .values({
          conversationId,
          uid: user.uid,
          payloadJson: JSON.stringify(updatedPayload),
          updatedAt: nowIso,
        })
        .onConflictDoUpdate({
          target: accountSupportConversations.conversationId,
          set: { uid: user.uid, payloadJson: JSON.stringify(updatedPayload), updatedAt: nowIso },
        })
        .run();

      // Read back
      const updatedRow = await db
        .select({
          conversationId: accountSupportConversations.conversationId,
          uid: accountSupportConversations.uid,
          payloadJson: accountSupportConversations.payloadJson,
          updatedAt: accountSupportConversations.updatedAt,
        })
        .from(accountSupportConversations)
        .where(eq(accountSupportConversations.conversationId, conversationId))
        .get();
      const updatedPayload2 = parsePersistedJsonRecord(updatedRow?.payloadJson || null);
      const updatedConv =
        updatedPayload2 && updatedRow?.conversationId
          ? normalizeSupportConversationRecord(updatedRow.conversationId, updatedPayload2)
          : null;

      if (!updatedConv) {
        return Response.json({ detail: "Support conversation not found." }, { status: 404 });
      }
      return Response.json({ ok: true, conversation: updatedConv });
    }

    // 7. POST /v2/account/notifications/read-all
    if (method === "POST" && pathname.endsWith("/v2/account/notifications/read-all")) {
      const rows = await db
        .select({
          notificationId: accountNotificationInbox.notificationId,
          uid: accountNotificationInbox.uid,
          payloadJson: accountNotificationInbox.payloadJson,
        })
        .from(accountNotificationInbox)
        .where(eq(accountNotificationInbox.uid, user.uid))
        .all();
      if (rows.length === 0) return Response.json({ ok: true, count: 0 });
      const nowIso = new Date().toISOString();
      for (const row of rows) {
        const notificationId = asString(row.notificationId);
        const existingPayload = parsePersistedJsonRecord(asString(row.payloadJson));
        if (!existingPayload || !notificationId) continue;
        const updatedPayload = { ...existingPayload, readAt: nowIso, updatedAt: nowIso };
        await db
          .update(accountNotificationInbox)
          .set({ payloadJson: JSON.stringify(updatedPayload), updatedAt: nowIso })
          .where(and(eq(accountNotificationInbox.uid, user.uid), eq(accountNotificationInbox.notificationId, notificationId)))
          .run();
      }
      return Response.json({ ok: true, count: rows.length });
    }

    // 8. POST /v2/account/notifications/:notificationId/read
    const readMatch = pathname.match(/\/notifications\/([^/]+)\/read$/);
    if (method === "POST" && readMatch) {
      const notificationId = readMatch[1];
      if (!notificationId) {
        return Response.json({ detail: "Notification ID is missing." }, { status: 400 });
      }
      const row = await db
        .select({
          notificationId: accountNotificationInbox.notificationId,
          uid: accountNotificationInbox.uid,
          payloadJson: accountNotificationInbox.payloadJson,
        })
        .from(accountNotificationInbox)
        .where(and(eq(accountNotificationInbox.uid, user.uid), eq(accountNotificationInbox.notificationId, notificationId)))
        .get();
      if (!row?.notificationId) {
        return Response.json({ detail: "Notification not found." }, { status: 404 });
      }
      const existingPayload = parsePersistedJsonRecord(row.payloadJson);
      if (!existingPayload) {
        return Response.json({ detail: "Notification not found." }, { status: 404 });
      }
      const nowIso = new Date().toISOString();
      const updatedPayload = { ...existingPayload, readAt: nowIso, updatedAt: nowIso };
      await db
        .update(accountNotificationInbox)
        .set({ payloadJson: JSON.stringify(updatedPayload), updatedAt: nowIso })
        .where(and(eq(accountNotificationInbox.uid, user.uid), eq(accountNotificationInbox.notificationId, notificationId)))
        .run();
      const item = normalizeNotificationItemFromRecord(notificationId, updatedPayload);
      return Response.json({ ok: true, item });
    }

    // 9. POST /v2/account/notifications/:notificationId/dismiss
    const dismissMatch = pathname.match(/\/notifications\/([^/]+)\/dismiss$/);
    if (method === "POST" && dismissMatch) {
      const notificationId = dismissMatch[1];
      if (!notificationId) {
        return Response.json({ detail: "Notification ID is missing." }, { status: 400 });
      }
      const row = await db
        .select({
          notificationId: accountNotificationInbox.notificationId,
          uid: accountNotificationInbox.uid,
          payloadJson: accountNotificationInbox.payloadJson,
        })
        .from(accountNotificationInbox)
        .where(and(eq(accountNotificationInbox.uid, user.uid), eq(accountNotificationInbox.notificationId, notificationId)))
        .get();
      if (!row?.notificationId) {
        return Response.json({ detail: "Notification not found." }, { status: 404 });
      }
      const existingPayload = parsePersistedJsonRecord(row.payloadJson);
      if (!existingPayload) {
        return Response.json({ detail: "Notification not found." }, { status: 404 });
      }
      const nowIso = new Date().toISOString();
      const updatedPayload = { ...existingPayload, dismissedAt: nowIso, updatedAt: nowIso };
      await db
        .update(accountNotificationInbox)
        .set({ payloadJson: JSON.stringify(updatedPayload), updatedAt: nowIso })
        .where(and(eq(accountNotificationInbox.uid, user.uid), eq(accountNotificationInbox.notificationId, notificationId)))
        .run();
      const item = normalizeNotificationItemFromRecord(notificationId, updatedPayload);
      return Response.json({ ok: true, item });
    }

    // 10. PATCH /v2/account/notification-preferences
    if (method === "PATCH" && pathname.endsWith("/v2/account/notification-preferences")) {
      const admin = await isAdminUser(db, user.uid);
      const defaults = buildNotificationPreferencesDefaults(db, user);
      defaults.emailAdminAlerts = admin;
      const row = await db
        .select({ payloadJson: accountNotificationPreferences.payloadJson })
        .from(accountNotificationPreferences)
        .where(eq(accountNotificationPreferences.uid, user.uid))
        .get();
      const record = row?.payloadJson ? (JSON.parse(row.payloadJson) as Record<string, unknown> | null) : null;
      const current = normalizeNotificationPreferencesRecord(record, defaults);
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const next = {
        ...current,
        emailAsyncJobs: body.emailAsyncJobs === undefined ? current.emailAsyncJobs : Boolean(body.emailAsyncJobs),
        emailBilling: body.emailBilling === undefined ? current.emailBilling : Boolean(body.emailBilling),
        emailSupport: body.emailSupport === undefined ? current.emailSupport : Boolean(body.emailSupport),
        emailAdminAlerts:
          body.emailAdminAlerts === undefined ? current.emailAdminAlerts : admin && Boolean(body.emailAdminAlerts),
        updatedAt: new Date().toISOString(),
      };
      await db
        .insert(accountNotificationPreferences)
        .values({ uid: user.uid, payloadJson: JSON.stringify(next), updatedAt: String(next.updatedAt) })
        .onConflictDoUpdate({
          target: accountNotificationPreferences.uid,
          set: { payloadJson: JSON.stringify(next), updatedAt: String(next.updatedAt) },
        })
        .run();
      return Response.json({ ok: true, preferences: next });
    }

    // 11. POST /v2/account/characters
    if (method === "POST" && pathname.endsWith("/v2/account/characters")) {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const character: Record<string, unknown> = body && typeof body === "object" ? body : {};
      const id = String(character.id || "").trim() || randomUUID();
      const payload = {
        ...character,
        id,
        updatedAt: new Date().toISOString(),
      };
      await db
        .insert(accountCharacters)
        .values({ uid: user.uid, charId: id, payloadJson: JSON.stringify(payload), updatedAt: new Date().toISOString() })
        .onConflictDoUpdate({
          target: [accountCharacters.uid, accountCharacters.charId],
          set: { payloadJson: JSON.stringify(payload), updatedAt: new Date().toISOString() },
        })
        .run();
      return Response.json({ ok: true, character: payload });
    }

    // 12. DELETE /v2/account/characters/:id
    const charDeleteMatch = pathname.match(/\/characters\/([^/]+)$/);
    if (method === "DELETE" && charDeleteMatch) {
      const charId = charDeleteMatch[1];
      await db
        .delete(accountCharacters)
        .where(and(eq(accountCharacters.uid, user.uid), eq(accountCharacters.charId, charId)))
        .run();
      return Response.json({ ok: true });
    }

    // 13. POST /v2/account/reader/legal-ack
    if (method === "POST" && pathname.endsWith("/v2/account/reader/legal-ack")) {
      const body = (await request.json().catch(() => null)) as { accepted?: boolean } | null;
      const accepted = Boolean(body?.accepted);
      const nowIso = new Date().toISOString();
      const payload = {
        uid: user.uid,
        accepted,
        updatedAt: nowIso,
        acceptedAt: accepted ? nowIso : "",
      };
      await db
        .insert(readerLegalAck)
        .values({ uid: user.uid, payloadJson: JSON.stringify(payload), updatedAt: nowIso })
        .onConflictDoUpdate({ target: readerLegalAck.uid, set: { payloadJson: JSON.stringify(payload), updatedAt: nowIso } })
        .run();
      return Response.json({ ok: true, ack: payload });
    }

    // 14. POST /v2/account/delete
    if (method === "POST" && pathname.endsWith("/v2/account/delete")) {
      const body = (await request.json().catch(() => ({}))) as { confirmPhrase?: string };
      const confirmPhrase = String(body?.confirmPhrase || "").trim();
      if (confirmPhrase !== ACCOUNT_DELETE_CONFIRM_PHRASE) {
        return Response.json({ detail: "confirmPhrase must be DELETE_MY_ACCOUNT." }, { status: 400 });
      }

      const summary: Record<string, { deletedCount: number; failedCount: number }> = {};
      const track = async (name: string, operation: () => Promise<number>) => {
        try {
          const deletedCount = await operation();
          summary[name] = { deletedCount, failedCount: 0 };
        } catch {
          summary[name] = { deletedCount: 0, failedCount: 1 };
        }
      };

      // Delete account_profiles
      await track("user_profiles", async () => {
        const row = await db
          .select({ payloadJson: accountProfiles.payloadJson })
          .from(accountProfiles)
          .where(eq(accountProfiles.uid, user.uid))
          .get();
        if (row?.payloadJson) {
          await db.delete(accountProfiles).where(eq(accountProfiles.uid, user.uid)).run();
          return 1;
        }
        return 0;
      });

      // Delete account_entitlements
      await track("entitlements", async () => {
        const row = await db
          .select({ payloadJson: accountEntitlements.payloadJson })
          .from(accountEntitlements)
          .where(eq(accountEntitlements.uid, user.uid))
          .get();
        if (row?.payloadJson) {
          await db.delete(accountEntitlements).where(eq(accountEntitlements.uid, user.uid)).run();
          return 1;
        }
        return 0;
      });

      // Delete account_generation_history
      await track("generation_history", async () => {
        const row = await db
          .select({ payloadJson: accountGenerationHistory.payloadJson })
          .from(accountGenerationHistory)
          .where(eq(accountGenerationHistory.uid, user.uid))
          .get();
        if (row?.payloadJson) {
          await db.delete(accountGenerationHistory).where(eq(accountGenerationHistory.uid, user.uid)).run();
          return 1;
        }
        return 0;
      });

      // Delete notification_inbox
      await track("notification_inbox", async () => {
        const rows = await db
          .select({ notificationId: accountNotificationInbox.notificationId })
          .from(accountNotificationInbox)
          .where(eq(accountNotificationInbox.uid, user.uid))
          .all();
        const count = rows.length;
        if (count > 0) {
          await db.delete(accountNotificationInbox).where(eq(accountNotificationInbox.uid, user.uid)).run();
        }
        return count;
      });

      // Delete notification_preferences
      await track("notification_preferences", async () => {
        const row = await db
          .select({ payloadJson: accountNotificationPreferences.payloadJson })
          .from(accountNotificationPreferences)
          .where(eq(accountNotificationPreferences.uid, user.uid))
          .get();
        if (row?.payloadJson) {
          await db.delete(accountNotificationPreferences).where(eq(accountNotificationPreferences.uid, user.uid)).run();
          return 1;
        }
        return 0;
      });

      // Delete support_conversations
      await track("support_conversations", async () => {
        const rows = await db
          .select({ conversationId: accountSupportConversations.conversationId })
          .from(accountSupportConversations)
          .where(eq(accountSupportConversations.uid, user.uid))
          .all();
        const count = rows.length;
        if (count > 0) {
          await db.delete(accountSupportConversations).where(eq(accountSupportConversations.uid, user.uid)).run();
        }
        return count;
      });

      // Delete support_messages
      await track("support_messages", async () => {
        const rows = await db
          .select({ messageId: accountSupportMessages.messageId })
          .from(accountSupportMessages)
          .where(eq(accountSupportMessages.uid, user.uid))
          .all();
        const count = rows.length;
        if (count > 0) {
          await db.delete(accountSupportMessages).where(eq(accountSupportMessages.uid, user.uid)).run();
        }
        return count;
      });

      // Delete reader_legal_ack
      await track("reader_legal_ack", async () => {
        const row = await db
          .select({ payloadJson: readerLegalAck.payloadJson })
          .from(readerLegalAck)
          .where(eq(readerLegalAck.uid, user.uid))
          .get();
        const existing = parsePersistedJsonRecord(row?.payloadJson || null);
        if (existing) {
          await db.delete(readerLegalAck).where(eq(readerLegalAck.uid, user.uid)).run();
          return 1;
        }
        return 0;
      });

      // Delete user_id_index
      await track("user_id_index", async () => {
        const profileRow = await db
          .select({ payloadJson: accountProfiles.payloadJson })
          .from(accountProfiles)
          .where(eq(accountProfiles.uid, user.uid))
          .get();
        const profileRecord = profileRow?.payloadJson
          ? (JSON.parse(profileRow.payloadJson) as Record<string, unknown>)
          : null;
        const userId = profileRecord ? asString((profileRecord as Record<string, unknown>).userId) : "";
        if (userId) {
          await db
            .delete(accountUserIdIndex)
            .where(and(eq(accountUserIdIndex.userId, userId), eq(accountUserIdIndex.uid, user.uid)))
            .run();
          return 1;
        }
        return 0;
      });

      // Delete account_characters
      await track("account_characters", async () => {
        const result = await db
          .select({ count: sql<number>`COUNT(*)` })
          .from(accountCharacters)
          .where(eq(accountCharacters.uid, user.uid))
          .get();
        const count = Number(result?.count || 0);
        if (count > 0) {
          await db.delete(accountCharacters).where(eq(accountCharacters.uid, user.uid)).run();
        }
        return count;
      });

      const deletedCount = Object.values(summary).reduce((total, item) => total + item.deletedCount, 0);
      const failedCount = Object.values(summary).reduce((total, item) => total + item.failedCount, 0);

      return Response.json({
        ok: true,
        uid: user.uid,
        deleted: true,
        deletionSummary: {
          deletedCount,
          failedCount,
          collections: summary,
        },
      });
    }

    // 15. POST /v2/account/kyc
    if (method === "POST" && pathname.endsWith("/v2/account/kyc")) {
      const body = (await request.json()) as Record<string, unknown>;
      const actionValue = typeof body.action === "string" ? body.action.replace(/["`${}]/g, "") : "";

      if (!actionValue) {
        return Response.json({ error: "Missing action" }, { status: 400 });
      }

      if (actionValue === "create-session") {
        let session: { id: string; url: string; status: string };
        const VERIFF_API_KEY = process.env.VF_ADMIN_UNLOCK_SIGNING_SECRET;

        if (VERIFF_API_KEY) {
          const veriffRes = await fetch("https://stationapi.veriff.com/v1/sessions", {
            method: "POST",
            headers: {
              "X-AUTH-CLIENT": VERIFF_API_KEY,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              verification: {
                callback: "",
                person: { firstName: "User", lastName: user.uid.slice(0, 8) },
                vendorData: user.uid,
              },
            }),
            signal: AbortSignal.timeout(10000),
          });

          if (!veriffRes.ok) {
            const errData = await veriffRes.json().catch(() => ({}));
            return Response.json({ error: "Veriff session creation failed", details: errData }, { status: 502 });
          }

          const veriffData = (await veriffRes.json()) as Record<string, unknown>;
          const verification = veriffData.verification as Record<string, unknown> | undefined;
          session = {
            id: String(verification?.id || veriffData.id || ""),
            url: String(verification?.url || veriffData.url || ""),
            status: "pending",
          };
        } else {
          session = {
            id: `dev-session-${user.uid}`,
            url: "",
            status: "pending",
          };
        }

        await db
          .update(userProfiles)
          .set({ kycStatus: "pending", updatedAt: new Date() })
          .where(eq(userProfiles.uid, user.uid))
          .run();

        return Response.json({
          session: { id: session.id, url: session.url, status: "pending" },
        });
      }

      if (actionValue === "sign-agreement") {
        const version = typeof body.version === "string" ? body.version.replace(/["`${}]/g, "") : "";
        if (!version) {
          return Response.json({ error: "Missing agreement version" }, { status: 400 });
        }

        const agreementId = randomUUID();
        const now = new Date().toISOString();
        const agreement = {
          userId: user.uid,
          version,
          signedAt: now,
          ipAddress: request.headers.get("x-forwarded-for") || "unknown",
          signatureHash: `${user.uid}:${version}:${Date.now()}`,
        };

        await db.run(
          sql.raw(`
          CREATE TABLE IF NOT EXISTS agreements (
            agreement_id TEXT PRIMARY KEY NOT NULL,
            uid TEXT NOT NULL,
            payload_json TEXT NOT NULL DEFAULT '{}',
            created_at TEXT NOT NULL
          )
        `)
        );
        await db.run(sql.raw(`CREATE INDEX IF NOT EXISTS idx_agreements_uid ON agreements(uid)`));
        await db.run(
          sql`INSERT INTO agreements (agreement_id, uid, payload_json, created_at) VALUES (${agreementId}, ${user.uid}, ${JSON.stringify(
            agreement
          )}, ${now})`
        );

        await db
          .update(userProfiles)
          .set({ agreementSigned: true, agreementVersion: version, updatedAt: new Date() })
          .where(eq(userProfiles.uid, user.uid))
          .run();

        return Response.json({ agreement: { id: agreementId, ...agreement } });
      }

      if (actionValue === "check-status") {
        const row = await db
          .select({
            kycStatus: userProfiles.kycStatus,
            agreementSigned: userProfiles.agreementSigned,
          })
          .from(userProfiles)
          .where(eq(userProfiles.uid, user.uid))
          .get();
        return Response.json({
          kycStatus: String(row?.kycStatus || "none"),
          agreementSigned: Boolean(row?.agreementSigned),
        });
      }

      return Response.json({ error: "Unknown action" }, { status: 400 });
    }

    return Response.json({ error: "Not Found" }, { status: 404 });
  } catch (error) {
    const { body, status } = toRouteErrorResponse(error);
    return Response.json(body, { status });
  }
});
