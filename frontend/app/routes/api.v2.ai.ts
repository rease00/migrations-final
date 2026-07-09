import { Buffer } from "node:buffer";
import { createPrivateKey, createSign } from "node:crypto";
import { safeJsonParse } from "../../src/shared/utils/safeJson";
import { apiHandler } from "../../src/server/middleware/apiWrapper";
import { respond, respondError } from "../../src/server/middleware/response";
import { recordTokenUsage } from "../../src/server/services/tokenUsage";

// In-memory token cache for Vertex access tokens
const vertexTokenCache: Record<string, { token: string; expiresAt: number }> =
  {};

const base64UrlEncode = (data: string | Buffer): string => {
  const buf = typeof data === "string" ? Buffer.from(data) : data;
  return buf.toString("base64url");
};

const getVertexSaJson = (env: Record<string, string | undefined>): string => {
  const sa1 = String(
    env.VERTEX_SA_PROJECT_1 ||
      env.VERTEX_SA_SERVICE_ACCOUNT_JSON ||
      env.GOOGLE_APPLICATION_CREDENTIALS_JSON ||
      "",
  ).trim();
  const sa2 = String(env.VERTEX_SA_PROJECT_2 || "").trim();
  const sa3 = String(env.VERTEX_SA_PROJECT_3 || "").trim();
  const available = [sa1, sa2, sa3].filter(Boolean);
  if (available.length === 0) return "";
  return available[Math.floor(Math.random() * available.length)]!;
};

const getVertexProjectId = (saJson: string): string => {
  try {
    return JSON.parse(saJson).project_id || "";
  } catch {
    return "";
  }
};

const getVertexAccessTokenRaw = async (saJson: string): Promise<string> => {
  const sa = safeJsonParse<Record<string, any>>(saJson, {});
  const jwtHeader = { alg: "RS256", typ: "JWT" };
  const now = Math.floor(Date.now() / 1000);
  const jwtClaimSet = {
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/cloud-platform",
    aud: "https://oauth2.googleapis.com/token",
    exp: now + 3600,
    iat: now,
  };
  const privateKey = createPrivateKey({
    key: sa.private_key,
    format: "pem",
    type: "pkcs8",
  });
  const headerB64 = base64UrlEncode(JSON.stringify(jwtHeader));
  const claimB64 = base64UrlEncode(JSON.stringify(jwtClaimSet));
  const sign = createSign("RSA-SHA256");
  sign.update(`${headerB64}.${claimB64}`);
  const signature = sign.sign(privateKey);
  const signatureB64 = base64UrlEncode(signature);
  const assertion = `${headerB64}.${claimB64}.${signatureB64}`;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `Failed to get Vertex access token: ${res.status} - ${errText}`,
    );
  }
  const data = (await res.json()) as {
    access_token: string;
    expires_in: number;
  };
  const projectId = sa.project_id || "default";
  vertexTokenCache[projectId] = {
    token: data.access_token,
    expiresAt: Date.now() + (data.expires_in - 60) * 1000,
  };
  return data.access_token;
};

const getVertexAccessToken = async (saJson: string): Promise<string> => {
  const projectId = getVertexProjectId(saJson) || "default";
  if (
    vertexTokenCache[projectId] &&
    Date.now() < vertexTokenCache[projectId].expiresAt
  ) {
    return vertexTokenCache[projectId].token;
  }
  return getVertexAccessTokenRaw(saJson);
};

const buildVertexAiUrl = (
  projectId: string,
  model: string,
  action: string = "generateContent",
  region: string = "us-central1",
): string =>
  `https://${region}-aiplatform.googleapis.com/v1/projects/${projectId}/locations/${region}/publishers/google/models/${model}:${action}`;

interface VertexGenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
        inlineData?: { mimeType: string; data: string };
      }>;
    };
    finishReason?: string;
  }>;
}

type ContentPart =
  | { text: string }
  | { text?: string; inlineData?: { mimeType: string; data: string } };

