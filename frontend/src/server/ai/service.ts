import {
  generateTextWithVertex,
  isVertexTextConfigured,
} from '../vertexTextService';
import { verifySession } from '../auth/requestAuth.ts';
import { createLogger } from '../observability/logger';

const aiLogger = createLogger('ai.service');

interface GenerateTextRequestBody {
  systemPrompt?: string;
  userPrompt?: string;
  jsonMode?: boolean;
  temperature?: number;
}

const json = (payload: unknown, init?: ResponseInit): Response => Response.json(payload, init);

const errorResponse = (status: number, detail: string): Response => (
  json({ detail }, { status })
);

const MAX_RETRIES = 3;
const INITIAL_BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 10_000;

const isRetryableError = (error: unknown): boolean => {
  const message = String((error as Error)?.message || error || '').toLowerCase();
  return (
    message.includes('deadline exceeded')
    || message.includes('timeout')
    || message.includes('unavailable')
    || message.includes('503')
    || message.includes('500')
    || message.includes('resource_exhausted')
    || message.includes('internal')
  );
};

const isRateLimitError = (error: unknown): boolean => {
  const message = String((error as Error)?.message || error || '').toLowerCase();
  return (
    message.includes('429')
    || message.includes('rate limit')
    || message.includes('too many requests')
    || message.includes('quota')
  );
};

const wait = async (ms: number): Promise<void> => {
  const safeMs = Math.max(0, Math.floor(Number(ms || 0)));
  if (safeMs <= 0) return;
  await new Promise<void>((resolve) => {
    globalThis.setTimeout(() => resolve(), safeMs);
  });
};

const generateTextWithRetry = async (params: {
  systemPrompt: string;
  userPrompt: string;
  jsonMode?: boolean;
  temperature?: number;
}): Promise<string> => {
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      return await generateTextWithVertex(params);
    } catch (error) {
      const safeError = error instanceof Error ? error : new Error(String(error));
      lastError = safeError;

      // Rate limit errors: do NOT retry immediately; wait longer
      if (isRateLimitError(safeError)) {
        aiLogger.warn('ai_rate_limit', { attempt, error: safeError.message });
        if (attempt < MAX_RETRIES) {
          const backoffMs = Math.min(INITIAL_BACKOFF_MS * Math.pow(2, attempt), MAX_BACKOFF_MS);
          await wait(backoffMs);
          continue;
        }
        break;
      }

      // Transient errors: retry with backoff
      if (isRetryableError(safeError) && attempt < MAX_RETRIES) {
        aiLogger.warn('ai_retry', { attempt, error: safeError.message });
        const backoffMs = Math.min(INITIAL_BACKOFF_MS * Math.pow(2, attempt - 1), MAX_BACKOFF_MS);
        await wait(backoffMs);
        continue;
      }

      // Non-retryable error: rethrow immediately
      throw safeError;
    }
  }

  throw lastError || new Error('AI text generation failed after retries.');
};

const isUnauthorizedAiRequestError = (error: unknown): boolean => {
  const message = error instanceof Error ? String(error.message || '').trim().toLowerCase() : '';
  if (!message) return false;
  return (
    message.includes('missing authorization')
    || message.includes('id token')
    || message.includes('session cookie')
    || message.includes('auth')
    || message.includes('token')
  );
};

const parseJsonBody = async <T>(request: Request): Promise<T | null> => {
  try {
    return await request.json() as T;
  } catch {
    return null;
  }
};

export const handleAiGenerateTextRoute = async (request: Request): Promise<Response> => {
  try {
    if (!(await isVertexTextConfigured())) {
      return errorResponse(503, 'Vertex text service is not configured.');
    }

    await verifySession(request);

    const body = await parseJsonBody<GenerateTextRequestBody>(request);
    const systemPrompt = String(body?.systemPrompt || '').trim();
    const userPrompt = String(body?.userPrompt || '').trim();
    const jsonMode = Boolean(body?.jsonMode);
    const temperature = Number.isFinite(Number(body?.temperature))
      ? Number(body?.temperature)
      : 0.2;

    if (!userPrompt) {
      return errorResponse(400, 'userPrompt is required.');
    }

    const text = await generateTextWithRetry({
      systemPrompt,
      userPrompt,
      jsonMode,
      temperature,
    });

    aiLogger.info('ai_text_generated', { charCount: text.length, jsonMode });
    return json({ text });
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'AI text generation failed.';
    const status = detail.toLowerCase().includes('not configured')
      ? 503
      : isUnauthorizedAiRequestError(error)
        ? 401
        : isRateLimitError(error)
          ? 429
          : 500;
    aiLogger.error('ai_text_generation_failed', { status, error: detail });
    return errorResponse(status, detail);
  }
};
