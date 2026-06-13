import { createHash, randomUUID } from 'node:crypto';
import { eq, sql, and, desc, asc } from 'drizzle-orm';

import type { AccountBillingProfile, AccountEntitlements, AccountUserProfile, BillingPlanName, SupportConversation, SupportMessage } from '@services/accountService';
import type { NotificationWireItem } from '@services/notificationService';

import { SUBSCRIPTION_PLANS, normalizePlanKey as sharedNormalizePlanKey, getPlanConfig as sharedGetPlanConfig, type PlanKey, type PlanConfig } from '../../../../shared/plans';
import type { ServerAuthedUserContext } from '../auth/requestAuth.ts';
import { analyzeSupportRequest } from '../support/automation';
import { withDbRetry } from '../db/retryHelper';
import { db } from '../db/drizzleClient';
import * as schema from '../db/schema';

const ACCOUNT_DELETE_CONFIRM_PHRASE = 'DELETE_MY_ACCOUNT';
const USER_ID_PATTERN = /^[a-z0-9_]{4,24}$/;
const USER_ID_RESERVED = new Set(['admin', 'api', 'billing', 'root', 'support', 'system', 'user']);

// Plan configuration is now imported from shared/plans.ts (single source of truth).
const PLAN_CONFIGS = SUBSCRIPTION_PLANS;

const asString = (value: unknown): string => String(value ?? '').trim();
const asLower = (value: unknown): string => asString(value).toLowerCase();
const asNumber = (value: unknown, fallback = 0): number => {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
};
const asPositiveNumber = (value: unknown, fallback = 0): number => Math.max(0, asNumber(value, fallback));
const asPositiveInt = (value: unknown, fallback = 0): number => Math.max(0, Math.floor(asNumber(value, fallback)));
const asBoolean = (value: unknown): boolean => {
  if (typeof value === 'boolean') return value;
  const normalized = asLower(value);
  return normalized === '1' || normalized === 'true' || normalized === 'yes' || normalized === 'on';
};

const toIsoString = (value: unknown, fallback = ''): string => {
  if (!value) return fallback;
  if (typeof value === 'string') return value.trim() || fallback;
  if (typeof value === 'number' && Number.isFinite(value)) return new Date(value).toISOString();
  if (value instanceof Date) return value.toISOString();
  return fallback;
};

const currentUtc = (): Date => new Date();

const toMonthKey = (date: Date): string => `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
const toDayKey = (date: Date): string => `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;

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

const isAdminUser = (user: ServerAuthedUserContext): boolean => {
  if (asBoolean((user.decodedToken as Record<string, unknown>).admin)) return true;
  if (asBoolean(user.userData?.isAdmin)) return true;
  return asLower(user.userData?.role) === 'admin';
};

const normalizePlanKey = (value: unknown): PlanKey => sharedNormalizePlanKey(value);
const getPlanConfig = (value: unknown): PlanConfig => sharedGetPlanConfig(value);

const normalizeUserIdCandidate = (value: unknown): string => {
  let token = asLower(value)
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!token) return '';
  if (!/^[a-z]/.test(token)) token = `u_${token}`;
  if (token.length < 4) token = `${token}${'user'.slice(0, 4 - token.length)}`;
  if (token.length > 24) token = token.slice(0, 24);
  return token;
};

const buildSuggestedUserId = (user: ServerAuthedUserContext): string => {
  const current = normalizeUserIdCandidate(user.userData?.userId);
  if (current) return current;
  const fromEmail = asString(user.decodedToken.email).split('@')[0] || '';
  const emailCandidate = normalizeUserIdCandidate(fromEmail);
  if (emailCandidate) return emailCandidate;
  const displayNameCandidate = normalizeUserIdCandidate(user.userData?.displayName || user.userData?.name);
  if (displayNameCandidate) return displayNameCandidate;
  return normalizeUserIdCandidate(user.uid.slice(0, 12));
};

