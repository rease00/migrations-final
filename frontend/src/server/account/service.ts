import { createHash, randomUUID } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { eq, sql, and, desc, asc } from 'drizzle-orm';

import type { AccountBillingProfile, AccountEntitlements, AccountUserProfile, SupportConversation, SupportMessage } from '@services/accountService';
import type { NotificationWireItem } from '@services/notificationService';

import { BILLING_PLAN_ROWS } from '../../features/billing/catalog';
import type { ServerAuthedUserContext } from '../auth/requestAuth.ts';
import { analyzeSupportRequest } from '../support/automation';
import { db } from '../db/drizzleClient';
import * as schema from '../db/schema';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { getFirebaseAdminFirestore } from '../firebaseAdmin';
import { readD1JsonRecord, writeD1JsonRecord, readD1JsonRows, ensureD1Schema } from '../d1/util';

let accountD1DatabasePromise: Promise<any | null> | null = null;

const getAccountD1Database = async (): Promise<any | null> => {
  if (!accountD1DatabasePromise) {
    accountD1DatabasePromise = (async () => {
      try {
        const { env } = await getCloudflareContext({ async: true });
        const db = (env as { DB?: any }).DB;
        return db && typeof db.prepare === 'function' ? db : null;
      } catch {
        return null;
      }
    })();
  }
  return accountD1DatabasePromise;
};

const ACCOUNT_BILLING_SCHEMA = `
CREATE TABLE IF NOT EXISTS account_profiles (
  uid TEXT PRIMARY KEY NOT NULL,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS account_user_id_index (
  user_id TEXT PRIMARY KEY NOT NULL,
  uid TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS account_entitlements (
  uid TEXT PRIMARY KEY NOT NULL,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS account_notification_preferences (
  uid TEXT PRIMARY KEY NOT NULL,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS account_support_conversations (
  conversation_id TEXT PRIMARY KEY NOT NULL,
  uid TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS account_support_messages (
  message_id TEXT PRIMARY KEY NOT NULL,
  conversation_id TEXT NOT NULL,
  uid TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS account_coupons (
  coupon_id TEXT PRIMARY KEY NOT NULL,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS account_characters (
  uid TEXT NOT NULL,
  char_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (uid, char_id)
);
`;

let _schemaPromise: Promise<void> | null = null;

const ensureAccountBillingD1Schema = async (d1: any): Promise<void> => {
  if (!_schemaPromise) {
    _schemaPromise = (async () => {
      try {
        await ensureD1Schema(d1, ACCOUNT_BILLING_SCHEMA);
      } catch (error) {
        _schemaPromise = null;
        throw error;
      }
    })();
  }
  await _schemaPromise;
};

const ACCOUNT_DELETE_CONFIRM_PHRASE = 'DELETE_MY_ACCOUNT';
const USER_ID_PATTERN = /^[a-z0-9_]{4,24}$/;
const USER_ID_RESERVED = new Set(['admin', 'api', 'billing', 'root', 'support', 'system', 'user']);

type PlanConfig = {
  key: 'free' | 'launcher' | 'starter' | 'creator' | 'pro' | 'scale';
  name: 'Free' | 'Launcher' | 'Starter' | 'Creator' | 'Pro' | 'Scale';
  monthlyVfLimit: number;
  firstCycleInr: number;
  recurringInr: number;
  maxCharsPerGeneration: number;
  allowedEngines: Array<'VECTOR' | 'PRIME'>;
  tokenPackDiscountPercent: number;
  vcTokenPackDiscountPercent: number;
  earlyAccess: boolean;
  ttsSuccessRpm: number;
  status: string;
};

const PAID_PLAN_CONFIGS = Object.fromEntries(
  BILLING_PLAN_ROWS.map((row) => [row.key, row])
) as Record<'launcher' | 'starter' | 'creator' | 'pro' | 'scale', (typeof BILLING_PLAN_ROWS)[number]>;

