/** Account API Routes — profile, entitlements, delete, etc. */
import { type LoaderFunctionArgs, type ActionFunctionArgs } from "react-router";
import { apiHandler } from "../../src/server/middleware/apiWrapper";
import { respond, respondError, ErrorCode } from "../../src/server/middleware/response";
import { getTursoClient } from "@/shared/db/client";
import { queryRow } from "@/shared/db/queries";
import {
  AccountDeleteSchema,
  NotificationPreferencesSchema,
  ProfileUpdateSchema,
  SupportMessageSchema,
  parseJsonBody,
} from "../../src/server/validation/requestSchemas";
import {
  deleteUserAccount,
  deleteUserR2Files,
  getAccountProfile,
  getAccountEntitlements,
  listNotifications,
  getNotificationPreferences,
  patchNotificationPreferences,
  listSupportConversations,
  createSupportMessage,
  bootstrapAccountProfile,
  upsertAccountProfile,
} from "../../src/server/account/service";

export const loader = apiHandler(async (request, user, _params, ctx) => {
  if (!user) {
    return respondError("Unauthorized", 401, undefined, ErrorCode.AUTH_ERROR);
  }

  const url = new URL(request.url);
  const normalizedPath = url.pathname.replace(/\/$/, "");
  const pathSegments = normalizedPath.split("/").filter(Boolean);
  // pathSegments: ["api", "v2", "account", ...rest]
  const subPath = pathSegments.slice(3).join("/");

  const db = getTursoClient();

  // GET /api/v2/account/bootstrap
  if (!subPath || subPath === "bootstrap") {
    const profile = await getAccountProfile(user, { autoBootstrap: true });
    return respond(profile);
  }

  // GET /api/v2/account/profile
  if (subPath === "profile") {
    const profile = await getAccountProfile(user);
    return respond(profile);
  }

  // GET /api/v2/account/entitlements
  if (subPath === "entitlements") {
    const entitlements = await getAccountEntitlements(user);
    return respond(entitlements);
  }

  // GET /api/v2/account/notifications
  if (subPath === "notifications") {
    const notifications = await listNotifications(user);
    return respond(notifications);
  }

  // GET /api/v2/account/notification-preferences
  if (subPath === "notification-preferences") {
    const preferences = await getNotificationPreferences(user);
    return respond(preferences);
  }

  // GET /api/v2/account/support/conversations/me
  if (subPath === "support/conversations/me") {
    const conversations = await listSupportConversations(user);
    return respond(conversations);
  }

  return respondError("Not Found", 404, undefined, ErrorCode.NOT_FOUND);
}, { bypassAuth: false });

export const action = apiHandler(async (request, user, _params, ctx) => {
  if (!user) {
    return respondError("Unauthorized", 401, undefined, ErrorCode.AUTH_ERROR);
  }

  const url = new URL(request.url);
  const normalizedPath = url.pathname.replace(/\/$/, "");
  const pathSegments = normalizedPath.split("/").filter(Boolean);
  const subPath = pathSegments.slice(3).join("/");

  const db = getTursoClient();

  // POST /api/v2/account/delete — GDPR Art. 17: Cascade delete all user data
  if (subPath === "delete") {
    const body = await parseJsonBody(request, AccountDeleteSchema);

    if (body.confirmationPhrase !== "DELETE_MY_ACCOUNT") {
      return respondError("Invalid confirmation phrase.", 400, undefined, ErrorCode.VALIDATION_ERROR);
    }

    // Get the user's email from the DB for verification table cleanup
    const userRow = await queryRow<{ email: string | null }>(
      db,
      'SELECT email FROM "user" WHERE id = ?',
      [user.uid],
    );
    const email = userRow?.email || user.email || undefined;

    // Step 1: Clean up R2 files (non-transactional, outside the DB transaction)
    const env = ((ctx as any)?.env ?? {}) as Record<string, unknown>;
    await deleteUserR2Files(env, user.uid);

    // Step 2: Delete all user data from DB in a single transaction
    await deleteUserAccount(db, user.uid, email);

    return respond({});
  }

  // POST /api/v2/account/profile/bootstrap
  if (subPath === "profile/bootstrap") {
    const profile = await bootstrapAccountProfile(user);
    return respond({ profile });
  }

  // POST /api/v2/account/profile
  if (subPath === "profile") {
    const body = await parseJsonBody(request, ProfileUpdateSchema);
    const profile = await upsertAccountProfile(user, body);
    return respond({ profile });
  }

  // POST /api/v2/account/notification-preferences
  if (subPath === "notification-preferences") {
    const body = await parseJsonBody(request, NotificationPreferencesSchema);
    const preferences = await patchNotificationPreferences(user, body);
    return respond({ preferences });
  }

  // POST /api/v2/account/support/messages
  if (subPath === "support/messages") {
    const body = await parseJsonBody(request, SupportMessageSchema);
    const result = await createSupportMessage(user, body);
    return respond(result);
  }

  return respondError("Not Found", 404, undefined, ErrorCode.NOT_FOUND);
});
