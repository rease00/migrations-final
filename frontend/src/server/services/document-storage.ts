import { retryWithBackoff } from '@/lib/r2-native'
import { invoicePdfKey, invoiceMetaKey, agreementPdfKey, kycDocumentKey, historyMetadataKey, studioAudioKey } from '@/shared/r2Keys'

export interface InvoiceData {
  id: string
  uid: string
  amount: number
  currency: string
  status: string
  pdfBuffer: ArrayBuffer
  createdAt: string
}

export interface AgreementData {
  uid: string
  type: 'terms' | 'privacy' | 'kyc'
  version: string
  pdfBuffer: ArrayBuffer
  signedAt: string
  ipAddress?: string
}

export interface HistoryMetadata {
  uid: string
  genId: string
  engine: string
  voice: string
  textHash: string
  charCount: number
  kycStatusAtGeneration: string
  createdAt: string
  expiresAt: string
}

/**
 * Default storage duration for invoice documents (7 years for tax compliance).
 * Set via INVOICE_RETENTION_DAYS env var or default 2555 days (7 years).
 */
const INVOICE_RETENTION_DAYS = Number(process.env.INVOICE_RETENTION_DAYS || 2555);

/**
 * Default storage duration for agreement documents (7 years for legal compliance).
 */
const AGREEMENT_RETENTION_DAYS = Number(process.env.AGREEMENT_RETENTION_DAYS || 2555);

/**
 * Default storage duration for KYC documents (5 years for regulatory compliance).
 */
const KYC_RETENTION_DAYS = Number(process.env.KYC_RETENTION_DAYS || 1825);

/**
 * Default storage duration for history metadata (30 days for privacy compliance).
 */
const HISTORY_RETENTION_DAYS = Number(process.env.HISTORY_RETENTION_DAYS || 30);

