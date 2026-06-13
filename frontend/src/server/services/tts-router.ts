import { createPrivateKey, createSign } from 'node:crypto'

import { encodeBase64, encodeUtf8 } from '../bytes'
import { safeJsonParse } from '../../shared/utils/safeJson'

export interface VertexProjectConfig {
  projectId: string
  saJson: string
  cacheKey: string
}

export interface TtsRoutePlan {
  projectIdx: number
  model: string
  region: string
  endpoint: string
  projectId: string
  saJson: string
}

const TTS_REGIONS: readonly string[] = [
  'us-central1', 'us-east1', 'us-east4', 'us-east5', 'us-south1',
  'us-west1', 'us-west2', 'us-west3', 'us-west4',
  'europe-central2', 'europe-north1', 'europe-southwest1',
  'europe-west1', 'europe-west2', 'europe-west3', 'europe-west4',
  'europe-west8', 'europe-west9', 'europe-west12',
  'northamerica-northeast1', 'southamerica-east1',
]

const MODEL_TIERS: Record<string, { model: string; rpm: number }> = {
  ECONOMY:    { model: 'gemini-2.5-flash-lite-tts', rpm: 100 },
  STANDARD:   { model: 'gemini-2.5-flash-tts',       rpm: 100 },
  PREMIUM:    { model: 'gemini-2.5-pro-tts',          rpm: 80 },
  PREMIUM_V2: { model: 'gemini-3.1-flash-tts',        rpm: 60 },
}

const TIER_ORDER: Array<'ECONOMY' | 'STANDARD' | 'PREMIUM' | 'PREMIUM_V2'> = ['ECONOMY', 'STANDARD', 'PREMIUM', 'PREMIUM_V2']

const KV_USAGE_PREFIX = 'vertex:tts:'
const KV_BLOCK_PREFIX = 'vertex:block:'
const KV_COUNTER_TTL = 120
const KV_BLOCK_TTL = 60
const TOKEN_CACHE_TTL = 55 * 60

const toBase64Url = (bytes: Uint8Array): string => encodeBase64(bytes)
  .replace(/\+/g, '-')
  .replace(/\//g, '_')
  .replace(/=+$/g, '');

const base64UrlEncode = (data: string | Uint8Array): string => {
  const bytes = typeof data === 'string' ? encodeUtf8(data) : data;
  return toBase64Url(bytes);
}

export class MultiProjectTtsRouter {
  private kv: KVNamespace
  private projects: VertexProjectConfig[]

  constructor(kv: KVNamespace, projects: VertexProjectConfig[]) {
    this.kv = kv
    this.projects = projects
  }

  async getOptimalRoute(tier: 'ECONOMY' | 'STANDARD' | 'PREMIUM' | 'PREMIUM_V2', preferredRegion?: string): Promise<TtsRoutePlan> {
    const tiersToTry = TIER_ORDER.slice(TIER_ORDER.indexOf(tier))
    for (const currentTier of tiersToTry) {
      const tierConfig = MODEL_TIERS[currentTier]
      if (!tierConfig) continue
      let best: { projectIdx: number; region: string; usage: number } | null = null
      for (let pIdx = 0; pIdx < this.projects.length; pIdx++) {
        const project = this.projects[pIdx]
        if (!project) continue
        for (const region of TTS_REGIONS) {
          const blockKey = `${KV_BLOCK_PREFIX}${pIdx}:${region}:${tierConfig.model}`
          const blocked = await this.kv.get(blockKey)
          if (blocked !== null) continue
          const usageKey = `${KV_USAGE_PREFIX}${pIdx}:${region}:${tierConfig.model}`
          const usageStr = await this.kv.get(usageKey)
          const usage = parseInt(usageStr || '0', 10)
          if (!best || usage < best.usage) {
            best = { projectIdx: pIdx, region, usage }
          }
        }
      }
      if (best) {
        const project = this.projects[best.projectIdx]!
        const model = tierConfig.model
        const region = best.region
        await this.incrementCounter(project, best.projectIdx, region, model)
        return {
          projectIdx: best.projectIdx,
          model,
          region,
          endpoint: `https://${region}-aiplatform.googleapis.com/v1/projects/${project.projectId}/locations/${region}/publishers/google/models/${model}:generateContent`,
          projectId: project.projectId,
          saJson: project.saJson,
        }
      }
    }
    const fallbackProject = this.projects[0]
    if (!fallbackProject) throw new Error('No Vertex AI projects configured.')
    const fallbackTier = (MODEL_TIERS[tier] || MODEL_TIERS.STANDARD)!;
    const fallbackRegion = TTS_REGIONS[0] || 'us-central1'
    await this.incrementCounter(fallbackProject, 0, fallbackRegion, fallbackTier.model)
    return {
      projectIdx: 0,
      model: fallbackTier.model,
      region: fallbackRegion,
      endpoint: `https://${fallbackRegion}-aiplatform.googleapis.com/v1/projects/${fallbackProject.projectId}/locations/${fallbackRegion}/publishers/google/models/${fallbackTier.model}:generateContent`,
      projectId: fallbackProject.projectId,
      saJson: fallbackProject.saJson,
    }
  }

  async onRoute429(plan: TtsRoutePlan): Promise<void> {
    const blockKey = `${KV_BLOCK_PREFIX}${plan.projectIdx}:${plan.region}:${plan.model}`
    await this.kv.put(blockKey, '1', { expirationTtl: KV_BLOCK_TTL })
  }

  async getAccessToken(saJson: string, cacheKey: string): Promise<string> {
    const cached = await this.kv.get(cacheKey)
    if (cached) return cached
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
    await this.kv.put(cacheKey, data.access_token, { expirationTtl: TOKEN_CACHE_TTL })
    return data.access_token
  }

  private async incrementCounter(project: VertexProjectConfig, projectIdx: number, region: string, model: string): Promise<void> {
    const key = `${KV_USAGE_PREFIX}${projectIdx}:${region}:${model}`
    const currentStr = await this.kv.get(key)
    const current = parseInt(currentStr || '0', 10)
    await this.kv.put(key, String(current + 1), { expirationTtl: KV_COUNTER_TTL })
  }
}