const PLAN_CONFIGS: Record<PlanConfig['key'], PlanConfig> = {
  free: {
    key: 'free',
    name: 'Free',
    monthlyVfLimit: 10_000,
    firstCycleInr: 0,
    recurringInr: 0,
    maxCharsPerGeneration: 8_000,
    allowedEngines: ['VECTOR'],
    tokenPackDiscountPercent: 0,
    vcTokenPackDiscountPercent: 0,
    earlyAccess: false,
    ttsSuccessRpm: 3,
    status: 'free_active',
  },
  launcher: {
    key: 'launcher',
    name: 'Launcher',
    monthlyVfLimit: PAID_PLAN_CONFIGS.launcher.vfCredits,
    firstCycleInr: PAID_PLAN_CONFIGS.launcher.firstCycleInr,
    recurringInr: PAID_PLAN_CONFIGS.launcher.recurringInr,
    maxCharsPerGeneration: 9_000,
    allowedEngines: ['VECTOR', 'PRIME'],
    tokenPackDiscountPercent: 0,
    vcTokenPackDiscountPercent: 0,
    earlyAccess: false,
    ttsSuccessRpm: 5,
    status: 'active',
  },
  starter: {
    key: 'starter',
    name: 'Starter',
    monthlyVfLimit: PAID_PLAN_CONFIGS.starter.vfCredits,
    firstCycleInr: PAID_PLAN_CONFIGS.starter.firstCycleInr,
    recurringInr: PAID_PLAN_CONFIGS.starter.recurringInr,
    maxCharsPerGeneration: 10_000,
    allowedEngines: ['VECTOR', 'PRIME'],
    tokenPackDiscountPercent: 5,
    vcTokenPackDiscountPercent: 0,
    earlyAccess: false,
    ttsSuccessRpm: 5,
    status: 'active',
  },
  creator: {
    key: 'creator',
    name: 'Creator',
    monthlyVfLimit: PAID_PLAN_CONFIGS.creator.vfCredits,
    firstCycleInr: PAID_PLAN_CONFIGS.creator.firstCycleInr,
    recurringInr: PAID_PLAN_CONFIGS.creator.recurringInr,
    maxCharsPerGeneration: 10_000,
    allowedEngines: ['VECTOR', 'PRIME'],
    tokenPackDiscountPercent: 5,
    vcTokenPackDiscountPercent: 0,
    earlyAccess: false,
    ttsSuccessRpm: 5,
    status: 'active',
  },
  pro: {
    key: 'pro',
    name: 'Pro',
    monthlyVfLimit: PAID_PLAN_CONFIGS.pro.vfCredits,
    firstCycleInr: PAID_PLAN_CONFIGS.pro.firstCycleInr,
    recurringInr: PAID_PLAN_CONFIGS.pro.recurringInr,
    maxCharsPerGeneration: 10_000,
    allowedEngines: ['VECTOR', 'PRIME'],
    tokenPackDiscountPercent: 10,
    vcTokenPackDiscountPercent: 5,
    earlyAccess: false,
    ttsSuccessRpm: 5,
    status: 'active',
  },
  scale: {
    key: 'scale',
    name: 'Scale',
    monthlyVfLimit: PAID_PLAN_CONFIGS.scale.vfCredits,
    firstCycleInr: PAID_PLAN_CONFIGS.scale.firstCycleInr,
    recurringInr: PAID_PLAN_CONFIGS.scale.recurringInr,
    maxCharsPerGeneration: 15_000,
    allowedEngines: ['VECTOR', 'PRIME'],
    tokenPackDiscountPercent: 15,
    vcTokenPackDiscountPercent: 5,
    earlyAccess: true,
    ttsSuccessRpm: 10,
    status: 'active',
  },
};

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

const normalizePlanKey = (value: unknown): PlanConfig['key'] => {
  const normalized = asLower(value);
  if (normalized === 'launcher' || normalized === 'launch') return 'launcher';
  if (normalized === 'starter') return 'starter';
  if (normalized === 'creator') return 'creator';
  if (normalized === 'pro') return 'pro';
  if (normalized === 'scale' || normalized === 'plus' || normalized === 'pro_plus' || normalized === 'pro-plus') return 'scale';
  return 'free';
};

