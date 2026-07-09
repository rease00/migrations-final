import { createPrivateKey, createSign } from 'node:crypto'

import { encodeBase64, encodeUtf8 } from '../bytes'
import { safeJsonParse } from '../../shared/utils/safeJson'

let vertexTokenCache: Record<string, { token: string; expiresAt: number }> = {}

// We compute standard base64 and swap `+`→`-` and `/`→`_` to match the URL-safe alphabet.
const toBase64Url = (bytes: Uint8Array): string => encodeBase64(bytes)
  .replace(/\+/g, '-')
  .replace(/\//g, '_')
  .replace(/=+$/g, '');

const base64UrlEncode = (data: string | Uint8Array): string => {
  const bytes = typeof data === 'string' ? encodeUtf8(data) : data;
  return toBase64Url(bytes);
}

export const VERTEX_LOCATION = 'us-central1'

export const TTS_REGIONS = [
  'europe-central2', 'europe-north1', 'europe-southwest1', 'europe-west1',
  'europe-west12', 'europe-west2', 'europe-west3', 'europe-west4',
  'europe-west8', 'europe-west9', 'northamerica-northeast1',
  'southamerica-east1', 'us-central1', 'us-east1', 'us-east4',
  'us-east5', 'us-south1', 'us-west1', 'us-west2', 'us-west3', 'us-west4'
]

/**
 * Cloudflare colo → nearest GCP TTS region mapping.
 * Used by `getNearestTtsRegion()` for low-latency routing.
 * Unmapped colos fall back to `us-central1`.
 */
const COLO_TO_REGION: Record<string, string> = {
  // US West
  LAX: 'us-west2', SFO: 'us-west1', PDX: 'us-west1', SEA: 'us-west1',
  PHX: 'us-west2', LAS: 'us-west2', SAN: 'us-west2',
  // US Central
  DEN: 'us-central1', ORD: 'us-central1', MSP: 'us-central1',
  DFW: 'us-south1', IAH: 'us-south1', SAT: 'us-south1',
  // US East
  IAD: 'us-east4', DCA: 'us-east4', BWI: 'us-east4',
  JFK: 'us-east1', LGA: 'us-east1', EWR: 'us-east1',
  BOS: 'us-east4', PHL: 'us-east4', PIT: 'us-east4',
  ATL: 'us-east4', CLT: 'us-east4', MCO: 'us-east5',
  MIA: 'us-east5', TPA: 'us-east5', FLL: 'us-east5',
  // Canada
  YUL: 'northamerica-northeast1', YYZ: 'northamerica-northeast1', YVR: 'northamerica-northeast1',
  // Europe
  LHR: 'europe-west2', LCY: 'europe-west2', STN: 'europe-west2',
  MAN: 'europe-west2', DUB: 'europe-west2',
  CDG: 'europe-west9', ORY: 'europe-west9',
  FRA: 'europe-west3', MUC: 'europe-west3',
  AMS: 'europe-west4', RTM: 'europe-west4',
  ZRH: 'europe-west1', GVA: 'europe-west1',
  MXP: 'europe-west8', BGY: 'europe-west8', FCO: 'europe-west1',
  ARN: 'europe-north1', CPH: 'europe-north1', OSL: 'europe-north1',
  MAD: 'europe-southwest1', BCN: 'europe-southwest1',
  LIS: 'europe-southwest1',
  WAW: 'europe-central2', KRK: 'europe-central2', PRG: 'europe-central2',
  BUD: 'europe-west3', VIE: 'europe-west3',
  HEL: 'europe-north1',
  SOF: 'europe-west3', ATH: 'europe-southwest1',
  IST: 'europe-west1', BGW: 'europe-west1',
  // Asia
  NRT: 'asia-northeast1', HND: 'asia-northeast1', KIX: 'asia-northeast1',
  ICN: 'asia-northeast1', GMP: 'asia-northeast1',
  HKG: 'asia-east2', MFM: 'asia-east2',
  SIN: 'asia-southeast1', KUL: 'asia-southeast1',
  BKK: 'asia-southeast1', SGN: 'asia-southeast1', MNL: 'asia-southeast1',
  TPE: 'asia-east1', NGB: 'asia-east1', PVG: 'asia-east1',
  PEK: 'asia-northeast1', CAN: 'asia-east1',
  DEL: 'asia-south1', BOM: 'asia-south1',
  // Oceania
  SYD: 'australia-southeast1', MEL: 'australia-southeast1', BNE: 'australia-southeast1',
  // South America
  GRU: 'southamerica-east1', GIG: 'southamerica-east1', BUE: 'southamerica-east1',
  SCL: 'southamerica-east1', LIM: 'southamerica-east1',
  // Middle East
  DXB: 'asia-south1', AUH: 'asia-south1', DOH: 'asia-south1',
  RUH: 'asia-south1', TLV: 'europe-west1',
  // Africa
  JNB: 'southamerica-east1', CPT: 'southamerica-east1',
}

/** Get the nearest TTS region for a given Cloudflare colo code. */
export const getNearestTtsRegion = (colo?: string): string => {
  if (colo && COLO_TO_REGION[colo.toUpperCase()]) {
    return COLO_TO_REGION[colo.toUpperCase()]!
  }
  // Fallback: use colo prefix hints or lowest-latency default
  return 'us-central1'
}

export const getRandomTtsRegion = () => TTS_REGIONS[Math.floor(Math.random() * TTS_REGIONS.length)]

export const getVertexSaJsonFromEnv = (env: Record<string, string | undefined>): string => {
  return getVertexSaJson(env)
}

export const getVertexSaJson = (env: Record<string, string | undefined>): string => {
  const sa1 = String(env.VERTEX_SA_PROJECT_1 || env.VERTEX_SA_SERVICE_ACCOUNT_JSON || env.GOOGLE_APPLICATION_CREDENTIALS_JSON || '').trim()
  const sa2 = String(env.VERTEX_SA_PROJECT_2 || '').trim()
  const sa3 = String(env.VERTEX_SA_PROJECT_3 || '').trim()
  const available = [sa1, sa2, sa3].filter(Boolean)
  if (available.length === 0) return ''
  return available[Math.floor(Math.random() * available.length)] || '';
}

export const getVertexProjectId = (saJson: string): string => {
  try { return JSON.parse(saJson).project_id || '' } catch { return '' }
}

import { VERTEX_TOKEN_TTL_S } from '../../shared/cacheConfig';

export const getVertexAccessTokenKv = async (kv: KVNamespace, saJson: string, cacheKeyBase: string = 'vertex:access_token'): Promise<string> => {
  const projectId = getVertexProjectId(saJson) || 'default'
  const cacheKey = `${cacheKeyBase}:${projectId}`
  const cached = await kv.get(cacheKey)
  if (cached) return cached
  try {
    const token = await getVertexAccessTokenRaw(saJson)
    await kv.put(cacheKey, token, { expirationTtl: VERTEX_TOKEN_TTL_S })
    return token
  } catch {
    if (vertexTokenCache[projectId] && Date.now() < vertexTokenCache[projectId].expiresAt) {
      return vertexTokenCache[projectId].token
    }
    throw new Error('Failed to obtain Vertex access token (KV + in-memory fallback exhausted).')
  }
}

const getVertexAccessTokenRaw = async (saJson: string): Promise<string> => {
  const sa = safeJsonParse<Record<string, any>>(saJson, {})
  const jwtHeader = { alg: 'RS256', typ: 'JWT' }
  const now = Math.floor(Date.now() / 1000)
  const jwtClaimSet = {
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/cloud-platform',
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now,
  }
  const privateKey = createPrivateKey({ key: sa.private_key, format: 'pem', type: 'pkcs8' })
  const headerB64 = base64UrlEncode(JSON.stringify(jwtHeader))
  const claimB64 = base64UrlEncode(JSON.stringify(jwtClaimSet))
  const sign = createSign('RSA-SHA256')
  sign.update(`${headerB64}.${claimB64}`)
  const signature = sign.sign(privateKey)
  const signatureB64 = base64UrlEncode(signature)
  const assertion = `${headerB64}.${claimB64}.${signatureB64}`
  const ac = new AbortController(); const timer = setTimeout(() => ac.abort(), 15_000);
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
    signal: ac.signal,
  }).finally(() => clearTimeout(timer))
  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(`Failed to get Vertex access token: ${res.status} - ${errText}`)
  }
  const data = await res.json() as { access_token: string; expires_in: number }
  const projectId = sa.project_id || 'default'
  vertexTokenCache[projectId] = { token: data.access_token, expiresAt: Date.now() + (data.expires_in - 60) * 1000 }
  return data.access_token
}

