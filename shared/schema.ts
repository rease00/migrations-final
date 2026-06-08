import {
  sqliteTable,
  text,
  integer,
  real,
  uniqueIndex,
  index,
  primaryKey,
} from 'drizzle-orm/sqlite-core';

// Helpers
const timestamp = (name: string) => integer(name, { mode: 'timestamp_ms' });
const epochMs = timestamp; // Alias for compatibility with backend definitions

// 1. USERS
// Use backend version (table name 'user_profiles', has userId)
export const users = sqliteTable('user_profiles', {
  uid: text('uid').primaryKey(), // Firebase UID
  email: text('email').notNull(),
  displayName: text('display_name'),
  photoUrl: text('photo_url'),
  isAdmin: integer('is_admin', { mode: 'boolean' }).default(false),
  role: text('role').default('user'),
  status: text('status').default('active'),
  plan: text('plan').default('free'),
  userId: text('user_id'),
  
  // Wallet / Balance
  vnBalance: real('vn_balance').default(0).notNull(),
  vffBalance: real('vff_balance').default(0).notNull(),
  monthlyFreeRemaining: real('monthly_free_remaining').default(0).notNull(),
  paidVfBalance: real('paid_vf_balance').default(0).notNull(),

  // Voice Cloning Balances
  vcFreeBalance: real('vc_free_balance').default(0).notNull(),
  vcPaidBalance: real('vc_paid_balance').default(0).notNull(),

  // Optimistic locking: increment on every balance update to detect lost-update races
  version: integer('version').notNull().default(1),

  // Account / KYC
  kycStatus: text('kyc_status').default('none').notNull(),
  ttsRpm: integer('tts_rpm').default(15),
  monthlyTextLimit: integer('monthly_text_limit').default(100000),
  
  // Settings
  uiTheme: text('ui_theme').default('dark'),
  showScrollbars: integer('show_scrollbars', { mode: 'boolean' }).default(false),
  favoriteBooks: text('favorite_books').default('[]'),
  
  // Agreement / Bank (For Authors)
  // CRITICAL: These fields MUST be encrypted at rest using encryptPII before storage.
  agreementSigned: integer('agreement_signed', { mode: 'boolean' }).default(false),
  agreementVersion: text('agreement_version'),
  bankAccountNumber: text('bank_account_number'), // Encrypted: [iv]:[ciphertext]
  bankIfsc: text('bank_ifsc'), // Encrypted: [iv]:[ciphertext]
  bankBeneficiaryName: text('bank_beneficiary_name'), // Encrypted: [iv]:[ciphertext]

  introOfferClaimed: integer('intro_offer_claimed').notNull().default(0),

  createdAt: timestamp('created_at').notNull(),
  updatedAt: timestamp('updated_at').notNull(),
}, (table) => ({
  emailIdx: uniqueIndex('idx_users_email').on(table.email),
  statusIdx: index('idx_users_status').on(table.status),
  roleIdx: index('idx_users_role').on(table.role),
}));

// Compatibility Aliases
export const userProfiles = users;
export const wallets = users;

// 2. GENERIC JSON STORAGE TABLES
const jsonTable = (name: string, pk: string = 'id', addUidIndex: boolean = false) => {
  const columns: any = {
    payloadJson: text('payload_json').notNull().default('{}'),
    updatedAt: text('updated_at').notNull(),
    createdAt: text('created_at'),
  };
  let jsPkName = pk;
  let dbPkName = pk;
  if (pk === 'user_id' || pk === 'userId') {
    jsPkName = 'userId';
    dbPkName = 'user_id';
  } else if (pk === 'conversation_id' || pk === 'conversationId') {
    jsPkName = 'conversationId';
    dbPkName = 'conversation_id';
  } else if (pk === 'message_id' || pk === 'messageId') {
    jsPkName = 'messageId';
    dbPkName = 'message_id';
  } else if (pk === 'session_id' || pk === 'sessionId') {
    jsPkName = 'sessionId';
    dbPkName = 'session_id';
  } else if (pk === 'customer_id' || pk === 'customerId') {
    jsPkName = 'customerId';
    dbPkName = 'customer_id';
  } else if (pk === 'transaction_id' || pk === 'transactionId') {
    jsPkName = 'transactionId';
    dbPkName = 'transaction_id';
  } else if (pk === 'redemption_id' || pk === 'redemptionId') {
    jsPkName = 'redemptionId';
    dbPkName = 'redemption_id';
  }
  columns[jsPkName] = text(dbPkName).primaryKey().notNull();
  if (jsPkName !== 'uid') {
    columns.uid = text('uid');
  }
  const table = sqliteTable(name, columns, (table: any) => {
    const configs: any = {};
    if (addUidIndex && table.uid) {
      configs.uidIdx = index(`idx_${name}_uid`).on(table.uid);
    }
    return configs;
  });
  return table;
};

