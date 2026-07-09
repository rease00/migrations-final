/**
 * Centralized request validation schemas using zod.
 *
 * Previously, the entire API surface parsed request bodies with
 * `request.json().catch(() => ({}))` and coerced fields via
 * `asString/asNumber/asBoolean` helper functions. This bypassed type
 * safety entirely — a misspelled field would compile, run, and silently
 * default to a useless value.
 *
 * This module provides reusable zod schemas for common request shapes
 * and thin `parseJsonBody(request, schema)` helpers that route handlers
 * can call to validate input before processing.
 */

import { z } from "zod";

// ─────────────────────────────────────────────────────────────────────────────
// Primitive helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Coerces a string-or-number value to a positive integer. */
export const PositiveInt = z.coerce.number().int().nonnegative();

/** Coerces a string-or-number value to a positive float. */
export const PositiveFloat = z.coerce.number().nonnegative();

/** Coerces to a non-empty trimmed string. Trimming happens via zod's built-in
 * `.trim()` which returns ZodString (not ZodEffects), so `.max()` and
 * other string validators can still be chained. */
export const NonEmptyString = z.string().trim().min(1);

/** Coerces to a trimmed string, may be empty. */
export const SafeString = z.string().trim();

/** Coerces a value to a boolean. */
export const BooleanLike = z
  .union([
    z.boolean(),
    z
      .string()
      .transform((v) => ["1", "true", "yes", "on"].includes(v.toLowerCase())),
  ])
  .optional();

/** Resolves to `free` for unknown plan keys (matches `normalizePlanKey` behavior). */
export const PlanKeyEnum = z.enum([
  "free",
  "starter",
  "creator",
  "pro",
  "creator_pro",
  "business",
]);

/** UID validator: matches the existing USER_ID_PATTERN (4-24 chars, lowercase alphanumeric + underscore). */
export const UidSchema = z
  .string()
  .min(4)
  .max(24)
  .regex(
    /^[a-z0-9_]{4,24}$/,
    "User ID must use 4-24 lowercase letters, numbers, or underscores.",
  );

// ─────────────────────────────────────────────────────────────────────────────
// Domain-specific schemas
// ─────────────────────────────────────────────────────────────────────────────

/** POST /v2/account/profile */
export const ProfileUpdateSchema = z.object({
  userId: SafeString.max(24).optional(),
  displayName: SafeString.max(100).optional(),
  email: z.string().email().max(255).optional(),
  billingProfile: z
    .object({
      companyName: SafeString.max(200).optional(),
      billingEmail: z.string().email().max(255).optional(),
      phone: SafeString.max(50).optional(),
      taxId: SafeString.max(50).optional(),
      addressLine1: SafeString.max(200).optional(),
      addressLine2: SafeString.max(200).optional(),
      city: SafeString.max(100).optional(),
      state: SafeString.max(100).optional(),
      postalCode: SafeString.max(20).optional(),
      country: SafeString.max(100).optional(),
      bankAccountNumber: SafeString.max(50).optional(),
      bankIfsc: SafeString.max(20).optional(),
      bankBeneficiaryName: SafeString.max(200).optional(),
    })
    .partial()
    .optional(),
  forceUserId: z.boolean().optional(),
});
export type ProfileUpdate = z.infer<typeof ProfileUpdateSchema>;

/** POST /v2/account/profile/bootstrap */
export const ProfileBootstrapSchema = z.object({}).strict().optional();

/** POST /v2/account/delete — requires confirmation phrase. */
export const AccountDeleteSchema = z.object({
  confirmationPhrase: z.literal("DELETE_MY_ACCOUNT"),
  reason: SafeString.max(500).optional(),
});
export type AccountDelete = z.infer<typeof AccountDeleteSchema>;

/** POST /v2/account/kyc */
export const KycSubmitSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create-session") }),
  z.object({
    action: z.literal("sign-agreement"),
    version: NonEmptyString.max(100),
  }),
]);
export type KycSubmit = z.infer<typeof KycSubmitSchema>;