/** Build an ISO expiry date string from now + days. */
function expiresInDays(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

/** Build customMetadata for lifecycle management. */
function lifecycleMeta(base: Record<string, string>, retentionDays: number): Record<string, string> {
  return { ...base, expiresAt: expiresInDays(retentionDays) };
}

export async function storeInvoice(env: any, data: InvoiceData): Promise<string> {
  const pdfKey = invoicePdfKey(data.uid, data.id)
  const metaKey = invoiceMetaKey(data.uid, data.id)
  await retryWithBackoff(
    () => env.AUDIO_BUCKET.put(pdfKey, data.pdfBuffer, {
      httpMetadata: { contentType: 'application/pdf' },
      customMetadata: lifecycleMeta({
        uid: data.uid,
        amount: String(data.amount),
        currency: data.currency,
        status: data.status,
        createdAt: data.createdAt,
      }, INVOICE_RETENTION_DAYS),
    }),
    `storeInvoice:${pdfKey}`,
  )
  await retryWithBackoff(
    () => env.AUDIO_BUCKET.put(metaKey, JSON.stringify({
      id: data.id,
      uid: data.uid,
      amount: data.amount,
      currency: data.currency,
      status: data.status,
      createdAt: data.createdAt,
    }), {
      httpMetadata: { contentType: 'application/json' },
      customMetadata: lifecycleMeta({ type: 'invoice-meta' }, INVOICE_RETENTION_DAYS),
    }),
    `storeInvoice:${metaKey}`,
  )
  return pdfKey
}

export async function getInvoicePdf(env: any, uid: string, invoiceId: string): Promise<ArrayBuffer | null> {
  const key = invoicePdfKey(uid, invoiceId)
  const obj = await retryWithBackoff(
    () => env.AUDIO_BUCKET.get(key),
    `getInvoicePdf:${key}`,
  ) as any
  if (!obj) return null
  return obj.arrayBuffer()
}

export async function listUserInvoices(env: any, uid: string): Promise<string[]> {
  const keys: string[] = []
  let cursor: string | undefined
  do {
    const listed = await retryWithBackoff(
      () => env.AUDIO_BUCKET.list({ prefix: `v1/invoices/${uid}/`, cursor }),
      `listUserInvoices:${uid}`,
    ) as any
    if (!listed) break
    for (const obj of listed.objects) {
      if (obj.key.endsWith('.pdf')) {
        keys.push(obj.key)
      }
    }
    cursor = listed.truncated ? listed.cursor : undefined
  } while (cursor)
  return keys
}

export async function storeAgreement(env: any, data: AgreementData): Promise<string> {
  const timestamp = Date.now()
  const key = agreementPdfKey(data.uid, data.type, data.version, timestamp)
  await retryWithBackoff(
    () => env.AUDIO_BUCKET.put(key, data.pdfBuffer, {
      httpMetadata: { contentType: 'application/pdf' },
      customMetadata: lifecycleMeta({
        uid: data.uid,
        type: data.type,
        version: data.version,
        signedAt: data.signedAt,
        ...(data.ipAddress ? { ipAddress: data.ipAddress } : {}),
      }, AGREEMENT_RETENTION_DAYS),
    }),
    `storeAgreement:${key}`,
  )
  return key
}

export async function getAgreementPdf(env: any, uid: string, type: string): Promise<ArrayBuffer | null> {
  let latest: ArrayBuffer | null = null
  let latestTs = 0
  let cursor: string | undefined
  do {
    const listed = await retryWithBackoff(
      () => env.AUDIO_BUCKET.list({ prefix: `v1/agreements/${uid}/${type}_`, cursor }),
      `getAgreementPdf:list:${uid}:${type}`,
    ) as any
    if (!listed) break
    for (const obj of listed.objects) {
      const tsStr = obj.key.split('_').pop()?.replace('.pdf', '') || '0'
      const ts = parseInt(tsStr, 10)
      if (ts > latestTs) {
        latestTs = ts
        const item = await retryWithBackoff(
          () => env.AUDIO_BUCKET.get(obj.key),
          `getAgreementPdf:get:${obj.key}`,
        ) as any
        if (item) latest = await item.arrayBuffer()
      }
    }
    cursor = listed.truncated ? listed.cursor : undefined
  } while (cursor)
  return latest
}

export async function storeKycDocument(env: any, uid: string, docType: string, buffer: ArrayBuffer, ext: string): Promise<string> {
  const timestamp = Date.now()
  const key = kycDocumentKey(uid, docType, timestamp, ext)
  await retryWithBackoff(
    () => env.AUDIO_BUCKET.put(key, buffer, {
      httpMetadata: { contentType: ext === 'pdf' ? 'application/pdf' : `image/${ext}` },
      customMetadata: lifecycleMeta({ uid, docType, uploadedAt: new Date().toISOString() }, KYC_RETENTION_DAYS),
    }),
    `storeKycDocument:${key}`,
  )
  return key
}

export async function getKycDocument(env: any, uid: string, docId: string): Promise<ArrayBuffer | null> {
  let cursor: string | undefined
  do {
    const listed = await retryWithBackoff(
      () => env.AUDIO_BUCKET.list({ prefix: `v1/kyc/${uid}/`, cursor }),
      `getKycDocument:list:${uid}`,
    ) as any
    if (!listed) break
    for (const obj of listed.objects) {
      if (obj.key.includes(docId)) {
        const item = await retryWithBackoff(
          () => env.AUDIO_BUCKET.get(obj.key),
          `getKycDocument:get:${obj.key}`,
        ) as any
        if (item) return item.arrayBuffer()
      }
    }
    cursor = listed.truncated ? listed.cursor : undefined
  } while (cursor)
  return null
}

export async function storeHistoryMetadata(env: any, uid: string, genId: string, meta: HistoryMetadata): Promise<void> {
  const key = historyMetadataKey(uid, genId)
  await retryWithBackoff(
    () => env.AUDIO_BUCKET.put(key, JSON.stringify(meta), {
      httpMetadata: { contentType: 'application/json' },
      customMetadata: lifecycleMeta({ uid, genId, createdAt: meta.createdAt }, HISTORY_RETENTION_DAYS),
    }),
    `storeHistoryMetadata:${key}`,
  )
}

export async function deleteHistoryMetadata(env: any, uid: string, genId: string): Promise<void> {
  const key = historyMetadataKey(uid, genId)
  await retryWithBackoff(
    () => env.AUDIO_BUCKET.delete(key),
    `deleteHistoryMetadata:${key}`,
    false,
  )
}

export async function downloadHistoryAudio(env: any, uid: string, genId: string): Promise<{ buffer: ArrayBuffer; format: string } | null> {
  const key = studioAudioKey(uid, genId)
  const obj = await retryWithBackoff(
    () => env.AUDIO_BUCKET.get(key),
    `downloadHistoryAudio:${key}`,
  ) as any
  if (!obj) return null
  const buffer = await obj.arrayBuffer()
  const contentType = obj.httpMetadata?.contentType || 'audio/wav'
  const format = contentType.includes('mp3') || contentType.includes('mpeg') ? 'mp3' : 'wav'
  return { buffer, format }
}
