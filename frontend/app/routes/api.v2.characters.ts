/** Characters API Routes — custom voice-character profiles. */
import { type LoaderFunctionArgs, type ActionFunctionArgs } from "react-router";
import { z } from "zod";
import { apiHandler } from "../../src/server/middleware/apiWrapper";
import { respond, respondCreated, respondNoContent, respondError, ErrorCode } from "../../src/server/middleware/response";
import { getTursoClient } from "@/shared/db/client";
import { queryRow } from "@/shared/db/queries";
import { parseJsonBody } from "../../src/server/validation/requestSchemas";
import { safeJsonParse } from "@/shared/utils/safeJson";

const CharacterUpsertSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, "Character name is required."),
  voiceId: z.string().min(1, "Voice id is required."),
  gender: z.enum(["Male", "Female", "Unknown"]).optional(),
  age: z.string().optional(),
  avatarColor: z.string().optional(),
  description: z.string().optional(),
});

export const loader = apiHandler(async (request, user, _params, ctx) => {
  if (!user) {
    return respondError("Unauthorized", 401, undefined, ErrorCode.AUTH_ERROR);
  }
  const su = user as any;

  const url = new URL(request.url);
  const normalizedPath = url.pathname.replace(/\/$/, "");
  const pathSegments = normalizedPath.split("/").filter(Boolean);
  // pathSegments: ["api", "v2", "characters", ...rest]
  const subPath = pathSegments.slice(3).join("/");

  const db = getTursoClient();

  // GET /api/v2/characters — List all characters
  if (!subPath) {
    const result = await db.execute(
      "SELECT * FROM account_characters WHERE uid = ? ORDER BY updated_at DESC",
      [su.uid]
    );
    const characters = (result.rows ?? []).map((row: any) => {
      const payload = safeJsonParse(row.payload_json as string, {}) as Record<string, any>;
      return {
        id: row.char_id,
        ...payload,
      };
    });
    return respond({ characters });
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

  // POST /api/v2/characters — Create or Update
  if (request.method === "POST" && !subPath) {
    const body = await parseJsonBody(request, CharacterUpsertSchema);
    const charId = body.id || crypto.randomUUID();
    const { id: _, ...payload } = body;

    const existing = await queryRow<{ char_id: string }>(
      db,
      "SELECT char_id FROM account_characters WHERE uid = ? AND char_id = ?",
      [su.uid, charId]
    );

    await db.execute(
      "INSERT INTO account_characters (uid, char_id, payload_json, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(uid, char_id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at",
      [su.uid, charId, JSON.stringify(payload), new Date().toISOString()]
    );

    if (existing) {
      return respond({ id: charId });
    } else {
      return respondCreated({ id: charId });
    }
  }

  // DELETE /api/v2/characters/:id — Delete
  if (request.method === "DELETE" && subPath) {
    await db.execute(
      "DELETE FROM account_characters WHERE uid = ? AND char_id = ?",
      [su.uid, subPath]
    );
    return respondNoContent();
  }

  return respondError("Method Not Allowed", 405, undefined, ErrorCode.VALIDATION_ERROR);
});
