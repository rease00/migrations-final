import {
  sqliteTable,
  text,
  integer,
  real,
  uniqueIndex,
  index,
  primaryKey,
} from "drizzle-orm/sqlite-core";

// Helpers
const timestamp = (name: string) => integer(name, { mode: "timestamp_ms" });
const epochMs = timestamp; // Alias for compatibility with backend definitions

// 1. USERS
// Maps to better-auth's `user` table — `uid` is set to `better-auth.user.id` at
// runtime (populated by the auto-provisioning logic in api.auth.ts).
// No FK constraint on `uid` because better-auth manages its own `user` table;
// this table is a separate Drizzle entity that mirrors the better-auth user.
// See `accountProfiles.uid` below for the FK that DOES reference this table.
// Table name: 'user_profiles' (legacy name, kept for backward compatibility).
export const users = sqliteTable(
  "user_profiles",
  {
    uid: text("uid").primaryKey(), // FK → better-auth.user.id (set at runtime by auto-provision)
    email: text("email").notNull(),
    displayName: text("display_name"),
    photoUrl: text("photo_url"),
    isAdmin: integer("is_admin", { mode: "boolean" }).default(false),
    role: text("role").default("user"),
    status: text("status").default("active"),
    plan: text("plan").default("free"),
    userId: text("user_id"),

    // Optimistic locking: increment on every balance update to detect lost-update races
    version: integer("version").notNull().default(1),

    // Account / KYC
    kycStatus: text("kyc_status").default("none").notNull(),
    kycName: text("kyc_name"),
    kycPhone: text("kyc_phone"),
    kycPaymentMethod: text("kyc_payment_method"),
    kycBank: text("kyc_bank"),  // Encrypted JSON: { accountNumber, ifsc, beneficiaryName }
    ttsRpm: integer("tts_rpm").default(10),
    monthlyTextLimit: integer("monthly_text_limit").default(100000),

    // Settings
    uiTheme: text("ui_theme").default("dark"),
    showScrollbars: integer("show_scrollbars", { mode: "boolean" }).default(
      false,
    ),
    introOfferClaimed: integer("intro_offer_claimed").notNull().default(0),

    createdAt: timestamp("created_at").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (table) => ({
    emailIdx: uniqueIndex("idx_users_email").on(table.email),
    statusIdx: index("idx_users_status").on(table.status),
    roleIdx: index("idx_users_role").on(table.role),
    planIdx: index("idx_users_plan").on(table.plan),
    createdAtIdx: index("idx_users_created_at").on(table.createdAt),
  }),
);

// Wallet balances — separated from user_profiles for normalized access
export const wallets = sqliteTable("wallets", {
  uid: text("uid")
    .primaryKey()
    .references(() => users.uid, { onDelete: "cascade" }),
  vffBalance: integer("vff_balance").default(0).notNull(),
  paidVfBalance: integer("paid_vf_balance").default(0).notNull(),
  vcFreeBalance: integer("vc_free_balance").default(0).notNull(),
  vcPaidBalance: integer("vc_paid_balance").default(0).notNull(),
  monthlyFreeRemaining: integer("monthly_free_remaining").default(0).notNull(),
  updatedAt: timestamp("updated_at").notNull(),
  createdAt: timestamp("created_at").notNull(),
});

// Compatibility Aliases
export const userProfiles = users;

/** UNDER CONSOLIDATION: This table duplicates `user_profiles` and will be
 * merged into the `users` table. Both tables are actively written; keep in sync
 * until migration is complete.
 *
 * MIGRATION PATH:
 *   - Add `billingProfile` typed column to `users` table (currently only in payloadJson)
 *   - Migrate existing data from accountProfiles.payloadJson → users typed columns
 *   - Migrate read/write paths in account/service.ts to use `users` table only
 *   - Drop this table once migration is verified and all consumers migrated
 *
 * Refactored from jsonTable → sqliteTable: typed columns for most-queried fields.
 * payload_json retained for backward compat with any code still reading/writing
 * the full JSON blob. New write paths should set BOTH the typed columns and
 * keep payload_json in sync. Read paths can use the typed columns directly.
 *
 * Current usage (2026-06): account/service.ts still reads/writes this table via
 * readPersistedProfileRecord/writePersistedProfileRecord. Do NOT remove until
 * the users table has a billingProfile column. */
export const accountProfiles = sqliteTable("account_profiles", {
  uid: text("uid")
    .primaryKey()
    .notNull()
    .references(() => users.uid, { onDelete: "cascade" }),
  userId: text("user_id"),
  displayName: text("display_name"),
  email: text("email"),
  status: text("status").default("pending"),
  avatarUrl: text("avatar_url"),
  payloadJson: text("payload_json").notNull().default("{}"),
  createdAt: timestamp("created_at"),
  updatedAt: timestamp("updated_at").notNull(),
});
export const accountEntitlements = sqliteTable("account_entitlements", {
  uid: text("uid")
    .primaryKey()
    .notNull()
    .references(() => users.uid, { onDelete: "cascade" }),
  plan: text("plan").default("free"),
  status: text("status").default("active"),
  monthlyVfLimit: integer("monthly_vf_limit").default(0),
  monthlyTextLimit: integer("monthly_text_limit").default(100000),
  ttsRpm: integer("tts_rpm").default(10),
  payloadJson: text("payload_json").notNull().default("{}"),
  createdAt: timestamp("created_at"),
  updatedAt: timestamp("updated_at").notNull(),
}, (table) => ({
  planIdx: index("idx_account_entitlements_plan").on(table.plan),
  statusIdx: index("idx_account_entitlements_status").on(table.status),
  createdAtIdx: index("idx_account_entitlements_created_at").on(table.createdAt),
}));

export const accountGenerationHistory = sqliteTable(
  "account_generation_history",
  {
    uid: text("uid")
      .primaryKey()
      .references(() => users.uid, { onDelete: "cascade" }),
    generations: text("generations").default("[]"),
    lastGenerationAt: timestamp("last_generation_at"),
    totalGenerations: integer("total_generations").default(0),
    createdAt: timestamp("created_at").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (t) => ({
    uidIdx: index("idx_agh_uid").on(t.uid),
  }),
);

export const accountNotificationPreferences = sqliteTable(
  "account_notification_preferences",
  {
    uid: text("uid")
      .primaryKey()
      .references(() => users.uid, { onDelete: "cascade" }),
    emailNotifications: integer("email_notifications").default(1),
    pushNotifications: integer("push_notifications").default(1),
    digestFrequency: text("digest_frequency").default("daily"),
    marketingOptIn: integer("marketing_opt_in").default(0),
    payloadJson: text("payload_json").notNull().default("{}"),
    createdAt: timestamp("created_at").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (t) => ({
    uidIdx: index("idx_anp_uid").on(t.uid),
  }),
);

export const accountUserIdIndex = sqliteTable(
  "account_user_id_index",
  {
    userId: text("user_id").primaryKey(),
    vflowUid: text("vflow_uid"),
    createdAt: timestamp("created_at").notNull(),
    updatedAt: timestamp("updated_at"),
  },
  (t) => ({
    vflowUidIdx: index("idx_aui_vflow_uid").on(t.vflowUid),
  }),
);

// Redesigned: payloadJson contains standard notifications and notice types
// notice types include: 'changelog', 'important', 'announcement'
export const accountNotificationInbox = sqliteTable(
  "account_notification_inbox",
  {
    notificationId: text("notification_id").primaryKey().notNull(),
    uid: text("uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    payloadJson: text("payload_json").notNull().default("{}"), // AppNotification schema
    createdAt: timestamp("created_at").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (t) => ({
    uidIdx: index("idx_account_notification_inbox_uid").on(t.uid),
    uidCreatedIdx: index("idx_ani_uid_created").on(t.uid, t.createdAt),
  }),
);

export const accountSupportConversations = sqliteTable(
  "account_support_conversations",
  {
    conversationId: text("conversation_id").primaryKey(),
    uid: text("uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    subject: text("subject"),
    status: text("status").default("open"),
    lastMessageAt: timestamp("last_message_at"),
    payloadJson: text("payload_json").notNull().default("{}"),
    createdAt: timestamp("created_at").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (t) => ({
    uidIdx: index("idx_asc_uid").on(t.uid),
  }),
);

export const accountSupportMessages = sqliteTable(
  "account_support_messages",
  {
    messageId: text("message_id").primaryKey().notNull(),
    conversationId: text("conversation_id").notNull(),
    uid: text("uid").references(() => users.uid, { onDelete: "cascade" }),
    payloadJson: text("payload_json").notNull().default("{}"),
    createdAt: timestamp("created_at"),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (t) => ({
    uidIdx: index("idx_account_support_messages_uid").on(t.uid),
    convIdx: index("idx_account_support_messages_conv").on(t.conversationId),
    uidCreatedIdx: index("idx_asm_uid_created").on(t.uid, t.createdAt),
  }),
);

export const accountCharacters = sqliteTable(
  "account_characters",
  {
    uid: text("uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    charId: text("char_id").notNull(),
    payloadJson: text("payload_json").notNull().default("{}"),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.uid, t.charId] }),
    uidIdx: index("idx_account_characters_uid").on(t.uid),
  }),
);

export const studioGenerations = sqliteTable(
  "studio_generations",
  {
    id: text("id").primaryKey(),
    uid: text("uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    type: text("type").notNull(),
    status: text("status").default("queued"),
    prompt: text("prompt"),
    resultKey: text("result_key"),
    createdAt: timestamp("created_at").notNull(),
    completedAt: timestamp("completed_at"),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (t) => ({
    uidIdx: index("idx_sg_uid").on(t.uid),
    uidStatusIdx: index("idx_sg_uid_status").on(t.uid, t.status),
    uidCreatedIdx: index("idx_sg_uid_created").on(t.uid, t.createdAt),
  }),
);

// Studio workspace sessions
// Refactored from jsonTable: typed columns for queried fields.
export const studioSessions = sqliteTable(
  "studio_sessions",
  {
    id: text("id").primaryKey(),
    uid: text("uid").references(() => users.uid, { onDelete: "cascade" }),
    type: text("type").notNull().default("general"),
    status: text("status").notNull().default("active"),
    name: text("name"),
    language: text("language").default("en"),
    voiceId: text("voice_id"),
    payloadJson: text("payload_json").notNull().default("{}"),
    createdAt: timestamp("created_at").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (t) => ({
    uidIdx: index("idx_ss_uid").on(t.uid),
    statusIdx: index("idx_ss_status").on(t.status),
    uidStatusIdx: index("idx_ss_uid_status").on(t.uid, t.status),
    uidCreatedIdx: index("idx_ss_uid_created").on(t.uid, t.createdAt),
  }),
);
// Character voice presets for studio TTS
// Refactored from jsonTable: typed columns for queried fields.
export const studioCharacterPresets = sqliteTable(
  "studio_character_presets",
  {
    id: text("id").primaryKey(),
    uid: text("uid").references(() => users.uid, { onDelete: "cascade" }),
    name: text("name").notNull(),
    voiceId: text("voice_id"),
    model: text("model"),
    engine: text("engine").default("PRIME"),
    pitch: real("pitch").default(1.0),
    speed: real("speed").default(1.0),
    payloadJson: text("payload_json").notNull().default("{}"),
    createdAt: timestamp("created_at").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (t) => ({
    uidIdx: index("idx_scp_uid").on(t.uid),
    uidCreatedIdx: index("idx_scp_uid_created").on(t.uid, t.createdAt),
  }),
);

export const voiceCloneJobs = sqliteTable(
  "voice_clone_jobs",
  {
    id: text("id").primaryKey().notNull(),
    ownerUid: text("owner_uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    status: text("status").notNull().default("queued"),
    progress: integer("progress").default(0),
    modelUrl: text("model_url"),
    errorMessage: text("error_message"),
    payloadJson: text("payload_json").notNull().default("{}"),
    createdAt: timestamp("created_at").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (t) => ({
    // Performance: index on owner_uid avoids full table scan on every user request.
    ownerIdx: index("idx_voice_clone_jobs_owner_uid").on(t.ownerUid),
    // Performance: status index speeds up dashboard aggregation queries.
    statusIdx: index("idx_voice_clone_jobs_status").on(t.status),
    // Performance: composite (owner_uid, status) for user's job list filtered by status
    ownerStatusIdx: index("idx_vcj_owner_status").on(t.ownerUid, t.status),
    // Performance: composite (owner_uid, created_at) for user's job history
    ownerCreatedIdx: index("idx_vcj_owner_created").on(t.ownerUid, t.createdAt),
  }),
);
export const voiceCloneArtifacts = sqliteTable(
  "voice_clone_artifacts",
  {
    id: text("id").primaryKey().notNull(),
    ownerUid: text("owner_uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    downloadUrl: text("download_url").notNull(),
    fileName: text("file_name"),
    contentType: text("content_type"),
    createdAt: timestamp("created_at").notNull(),
  },
  (t) => ({
    // Performance: index on owner_uid avoids full table scan on every user request.
    ownerIdx: index("idx_voice_clone_artifacts_owner_uid").on(t.ownerUid),
  }),
);

// ─── 4b. VOICE CLONE CONSENT (BIPA/GDPR audit trail) ────────────────
// Written consent record for voice biometric data collection.
// Required by Illinois BIPA (written consent before collection, persistent
// audit trail) and GDPR Art. 9 (explicit consent for special category data).
// Frontend checkbox is just UX; this DB row is the legally binding record.
export const voiceCloneConsent = sqliteTable(
  "voice_clone_consent",
  {
    id: text("id").primaryKey(),
    uid: text("uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    consentedAt: integer("consented_at", { mode: "timestamp_ms" }).notNull(),
    consentText: text("consent_text").notNull(),
    consentVersion: text("consent_version").notNull(),
    audioSampleHash: text("audio_sample_hash"),
    audioContentType: text("audio_content_type"),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    withdrawnAt: integer("withdrawn_at", { mode: "timestamp_ms" }),
  },
  (t) => ({
    uidIdx: index("idx_vc_consent_uid").on(t.uid),
    uidConsentedIdx: index("idx_vc_consent_uid_consented").on(t.uid, t.consentedAt),
  }),
);

// Background job tracking for various domain operations
// Refactored from jsonTable: typed columns for queried fields.
export const domainJobs = sqliteTable(
  "domain_jobs",
  {
    id: text("id").primaryKey(),
    uid: text("uid").references(() => users.uid, { onDelete: "cascade" }),
    type: text("type").notNull(),
    status: text("status").notNull().default("queued"),
    payloadJson: text("payload_json").notNull().default("{}"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at").notNull(),
    completedAt: timestamp("completed_at"),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (t) => ({
    uidIdx: index("idx_dj_uid").on(t.uid),
    statusIdx: index("idx_dj_status").on(t.status),
    typeStatusIdx: index("idx_dj_type_status").on(t.type, t.status),
    uidCreatedIdx: index("idx_dj_uid_created").on(t.uid, t.createdAt),
  }),
);

// Billing operation audit trail
// Refactored from jsonTable: typed columns for queried fields.
export const billingOperations = sqliteTable(
  "billing_operations",
  {
    id: text("id").primaryKey(),
    uid: text("uid").references(() => users.uid, { onDelete: "cascade" }),
    type: text("type").notNull(),
    status: text("status").notNull().default("pending"),
    amount: integer("amount").default(0),
    description: text("description"),
    payloadJson: text("payload_json").notNull().default("{}"),
    createdAt: timestamp("created_at").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (t) => ({
    uidIdx: index("idx_bo_uid").on(t.uid),
    statusIdx: index("idx_bo_status").on(t.status),
    uidStatusIdx: index("idx_billing_ops_uid_status").on(t.uid, t.status),
    uidCreatedIdx: index("idx_bo_uid_created").on(t.uid, t.createdAt),
  }),
);
// Webhook event log — used for Razorpay webhook deduplication
export const billingWebhookEvents = sqliteTable(
  "billing_webhook_events",
  {
    id: text("id").primaryKey(),
    type: text("type").notNull(),
    status: text("status").notNull().default("received"),
    payloadJson: text("payload_json").notNull().default("{}"),
    processedAt: timestamp("processed_at"),
    createdAt: timestamp("created_at").notNull(),
  },
  (t) => ({
    typeIdx: index("idx_bwe_type").on(t.type),
    statusIdx: index("idx_bwe_status").on(t.status),
  }),
);
// ─── BILLING: TYPED TABLES (migrated from jsonTable) ────────────────
// payload_json retained for backward compat. New write paths should set
// BOTH the typed columns AND keep payload_json in sync.


// Coupon/promo code definitions
// Refactored from jsonTable: typed columns for queried fields.
export const billingCoupons = sqliteTable(
  "billing_coupons",
  {
    code: text("code").primaryKey(),
    type: text("type").notNull().default("fixed"),
    value: real("value").default(0),
    maxRedemptions: integer("max_redemptions").default(0),
    currentRedemptions: integer("current_redemptions").default(0),
    status: text("status").notNull().default("active"),
    payloadJson: text("payload_json").notNull().default("{}"),
    createdAt: timestamp("created_at").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
    expiresAt: timestamp("expires_at"),
  },
  (t) => ({
    statusIdx: index("idx_bc_status").on(t.status),
  }),
);

// Coupon redemption records — tracks which user redeemed which coupon
export const billingCouponRedemptions = sqliteTable(
  "billing_coupon_redemptions",
  {
    redemptionId: text("redemption_id").primaryKey(),
    uid: text("uid")
      .notNull()
      .references(() => users.uid, { onDelete: "cascade" }),
    couponCode: text("coupon_code").notNull(),
    creditedVf: integer("credited_vf").default(0),
    channel: text("channel").default("wallet"), // 'wallet' | 'direct'
    status: text("status").notNull().default("redeemed"), // 'redeemed' | 'revoked' | 'expired'
    metadata: text("metadata").default("{}"),
    payloadJson: text("payload_json").notNull().default("{}"),
    createdAt: timestamp("created_at"),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (t) => ({
    uidIdx: index("idx_bcr_uid").on(t.uid),
    statusIdx: index("idx_bcr_status").on(t.status),
    couponIdx: index("idx_bcr_coupon_code").on(t.couponCode),
    uidCreatedIdx: index("idx_bcr_uid_created").on(t.uid, t.createdAt),
  }),
);

// Wallet transaction ledger — every credit, debit, refund, or purchase
export const billingWalletTransactions = sqliteTable(
  "billing_wallet_transactions",
  {
    transactionId: text("transaction_id").primaryKey(),
    uid: text("uid")
      .notNull()
      .references(() => users.uid, { onDelete: "cascade" }),
    type: text("type").notNull(), // 'credit' | 'debit' | 'refund' | 'purchase'
    amount: integer("amount").notNull(),
    currency: text("currency").notNull().default("INR"),
    description: text("description"),
    status: text("status").notNull().default("completed"), // 'pending' | 'completed' | 'failed'

    metadata: text("metadata").default("{}"),
    payloadJson: text("payload_json").notNull().default("{}"),
    createdAt: timestamp("created_at"),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (t) => ({
    uidIdx: index("idx_bwt_uid").on(t.uid),
    statusIdx: index("idx_bwt_status").on(t.status),
    uidCreatedIdx: index("idx_bwt_uid_created").on(t.uid, t.createdAt),
  }),
);

// ─── RAZORPAY BILLING TABLES (typed, no payload_json) ────────────────

// Razorpay customer records — maps Razorpay customer_id to V-Flow user
export const billingRazorpayCustomers = sqliteTable(
  "billing_razorpay_customers",
  {
    razorpayCustomerId: text("razorpay_customer_id").primaryKey(),
    uid: text("uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    email: text("email"),
    name: text("name"),
    status: text("status").notNull().default("active"),
    metadataJson: text("metadata_json").notNull().default("{}"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => ({
    uidIdx: index("idx_brc_uid").on(t.uid),
  }),
);

// Subscription records — mirrors Razorpay subscription state locally
export const billingSubscriptions = sqliteTable(
  "billing_subscriptions",
  {
    id: text("id").primaryKey(),
    uid: text("uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    planKey: text("plan_key").notNull(),
    status: text("status").notNull().default("created"),
    razorpayCustomerId: text("razorpay_customer_id"),
    currentPeriodStart: integer("current_period_start"),
    currentPeriodEnd: integer("current_period_end"),
    totalCount: integer("total_count").notNull().default(24),
    paidCount: integer("paid_count").notNull().default(0),
    failedCount: integer("failed_count").notNull().default(0),
    cancelAtPeriodEnd: integer("cancel_at_period_end").notNull().default(0),
    metadataJson: text("metadata_json").notNull().default("{}"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => ({
    uidIdx: index("idx_bs_uid").on(t.uid),
    statusIdx: index("idx_bs_status").on(t.status),
    planIdx: index("idx_bs_plan").on(t.planKey),
  }),
);

// Invoice records — mirrors Razorpay invoice/payment state locally
export const billingInvoices = sqliteTable(
  "billing_invoices",
  {
    id: text("id").primaryKey(),
    uid: text("uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    subscriptionId: text("subscription_id"),
    orderId: text("order_id"),
    paymentId: text("payment_id"),
    amount: integer("amount").notNull(),
    currency: text("currency").notNull().default("INR"),
    status: text("status").notNull().default("paid"),
    billingKind: text("billing_kind").notNull(),
    planKey: text("plan_key"),
    receiptUrl: text("receipt_url"),
    metadataJson: text("metadata_json").notNull().default("{}"),
    paidAt: integer("paid_at"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => ({
    uidIdx: index("idx_bi_uid").on(t.uid),
    subIdx: index("idx_bi_subscription").on(t.subscriptionId),
    paymentIdx: index("idx_bi_payment").on(t.paymentId),
  }),
);

// KYC Records — append-only ledger of payment identity details per transaction.
// Every successful payment inserts a row; old records are never updated or deleted.
// Sensitive method-specific details (card last4, UPI VPA, bank codes) are encrypted
// at rest using encryptPII() from src/server/auth/encryption.ts.
export const kycRecords = sqliteTable(
  "kyc_records",
  {
    id: text("id").primaryKey(),                          // 'kyc_{payment_id}'
    uid: text("uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    paymentId: text("payment_id").notNull(),               // Razorpay pay_xxx
    method: text("method").notNull(),                      // 'upi' | 'card' | 'netbanking' | 'wallet'
    email: text("email"),                                  // payment.email
    phone: text("phone"),                                  // payment.contact
    amountPaise: integer("amount_paise").notNull(),         // Transaction amount
    billingKind: text("billing_kind"),                      // 'subscription' | 'token-pack' | 'vc-token-pack'
    orderId: text("order_id"),
    methodDetailsEnc: text("method_details_enc").notNull(), // encryptPII(JSON) — salt:iv:cipher
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => ({
    uidIdx: index("idx_kyc_records_uid").on(t.uid),
    uidCreatedIdx: index("idx_kyc_records_uid_created").on(t.uid, t.createdAt),
  }),
);


// Admin RBAC role/permission assignments
// Refactored from jsonTable: typed columns for queried fields.
export const adminRbacAssignments = sqliteTable("admin_rbac_assignments", {
  uid: text("uid").primaryKey().references(() => users.uid, { onDelete: "cascade" }),
  role: text("role").notNull().default("admin"),
  permissions: text("permissions").notNull().default("[]"),
  grantedBy: text("granted_by"),
  payloadJson: text("payload_json").notNull().default("{}"),
  createdAt: timestamp("created_at").notNull(),
  updatedAt: timestamp("updated_at").notNull(),
});
export const adminRecords = sqliteTable(
  "admin_records",
  {
    recordId: text("record_id").notNull(),
    collection: text("collection").notNull(),
    payloadJson: text("payload_json").notNull().default("{}"),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.collection, t.recordId] }),
  }),
);
// Key-value admin configuration store
// Refactored from jsonTable: typed columns for queried fields.
export const adminConfig = sqliteTable("admin_config", {
  configKey: text("config_key").primaryKey(),
  value: text("value").notNull().default(""),
  description: text("description"),
  configType: text("config_type").default("string"),
  updatedBy: text("updated_by"),
  payloadJson: text("payload_json").notNull().default("{}"),
  updatedAt: timestamp("updated_at").notNull(),
  createdAt: timestamp("created_at").notNull(),
});

// 4. VOICES, GENERATIONS, STUDIO QUEUE
export const voices = sqliteTable(
  "voices",
  {
    id: text("id").primaryKey(),
    // FK: CASCADE — voice clones are user-private; delete with user
    userId: text("user_id")
      .notNull()
      .references(() => users.uid, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    gender: text("gender"),
    accent: text("accent"),
    language: text("language"),
    tags: text("tags"),
    audioSampleUrl: text("audio_sample_url"),
    isCloned: integer("is_cloned", { mode: "boolean" }).default(false),
    engine: text("engine").default("VECTOR"),
    provider: text("provider").default("vflow"),
    metadataJson: text("metadata_json").default("{}"),
    createdAt: timestamp("created_at").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (table) => ({
    userIdIdx: index("idx_voices_user_id").on(table.userId),
  }),
);

// books table was removed — novel feature deprecated

export const generations = sqliteTable(
  "generations",
  {
    id: text("id").primaryKey(),
    // FK: CASCADE — generation history is user-private; delete with user
    userId: text("user_id")
      .notNull()
      .references(() => users.uid, { onDelete: "cascade" }),
    type: text("type").notNull(),
    input: text("input"),
    voiceId: text("voice_id"),
    outputUrl: text("output_url"),
    status: text("status").default("pending"),
    error: text("error"),
    charCount: integer("char_count").default(0),
    vfUsed: integer("vf_used").default(0),
    settingsJson: text("settings_json").default("{}"),
    createdAt: timestamp("created_at").notNull(),
    completedAt: timestamp("completed_at"),
  },
  (table) => ({
    userIdIdx: index("idx_generations_user_id").on(table.userId),
  }),
);

export const studioQueue = sqliteTable(
  "studio_queue",
  {
    id: text("id").primaryKey(),
    // FK: CASCADE — studio queue is user-specific; clean up with user
    userId: text("user_id")
      .notNull()
      .references(() => users.uid, { onDelete: "cascade" }),
    order: integer("order").notNull(),
    label: text("label"),
    status: text("status").default("queued"),
    sourceText: text("source_text").notNull(),
    charCount: integer("char_count").notNull(),
    audioUrl: text("audio_url"),
    settingsJson: text("settings_json").default("{}"),
    createdAt: timestamp("created_at").notNull(),
    completedAt: timestamp("completed_at"),
  },
  (table) => ({
    userIdIdx: index("idx_studio_queue_user_id").on(table.userId),
  }),
);

// 5. TRANSACTIONS & MISC
export const transactions = sqliteTable(
  "transactions",
  {
    id: text("id").primaryKey(),
    // FK: SET NULL — retain financial transaction records for audit; sever user link on delete
    userId: text("user_id").references(() => users.uid, {
      onDelete: "set null",
    }),
    type: text("type").notNull(),
    amount: integer("amount").notNull(),
    status: text("status").default("pending").notNull(),
    timestamp: text("timestamp").notNull(),
    metadata: text("metadata"),
    createdAt: timestamp("created_at").notNull(),
  },
  (t) => ({
    userIdx: index("idx_transactions_user_id").on(t.userId),
    // Performance: composite (user_id, created_at) speeds up recent-transactions
    // and time-windowed aggregation queries
    userCreatedAtIdx: index("idx_transactions_user_id_created_at").on(
      t.userId,
      t.createdAt,
    ),
  }),
);



// 6. BETTER AUTH TABLES
export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull(),
  image: text("image"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
  role: text("role").default("user"),
});

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    // FK: CASCADE — sessions are ephemeral; clean up when user is deleted
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => ({
    userIdIdx: index("session_user_id_idx").on(t.userId),
    expiresAtIdx: index("session_expires_at_idx").on(t.expiresAt),
  }),
);

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    // FK: CASCADE — OAuth account links; clean up when user is deleted
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", {
      mode: "timestamp",
    }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", {
      mode: "timestamp",
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
  },
  (t) => ({
    userIdIdx: index("account_user_id_idx").on(t.userId),
  }),
);

export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }),
  updatedAt: integer("updated_at", { mode: "timestamp" }),
}, (t) => ({
  expiresAtIdx: index("verification_expires_at_idx").on(t.expiresAt),
}));

// ─── 10. MONTHLY TOKEN USAGE (text character tracking) ───────────────
// Tracks per-user monthly text consumption for AI + TTS limits.
// FK to user_profiles ensures orphaned rows are cleaned up on user delete.
// Cleanup sweep: DELETE WHERE month < 3 months ago (cold-start in d1/client.ts).
export const monthlyTokens = sqliteTable("monthly_tokens", {
  uid: text("uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
  month: text("month").notNull(), // "YYYY-MM" format
  used: integer("used").notNull().default(0),
}, (t) => ({
  pk: primaryKey({ columns: [t.uid, t.month] }),
  monthIdx: index("idx_monthly_tokens_month").on(t.month),
}));

// ─── 7. WATERMARK SYSTEM ─────────────────────────────────────────────
// Stores watermark metadata for legal compliance.
// Each TTS/VC generated audio file has a watermark record.
export const watermarkMetadata = sqliteTable(
  "watermark_metadata",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.uid, { onDelete: "cascade" }),
    audioKey: text("audio_key").notNull(),
    model: text("model").notNull(),
    generatedAt: timestamp("generated_at").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    contentFingerprint: text("content_fingerprint").notNull(),
    brandingOverlayKey: text("branding_overlay_key"),
    brandingMixLevel: real("branding_mix_level").default(0.15).notNull(),
    licenseId: text("license_id").notNull(),
    verificationStatus: text("verification_status")
      .default("pending")
      .notNull(),
    extraJson: text("extra_json").default("{}"),
  },
  (t) => ({
    userIdIdx: index("idx_watermark_user_id").on(t.userId),
    audioKeyIdx: index("idx_watermark_audio_key").on(t.audioKey),
    expiresIdx: index("idx_watermark_expires").on(t.expiresAt),
  }),
);

// ─── 8. TTS GENERATION HISTORY (7-day retention) ────────────────────
// Tracks TTS audio generations with 7-day storage expiry notice.
export const ttsGenerationHistory = sqliteTable(
  "tts_generation_history",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.uid, { onDelete: "cascade" }),
    type: text("type").notNull().default("tts"), // 'tts' | 'voice-clone' | 'book-chapter'
    inputText: text("input_text"),
    voiceId: text("voice_id"),
    audioKey: text("audio_key"),
    durationSeconds: real("duration_seconds"),
    charCount: integer("char_count").default(0),
    vfCost: integer("vf_cost").default(0),
    status: text("status").default("completed"), // 'pending' | 'processing' | 'completed' | 'failed' | 'expired'
    contentFingerprint: text("content_fingerprint"),
    watermarkId: text("watermark_id"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at").notNull(),
    expiresAt: timestamp("expires_at"),
    isExpired: integer("is_expired", { mode: "boolean" }).default(false),
    r2Bucket: text("r2_bucket").default("AUDIO_BUCKET"),
  },
  (t) => ({
    userIdIdx: index("idx_tts_gen_history_user_id").on(t.userId),
    createdAtIdx: index("idx_tts_gen_history_created_at").on(t.createdAt),
    expiresIdx: index("idx_tts_gen_history_expires").on(t.expiresAt),
    compositeIdx: index("idx_tts_gen_user_created").on(t.userId, t.createdAt),
  }),
);

// ─── 9. WATERMARK BRANDING AUDIO ─────────────────────────────────────
// Stores references to watermark branding audio overlays.
export const watermarkBranding = sqliteTable("watermark_branding", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  audioKey: text("audio_key").notNull(),
  durationSeconds: real("duration_seconds").default(1).notNull(),
  defaultMixLevel: real("default_mix_level").default(0.15).notNull(),
  language: text("language").default("en-US"),
  isDefault: integer("is_default", { mode: "boolean" }).default(false),
  createdAt: timestamp("created_at").notNull(),
  jurisdictions: text("jurisdictions").default("[]"),
});

// ─── 10. CONTENT REGISTRY (India IT Rules 2021 compliance) ─────────
// Synthetic content traceability for law enforcement readiness.
// Every generated audio has a registry entry linking user, engine,
// input hash, audio R2 key, and watermark content ID.
export const contentRegistry = sqliteTable(
  "content_registry",
  {
    id: text("id").primaryKey(),                          // UUID content ID
    userId: text("user_id").notNull(),                    // FK → better-auth.user.id
    engine: text("engine").notNull(),                     // VECTOR | PRIME | NOVA
    modelVersion: text("model_version").notNull(),        // e.g. gemini-2.5-flash-tts
    inputTextHash: text("input_text_hash").notNull(),     // SHA-256 of input text (for tracing)
    voiceId: text("voice_id"),                            // Voice ID used (nullable for non-cloned)
    consentId: text("consent_id"),                        // FK → voice clone consent (nullable)
    audioR2Key: text("audio_r2_key").notNull(),           // R2 object key for the generated audio
    generationId: text("generation_id").notNull(),        // Generation UUID (links to job)
    watermarkContentId: text("watermark_content_id"),     // Content ID embedded in watermark    retentionJurisdiction: text("retention_jurisdiction").default("eu"), // 'eu' | 'in' | 'gdpr'
    retentionExpiresAt: timestamp("retention_expires_at"), // 10yr EU / 5yr India
    isDeleted: integer("is_deleted").default(0),           // Soft delete for GDPR
    createdAt: timestamp("created_at").notNull(),          // When the generation occurred
  },
  (table) => ({
    userIdIdx: index("idx_content_registry_user_id").on(table.userId),
    engineIdx: index("idx_content_registry_engine").on(table.engine),
    createdAtIdx: index("idx_content_registry_created_at").on(table.createdAt),
    inputTextHashIdx: index("idx_content_registry_input_hash").on(table.inputTextHash),
  }),
);