export const getVertexAccessToken = async (saJson: string): Promise<string> => {
  const projectId = getVertexProjectId(saJson) || 'default'
  if (vertexTokenCache[projectId] && Date.now() < vertexTokenCache[projectId].expiresAt) {
    return vertexTokenCache[projectId].token
  }
  return getVertexAccessTokenRaw(saJson)
}

export const buildVertexAiUrl = (projectId: string, model: string, action: string = 'generateContent', region: string = 'us-central1'): string =>
  `https://${region}-aiplatform.googleapis.com/v1/projects/${projectId}/locations/${region}/publishers/google/models/${model}:${action}`

// =========================================================================
// GCP NATIVE SAFETY FILTER (Vertex AI / Gemini safetySettings)
// =========================================================================
// Gemini / Vertex AI expose a first-class `safetySettings` array on the
// generateContent body. Setting a category BLOCKS (or downgrades) the
// response BEFORE any audio is produced, so we never get billed for a
// generation that would have been rejected. We default to BLOCK_LOW_AND_ABOVE
// for TTS — narration context is benign, and over-blocking here is a much
// smaller failure mode than under-blocking and surfacing harmful audio.
// Threshold can be loosened via env: VF_GCP_SAFETY_THRESHOLD = LOW| MEDIUM|HIGH
// =========================================================================
export type GcpSafetyThreshold = 'BLOCK_NONE' | 'BLOCK_LOW_AND_ABOVE' | 'BLOCK_MEDIUM_AND_ABOVE' | 'BLOCK_ONLY_HIGH'

