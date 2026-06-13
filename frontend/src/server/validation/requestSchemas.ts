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

import { z } from 'zod';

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
  .union([z.boolean(), z.string().transform((v) => ['1', 'true', 'yes', 'on'].includes(v.toLowerCase()))])
  .optional();

/** Resolves to `free` for unknown plan keys (matches `normalizePlanKey` behavior). */
export const PlanKeyEnum = z.enum(['free', 'launcher', 'starter', 'creator', 'pro', 'scale']);

/** UID validator: matches the existing USER_ID_PATTERN (4-24 chars, lowercase alphanumeric + underscore). */
export const UidSchema = z
  .string()
  .min(4)
  .max(24)
  .regex(/^[a-z0-9_]{4,24}$/, 'User ID must use 4-24 lowercase letters, numbers, or underscores.');

// ─────────────────────────────────────────────────────────────────────────────
// Domain-specific schemas
// ─────────────────────────────────────────────────────────────────────────────

/** POST /v2/account/profile */
export const ProfileUpdateSchema = z.object({
  userId: SafeString.optional(),
  displayName: SafeString.optional(),
  email: z.string().email().optional(),
  billingProfile: z
    .object({
      companyName: SafeString.optional(),
      billingEmail: z.string().email().optional(),
      phone: SafeString.optional(),
      taxId: SafeString.optional(),
      addressLine1: SafeString.optional(),
      addressLine2: SafeString.optional(),
      city: SafeString.optional(),
      state: SafeString.optional(),
      postalCode: SafeString.optional(),
      country: SafeString.optional(),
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
  confirmationPhrase: z.literal('DELETE_MY_ACCOUNT'),
  reason: SafeString.max(500).optional(),
});
export type AccountDelete = z.infer<typeof AccountDeleteSchema>;

/** POST /v2/account/kyc */
export const KycSubmitSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create-session') }),
  z.object({ action: z.literal('sign-agreement'), version: NonEmptyString.max(100) }),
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
export type NotificationPreferences = z.infer<typeof NotificationPreferencesSchema>;

/** POST /v2/account/support/messages */
export const SupportMessageSchema = z.object({
  conversationId: SafeString.optional(),
  message: NonEmptyString.max(10_000),
  attachments: z.array(z.object({
    name: SafeString.max(200),
    url: z.string().url().max(2000),
    contentType: SafeString.max(100),
  })).max(5).optional(),
});
export type SupportMessage = z.infer<typeof SupportMessageSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Billing schemas
// ─────────────────────────────────────────────────────────────────────────────

/** POST /v2/billing/checkout-session */
export const CheckoutSessionSchema = z.object({
  planKey: PlanKeyEnum,
  cycle: z.enum(['monthly', 'annual']).default('monthly'),
  successUrl: z.string().url().optional(),
  cancelUrl: z.string().url().optional(),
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
  sourceCurrency: z.enum(['VF', 'VC', 'VN']).default('VF'),
  targetCurrency: z.enum(['VF', 'VC', 'VN']).default('VC'),
});
export type WalletConvert = z.infer<typeof WalletConvertSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// TTS / Studio schemas
// ─────────────────────────────────────────────────────────────────────────────

/** POST /v2/tts/v2/jobs */
export const TtsJobCreateSchema = z.object({
  text: NonEmptyString.max(500_000),
  voiceId: SafeString.max(100).optional(),
  voiceSettings: z.object({
    speed: z.coerce.number().min(0.5).max(2.0).optional(),
    pitch: z.coerce.number().min(-12).max(12).optional(),
    stability: z.coerce.number().min(0).max(1).optional(),
  }).optional(),
  engine: z.enum(['VECTOR', 'PRIME']).optional(),
  outputFormat: z.enum(['mp3', 'wav', 'opus']).default('mp3'),
});
export type TtsJobCreate = z.infer<typeof TtsJobCreateSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Voice clone schemas
// ─────────────────────────────────────────────────────────────────────────────

/** POST /v2/voice-clone/jobs */
export const VoiceCloneJobSchema = z.object({
  name: NonEmptyString.max(100),
  refAudioBase64: SafeString.max(50_000_000), // ~37MB at base64 (decoded size limit enforced in handler: 15MB)
  refAudioContentType: z.enum(['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/webm', 'audio/mp4']).default('audio/mpeg'),
  description: SafeString.max(500).optional(),
  requestId: SafeString.max(64).optional(),
  consent: z.literal(true), // explicit consent required
});
export type VoiceCloneJob = z.infer<typeof VoiceCloneJobSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Library / publishing schemas
// ─────────────────────────────────────────────────────────────────────────────

/** POST /v2/publishing/books */
export const PublishBookSchema = z.object({
  title: NonEmptyString.max(200),
  description: SafeString.max(2000).optional(),
  genre: SafeString.max(50).optional(),
  language: SafeString.max(10).default('en'),
  coverUrl: z.string().url().max(2000).optional(),
  status: z.enum(['draft', 'published', 'archived']).default('draft'),
  chapterPrice: PositiveFloat.max(99.99).default(0),
  fullNovelPrice: PositiveFloat.max(999.99).default(0),
});
export type PublishBook = z.infer<typeof PublishBookSchema>;

/** POST /v2/publishing/import */
export const PublishImportSchema = z.object({
  source: z.enum(['text', 'pdf', 'image', 'url']).default('text'),
  content: SafeString.max(5_000_000).optional(),
  url: z.string().url().max(2000).optional(),
  filename: SafeString.max(200).optional(),
  contentType: SafeString.max(100).optional(),
});
export type PublishImport = z.infer<typeof PublishImportSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Admin schemas
// ─────────────────────────────────────────────────────────────────────────────

/** PATCH /v2/admin/users/:uid */
export const AdminUserUpdateSchema = z.object({
  plan: PlanKeyEnum.optional(),
  status: z.enum(['active', 'suspended', 'pending', 'free_active', 'paused']).optional(),
  isAdmin: z.boolean().optional(),
  vffBalance: PositiveInt.optional(),
  paidVfBalance: PositiveInt.optional(),
  vcFreeBalance: PositiveInt.optional(),
  vcPaidBalance: PositiveInt.optional(),
  monthlyTextLimit: PositiveInt.optional(),
  ttsRpm: PositiveInt.optional(),
  reason: NonEmptyString.max(500), // required for audit trail
}).strict();
export type AdminUserUpdate = z.infer<typeof AdminUserUpdateSchema>;

/** POST /v2/admin/coupons */
export const AdminCouponCreateSchema = z.object({
  code: NonEmptyString.max(50).regex(/^[A-Z0-9_-]+$/, 'Coupon code must be uppercase alphanumeric.'),
  vfCredits: PositiveInt.max(10_000_000).optional(),
  vcCredits: PositiveInt.max(10_000_000).optional(),
  percentOff: PositiveInt.max(100).optional(),
  maxRedemptions: PositiveInt.max(1_000_000).optional(),
  expiresAt: z.string().datetime().optional(),
});
export type AdminCouponCreate = z.infer<typeof AdminCouponCreateSchema>;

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
    this.name = 'RequestValidationError';
  }

  toResponse(): Response {
    return Response.json(
      {
        error: this.message,
        issues: this.issues.map((i) => ({
          path: i.path.join('.'),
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
    throw new RequestValidationError('Invalid request body.', result.error.issues);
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
    throw new RequestValidationError('Invalid query parameters.', result.error.issues);
  }
  return result.data;
}