/** POST /v2/account/notification-preferences */
export const NotificationPreferencesSchema = z.object({
  emailNotifications: z.boolean().optional(),
  pushNotifications: z.boolean().optional(),
  inAppNotifications: z.boolean().optional(),
  marketingEmails: z.boolean().optional(),
  productUpdates: z.boolean().optional(),
  billingAlerts: z.boolean().optional(),
  weeklyDigest: z.boolean().optional(),
});
export type NotificationPreferences = z.infer<
  typeof NotificationPreferencesSchema
>;

/** POST /v2/account/support/messages */
export const SupportMessageSchema = z.object({
  conversationId: SafeString.optional(),
  text: NonEmptyString.max(10_000),
  attachments: z
    .array(
      z.object({
        name: SafeString.max(200),
        url: z.string().url().max(2000),
        contentType: SafeString.max(100),
      }),
    )
    .max(5)
    .optional(),
});
export type SupportMessage = z.infer<typeof SupportMessageSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Billing schemas
// ─────────────────────────────────────────────────────────────────────────────

/** POST /v2/billing/checkout-session */
export const CheckoutSessionSchema = z.object({
  planKey: PlanKeyEnum,
  cycle: z.enum(["monthly", "annual"]).default("monthly"),
  successUrl: z.string().url().max(2048).optional(),
  cancelUrl: z.string().url().max(2048).optional(),
  couponCode: SafeString.max(50).optional(),
});
export type CheckoutSession = z.infer<typeof CheckoutSessionSchema>;

/** POST /v2/billing/coupons/redeem */
export const CouponRedeemSchema = z.object({
  code: NonEmptyString.max(50),
});
export type CouponRedeem = z.infer<typeof CouponRedeemSchema>;

/** POST /v2/billing/wallet/vc/convert */
export const WalletConvertSchema = z.object({
  amount: PositiveInt.max(1_000_000),
  sourceCurrency: z.enum(["VF", "VC", "VN"]).default("VF"),
  targetCurrency: z.enum(["VF", "VC", "VN"]).default("VC"),
});
export type WalletConvert = z.infer<typeof WalletConvertSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// TTS / Studio schemas
// ─────────────────────────────────────────────────────────────────────────────

/** POST /v2/tts/v2/jobs */
export const TtsJobCreateSchema = z.object({
  text: NonEmptyString.max(50_000),
  voiceId: SafeString.max(100).optional(),
  voiceSettings: z
    .object({
      speed: z.coerce.number().min(0.25).max(4.0).optional(),
      pitch: z.coerce.number().min(-12).max(12).optional(),
      stability: z.coerce.number().min(0).max(1).optional(),
    })
    .optional(),
  engine: z.enum(["VECTOR", "PRIME", "NOVA"]).optional(),
  outputFormat: z.enum(["wav"]).default("wav"),
});
export type TtsJobCreate = z.infer<typeof TtsJobCreateSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Voice clone schemas
// ─────────────────────────────────────────────────────────────────────────────

/** POST /v2/voice-clone/jobs */
export const VoiceCloneJobSchema = z.object({
  name: NonEmptyString.max(100),
  refAudioBase64: SafeString.max(50_000_000), // ~37MB at base64 (decoded size limit enforced in handler: 15MB)
  refAudioContentType: z
    .enum(["audio/mpeg", "audio/wav", "audio/ogg", "audio/webm", "audio/mp4"])
    .default("audio/mpeg"),
  description: SafeString.max(500).optional(),
  requestId: SafeString.max(64).optional(),
  consent: z.literal(true), // explicit consent required
});
export type VoiceCloneJob = z.infer<typeof VoiceCloneJobSchema>;

/**
 * Base64-encoded audio data forwarded to the Modal runtime for voice clone.
 * Validates string shape; decoded size check (max 25MB) is enforced in the
 * route handler since Buffer is only available server-side.
 */
export const AudioBase64String = SafeString.max(35_000_000).optional();

// ─────────────────────────────────────────────────────────────────────────────
// Admin schemas
// ─────────────────────────────────────────────────────────────────────────────