const callVertexGenerateContent = async (
  saJson: string,
  model: string,
  contents: Array<{ role?: string; parts: ContentPart[] }>,
  generationConfig?: Record<string, unknown>,
  systemInstruction?: string,
  region?: string,
): Promise<VertexGenerateContentResponse> => {
  const projectId = getVertexProjectId(saJson);
  if (!projectId)
    throw new Error("Invalid service account JSON: missing project_id.");
  const token = await getVertexAccessToken(saJson);
  const url = buildVertexAiUrl(projectId, model, "generateContent", region);

  const body: Record<string, unknown> = { contents };
  if (generationConfig) body.generationConfig = generationConfig;
  if (systemInstruction)
    body.systemInstruction = { parts: [{ text: systemInstruction }] };

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const errBody = await response.text().catch(() => `${response.status}`);
    throw new Error(`Vertex AI call failed (${response.status}): ${errBody}`);
  }
  return response.json() as Promise<VertexGenerateContentResponse>;
};

const extractVertexText = (data: VertexGenerateContentResponse): string => {
  return String(
    data.candidates?.[0]?.content?.parts
      ?.map((p) => String(p.text || ""))
      .join("") || "",
  ).trim();
};

const asString = (v: unknown): string => String(v ?? "").trim();
const asNumber = (v: unknown, f = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : f;
};
import {
  AiGenerateTextSchema,
  AiAnalyzeScriptSchema,
  parseJsonBody,
} from "../../src/server/validation/requestSchemas";

const MAX_SCRIPT_INPUT_CHARS = 15_000;
const SUPPORTED_EMOTIONS = [
  "narration",
  "angry",
  "sad",
  "excited",
  "whisper",
  "dramatic",
  "cold",
  "fearful",
  "happy",
  "sarcastic",
  "confused",
  "commanding",
  "gentle",
  "tense",
  "laugh",
];

const SCRIPT_SYSTEM_PROMPT = [
  "You are a narration script director for an audiobook reader.",
  "Convert the chapter into a playback-ready script that stays faithful to the original text.",
  "Return only script lines in this exact format for GEM TTS:",
  "[Speaker|emotion|pace|cue]: dialogue or narration",
  "",
  `Allowed emotions: ${SUPPORTED_EMOTIONS.join(", ")}`,
  "Allowed paces: fast, normal, slow",
  "Allowed cues: none, pause, breath, sigh",
  "Rules:",
  "- Preserve the chapter order and plot details exactly.",
  "- Do not summarize, skip, or add content.",
  "- Use Narrator for prose and unattributed lines.",
  "- Keep quoted dialogue with the most likely speaker only when the source makes that speaker obvious.",
  "- Do not return markdown, bullets, JSON, commentary, or code fences.",
  "- Each line must stay short enough for TTS chunking; split long narration into multiple tagged lines when needed.",
  "- AND USE ONLY THIS FORMAT FOR ALL LINES.",
].join("\n");