const assertValidUserId = (value: string): string => {
  const normalized = normalizeUserIdCandidate(value);
  if (!normalized || !USER_ID_PATTERN.test(normalized) || USER_ID_RESERVED.has(normalized)) {
    throw new Error('User ID must use 4-24 lowercase letters, numbers, or underscores.');
  }
  return normalized;
};

const normalizeBillingProfile = (value: unknown): AccountBillingProfile | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const source = value as Record<string, unknown>;
  const payload: AccountBillingProfile = {};
  const fields: Array<keyof AccountBillingProfile> = [
    'companyName',
    'billingEmail',
    'phone',
    'taxId',
    'addressLine1',
    'addressLine2',
    'city',
    'state',
    'postalCode',
    'country',
  ];
  for (const field of fields) {
    const next = asString(source[field]);
    if (next) payload[field] = next;
  }
  return Object.keys(payload).length > 0 ? payload : null;
};

const defaultAccountProfile = (
  user: ServerAuthedUserContext,
  overrides: Partial<AccountUserProfile> = {}
): AccountUserProfile => ({
  uid: user.uid,
  userId: '',
  displayName: asString(user.userData?.displayName || user.userData?.name) || undefined,
  email: asString(user.decodedToken.email || user.userData?.email) || undefined,
  billingProfile: normalizeBillingProfile(user.userData?.billingProfile),
  status: isAdminUser(user) ? 'admin' : 'pending',
  createdAt: '',
  updatedAt: '',
  ...overrides,
});

export const serializeAccountProfileForFirestore = (
  profile: AccountUserProfile
): Record<string, unknown> => ({
  uid: profile.uid,
  userId: profile.userId || '',
  displayName: profile.displayName || '',
  email: profile.email || '',
  billingProfile: profile.billingProfile || null,
  status: profile.status || 'active',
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
  _timestamp?: number
): string => {
  const parts = [
    String(source.requestId || ''),
    String(source.traceId || ''),
    String(source.engine || ''),
    String(source.title || ''),
    String(source.audioUrl || ''),
  ].join('|');
  const hash = createHash('sha1').update(parts).digest('hex').slice(0, 16);
  return `history-${hash}`;
};


const mergeProfile = (user: ServerAuthedUserContext, profileData: Record<string, unknown> | null): AccountUserProfile => {
  const profile = defaultAccountProfile(user);
  if (!profileData) return profile;
  return {
    uid: user.uid,
    userId: asString(profileData.userId) || '',
    displayName: asString(profileData.displayName || user.userData?.displayName || user.userData?.name) || undefined,
    email: asString(profileData.email || user.decodedToken.email || user.userData?.email) || undefined,
    billingProfile: normalizeBillingProfile(profileData.billingProfile || user.userData?.billingProfile),
    status: asString(profileData.status) || profile.status,
    createdAt: toIsoString(profileData.createdAt),
    updatedAt: toIsoString(profileData.updatedAt),
  };
};

const reserveUserId = async (uid: string, requestedUserId: string, currentUserId: string): Promise<string> => {
  const normalized = assertValidUserId(requestedUserId);
  if (normalized === currentUserId) return normalized;

  const existingUid = await readPersistedUserIdOwner(normalized);
  if (existingUid && existingUid !== uid) {
    throw new Error('That user ID is already taken.');
  }

  if (currentUserId && currentUserId !== normalized) {
    await deletePersistedUserIdIndex(uid, currentUserId);
  }

  await writePersistedUserIdIndex(uid, normalized);

  return normalized;
};

const resolveUniqueBootstrapUserId = async (uid: string, baseCandidate: string): Promise<string> => {
  const candidate = assertValidUserId(baseCandidate);
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const suffix = attempt === 0 ? '' : String(attempt + 1);
    const next = `${candidate}${suffix}`.slice(0, 24);
    const owner = await readPersistedUserIdOwner(next);
    if (!owner || owner === uid) {
      await writePersistedUserIdIndex(uid, next);
      return next;
    }
  }
  return `${candidate.slice(0, 20)}${uid.slice(0, 4)}`.slice(0, 24);
};

