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
  exportUserData,
} from "../../src/server/account/service";

export const loader = apiHandler(async (request, user, _params, ctx) => {
  if (!user) {
    return respondError("Unauthorized", 401, undefined, ErrorCode.AUTH_ERROR);
  }
  const su = user as any;

  const url = new URL(request.url);
  const normalizedPath = url.pathname.replace(/\/$/, "");
  const pathSegments = normalizedPath.split("/").filter(Boolean);
  // pathSegments: ["api", "v2", "account", ...rest]
  const subPath = pathSegments.slice(3).join("/");

  const db = getTursoClient();

  // GET /api/v2/account/bootstrap
  if (!subPath || subPath === "bootstrap") {
    const profile = await getAccountProfile(su, { autoBootstrap: true });
    return respond(profile);
  }

  // GET /api/v2/account/profile
  if (subPath === "profile") {
    const profile = await getAccountProfile(su);
    return respond(profile);
  }

  // GET /api/v2/account/entitlements
  if (subPath === "entitlements") {
    const entitlements = await getAccountEntitlements(su);
    return respond(entitlements);
  }

  // GET /api/v2/account/notifications
  if (subPath === "notifications") {
    const notifications = await listNotifications(su);
    return respond(notifications);
  }

  // GET /api/v2/account/generation-history
  if (subPath === "generation-history") {
    const { readPersistedGenerationHistory } = await import("../../src/server/account/service");
    const row = await readPersistedGenerationHistory(su.uid);
    const generations = row && typeof row === 'object' && 'generations' in row
      ? (row.generations as Array<Record<string, unknown>>)
      : [];
    return respond({ items: generations });
  }

  // GET /api/v2/account/notification-preferences
  if (subPath === "notification-preferences") {
    const preferences = await getNotificationPreferences(su);
    return respond(preferences);
  }

  // GET /api/v2/account/support/conversations/me
  if (subPath === "support/conversations/me") {
    const conversations = await listSupportConversations(su);
    return respond(conversations);
  }

  // GET /api/v2/account/export — GDPR Art. 20: Right to Data Portability
  if (subPath === "export") {
    const exportData = await exportUserData(su.uid);
    const json = JSON.stringify(exportData, null, 2);
    return new Response(json, {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="vflow-data-export-${su.uid.slice(0, 8)}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  return respondError("Not Found", 404, undefined, ErrorCode.NOT_FOUND);
}, { bypassAuth: false });

export const action = apiHandler(async (request, user, _params, ctx) => {
  if (!user) {
    return respondError("Unauthorized", 401, undefined, ErrorCode.AUTH_ERROR);
  }
  const su = user as any;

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
      [su.uid],
    );
    const email = userRow?.email || su.email || undefined;

    // Step 1: Clean up R2 files (non-transactional, outside the DB transaction)
    const env = ((ctx as any)?.env ?? {}) as Record<string, unknown>;
    await deleteUserR2Files(env, su.uid);

    // Step 2: Delete all user data from DB in a single transaction
    await deleteUserAccount(db, su.uid, email);

    return respond({});
  }

  // POST /api/v2/account/profile/bootstrap
  if (subPath === "profile/bootstrap") {
    const profile = await bootstrapAccountProfile(su);
    return respond({ profile });
  }

  // POST /api/v2/account/profile
  if (subPath === "profile") {
    const body = await parseJsonBody(request, ProfileUpdateSchema);
    const profile = await upsertAccountProfile(su, body);
    return respond({ profile });
  }

  // POST /api/v2/account/notification-preferences
  if (subPath === "notification-preferences") {
    const body = await parseJsonBody(request, NotificationPreferencesSchema);
    const preferences = await patchNotificationPreferences(su, body);
    return respond({ preferences });
  }

  // POST /api/v2/account/support/messages
  if (subPath === "support/messages") {
    const body = await parseJsonBody(request, SupportMessageSchema);
    const result = await createSupportMessage(su, body);
    return respond(result);
  }

  return respondError("Not Found", 404, undefined, ErrorCode.NOT_FOUND);
});