const normalizeWhitespace = (value: string): string =>
  asString(value)
    .replace(/\r/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const callVertexAiText = async (
  saJson: string,
  systemPrompt: string,
  userPrompt: string,
  temperature: number,
  model: string = 'gemini-2.5-flash-lite',
): Promise<string> => {
  const data = await callVertexGenerateContent(
    saJson,
    model,
    [{ role: "user", parts: [{ text: userPrompt }] }],
    { temperature },
    systemPrompt,
  );
  return extractVertexText(data);
};

const splitLongLine = (text: string, maxChars: number): string[] => {
  const result: string[] = [];
  let remaining = text;
  while (remaining.length > maxChars) {
    let splitAt = remaining.lastIndexOf(". ", maxChars);
    if (splitAt < maxChars / 2) splitAt = remaining.lastIndexOf(", ", maxChars);
    if (splitAt < maxChars / 2) splitAt = remaining.lastIndexOf(" ", maxChars);
    if (splitAt <= 0) splitAt = maxChars;
    result.push(remaining.slice(0, splitAt + 1).trim());
    remaining = remaining.slice(splitAt + 1).trim();
  }
  if (remaining.trim()) result.push(remaining.trim());
  return result;
};

export const loader = apiHandler(async (request, user) => {
  return respondError("Not Found", 404);
});

export const action = apiHandler(
  async (request, user, _params, ctx) => {
    const url = new URL(request.url);
    const pathname = url.pathname;

    if (request.method !== "POST") {
      return respondError("Method Not Allowed", 405);
    }

    // 1. POST /api/v2/ai/generate-text
    if (pathname === "/api/v2/ai/generate-text") {
      const saJson = getVertexSaJson(
        ctx.env as Record<string, string | undefined>,
      );
      if (!saJson)
        return respondError("Vertex AI service account not configured.", 503);

      const body = await parseJsonBody(request, AiGenerateTextSchema);
      const { prompt, context, temperature } = body;

      // Enforce safety and policy via a mandatory base system prompt
      const BASE_SYSTEM_PROMPT =
        "You are a helpful assistant for V-Flow AI. Adhere to safety guidelines. Do not generate harmful content.";
      const effectiveSystemPrompt = context
        ? `${BASE_SYSTEM_PROMPT}\n\nContext:\n${context}`
        : BASE_SYSTEM_PROMPT;

      // Restrict temperature to a safe range [0, 1]
      const safeTemp = Math.min(1.0, Math.max(0, asNumber(temperature, 0.7)));
      
      // Enforce an allowlist for the model parameter to prevent model injection
      const requestedModel = (body as any).model;
      const allowedModels = ["gemini-2.5-flash-lite", "gemini-3.1-flash-lite", "gemini-2.5-flash"];
      const finalModel = allowedModels.includes(requestedModel) ? requestedModel : "gemini-2.5-flash-lite";

      try {
        const text = await callVertexAiText(
          saJson,
          effectiveSystemPrompt,
          prompt,
          safeTemp,
          finalModel,
        );
        // Record input prompt characters as AI text usage
        if (user?.uid) {
          recordTokenUsage(user.uid, prompt.length).catch(() => {});
        }
        return respond({ text });
      } catch (err) {
        return respondError("AI text generation failed", 502, {
          detail: (err as Error).message,
        });
      }
    }

    // 2. POST /api/v2/ai/analyze-script
    if (pathname === "/api/v2/ai/analyze-script") {
      const saJson = getVertexSaJson(
        ctx.env as Record<string, string | undefined>,
      );
      if (!saJson)
        return respondError("Vertex AI service account not configured.", 503);

      const body = await parseJsonBody(request, AiAnalyzeScriptSchema);
      const rawText = body.text;

      const chapterText = normalizeWhitespace(rawText).slice(
        0,
        MAX_SCRIPT_INPUT_CHARS,
      );
      if (!chapterText)
        return respondError("Chapter text is empty after cleanup.", 400);

      try {
        const maxRetries = 2;
        let lastError: unknown;
        for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
          try {
            const result = await callVertexAiText(
              saJson,
              SCRIPT_SYSTEM_PROMPT,
              chapterText,
              0.3,
              'gemini-3.1-flash-lite',
            );
            const lines = result
              .split("\n")
              .map((l) => l.trim())
              .filter(Boolean);
            const script = lines
              .map((line) => {
                const match = line.match(
                  /^\[([^|]+)\|([^|]+)\|([^|]+)\|([^\]]+)\]: (.+)$/,
                );
                if (match) {
                  return {
                    speaker: match[1]!.trim(),
                    emotion: match[2]!.trim(),
                    pace: match[3]!.trim(),
                    cue: match[4]!.trim(),
                    text: match[5]!.trim(),
                  };
                }
                const fallback = line.match(
                  /^\[([^|]+)\|([^|]+)\|([^|]+)\]: (.+)$/,
                );
                if (fallback) {
                  return {
                    speaker: fallback[1]!.trim(),
                    emotion: fallback[2]!.trim(),
                    pace: fallback[3]!.trim(),
                    cue: "none",
                    text: fallback[4]!.trim(),
                  };
                }
                const simple = line.match(/^([^:]+): (.+)$/);
                if (simple)
                  return {
                    speaker: simple[1]!.trim(),
                    emotion: "narration",
                    pace: "normal",
                    cue: "none",
                    text: simple[2]!.trim(),
                  };
                return null;
              })
              .filter(Boolean) as Array<{
              speaker: string;
              emotion: string;
              pace: string;
              cue: string;
              text: string;
            }>;
            // Record input chapter text characters as AI usage
            if (user?.uid) {
              recordTokenUsage(user.uid, chapterText.length).catch(() => {});
            }
            return respond({ script, raw: result, lineCount: script.length });
          } catch (err) {
            lastError = err;
            if (attempt < maxRetries) continue;
          }
        }
        throw lastError;
      } catch (err) {
        return respondError("Script analysis failed.", 502, {
          detail: (err as Error).message,
        });
      }
    }

    // 3. POST /api/v2/ai/generate-image
    if (pathname === "/api/v2/ai/generate-image") {
      return respondError("Image generation not yet implemented", 501);
    }

    return respondError("Not Found", 404);
  },
  { enforceTokenLimit: true, rateLimitType: "tts" },
);