const getPlanConfig = (value: unknown): PlanConfig => PLAN_CONFIGS[normalizePlanKey(value)];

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
    vnBalance: 0,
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

  const d1 = await getAccountD1Database();
  let d1Record: Record<string, unknown> | null = null;
  if (d1) {
    await ensureAccountBillingD1Schema(d1);
    const row = await d1.prepare('SELECT payload_json FROM account_notification_preferences WHERE uid = ? LIMIT 1')
      .bind(user.uid)
      .first() as any;
    d1Record = row ? parsePersistedJsonRecord(row.payload_json) : null;
  } else {
    try {
      const snapshot = await getFirebaseAdminFirestore().collection('notification_preferences').doc(user.uid).get();
      d1Record = snapshot.exists ? (snapshot.data() as Record<string, unknown>) : null;
    } catch {
      const row = await db.select().from(schema.accountNotificationPreferences).where(eq(schema.accountNotificationPreferences.uid!, user.uid)).limit(1);
      d1Record = row[0] ? parsePersistedJsonRecord(row[0].payloadJson) : null;
    }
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
  const d1 = await getAccountD1Database();
  let payload: Record<string, unknown> | null = null;
  if (d1) {
    await ensureAccountBillingD1Schema(d1);
    const row = await d1.prepare('SELECT payload_json FROM account_support_conversations WHERE conversation_id = ? LIMIT 1')
      .bind(conversationId)
      .first() as any;
    payload = row ? parsePersistedJsonRecord(row.payload_json) : null;
  } else {
    try {
      const snapshot = await getFirebaseAdminFirestore().collection('support_conversations').doc(conversationId).get();
      payload = snapshot.exists ? (snapshot.data() as Record<string, unknown>) : null;
    } catch {
      const row = await db.select().from(schema.accountSupportConversations).where(eq(schema.accountSupportConversations.conversationId!, conversationId)).limit(1);
      payload = row[0] ? parsePersistedJsonRecord(row[0].payloadJson) : null;
    }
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
  const d1 = await getAccountD1Database();
  let rows: any[] = [];
  if (d1) {
    await ensureAccountBillingD1Schema(d1);
    rows = await readD1JsonRows(d1, 'SELECT conversation_id, payload_json FROM account_support_conversations WHERE uid = ? ORDER BY updated_at DESC LIMIT ?', user.uid, limit);
    return rows.map(row => {
      const payload = parsePersistedJsonRecord(row.payload_json);
      if (!payload) return null;
      const conversationId = asString(row.conversation_id || payload.conversationId);
      return {
        conversationId,
        uid: asString(payload.uid),
        userId: asString(payload.userId),
        status: asString(payload.status) || 'open',
        priority: asString(payload.priority) || 'yellow',
        lastMessageAt: toIsoString(payload.lastMessageAt) || undefined,
        assignedTo: asString(payload.assignedTo) || undefined,
        updatedAt: toIsoString(payload.updatedAt) || undefined,
      } as SupportConversation;
    }).filter((i): i is SupportConversation => !!i);
  }

  try {
    const snapshot = await getFirebaseAdminFirestore().collection('support_conversations')
      .where('uid', '==', user.uid)
      .limit(limit)
      .get();
    return snapshot.docs.map((doc: any) => {
      const payload = doc.data();
      return {
        conversationId: doc.id,
        uid: asString(payload.uid),
        userId: asString(payload.userId),
        status: asString(payload.status) || 'open',
        priority: asString(payload.priority) || 'yellow',
        lastMessageAt: toIsoString(payload.lastMessageAt) || undefined,
        assignedTo: asString(payload.assignedTo) || undefined,
        updatedAt: toIsoString(payload.updatedAt) || undefined,
      } as SupportConversation;
    }).sort((left: any, right: any) => String(right.updatedAt || '').localeCompare(String(left.updatedAt || '')));
  } catch {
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
  }
};

const readPersistedSupportMessages = async (conversationId: string): Promise<SupportMessage[]> => {
  const d1 = await getAccountD1Database();
  let rows: any[] = [];
  if (d1) {
    await ensureAccountBillingD1Schema(d1);
    rows = await readD1JsonRows(d1, 'SELECT message_id, payload_json FROM account_support_messages WHERE conversation_id = ? ORDER BY created_at ASC', conversationId);
    return rows.map(row => {
      const payload = parsePersistedJsonRecord(row.payload_json);
      if (!payload) return null;
      return {
        messageId: asString(row.message_id || payload.messageId),
        conversationId: asString(payload.conversationId),
        fromType: asString(payload.fromType) || 'user',
        uid: asString(payload.uid) || undefined,
        userId: asString(payload.userId) || undefined,
        text: asString(payload.text),
        createdAt: toIsoString(payload.createdAt) || undefined,
      } as SupportMessage;
    }).filter((i): i is SupportMessage => !!i);
  }

  try {
    const snapshot = await getFirebaseAdminFirestore().collection('support_messages')
      .where('conversationId', '==', conversationId)
      .get();
    return snapshot.docs.map((doc: any) => {
      const payload = doc.data();
      return {
        messageId: doc.id,
        conversationId: asString(payload.conversationId),
        fromType: asString(payload.fromType) || 'user',
        uid: asString(payload.uid) || undefined,
        userId: asString(payload.userId) || undefined,
        text: asString(payload.text),
        createdAt: toIsoString(payload.createdAt) || undefined,
      } as SupportMessage;
    }).sort((left: any, right: any) => String(left.createdAt || '').localeCompare(String(right.createdAt || '')));
  } catch {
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
  }
};

const readPersistedProfileRecord = async (uid: string): Promise<Record<string, unknown> | null> => {
  const d1 = await getAccountD1Database();
  if (d1) {
    await ensureAccountBillingD1Schema(d1);
    const row = await d1.prepare('SELECT payload_json FROM account_profiles WHERE uid = ? LIMIT 1')
      .bind(uid)
      .first() as any;
    return row ? parsePersistedJsonRecord(row.payload_json) : null;
  }
  try {
    const snapshot = await getFirebaseAdminFirestore().collection('user_profiles').doc(uid).get();
    return snapshot.exists ? (snapshot.data() as Record<string, unknown>) : null;
  } catch {
    const row = await db.select().from(schema.accountProfiles).where(eq(schema.accountProfiles.uid!, uid)).limit(1);
    return row[0] ? parsePersistedJsonRecord(row[0].payloadJson) : null;
  }
};

const writePersistedProfileRecord = async (profile: AccountUserProfile): Promise<void> => {
  const payload = serializeAccountProfileForFirestore(profile);
  const now = profile.updatedAt || new Date().toISOString();
  const d1 = await getAccountD1Database();
  if (d1) {
    await ensureAccountBillingD1Schema(d1);
    await d1.prepare(`
      INSERT INTO account_profiles (uid, payload_json, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(uid) DO UPDATE SET
        payload_json = excluded.payload_json,
        updated_at = excluded.updated_at
    `)
      .bind(profile.uid, JSON.stringify(payload), now)
      .run();
  }
  try {
    await getFirebaseAdminFirestore().collection('user_profiles').doc(profile.uid).set(payload, { merge: true });
  } catch {
    if (!d1) {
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
    }
  }
};

const readPersistedUserIdOwner = async (userId: string): Promise<string> => {
  const d1 = await getAccountD1Database();
  if (d1) {
    await ensureAccountBillingD1Schema(d1);
    const row = await d1.prepare('SELECT uid FROM account_user_id_index WHERE user_id = ? LIMIT 1')
      .bind(userId)
      .first() as any;
    return asString(row?.uid);
  }
  try {
    const snapshot = await getFirebaseAdminFirestore().collection('user_id_index').doc(userId).get();
    return snapshot.exists ? asString(snapshot.data()?.uid) : '';
  } catch {
    const row = await db.select().from(schema.accountUserIdIndex).where(eq(schema.accountUserIdIndex.userId!, userId)).limit(1);
    return asString(row[0]?.uid);
  }
};

const writePersistedUserIdIndex = async (uid: string, userId: string): Promise<void> => {
  const now = new Date().toISOString();
  const d1 = await getAccountD1Database();
  if (d1) {
    await ensureAccountBillingD1Schema(d1);
    await d1.prepare(`
      INSERT INTO account_user_id_index (user_id, uid, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        uid = excluded.uid,
        updated_at = excluded.updated_at
    `)
      .bind(userId, uid, now)
      .run();
  }
  try {
    await getFirebaseAdminFirestore().collection('user_id_index').doc(userId).set({ uid, userId, updatedAt: now }, { merge: true });
  } catch {
    if (!d1) {
      await db.insert(schema.accountUserIdIndex).values({
        userId,
        uid,
        updatedAt: now,
      }).onConflictDoUpdate({
        target: schema.accountUserIdIndex.userId!,
        set: {
          uid,
          updatedAt: now,
        }
      });
    }
  }
};

const deletePersistedUserIdIndex = async (uid: string, userId: string): Promise<void> => {
  const d1 = await getAccountD1Database();
  if (d1) {
    await ensureAccountBillingD1Schema(d1);
    await d1.prepare('DELETE FROM account_user_id_index WHERE user_id = ? AND uid = ?')
      .bind(userId, uid)
      .run();
  }
  try {
    await getFirebaseAdminFirestore().collection('user_id_index').doc(userId).delete();
  } catch {
    if (!d1) {
      await db.delete(schema.accountUserIdIndex).where(and(eq(schema.accountUserIdIndex.userId!, userId), eq(schema.accountUserIdIndex.uid!, uid)));
    }
  }
};

const readPersistedEntitlementRecord = async (
  uid: string,
  planFallback: PlanConfig['key']
): Promise<Record<string, unknown>> => {
  const defaultDoc = defaultEntitlementDoc(uid, planFallback);
  const d1 = await getAccountD1Database();
  let d1Record: Record<string, unknown> | null = null;
  if (d1) {
    await ensureAccountBillingD1Schema(d1);
    const row = await d1.prepare('SELECT payload_json FROM account_entitlements WHERE uid = ? LIMIT 1')
      .bind(uid)
      .first() as any;
    d1Record = row ? parsePersistedJsonRecord(row.payload_json) : null;
  } else {
    try {
      const snapshot = await getFirebaseAdminFirestore().collection('entitlements').doc(uid).get();
      d1Record = snapshot.exists ? (snapshot.data() as Record<string, unknown>) : null;
    } catch {
      const row = await db.select().from(schema.accountEntitlements).where(eq(schema.accountEntitlements.uid!, uid)).limit(1);
      d1Record = row[0] ? parsePersistedJsonRecord(row[0].payloadJson) : null;
    }
  }

  if (d1Record) {
    return { ...defaultDoc, ...d1Record };
  }
  return defaultDoc;
};

const readPersistedGenerationHistory = async (uid: string): Promise<Record<string, unknown> | null> => {
  const d1 = await getAccountD1Database();
  if (d1) {
    await ensureAccountBillingD1Schema(d1);
    const row = await d1.prepare('SELECT payload_json FROM account_generation_history WHERE uid = ? LIMIT 1')
      .bind(uid)
      .first() as any;
    return row ? parsePersistedJsonRecord(row.payload_json) : null;
  }
  const row = await db.select().from(schema.accountGenerationHistory).where(eq(schema.accountGenerationHistory.uid!, uid)).limit(1);
  return row[0] ? parsePersistedJsonRecord(row[0].payloadJson) : null;
};

export const updateAccountEntitlements = async (
  uid: string,
  patch: Record<string, unknown>,
  planFallback: PlanConfig['key'] = 'free'
): Promise<Record<string, unknown>> => {
  const current = await readPersistedEntitlementRecord(uid, planFallback);
  const next = {
    ...current,
    ...patch,
    uid,
    updatedAt: new Date().toISOString(),
  };

  const d1 = await getAccountD1Database();
  if (d1) {
    await ensureAccountBillingD1Schema(d1);
    await d1.prepare(`
      INSERT INTO account_entitlements (uid, payload_json, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(uid) DO UPDATE SET
        payload_json = excluded.payload_json,
        updated_at = excluded.updated_at
    `)
      .bind(uid, JSON.stringify(next), next.updatedAt)
      .run();
  }
  try {
    await getFirebaseAdminFirestore().collection('entitlements').doc(uid).set(next, { merge: true });
  } catch {
    if (!d1) {
      await db.insert(schema.accountEntitlements).values({
        uid,
        payloadJson: JSON.stringify(next),
        updatedAt: next.updatedAt,
      }).onConflictDoUpdate({
        target: schema.accountEntitlements.uid!,
        set: {
          payloadJson: JSON.stringify(next),
          updatedAt: next.updatedAt,
        }
      });
    }
  }
  return next;
};

const normalizeByEngineUsage = (value: unknown): Record<'VECTOR' | 'PRIME', { chars: number; vf: number }> => {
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
    plan: plan.name,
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
      vfRates: { VECTOR: 1, PRIME: 1 },
      monthlyPlanCaps: Object.fromEntries(Object.entries(PLAN_CONFIGS).map(([key, value]) => [key, value.monthlyVfLimit])),
      maxCharsPerGeneration: asPositiveInt(entitlementDoc.maxCharsPerGeneration, plan.maxCharsPerGeneration),
      allowedEngines: (Array.isArray(entitlementDoc.allowedEngines) && entitlementDoc.allowedEngines.length > 0
        ? entitlementDoc.allowedEngines
        : plan.allowedEngines) as Array<'VECTOR' | 'PRIME'>,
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
      },
      vffMonthKey: asString(entitlementDoc.vffMonthKey) || monthKey,
      vnBalance: asPositiveNumber(entitlementDoc.vnBalance),
    },
  };
};