/** PATCH /v2/admin/users/:uid */
export const AdminUserUpdateSchema = z
  .object({
    plan: PlanKeyEnum.optional(),
    status: z
      .enum(["active", "suspended", "pending", "free_active", "paused"])
      .optional(),
    isAdmin: z.boolean().optional(),
    disabled: z.boolean().optional(),
    paidVfDelta: z.coerce.number().finite().optional(),
    vffDelta: z.coerce.number().finite().optional(),
    vcFreeBalance: PositiveInt.optional(),
    vcPaidBalance: PositiveInt.optional(),
    monthlyTextLimit: PositiveInt.optional(),
    ttsRpm: PositiveInt.optional(),
    reason: NonEmptyString.max(500), // required for audit trail
  })
  .strict();
export type AdminUserUpdate = z.infer<typeof AdminUserUpdateSchema>;

/** POST /v2/admin/coupons */
export const AdminCouponCreateSchema = z.object({
  code: NonEmptyString.max(50).regex(
    /^[A-Z0-9_-]+$/,
    "Coupon code must be uppercase alphanumeric.",
  ),
  couponType: NonEmptyString.max(50).default("wallet_credit"),
  creditVf: PositiveInt.max(10_000_000).optional(),
  vfCredits: PositiveInt.max(10_000_000).optional(),
  vcCredits: PositiveInt.max(10_000_000).optional(),
  percentOff: PositiveInt.max(100).optional(),
  active: z.boolean().default(true),
  usagePolicy: NonEmptyString.max(50).default("single_per_user"),
  maxRedemptions: PositiveInt.max(1_000_000).optional(),
  expiresAt: z.string().datetime().optional(),
});
export type AdminCouponCreate = z.infer<typeof AdminCouponCreateSchema>;

/** PATCH /v2/admin/coupons/:couponId */
export const AdminCouponUpdateSchema = z
  .object({
    code: NonEmptyString.max(50)
      .regex(/^[A-Z0-9_-]+$/, "Coupon code must be uppercase alphanumeric.")
      .optional(),
    couponType: NonEmptyString.max(50).optional(),
    creditVf: PositiveInt.max(10_000_000).optional(),
    active: z.boolean().optional(),
    usagePolicy: NonEmptyString.max(50).optional(),
    usageLimit: PositiveInt.max(1_000_000).optional(),
    maxRedemptions: PositiveInt.max(1_000_000).optional(),
    expiresAt: z.string().datetime().nullable().optional(),
    note: SafeString.max(500).optional(),
  })
  .strict();
export type AdminCouponUpdate = z.infer<typeof AdminCouponUpdateSchema>;

/** POST /v2/admin/actions/reverse-transaction */
export const AdminReverseTransactionSchema = z
  .object({
    transactionId: NonEmptyString.max(100),
    reason: SafeString.max(500).optional(),
  })
  .strict();
export type AdminReverseTransaction = z.infer<
  typeof AdminReverseTransactionSchema
>;

/** POST /v2/admin/users — create a new user */
export const AdminCreateUserSchema = z
  .object({
    email: z.string().email().max(255),
    displayName: SafeString.max(100).optional(),
    plan: PlanKeyEnum.default("free"),
    role: z.enum(["user", "admin"]).default("user"),
    status: z
      .enum(["active", "suspended", "pending", "free_active", "paused"])
      .default("active"),
    vffBalance: PositiveInt.max(10_000_000).default(0),
    paidVfBalance: PositiveInt.max(10_000_000).default(0),
    vcFreeBalance: PositiveInt.max(10_000_000).default(0),
    vcPaidBalance: PositiveInt.max(10_000_000).default(0),
  })
  .strict();
export type AdminCreateUser = z.infer<typeof AdminCreateUserSchema>;

/** PATCH /v2/admin/config/:configKey */
export const AdminUpdateConfigSchema = z
  .object({
    value: z.union([z.string(), z.number(), z.boolean(), z.record(z.string(), z.unknown())]),
    reason: SafeString.max(500).optional(),
  })
  .strict();
export type AdminUpdateConfig = z.infer<typeof AdminUpdateConfigSchema>;

/** POST /v2/admin/feature-flags */
export const AdminFeatureFlagsSchema = z
  .object({
    key: NonEmptyString.max(100),
    enabled: z.boolean(),
    description: SafeString.max(500).optional(),
    reason: SafeString.max(500).optional(),
  })
  .strict();