export interface GcpSafetySetting {
  category:
    | 'HARM_CATEGORY_HARASSMENT'
    | 'HARM_CATEGORY_HATE_SPEECH'
    | 'HARM_CATEGORY_SEXUALLY_EXPLICIT'
    | 'HARM_CATEGORY_DANGEROUS_CONTENT'
  threshold: GcpSafetyThreshold
}

export const DEFAULT_TTS_SAFETY_SETTINGS: ReadonlyArray<GcpSafetySetting> = [
  { category: 'HARM_CATEGORY_HARASSMENT',         threshold: 'BLOCK_LOW_AND_ABOVE' },
  { category: 'HARM_CATEGORY_HATE_SPEECH',        threshold: 'BLOCK_LOW_AND_ABOVE' },
  { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT',  threshold: 'BLOCK_LOW_AND_ABOVE' },
  { category: 'HARM_CATEGORY_DANGEROUS_CONTENT',  threshold: 'BLOCK_LOW_AND_ABOVE' },
]

const SAFETY_THRESHOLD_ENV_KEY = 'VF_GCP_SAFETY_THRESHOLD'

const resolveSafetyThreshold = (env: Record<string, string | undefined> = {}): GcpSafetyThreshold => {
  const raw = String(env[SAFETY_THRESHOLD_ENV_KEY] || '').trim().toUpperCase()
  if (raw === 'NONE' || raw === 'BLOCK_NONE') return 'BLOCK_NONE'
  if (raw === 'LOW' || raw === 'BLOCK_LOW_AND_ABOVE') return 'BLOCK_LOW_AND_ABOVE'
  if (raw === 'HIGH' || raw === 'BLOCK_ONLY_HIGH') return 'BLOCK_ONLY_HIGH'
  // Default: medium threshold. Allows LOW-probability safety hits to pass
  // through (so a single "mildly concerning" word does not 502 the request)
  // but blocks MEDIUM/HIGH.
  return 'BLOCK_MEDIUM_AND_ABOVE'
}

export const buildTtsSafetySettings = (
  env: Record<string, string | undefined> = {}
): GcpSafetySetting[] => {
  const threshold = resolveSafetyThreshold(env)
  return [
    { category: 'HARM_CATEGORY_HARASSMENT',        threshold },
    { category: 'HARM_CATEGORY_HATE_SPEECH',       threshold },
    { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold },
    { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold },
  ]
}

export const POLICY_BLOCK_ERROR_NAME = 'VertexPolicyBlockError'

/**
 * Custom error class so the consumer can distinguish a Vertex safety block
 * from a network / quota / server failure. The user-facing job cache gets
 * `code: 'policy_blocked'` and a human-readable `warning` so the UI can
 * show "Google flagged this content — please revise."
 */
export class VertexPolicyBlockError extends Error {
  readonly name = POLICY_BLOCK_ERROR_NAME
  readonly code = 'policy_blocked'
  readonly finishReason: string
  readonly safetyRatings: ReadonlyArray<{ category: string; probability: string; blocked?: boolean }>
  constructor(
    finishReason: string,
    safetyRatings: ReadonlyArray<{ category: string; probability: string; blocked?: boolean }>,
    message?: string
  ) {
    super(message || `Vertex AI policy block: ${finishReason}`)
    this.finishReason = finishReason
    this.safetyRatings = safetyRatings
  }
}

export interface VertexGenerateContentResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> }
    finishReason?: string
    safetyRatings?: Array<{ category: string; probability: string; blocked?: boolean }>
  }>
  promptFeedback?: {
    blockReason?: string
    safetyRatings?: Array<{ category: string; probability: string; blocked?: boolean }>
  }
}

type ContentPart = { text: string } | { text?: string; inlineData?: { mimeType: string; data: string } }