export const getAccountProfile = async (
  user: ServerAuthedUserContext,
  options: { autoBootstrap?: boolean } = {}
): Promise<{ profile: AccountUserProfile; requiredUserId: boolean; suggestedUserId?: string }> => {
  const profileRecord = await readPersistedProfileRecord(user.uid);
  let profile = mergeProfile(user, profileRecord);
  const nowIso = new Date().toISOString();

  if (!profileRecord) {
    let bootstrappedUserId = '';
    if (!isAdminUser(user) && options.autoBootstrap === true) {
      bootstrappedUserId = await resolveUniqueBootstrapUserId(user.uid, buildSuggestedUserId(user));
    }

    profile = defaultAccountProfile(user, {
      userId: bootstrappedUserId,
      status: isAdminUser(user) ? 'admin' : (bootstrappedUserId ? 'active' : 'pending'),
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    await writePersistedProfileRecord(profile);
    await syncUserDocument(user.uid, profile);
  } else {
    const patch: Record<string, unknown> = {};
    if (!profile.updatedAt) patch.updatedAt = nowIso;
    if (!profile.createdAt) patch.createdAt = nowIso;
    if (!profile.email && asString(user.decodedToken.email || user.userData?.email)) {
      patch.email = asString(user.decodedToken.email || user.userData?.email);
    }
    if (!profile.displayName && asString(user.userData?.displayName || user.userData?.name)) {
      patch.displayName = asString(user.userData?.displayName || user.userData?.name);
    }
    if (isAdminUser(user) && profile.status !== 'admin') {
      patch.status = 'admin';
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
  const suggestedUserId = isAdminUser(user) ? '' : buildSuggestedUserId(user);
  return {
    profile,
    requiredUserId,
    ...(suggestedUserId ? { suggestedUserId } : {}),
  };
};

const defaultEntitlementDoc = (uid: string, planKey: PlanConfig['key'] = 'free') => {
  const plan = getPlanConfig(planKey);
  return {
    uid,
    plan: plan.name,
    status: plan.status,
    monthlyVfLimit: plan.monthlyVfLimit,
    dailyGenerationLimit: plan.key === 'free' ? 10 : 100,
    paidVfBalance: 0,
    vffBalance: 0,
    vcFreeBalance: 0,
    vcGrantedBalance: 0,
    vcPaidBalance: 0,
    vcSpendableBalance: 0,
    currencyMode: 'INR_BASE_AUTO_FX',
    billingCountry: null,
    stripeCustomerId: null,
    subscriptionId: null,
    earlyAccess: plan.earlyAccess,
    updatedAt: new Date().toISOString(),
  };
};

const parsePersistedJsonRecord = (value: string | null | undefined): Record<string, unknown> | null => {
  const raw = String(value || '').trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
};

const readPersistedNotificationPreferences = async (user: ServerAuthedUserContext): Promise<Record<string, unknown>> => {
  const defaults = {
    uid: user.uid,
    emailAsyncJobs: true,
    emailBilling: true,
    emailSupport: true,
    emailAdminAlerts: isAdminUser(user),
    updatedAt: new Date().toISOString(),
  };

  let d1Record: Record<string, unknown> | null = null;
  try {
    const row = await db.select().from(schema.accountNotificationPreferences).where(eq(schema.accountNotificationPreferences.uid!, user.uid)).limit(1);
    d1Record = row[0] ? parsePersistedJsonRecord(row[0].payloadJson) : null;
  } catch {
    // Turso query failed
  }

  if (!d1Record) return defaults;

  return {
    uid: user.uid,
    emailAsyncJobs: d1Record.emailAsyncJobs === undefined ? defaults.emailAsyncJobs : Boolean(d1Record.emailAsyncJobs),
    emailBilling: d1Record.emailBilling === undefined ? defaults.emailBilling : Boolean(d1Record.emailBilling),
    emailSupport: d1Record.emailSupport === undefined ? defaults.emailSupport : Boolean(d1Record.emailSupport),
    emailAdminAlerts: d1Record.emailAdminAlerts === undefined
      ? defaults.emailAdminAlerts
      : (isAdminUser(user) && Boolean(d1Record.emailAdminAlerts)),
    updatedAt: asString(d1Record.updatedAt) || defaults.updatedAt,
  };
};

const readPersistedSupportConversationById = async (conversationId: string): Promise<SupportConversation | null> => {
  let payload: Record<string, unknown> | null = null;
  try {
    const row = await db.select().from(schema.accountSupportConversations).where(eq(schema.accountSupportConversations.conversationId!, conversationId)).limit(1);
    payload = row[0] ? parsePersistedJsonRecord(row[0].payloadJson) : null;
  } catch {
    // Turso query failed
  }

  if (payload) {
    return {
      conversationId,
      uid: asString(payload.uid),
      userId: asString(payload.userId),
      status: asString(payload.status) || 'open',
      priority: asString(payload.priority) || 'yellow',
      lastMessageAt: toIsoString(payload.lastMessageAt) || undefined,
      assignedTo: asString(payload.assignedTo) || undefined,
      updatedAt: toIsoString(payload.updatedAt) || undefined,
    };
  }
  return null;
};

const readPersistedSupportConversations = async (user: ServerAuthedUserContext, limit: number): Promise<SupportConversation[]> => {
  let rows: any[] = [];
  try {
    const dbRows = await db.select().from(schema.accountSupportConversations)
      .where(eq(schema.accountSupportConversations.uid!, user.uid))
      .orderBy(desc(schema.accountSupportConversations.updatedAt!))
      .limit(limit);

    return dbRows.map(row => {
      const payload = parsePersistedJsonRecord(row.payloadJson);
      if (!payload) return null;
      return {
        conversationId: row.conversationId!,
        uid: asString(payload.uid),
        userId: asString(payload.userId),
        status: asString(payload.status) || 'open',
        priority: asString(payload.priority) || 'yellow',
        lastMessageAt: toIsoString(payload.lastMessageAt) || undefined,
        assignedTo: asString(payload.assignedTo) || undefined,
        updatedAt: toIsoString(payload.updatedAt) || undefined,
      } as SupportConversation;
    }).filter((i): i is SupportConversation => !!i);
  } catch {
    return [];
  }
};

const readPersistedSupportMessages = async (conversationId: string): Promise<SupportMessage[]> => {
  let rows: any[] = [];
  try {
    const dbRows = await db.select().from(schema.accountSupportMessages)
      .where(eq(schema.accountSupportMessages.conversationId!, conversationId))
      .orderBy(asc(schema.accountSupportMessages.createdAt!));

    return dbRows.map(row => {
      const payload = parsePersistedJsonRecord(row.payloadJson);
      if (!payload) return null;
      return {
        messageId: row.messageId!,
        conversationId: asString(payload.conversationId),
        fromType: asString(payload.fromType) || 'user',
        uid: asString(payload.uid) || undefined,
        userId: asString(payload.userId) || undefined,
        text: asString(payload.text),
        createdAt: toIsoString(payload.createdAt) || undefined,
      } as SupportMessage;
    }).filter((i): i is SupportMessage => !!i);
  } catch {
    return [];
  }
};

// TODO(H3): Remove this dual-write to account_profiles once the migration to
// the `users` (user_profiles) table is complete. See `accountProfiles` table
// JSDoc in packages/shared/schema.ts for the migration plan (Phase 5).
// Current usage: backfills billingProfile data that `users` table lacks typed columns for.
const readPersistedProfileRecord = async (uid: string): Promise<Record<string, unknown> | null> => {
  try {
    const row = await db.select().from(schema.accountProfiles).where(eq(schema.accountProfiles.uid!, uid)).limit(1);
    return row[0] ? parsePersistedJsonRecord(row[0].payloadJson) : null;
  } catch {
    return null;
  }
};

// TODO(H3): Remove this dual-write to account_profiles once the migration to
// the `users` (user_profiles) table is complete. See `accountProfiles` table
// JSDoc in packages/shared/schema.ts for the migration plan (Phase 5).
// Current usage: persists billingProfile data until users table has a billingProfile column.
const writePersistedProfileRecord = async (profile: AccountUserProfile): Promise<void> => {
  const payload = serializeAccountProfileForFirestore(profile);
  const now = profile.updatedAt || new Date().toISOString();
  try {
    await db.insert(schema.accountProfiles).values({
      uid: profile.uid,
      payloadJson: JSON.stringify(payload),
      updatedAt: now,
    }).onConflictDoUpdate({
      target: schema.accountProfiles.uid!,
      set: {
        payloadJson: JSON.stringify(payload),
        updatedAt: now,
      }
    });
  } catch (error) {
    console.error('[DB] writePersistedProfileRecord failed:', error);
  }
};

const readPersistedUserIdOwner = async (userId: string): Promise<string> => {
  try {
    const row = await db.select().from(schema.accountUserIdIndex).where(eq(schema.accountUserIdIndex.userId!, userId)).limit(1);
    return asString(row[0]?.vflowUid);
  } catch {
    return '';
  }
};

const writePersistedUserIdIndex = async (uid: string, userId: string): Promise<void> => {
  const now = new Date().toISOString();
  try {
    await db.insert(schema.accountUserIdIndex).values({
      userId,
      vflowUid: uid,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }).onConflictDoUpdate({
      target: schema.accountUserIdIndex.userId!,
      set: {
        vflowUid: uid,
        updatedAt: Date.now(),
      }
    });
  } catch (error) {
    console.error('[DB] writePersistedUserIdIndex failed:', error);
  }
};

const deletePersistedUserIdIndex = async (uid: string, userId: string): Promise<void> => {
  try {
    await db.delete(schema.accountUserIdIndex).where(and(eq(schema.accountUserIdIndex.userId!, userId), eq(schema.accountUserIdIndex.vflowUid!, uid)));
  } catch (error) {
    console.error('[DB] deletePersistedUserIdIndex failed:', error);
  }
};

const readPersistedEntitlementRecord = async (
  uid: string,
  planFallback: PlanConfig['key']
): Promise<Record<string, unknown>> => {
  const defaultDoc = defaultEntitlementDoc(uid, planFallback);
  let d1Record: Record<string, unknown> | null = null;
  try {
    const row = await db.select().from(schema.accountEntitlements).where(eq(schema.accountEntitlements.uid!, uid)).limit(1);
    d1Record = row[0] ? parsePersistedJsonRecord(row[0].payloadJson) : null;
  } catch (error) {
    console.error('[DB] readPersistedEntitlementRecord failed:', error);
  }

  if (d1Record) {
    return { ...defaultDoc, ...d1Record };
  }
  return defaultDoc;
};

const readPersistedGenerationHistory = async (uid: string): Promise<Record<string, unknown> | null> => {
  try {
    const row = await db.select().from(schema.accountGenerationHistory).where(eq(schema.accountGenerationHistory.uid!, uid)).limit(1);
    return row[0] ? parsePersistedJsonRecord(row[0].generations) : null;
  } catch {
    return null;
  }
};

export const updateAccountEntitlements = async (
  uid: string,
  patch: Record<string, unknown>,
  planFallback: PlanConfig['key'] = 'free'
): Promise<Record<string, unknown>> => {
  return withDbRetry(async () => {
    return await db.transaction(async (tx) => {
      // Re-read inside transaction for atomic read-modify-write
      const rows = await tx.select().from(schema.accountEntitlements)
        .where(eq(schema.accountEntitlements.uid!, uid)).limit(1);
      const dbRecord = rows[0] ? parsePersistedJsonRecord(rows[0].payloadJson) : null;
      const current = dbRecord
        ? { ...defaultEntitlementDoc(uid, planFallback), ...dbRecord }
        : defaultEntitlementDoc(uid, planFallback);

      const next = {
        ...current,
        ...patch,
        uid,
        updatedAt: new Date().toISOString(),
      };

      await tx.insert(schema.accountEntitlements).values({
        uid,
        payloadJson: JSON.stringify(next),
        updatedAt: next.updatedAt,
        createdAt: rows[0]?.createdAt || next.updatedAt,
      }).onConflictDoUpdate({
        target: schema.accountEntitlements.uid!,
        set: {
          payloadJson: JSON.stringify(next),
          updatedAt: next.updatedAt,
        }
      });

      return next;
    });
  }, `updateAccountEntitlements uid=${uid}`);
};

const normalizeByEngineUsage = (value: unknown): Record<'VECTOR' | 'PRIME' | 'PRIME_V2', { chars: number; vf: number }> => {
  const source = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
  const normalizeBucket = (bucket: unknown) => {
    const row = bucket && typeof bucket === 'object' && !Array.isArray(bucket)
      ? bucket as Record<string, unknown>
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

export const getAccountEntitlements = async (user: ServerAuthedUserContext): Promise<AccountEntitlements> => {
  const now = currentUtc();
  const planFallback = getPlanConfig(user.userData?.plan);
  const entitlementDoc = await readPersistedEntitlementRecord(user.uid, planFallback.key);

  const plan = getPlanConfig(entitlementDoc.plan);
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
      vfLimit: asPositiveInt(entitlementDoc.monthlyVfLimit, plan.monthlyVfLimit),
      vfUsed: 0,
      monthlyFreeVfUsed: 0,
      vfRemaining: asPositiveInt(entitlementDoc.monthlyVfLimit, plan.monthlyVfLimit),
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
      stripeCustomerId: asString(entitlementDoc.stripeCustomerId) || null,
      subscriptionId: asString(entitlementDoc.subscriptionId) || null,
      currencyMode: asString(entitlementDoc.currencyMode) || 'INR_BASE_AUTO_FX',
      billingCountry: asString(entitlementDoc.billingCountry) || null,
    },
    limits: {
      vfRates: { VECTOR: 1, PRIME: 1, PRIME_V2: 2 },
      monthlyPlanCaps: Object.fromEntries(Object.entries(PLAN_CONFIGS).map(([key, value]) => [key, value.monthlyVfLimit])),
      maxCharsPerGeneration: asPositiveInt(entitlementDoc.maxCharsPerGen, plan.maxCharsPerGen),
      allowedEngines: (Array.isArray(entitlementDoc.allowedEngines) && entitlementDoc.allowedEngines.length > 0
        ? entitlementDoc.allowedEngines
        : plan.allowedEngines) as Array<'VECTOR' | 'PRIME' | 'PRIME_V2'>,
      tokenPackDiscountPercent: asPositiveInt(entitlementDoc.tokenPackDiscountPercent, plan.tokenPackDiscountPercent),
      vcTokenPackDiscountPercent: asPositiveInt(entitlementDoc.vcTokenPackDiscountPercent, plan.vcTokenPackDiscountPercent),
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
        asPositiveNumber(entitlementDoc.vcFreeBalance)
        + asPositiveNumber(entitlementDoc.vcGrantedBalance)
        + asPositiveNumber(entitlementDoc.vcPaidBalance)
      ),
      vcMonthKey: asString(entitlementDoc.vcMonthKey) || monthKey,
      spendableNowByEngine: {
        VECTOR: asPositiveNumber(entitlementDoc.paidVfBalance) + asPositiveNumber(entitlementDoc.vffBalance),
        PRIME: asPositiveNumber(entitlementDoc.paidVfBalance) + asPositiveNumber(entitlementDoc.vffBalance),
        PRIME_V2: asPositiveNumber(entitlementDoc.paidVfBalance) + asPositiveNumber(entitlementDoc.vffBalance),
      },
      vffMonthKey: asString(entitlementDoc.vffMonthKey) || monthKey,
    },
  };
};

const emptyByEngine = (): Record<'VECTOR' | 'PRIME' | 'PRIME_V2', { chars: number; vf: number }> => ({
  VECTOR: { chars: 0, vf: 0 },
  PRIME: { chars: 0, vf: 0 },
  PRIME_V2: { chars: 0, vf: 0 },
});

export const listNotifications = async (user: ServerAuthedUserContext, limit = 100): Promise<NotificationWireItem[]> => {
  const rows = await db.select().from(schema.accountNotificationInbox)
    .where(eq(schema.accountNotificationInbox.uid, user.uid))
    .orderBy(desc(schema.accountNotificationInbox.createdAt))
    .limit(limit);

  return rows.map(row => {
    const payload = parsePersistedJsonRecord(row.payloadJson);
    if (!payload) return null;
    return {
      id: row.notificationId,
      ...payload
    } as any;
  }).filter((i): i is NotificationWireItem => !!i);
};

export const createSupportMessage = async (
  user: ServerAuthedUserContext,
  input: { text: string; conversationId?: string }
): Promise<{ conversation: SupportConversation; messages: SupportMessage[]; aiMode: string; aiReason: string }> => {
  const text = asString(input.text);
  if (!text) {
    throw new Error('Support message text is required.');
  }

  const { profile: userProfile } = await getAccountProfile(user, { autoBootstrap: true });
  const automation = analyzeSupportRequest({
    text,
    userName: userProfile.userId || userProfile.displayName || user.uid,
    context: [
      userProfile.userId || '',
      userProfile.displayName || '',
      userProfile.email || '',
    ],
  });
  const conversationId = asString(input.conversationId) || randomUUID();
  const existing = await readPersistedSupportConversationById(conversationId);
  if (existing && asString(existing.uid) !== user.uid) {
    throw new Error('Support conversation not found.');
  }

  const nowIso = new Date().toISOString();
  const conversationPayload = {
    uid: user.uid,
    userId: userProfile.userId || '',
    status: existing
      ? (asString(existing.status) || (automation.needsHuman ? 'needs_human' : 'open'))
      : (automation.needsHuman ? 'needs_human' : 'open'),
    priority: existing
      ? (asString(existing.priority) || automation.priority)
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
    await db.insert(schema.accountSupportConversations).values({
      conversationId,
      uid: user.uid,
      payloadJson: JSON.stringify(conversationPayload),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }).onConflictDoUpdate({
      target: schema.accountSupportConversations.conversationId!,
      set: {
        payloadJson: JSON.stringify(conversationPayload),
        updatedAt: Date.now(),
      }
    });
  } catch {
    // Turso write failed
  }

  const messageId = randomUUID();
  const messagePayload = {
    conversationId,
    uid: user.uid,
    userId: userProfile.userId || '',
    fromType: 'user',
    text,
    createdAt: nowIso,
  };

  try {
    await db.insert(schema.accountSupportMessages).values({
      messageId,
      conversationId,
      uid: user.uid,
      payloadJson: JSON.stringify(messagePayload),
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  } catch {
    // Turso write failed
  }

  const messages = await readPersistedSupportMessages(conversationId);
  const conversationDoc = await readPersistedSupportConversationById(conversationId);
  return {
    conversation: conversationDoc!,
    messages,
    aiMode: automation.mode,
    aiReason: automation.reason,
  };
};

const syncUserDocument = async (uid: string, profile: AccountUserProfile): Promise<void> => {
  // Firestore removed — user document sync is a no-op.
  // Profile data is persisted via writePersistedProfileRecord.
  try {
    // no-op: Firestore removed
  } catch {
    // no-op
  }
};

export const bootstrapAccountProfile = async (user: ServerAuthedUserContext): Promise<AccountUserProfile> => {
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
  }
): Promise<AccountUserProfile> => {
  if (isAdminUser(user)) {
    throw new Error('Admin accounts do not use userId.');
  }
  const result = await getAccountProfile(user, { autoBootstrap: false });
  const existing = result.profile;
  const normalizedExistingUserId = asString(existing.userId);
  const requestedUserId = input.userId === undefined ? normalizedExistingUserId : assertValidUserId(input.userId);
  if (normalizedExistingUserId && requestedUserId && requestedUserId !== normalizedExistingUserId && !input.forceUserId) {
    throw new Error('User ID is already set and cannot be changed.');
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
    billingProfile: input.billingProfile === undefined ? existing.billingProfile : normalizeBillingProfile(input.billingProfile),
    status: nextUserId ? 'active' : 'pending',
    updatedAt: nowIso,
    createdAt: existing.createdAt || nowIso,
  };

  await writePersistedProfileRecord(nextProfile);
  await syncUserDocument(user.uid, nextProfile);
  return nextProfile;
};

const persistNotificationPreferences = async (
  user: ServerAuthedUserContext,
  preferences: Record<string, unknown>
): Promise<Record<string, unknown>> => {
  const now = new Date().toISOString();
  const next = {
    uid: user.uid,
    emailAsyncJobs: Boolean(preferences.emailAsyncJobs),
    emailBilling: Boolean(preferences.emailBilling),
    emailSupport: Boolean(preferences.emailSupport),
    emailAdminAlerts: isAdminUser(user) && Boolean(preferences.emailAdminAlerts),
    updatedAt: now,
  };

  try {
    await db.insert(schema.accountNotificationPreferences).values({
      uid: user.uid,
      payloadJson: JSON.stringify(next),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }).onConflictDoUpdate({
      target: schema.accountNotificationPreferences.uid!,
      set: {
        payloadJson: JSON.stringify(next),
        updatedAt: Date.now(),
      }
    });
  } catch {
    // Turso write failed
  }
  return next;
};

export const getNotificationPreferences = async (user: ServerAuthedUserContext): Promise<Record<string, unknown>> => {
  return readPersistedNotificationPreferences(user);
};

export const patchNotificationPreferences = async (
  user: ServerAuthedUserContext,
  patch: Record<string, unknown>
): Promise<Record<string, unknown>> => {
  const current = await getNotificationPreferences(user);
  const next = {
    ...current,
    emailAsyncJobs: patch.emailAsyncJobs === undefined ? current.emailAsyncJobs : Boolean(patch.emailAsyncJobs),
    emailBilling: patch.emailBilling === undefined ? current.emailBilling : Boolean(patch.emailBilling),
    emailSupport: patch.emailSupport === undefined ? current.emailSupport : Boolean(patch.emailSupport),
    emailAdminAlerts: patch.emailAdminAlerts === undefined ? current.emailAdminAlerts : (isAdminUser(user) && Boolean(patch.emailAdminAlerts)),
    updatedAt: new Date().toISOString(),
  };
  return persistNotificationPreferences(user, next);
};

export const listSupportConversations = async (user: ServerAuthedUserContext, limit = 100): Promise<SupportConversation[]> => {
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
  }
): Promise<void> {
  return withDbRetry(async () => {
    // Read current row to obtain the version
    const existing = await db.select({ version: schema.users.version })
      .from(schema.users)
      .where(eq(schema.users.uid, uid))
      .limit(1)
      .then(rows => rows[0]);

    const nowIso = new Date().toISOString();

    if (!existing) {
      // First write: insert with version=1
      await db.insert(schema.users).values({
        uid,
        email: data.email || '',
        displayName: data.displayName || '',
        photoUrl: data.photoUrl || '',
        role: data.role || 'user',
        isAdmin: data.isAdmin ?? false,
        plan: data.plan || 'free',
        status: data.status || 'active',
        version: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      }).onConflictDoNothing();
      return;
    }

    // Optimistic update: only apply if version hasn't changed
    const oldVersion = existing.version;
    await db.update(schema.users)
      .set({
        email: data.email,
        displayName: data.displayName,
        photoUrl: data.photoUrl,
        role: data.role,
        isAdmin: data.isAdmin,
        plan: data.plan,
        status: data.status,
        version: oldVersion + 1,
        updatedAt: nowIso,
      })
      .where(
        and(
          eq(schema.users.uid, uid),
          eq(schema.users.version, oldVersion)
        )
      );
    // If rows matched === 0 (version conflict), the update silently no-ops.
    // The caller can detect this by re-reading the row.
  }, `upsertUserProfileWithVersion uid=${uid}`);
}
