/**
 * Vertex AI Text Service (REST-only)
 *
 * Rewired to use vertexAiRest.ts — no google-auth-library SDK dependency.
 * Uses the same Vertex AI REST API as the rest of the application.
 */

import { vertexAi } from '../services/vertexAiRest';
import { GoogleServiceAccount, resolveGoogleCloudProjectId, resolveGoogleCloudLocation } from './googleCredentials';

const DEFAULT_TRANSLATION_MODEL = String(
  process.env.VF_READER_TRANSLATION_MODEL
  || process.env.VF_AI_TEXT_DEFAULT_MODEL
  || 'gemini-2.5-flash-lite',
).trim() || 'gemini-2.5-flash-lite';

const MAX_TRANSLATION_CHARS = 20_000;

const sanitizeText = (value: string): string => (
  String(value || '')
    .replace(/\r/g, '\n')
    .trim()
);

const getVertexProjectId = (credentials: GoogleServiceAccount): string => (
  resolveGoogleCloudProjectId(credentials.projectId) || credentials.projectId
);

const getVertexClientKey = (credentials: GoogleServiceAccount): string => (
  `${getVertexProjectId(credentials)}:${resolveGoogleCloudLocation()}:${credentials.clientEmail}`
);

export const isVertexTextConfigured = async (): Promise<boolean> => {
  // vertexAiRest uses environment-configured API keys — always configured if env is set
  return Boolean(process.env.GCP_PROJECT_1_API_KEY);
};

export interface VertexTranslationInput {
  text: string;
  targetLanguage: string;
}

export interface VertexGenerateTextInput {
  systemPrompt: string;
  userPrompt: string;
  jsonMode?: boolean;
  temperature?: number;
}

export const buildReaderModernizePrompt = (input: VertexTranslationInput): string => {
  return [
    `Rewrite the text inside <text> tags into contemporary ${input.targetLanguage} for a fast, low-latency audiobook narration flow.`,
    'Preserve names, plot facts, scene intent, paragraph breaks, chapter layout, and dialogue structure exactly.',
    'Keep slang only when the source already contains slang.',
    'Do not inject new slang into neutral or formal narration.',
    'Do not add commentary, markdown, labels, translator notes, or explanations.',
    'Return only the final rewritten text.',
    '<text>',
    input.text,
    '</text>',
  ].join('\n');
};

export const translateTextWithVertex = async (
  input: VertexTranslationInput,
): Promise<string> => {
  const text = sanitizeText(input.text);
  const targetLanguage = sanitizeText(input.targetLanguage);

  if (!text) {
    throw new Error('text is required.');
  }
  if (!targetLanguage) {
    throw new Error('targetLanguage is required.');
  }
  if (text.length > MAX_TRANSLATION_CHARS) {
    throw new Error(`text exceeds ${MAX_TRANSLATION_CHARS} character limit.`);
  }

  const prompt = buildReaderModernizePrompt({ text, targetLanguage });

  const result = await vertexAi.generateContent({
    prompt: prompt,
    systemPrompt: 'You are a literary translator. Translate the given text faithfully while preserving narrative style and structure.',
    temperature: 0.2,
  });

  if (!result) {
    throw new Error('Vertex AI returned empty translated text.');
  }
  return result.text;
};

export const generateTextWithVertex = async (
  input: VertexGenerateTextInput,
): Promise<string> => {
  const systemPrompt = sanitizeText(input.systemPrompt);
  const userPrompt = sanitizeText(input.userPrompt);
  const jsonMode = Boolean(input.jsonMode);
  const temperature = Number.isFinite(Number(input.temperature))
    ? Math.max(0, Math.min(1, Number(input.temperature)))
    : 0.2;

  if (!userPrompt) {
    throw new Error('userPrompt is required.');
  }

  const result = await vertexAi.generateContent({
    prompt: userPrompt,
    systemPrompt,
    temperature,
    ...(jsonMode ? { jsonMode: true } : {}),
  });

  if (!result) {
    throw new Error('Vertex AI returned empty generated text.');
  }
  return result.text;
};

export { DEFAULT_TRANSLATION_MODEL, MAX_TRANSLATION_CHARS };