// Refactored from jsonTable → sqliteTable: typed columns for most-queried fields.
// payload_json retained for backward compat with any code still reading/writing
// the full JSON blob. New write paths should set BOTH the typed columns and
// keep payload_json in sync. Read paths can use the typed columns directly.
export const accountProfiles = sqliteTable('account_profiles', {
  uid: text('uid').primaryKey().notNull(),
  userId: text('user_id'),
  displayName: text('display_name'),
  email: text('email'),
  status: text('status').default('pending'),
  payloadJson: text('payload_json').notNull().default('{}'),
  createdAt: text('created_at'),
  updatedAt: text('updated_at').notNull(),
});
export const accountEntitlements = sqliteTable('account_entitlements', {
  uid: text('uid').primaryKey().notNull(),
  plan: text('plan').default('free'),
  status: text('status').default('active'),
  monthlyVfLimit: integer('monthly_vf_limit').default(0),
  monthlyTextLimit: integer('monthly_text_limit').default(100000),
  ttsRpm: integer('tts_rpm').default(15),
  payloadJson: text('payload_json').notNull().default('{}'),
  createdAt: text('created_at'),
  updatedAt: text('updated_at').notNull(),
});
export const accountGenerationHistory = jsonTable('account_generation_history', 'uid');
export const accountNotificationPreferences = jsonTable('account_notification_preferences', 'uid');
export const readerLegalAck = jsonTable('reader_legal_ack', 'uid');
export const libraryReaderPreferences = jsonTable('library_reader_preferences', 'uid');
export const accountUserIdIndex = jsonTable('account_user_id_index', 'userId');

