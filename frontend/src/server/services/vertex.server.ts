import { createPrivateKey, createSign } from 'node:crypto'

let vertexTokenCache: Record<string, { token: string; expiresAt: number }> = {}

const base64UrlEncode = (data: string | Buffer): string => {
  const buf = typeof data === 'string' ? Buffer.from(data) : data
  return buf.toString('base64url')
}

export const VERTEX_LOCATION = 'us-central1'

export const TTS_REGIONS = [
  'europe-central2', 'europe-north1', 'europe-southwest1', 'europe-west1',
  'europe-west12', 'europe-west2', 'europe-west3', 'europe-west4',
  'europe-west8', 'europe-west9', 'northamerica-northeast1',
  'southamerica-east1', 'us-central1', 'us-east1', 'us-east4',
  'us-east5', 'us-south1', 'us-west1', 'us-west2', 'us-west3', 'us-west4'
]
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

export const getVertexAccessTokenKv = async (kv: KVNamespace, saJson: string, cacheKeyBase: string = 'vertex:access_token'): Promise<string> => {
  const projectId = getVertexProjectId(saJson) || 'default'
  const cacheKey = `${cacheKeyBase}:${projectId}`
  const cached = await kv.get(cacheKey)
  if (cached) return cached
  try {
    const token = await getVertexAccessTokenRaw(saJson)
    await kv.put(cacheKey, token, { expirationTtl: 3300 })
    return token
  } catch {
    if (vertexTokenCache[projectId] && Date.now() < vertexTokenCache[projectId].expiresAt) {
      return vertexTokenCache[projectId].token
    }
    throw new Error('Failed to obtain Vertex access token (KV + in-memory fallback exhausted).')
  }
}

const getVertexAccessTokenRaw = async (saJson: string): Promise<string> => {
  const sa = JSON.parse(saJson)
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
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  })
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

export interface VertexGenerateContentResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> }
    finishReason?: string
  }>
}

type ContentPart = { text: string } | { text?: string; inlineData?: { mimeType: string; data: string } }

export const callVertexGenerateContent = async (
  saJson: string,
  model: string,
  contents: Array<{ role?: string; parts: ContentPart[] }>,
  generationConfig?: Record<string, unknown>,
  systemInstruction?: string,
  region?: string,
): Promise<VertexGenerateContentResponse> => {
  const projectId = getVertexProjectId(saJson)
  if (!projectId) throw new Error('Invalid service account JSON: missing project_id.')
  const token = await getVertexAccessToken(saJson)
  const url = buildVertexAiUrl(projectId, model, 'generateContent', region)

  const body: Record<string, unknown> = { contents }
  if (generationConfig) body.generationConfig = generationConfig
  if (systemInstruction) body.systemInstruction = { parts: [{ text: systemInstruction }] }

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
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