export const callVertexGenerateContent = async (
  saJson: string,
  model: string,
  contents: Array<{ role?: string; parts: ContentPart[] }>,
  generationConfig?: Record<string, unknown>,
  systemInstruction?: string,
  region?: string,
  safetySettings?: ReadonlyArray<GcpSafetySetting>,
): Promise<VertexGenerateContentResponse> => {
  const realProjectId = getVertexProjectId(saJson)
  if (!realProjectId) throw new Error('Invalid service account JSON: missing project_id.')
  const token = await getVertexAccessToken(saJson)
  const url = buildVertexAiUrl(realProjectId, model, 'generateContent', region)

  const body: Record<string, unknown> = { contents }
  if (generationConfig) body.generationConfig = generationConfig
  if (systemInstruction) body.systemInstruction = { parts: [{ text: systemInstruction }] }
  if (safetySettings && safetySettings.length > 0) body.safetySettings = safetySettings

  const ac = new AbortController(); const timer = setTimeout(() => ac.abort(), 60_000);
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: ac.signal,
  }).finally(() => clearTimeout(timer))
  if (!response.ok) {
    const errBody = await response.text().catch(() => `${response.status}`)
    throw new Error(`Vertex AI call failed (${response.status}): ${errBody}`)
  }
  return response.json() as Promise<VertexGenerateContentResponse>
}

export const extractVertexText = (data: VertexGenerateContentResponse): string => {
  return String(
    data.candidates?.[0]?.content?.parts
      ?.map((p) => String(p.text || ''))
      .join('') || '',
  ).trim()
}

export const extractVertexAudio = (data: VertexGenerateContentResponse): { data: string; mimeType: string } | null => {
  const part = data.candidates?.[0]?.content?.parts?.[0]
  if (!part?.inlineData?.data) return null
  return { data: part.inlineData.data, mimeType: part.inlineData.mimeType || 'audio/wav' }
}

const POLICY_FINISH_REASONS: ReadonlySet<string> = new Set([
  'SAFETY',
  'BLOCKLIST',
  'PROHIBITED_CONTENT',
  'RECITATION',
])

/**
 * Inspects a Vertex response and returns a structured safety verdict.
 * - `blocked: true`          → caller MUST treat as a hard policy block (no audio)
 * - `warning: string | null` → soft warning (audio was produced, but a category
 *                              was flagged at a level the user should be told about)
 */
export interface VertexSafetyVerdict {
  blocked: boolean
  warning: string | null
  finishReason: string | null
  ratings: ReadonlyArray<{ category: string; probability: string; blocked?: boolean }>
}

const HUMAN_CATEGORY: Record<string, string> = {
  HARM_CATEGORY_HARASSMENT:        'harassment',
  HARM_CATEGORY_HATE_SPEECH:       'hate speech',
  HARM_CATEGORY_SEXUALLY_EXPLICIT: 'sexually explicit content',
  HARM_CATEGORY_DANGEROUS_CONTENT: 'dangerous content',
}

const HIGH_PROBABILITY: ReadonlySet<string> = new Set(['HIGH', 'MEDIUM'])

export const extractVertexSafetyVerdict = (data: VertexGenerateContentResponse): VertexSafetyVerdict => {
  const candidate = data.candidates?.[0]
  const finishReason = candidate?.finishReason ?? null
  const ratings = candidate?.safetyRatings ?? data.promptFeedback?.safetyRatings ?? []

  if (finishReason && POLICY_FINISH_REASONS.has(finishReason)) {
    return { blocked: true, warning: null, finishReason, ratings }
  }
  if (data.promptFeedback?.blockReason) {
    return { blocked: true, warning: null, finishReason: data.promptFeedback.blockReason, ratings }
  }

  // Soft warning: any rating flagged at MEDIUM or HIGH but audio still came back.
  const flagged = ratings.filter((r) => HIGH_PROBABILITY.has(String(r.probability || '').toUpperCase()))
  if (flagged.length > 0) {
    const human = flagged
      .map((r) => HUMAN_CATEGORY[r.category] || r.category)
      .filter(Boolean)
      .join(', ')
    return {
      blocked: false,
      warning: `Google's safety filter flagged potential ${human}. Audio was generated, but please review.`,
      finishReason,
      ratings,
    }
  }

  return { blocked: false, warning: null, finishReason, ratings }
}

/**
 * Convenience: throws {@link VertexPolicyBlockError} if the response was
 * blocked, returns a soft `warning` string otherwise (or null). Use this
 * right after `await callVertexGenerateContent(...)` in any TTS code path.
 */
export const assertVertexNotBlocked = (data: VertexGenerateContentResponse): string | null => {
  const verdict = extractVertexSafetyVerdict(data)
  if (verdict.blocked) {
    throw new VertexPolicyBlockError(verdict.finishReason || 'SAFETY', verdict.ratings)
  }
  return verdict.warning
}