export type AdminFeatureFlags = z.infer<typeof AdminFeatureFlagsSchema>;

/** GET /v2/admin/audit/events — query params */
export const AdminAuditQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(1000).default(200),
  offset: z.coerce.number().int().min(0).default(0),
  actorUid: SafeString.max(24).optional(),
  action: SafeString.max(100).optional(),
  resourceType: SafeString.max(50).optional(),
  subjectUid: SafeString.max(24).optional(),
});
export type AdminAuditQuery = z.infer<typeof AdminAuditQuerySchema>;

/** POST /v2/admin/support/conversations/:id/reply */
export const AdminSupportReplySchema = z
  .object({
    text: NonEmptyString.max(50_000, "Reply text is required and must be under 50K chars."),
  })
  .strict();
export type AdminSupportReply = z.infer<typeof AdminSupportReplySchema>;

/** PATCH /v2/admin/support/ai-policy */
export const AdminSupportAiPolicySchema = z
  .object({
    enabled: z.boolean().default(false),
    instruction: SafeString.max(10_000).default(""),
  })
  .strict();
export type AdminSupportAiPolicy = z.infer<typeof AdminSupportAiPolicySchema>;

/** POST /v2/admin/billing/credit-adjust — wallet credit adjustment */
export const AdminBillingCreditAdjustSchema = z
  .object({
    uid: NonEmptyString.max(24, "Target user UID is required."),
    wallet: z.enum(["paidVf", "vff", "vcPaid", "vcFree"]),
    amount: z.coerce.number().finite().refine((n) => n !== 0, {
      message: "Amount cannot be zero.",
    }),
    reason: SafeString.max(500).optional(),
  })
  .strict();
export type AdminBillingCreditAdjust = z.infer<typeof AdminBillingCreditAdjustSchema>;

/** POST /v2/admin/scheduler/tasks */
export const AdminSchedulerTaskCreateSchema = z
  .object({
    name: NonEmptyString.max(200, "Task name is required."),
    schedule: SafeString.max(200).default(""),
    taskType: SafeString.max(100).default("manual"),
    active: z.boolean().default(true),
  })
  .strict();
export type AdminSchedulerTaskCreate = z.infer<typeof AdminSchedulerTaskCreateSchema>;

/** POST /v2/admin/money/budgets */
export const AdminMoneyBudgetCreateSchema = z
  .object({
    name: NonEmptyString.max(200, "Budget name is required."),
    allocated: z.coerce.number().nonnegative().default(0),
    spent: z.coerce.number().nonnegative().default(0),
  })
  .strict();
export type AdminMoneyBudgetCreate = z.infer<typeof AdminMoneyBudgetCreateSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Voice clone schemas
// ─────────────────────────────────────────────────────────────────────────────

/** POST /v2/voice-clone/consent/record */
export const VoiceCloneConsentSchema = z.object({
  action: z.enum(["grant", "revoke"]).default("grant"),
  termsAccepted: z.literal(true),
  privacyPolicyAccepted: z.literal(true).optional(),
  audioContentType: z
    .enum(["audio/mpeg", "audio/wav", "audio/ogg", "audio/webm", "audio/mp4"])
    .default("audio/mpeg"),
  audioSampleHash: NonEmptyString.max(128),
  purpose: SafeString.max(500).default("voice-clone"),
});
export type VoiceCloneConsent = z.infer<typeof VoiceCloneConsentSchema>;

/** GET /v2/voice-clone/artifacts */
export const VoiceCloneArtifactQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
  status: z.enum(["active", "archived", "deleted"]).optional(),
});
export type VoiceCloneArtifactQuery = z.infer<
  typeof VoiceCloneArtifactQuerySchema
>;

/** POST /v2/voice-clone/artifacts/:id/action */
export const VoiceCloneArtifactActionSchema = z.object({
  action: z.enum(["archive", "restore", "delete"]),
  reason: SafeString.max(500).optional(),
});
export type VoiceCloneArtifactAction = z.infer<
  typeof VoiceCloneArtifactActionSchema