const emptyByEngine = (): Record<'VECTOR' | 'PRIME', { chars: number; vf: number }> => ({
  VECTOR: { chars: 0, vf: 0 },
  PRIME: { chars: 0, vf: 0 },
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
  
  const d1 = await getAccountD1Database();
  if (d1) {
    await ensureAccountBillingD1Schema(d1);
    await d1.prepare(`
      INSERT INTO account_support_conversations (conversation_id, uid, payload_json, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(conversation_id) DO UPDATE SET
        payload_json = excluded.payload_json,
        updated_at = excluded.updated_at
    `)
      .bind(conversationId, user.uid, JSON.stringify(conversationPayload), nowIso)
      .run();
  }
  try {
    await getFirebaseAdminFirestore().collection('support_conversations').doc(conversationId).set(conversationPayload, { merge: true });
  } catch {
    if (!d1) {
      await db.insert(schema.accountSupportConversations).values({
        conversationId,
        uid: user.uid,
        payloadJson: JSON.stringify(conversationPayload),
        updatedAt: nowIso,
      }).onConflictDoUpdate({
        target: schema.accountSupportConversations.conversationId!,
        set: {
          payloadJson: JSON.stringify(conversationPayload),
          updatedAt: nowIso,
        }
      });
    }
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

  if (d1) {
    await ensureAccountBillingD1Schema(d1);
    await d1.prepare(`
      INSERT INTO account_support_messages (message_id, conversation_id, uid, payload_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
      .bind(messageId, conversationId, user.uid, JSON.stringify(messagePayload), nowIso, nowIso)
      .run();
  }
  try {
    await getFirebaseAdminFirestore().collection('support_messages').doc(messageId).set(messagePayload);
  } catch {
    if (!d1) {
      await db.insert(schema.accountSupportMessages).values({
        messageId,
        conversationId,
        uid: user.uid,
        payloadJson: JSON.stringify(messagePayload),
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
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
  try {
    await getFirebaseAdminFirestore().collection('users').doc(uid).set({
      userId: profile.userId || '',
      displayName: profile.displayName || '',
      email: profile.email || '',
      billingProfile: profile.billingProfile || null,
      status: profile.status || 'active',
      updatedAt: profile.updatedAt || new Date().toISOString(),
    }, { merge: true });
  } catch {
    // Ignore firestore write failure in local offline fallback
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

  const d1 = await getAccountD1Database();
  if (d1) {
    await ensureAccountBillingD1Schema(d1);
    await d1.prepare(`
      INSERT INTO account_notification_preferences (uid, payload_json, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(uid) DO UPDATE SET
        payload_json = excluded.payload_json,
        updated_at = excluded.updated_at
    `)
      .bind(user.uid, JSON.stringify(next), now)
      .run();
  }
  try {
    await getFirebaseAdminFirestore().collection('notification_preferences').doc(user.uid).set(next, { merge: true });
  } catch {
    if (!d1) {
      await db.insert(schema.accountNotificationPreferences).values({
        uid: user.uid,
        payloadJson: JSON.stringify(next),
        updatedAt: now,
      }).onConflictDoUpdate({
        target: schema.accountNotificationPreferences.uid!,
        set: {
          payloadJson: JSON.stringify(next),
          updatedAt: now,
        }
      });
    }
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