// Redesigned: payloadJson contains standard notifications and notice types
// notice types include: 'changelog', 'important', 'announcement'
export const accountNotificationInbox = sqliteTable('account_notification_inbox', {
  notificationId: text('notification_id').primaryKey().notNull(),
  uid: text('uid').notNull(),
  payloadJson: text('payload_json').notNull().default('{}'), // AppNotification schema
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => ({
  uidIdx: index('idx_account_notification_inbox_uid').on(t.uid),
}));

export const accountSupportConversations = jsonTable('account_support_conversations', 'conversation_id', true);
export const accountSupportMessages = sqliteTable('account_support_messages', {
  messageId: text('message_id').primaryKey().notNull(),
  conversationId: text('conversation_id').notNull(),
  uid: text('uid'),
  payloadJson: text('payload_json').notNull().default('{}'),
  createdAt: text('created_at'),
  updatedAt: text('updated_at').notNull(),
}, (t) => ({
  uidIdx: index('idx_account_support_messages_uid').on(t.uid),
  convIdx: index('idx_account_support_messages_conv').on(t.conversationId),
}));

export const accountCharacters = sqliteTable('account_characters', {
  uid: text('uid').notNull(),
  charId: text('char_id').notNull(),
  payloadJson: text('payload_json').notNull().default('{}'),
  updatedAt: text('updated_at').notNull(),
}, (t) => ({
  pk: primaryKey({ columns: [t.uid, t.charId] }),
  uidIdx: index('idx_account_characters_uid').on(t.uid),
}));

export const libraryBooksCache = jsonTable('library_books_cache');
export const libraryReaderProgress = sqliteTable('library_reader_progress', {
  uid: text('uid').notNull(),
  bookId: text('book_id').notNull(),
  payloadJson: text('payload_json').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => ({
  pk: primaryKey({ columns: [t.uid, t.bookId] }),
  uidIdx: index('idx_library_reader_progress_uid').on(t.uid),
  bookIdx: index('idx_library_reader_progress_book_id').on(t.bookId),
}));
export const libraryReaderSessions = jsonTable('library_reader_sessions', 'session_id', true);
export const audioNovelJobs = sqliteTable('audio_novel_jobs', {
  id: text('id').primaryKey().notNull(),
  uid: text('uid'),
  payloadJson: text('payload_json').notNull().default('{}'),
  status: text('status').notNull().default('queued'),
  batchJobId: text('batch_job_id'),
  createdAt: text('created_at'),
  updatedAt: text('updated_at').notNull(),
}, (t) => ({
  uidIdx: index('idx_audio_novel_jobs_uid').on(t.uid),
}));

export const studioGenerations = jsonTable('studio_generations', 'id', true);
export const studioSessions = jsonTable('studio_sessions', 'id', true);
export const studioCharacterPresets = jsonTable('studio_character_presets', 'id', true);

export const voiceCloneJobs = sqliteTable('voice_clone_jobs', {
  id: text('id').primaryKey().notNull(),
  ownerUid: text('owner_uid').notNull(),
  payloadJson: text('payload_json').notNull().default('{}'),
  status: text('status').notNull().default('queued'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => ({
  // Performance: index on owner_uid avoids full table scan on every user request.
  ownerIdx: index('idx_voice_clone_jobs_owner_uid').on(t.ownerUid),
  // Performance: status index speeds up dashboard aggregation queries.
  statusIdx: index('idx_voice_clone_jobs_status').on(t.status),
}));
export const voiceCloneArtifacts = sqliteTable('voice_clone_artifacts', {
  id: text('id').primaryKey().notNull(),
  ownerUid: text('owner_uid').notNull(),
  downloadUrl: text('download_url').notNull(),
  fileName: text('file_name'),
  contentType: text('content_type'),
  createdAt: text('created_at').notNull(),
}, (t) => ({
  // Performance: index on owner_uid avoids full table scan on every user request.
  ownerIdx: index('idx_voice_clone_artifacts_owner_uid').on(t.ownerUid),
}));
export const domainJobs = jsonTable('domain_jobs', 'id', true);

export const billingOperations = jsonTable('billing_operations', 'id', true);
export const billingWebhookEvents = jsonTable('billing_webhook_events');
export const billingStripeCustomers = jsonTable('billing_stripe_customers', 'customer_id', true);
export const billingCoupons = jsonTable('billing_coupons', 'code');
export const billingCouponRedemptions = jsonTable('billing_coupon_redemptions', 'redemption_id', true);
export const billingWalletTransactions = jsonTable('billing_wallet_transactions', 'transaction_id', true);

export const adminAuditEvents = sqliteTable('admin_audit_events', {
  eventId: text('event_id').primaryKey().notNull(),
  payloadJson: text('payload_json').notNull().default('{}'),
  sequence: integer('sequence'),
  ts: text('ts'),
  actorUid: text('actor_uid'),
  action: text('action'),
  resourceType: text('resource_type'),
  subjectUid: text('subject_uid'),
}, (t) => ({
  // Performance: composite (actor_uid, ts) speeds up "what did admin X do?" queries
  actorTsIdx: index('idx_admin_audit_events_actor_uid_ts').on(t.actorUid, t.ts),
  // Performance: speeds up "what happened to user Y?" subject-scoped lookups
  subjectIdx: index('idx_admin_audit_events_subject_uid').on(t.subjectUid),
}));
export const adminRbacAssignments = jsonTable('admin_rbac_assignments', 'uid');
export const adminRecords = sqliteTable('admin_records', {
  recordId: text('record_id').notNull(),
  collection: text('collection').notNull(),
  payloadJson: text('payload_json').notNull().default('{}'),
  updatedAt: text('updated_at').notNull(),
}, (t) => ({
  pk: primaryKey({ columns: [t.collection, t.recordId] }),
}));
export const adminConfig = jsonTable('admin_config', 'config_key');

// 3. PUBLISHING
export const publishedBooks = sqliteTable('published_books', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description'),
  genre: text('genre'),
  language: text('language'),
  coverUrl: text('cover_url'),
  // FK: SET NULL — preserve published content in marketplace even if author deletes account
  authorId: text('author_id').references(() => users.uid, { onDelete: 'set null' }),
  authorName: text('author_name'),
  status: text('status').default('draft').notNull(),
  chapterPrice: real('chapter_price').default(0).notNull(),
  fullNovelPrice: real('full_novel_price').default(0).notNull(),
  aggregatedRating: real('aggregated_rating').default(0).notNull(),
  totalRatings: integer('total_ratings').default(0).notNull(),
  totalReads: integer('total_reads').default(0).notNull(),
  publishedAt: timestamp('published_at'),
  updatedAt: timestamp('updated_at').notNull(),
}, (t) => ({
  authorIdx: index('idx_published_books_author_id').on(t.authorId),
}));

export const publishedBooksStore = sqliteTable('published_books_store', {
  id: text('id').primaryKey(),
  authorId: text('author_id').notNull(),
  dataJson: text('data_json').notNull(),
  status: text('status').notNull().default('draft'),
  chapterCount: integer('chapter_count').default(0).notNull(),
  totalCharacters: integer('total_characters').default(0).notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => ({
  authorIdx: index('idx_published_books_store_author_id').on(t.authorId),
}));

export const chapters = sqliteTable('chapters', {
  id: text('id').primaryKey(),
  // FK: CASCADE — chapters belong to a book; delete them when book is removed
  bookId: text('book_id').notNull().references(() => publishedBooks.id, { onDelete: 'cascade' }),
  idx: integer('idx').notNull(),
  title: text('title').notNull(),
  driveDocId: text('drive_doc_id'),
  summary: text('summary'),
  audioR2Key: text('audio_r2_key'),
  price: real('price').default(0).notNull(),
  charCount: integer('char_count').default(0).notNull(),
  createdAt: timestamp('created_at').notNull(),
  updatedAt: timestamp('updated_at').notNull(),
}, (t) => ({
  bookIdx: index('idx_chapters_book_id').on(t.bookId),
}));

export const publishedChapters = sqliteTable('published_chapters', {
  id: text('id').primaryKey(),
  bookId: text('book_id').notNull(),
  authorId: text('author_id').notNull(),
  dataJson: text('data_json').notNull(),
  index: integer('index').notNull(),
  price: real('price').default(0).notNull(),
  charCount: integer('char_count').default(0).notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => ({
  // Performance: composite index on (book_id, index) eliminates filesort when
  // ordering chapters within a book (the most common query pattern).
  bookIdxIdx: index('idx_published_chapters_book_id_idx').on(t.bookId, t.index),
  authorIdx: index('idx_published_chapters_author_id').on(t.authorId),
}));

export const publishedImports = jsonTable('published_imports', 'id', true);

// 4. VOICES, INTERNAL BOOKS, GENERATIONS, STUDIO QUEUE
export const voices = sqliteTable('voices', {
  id: text('id').primaryKey(),
  // FK: CASCADE — voice clones are user-private; delete with user
  userId: text('user_id').notNull().references(() => users.uid, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  description: text('description'),
  gender: text('gender'),
  accent: text('accent'),
  audioSampleUrl: text('audio_sample_url'),
  isCloned: integer('is_cloned', { mode: 'boolean' }).default(false),
  engine: text('engine').default('VECTOR'),
  provider: text('provider').default('vflow'),
  metadataJson: text('metadata_json').default('{}'),
  createdAt: timestamp('created_at').notNull(),
  updatedAt: timestamp('updated_at').notNull(),
}, (table) => ({
  userIdIdx: index('idx_voices_user_id').on(table.userId),
}));

export const books = sqliteTable('books', {
  id: text('id').primaryKey(),
  // FK: CASCADE — user's draft books are private; delete with user
  userId: text('user_id').notNull().references(() => users.uid, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  description: text('description'),
  coverUrl: text('cover_url'),
  genre: text('genre'),
  language: text('language').default('en'),
  status: text('status').default('draft'),
  chapterCount: integer('chapter_count').default(0).notNull(),
  createdAt: timestamp('created_at').notNull(),
  updatedAt: timestamp('updated_at').notNull(),
}, (table) => ({
  userIdIdx: index('idx_books_user_id').on(table.userId),
}));

export const generations = sqliteTable('generations', {
  id: text('id').primaryKey(),
  // FK: CASCADE — generation history is user-private; delete with user
  userId: text('user_id').notNull().references(() => users.uid, { onDelete: 'cascade' }),
  type: text('type').notNull(),
  input: text('input'),
  voiceId: text('voice_id'),
  outputUrl: text('output_url'),
  status: text('status').default('pending'),
  error: text('error'),
  charCount: integer('char_count').default(0),
  vfUsed: real('vf_used').default(0),
  settingsJson: text('settings_json').default('{}'),
  createdAt: timestamp('created_at').notNull(),
  completedAt: timestamp('completed_at'),
}, (table) => ({
  userIdIdx: index('idx_generations_user_id').on(table.userId),
}));

export const studioQueue = sqliteTable('studio_queue', {
  id: text('id').primaryKey(),
  // FK: CASCADE — studio queue is user-specific; clean up with user
  userId: text('user_id').notNull().references(() => users.uid, { onDelete: 'cascade' }),
  order: integer('order').notNull(),
  label: text('label'),
  status: text('status').default('queued'),
  sourceText: text('source_text').notNull(),
  charCount: integer('char_count').notNull(),
  audioUrl: text('audio_url'),
  settingsJson: text('settings_json').default('{}'),
  createdAt: timestamp('created_at').notNull(),
  completedAt: timestamp('completed_at'),
}, (table) => ({
  userIdIdx: index('idx_studio_queue_user_id').on(table.userId),
}));

// 5. TRANSACTIONS & MISC
export const transactions = sqliteTable('transactions', {
  id: text('id').primaryKey(),
  // FK: SET NULL — retain financial transaction records for audit; sever user link on delete
  userId: text('user_id').references(() => users.uid, { onDelete: 'set null' }),
  type: text('type').notNull(),
  amount: real('amount').notNull(),
  tokenType: text('token_type').notNull(),
  status: text('status').default('pending').notNull(),
  timestamp: text('timestamp').notNull(),
  metadata: text('metadata'),
  createdAt: timestamp('created_at').notNull(),
}, (t) => ({
  userIdx: index('idx_transactions_user_id').on(t.userId),
  // Performance: composite (user_id, created_at) speeds up recent-transactions
  // and time-windowed aggregation queries
  userCreatedAtIdx: index('idx_transactions_user_id_created_at').on(t.userId, t.createdAt),
}));

export const monthlyTokens = sqliteTable('monthly_tokens', {
  uid: text('uid').notNull(),
  month: text('month').notNull(),
  used: integer('used').notNull().default(0),
}, (t) => ({
  pk: primaryKey({ columns: [t.uid, t.month] }),
}));

export const kvStore = sqliteTable('kv_store', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at'),
  updatedAt: timestamp('updated_at').notNull(),
}, (table) => ({
  expiresIdx: index('idx_kv_store_expires').on(table.expiresAt),
}));

export const rateCounters = sqliteTable('rate_counters', {
  key: text('key').primaryKey(),
  value: integer('value').notNull().default(0),
  expiresAt: timestamp('expires_at'),
}, (table) => ({
  expiresIdx: index('idx_rate_counters_expires').on(table.expiresAt),
  keyIdx: index('idx_rate_counters_key').on(table.key),
}));

export const readerLegalAckTable = readerLegalAck;

// 6. BETTER AUTH TABLES
export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull(),
  image: text('image'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
  role: text('role').default('user'),
});

export const session = sqliteTable('session', {
  id: text('id').primaryKey(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  token: text('token').notNull().unique(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  // FK: CASCADE — sessions are ephemeral; clean up when user is deleted
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
});

export const account = sqliteTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  // FK: CASCADE — OAuth account links; clean up when user is deleted
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp' }),
  refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp' }),
  scope: text('scope'),
  password: text('password'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
});

export const verification = sqliteTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }),
  updatedAt: integer('updated_at', { mode: 'timestamp' }),
});