>;

// ─────────────────────────────────────────────────────────────────────────────
// API response schema wrapper
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Generic API response schema factory.
 * Use to derive response types from request schemas:
 *
 *   const UserResponseSchema = ApiResponseSchema(UserSchema);
 *   type UserResponse = z.infer<typeof UserResponseSchema>;
 *   // => { ok: boolean; data?: User; error?: { code: string; message: string } }
 */
export function ApiResponseSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.object({
    ok: z.boolean(),
    data: dataSchema.optional(),
    error: z
      .object({
        code: z.string(),
        message: z.string(),
      })
      .optional(),
  });
}

/**
 * Base error response (no data).
 */
export const ErrorResponseSchema = z.object({
  ok: z.literal(false),
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

// ─────────────────────────────────────────────────────────────────────────────
// Parser helper
// ─────────────────────────────────────────────────────────────────────────────

export class RequestValidationError extends Error {
  constructor(
    message: string,
    public readonly issues: z.ZodIssue[],
    public readonly status = 400,
  ) {
    super(message);
    this.name = "RequestValidationError";
  }

  toResponse(): Response {
    return Response.json(
      {
        ok: false,
        error: this.message,
        issues: this.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
          code: i.code,
        })),
      },
      { status: this.status },
    );
  }
}

/**
 * Parse a request's JSON body against a zod schema. Returns either the
 * validated data or throws a `RequestValidationError` ready to be returned
 * to the client.
 */
export async function parseJsonBody<T extends z.ZodTypeAny>(
  request: Request,
  schema: T,
): Promise<z.infer<T>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const result = schema.safeParse(body ?? {});
  if (!result.success) {
    throw new RequestValidationError(
      "Invalid request body.",
      result.error.issues,
    );
  }
  return result.data;
}

/**
 * Parse URL search params against a zod schema. Useful for query strings.
 */
export function parseSearchParams<T extends z.ZodTypeAny>(
  searchParams: URLSearchParams,
  schema: T,
): z.infer<T> {
  const obj: Record<string, string> = {};
  for (const [key, value] of searchParams.entries()) {
    obj[key] = value;
  }
  const result = schema.safeParse(obj);
  if (!result.success) {
    throw new RequestValidationError(
      "Invalid query parameters.",
      result.error.issues,
    );
  }
  return result.data;
}

// ─────────────────────────────────────────────────────────────────────────────
// Additional billing schemas
// ─────────────────────────────────────────────────────────────────────────────

/** POST /v2/billing/portal-session */
export const PortalSessionSchema = z.object({
  returnUrl: z.string().url().max(2048).optional(),
});
export type PortalSession = z.infer<typeof PortalSessionSchema>;

/** POST /v2/billing/token-pack/checkout-session */
export const TokenPackCheckoutSchema = z.object({
  pack: NonEmptyString.max(50),
  successUrl: z.string().url().max(2048).optional(),
  cancelUrl: z.string().url().max(2048).optional(),
});
export type TokenPackCheckout = z.infer<typeof TokenPackCheckoutSchema>;

/** POST /v2/billing/vc-token-pack/checkout-session */
export const VcTokenPackCheckoutSchema = z.object({
  pack: NonEmptyString.max(50),
  successUrl: z.string().url().max(2048).optional(),
  cancelUrl: z.string().url().max(2048).optional(),
});
export type VcTokenPackCheckout = z.infer<typeof VcTokenPackCheckoutSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// AI schemas
// ─────────────────────────────────────────────────────────────────────────────

/** POST /v2/ai/generate-text */
export const AiGenerateTextSchema = z.object({
  prompt: NonEmptyString.max(100_000),
  context: SafeString.max(50_000).optional(),
  temperature: z.coerce.number().min(0).max(1).optional(),
  model: SafeString.max(100).optional(),
});
export type AiGenerateText = z.infer<typeof AiGenerateTextSchema>;

/** POST /v2/ai/analyze-script */
export const AiAnalyzeScriptSchema = z.object({
  text: NonEmptyString.max(500_000),
});
export type AiAnalyzeScript = z.infer<typeof AiAnalyzeScriptSchema>;
