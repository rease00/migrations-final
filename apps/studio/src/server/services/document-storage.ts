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

export async function storeInvoice(env: any, data: InvoiceData): Promise<string> {
  const pdfKey = `invoices/${data.uid}/${data.id}.pdf`
  const metaKey = `invoices/${data.uid}/${data.id}_metadata.json`
  await env.AUDIO_BUCKET.put(pdfKey, data.pdfBuffer, {
    httpMetadata: { contentType: 'application/pdf' },
    customMetadata: {
      uid: data.uid,
      amount: String(data.amount),
      currency: data.currency,
      status: data.status,
      createdAt: data.createdAt,
    },
  })
  await env.AUDIO_BUCKET.put(metaKey, JSON.stringify({
    id: data.id,
    uid: data.uid,
    amount: data.amount,
    currency: data.currency,
    status: data.status,
    createdAt: data.createdAt,
  }), { httpMetadata: { contentType: 'application/json' } })
  return pdfKey
}

export async function getInvoicePdf(env: any, uid: string, invoiceId: string): Promise<ArrayBuffer | null> {
  const key = `invoices/${uid}/${invoiceId}.pdf`
  const obj = await env.AUDIO_BUCKET.get(key)
  if (!obj) return null
  return obj.arrayBuffer()
}

export async function listUserInvoices(env: any, uid: string): Promise<string[]> {
  const keys: string[] = []
  let cursor: string | undefined
  do {
    const listed = await env.AUDIO_BUCKET.list({ prefix: `invoices/${uid}/`, cursor })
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
  const key = `agreements/${data.uid}/${data.type}_${data.version}_${timestamp}.pdf`
  await env.AUDIO_BUCKET.put(key, data.pdfBuffer, {
    httpMetadata: { contentType: 'application/pdf' },
    customMetadata: {
      uid: data.uid,
      type: data.type,
      version: data.version,
      signedAt: data.signedAt,
      ...(data.ipAddress ? { ipAddress: data.ipAddress } : {}),
    },
  })
  return key
}

export async function getAgreementPdf(env: any, uid: string, type: string): Promise<ArrayBuffer | null> {
  let latest: ArrayBuffer | null = null
  let latestTs = 0
  let cursor: string | undefined
  do {
    const listed = await env.AUDIO_BUCKET.list({ prefix: `agreements/${uid}/${type}_`, cursor })
    for (const obj of listed.objects) {
      const tsStr = obj.key.split('_').pop()?.replace('.pdf', '') || '0'
      const ts = parseInt(tsStr, 10)
      if (ts > latestTs) {
        latestTs = ts
        const item = await env.AUDIO_BUCKET.get(obj.key)
        if (item) latest = await item.arrayBuffer()
      }
    }
    cursor = listed.truncated ? listed.cursor : undefined
  } while (cursor)
  return latest
}

export async function storeKycDocument(env: any, uid: string, docType: string, buffer: ArrayBuffer, ext: string): Promise<string> {
  const timestamp = Date.now()
  const key = `kyc/${uid}/${docType}_${timestamp}.${ext}`
  await env.AUDIO_BUCKET.put(key, buffer, {
    httpMetadata: { contentType: ext === 'pdf' ? 'application/pdf' : `image/${ext}` },
    customMetadata: { uid, docType, uploadedAt: new Date().toISOString() },
  })
  return key
}

export async function getKycDocument(env: any, uid: string, docId: string): Promise<ArrayBuffer | null> {
  let cursor: string | undefined
  do {
    const listed = await env.AUDIO_BUCKET.list({ prefix: `kyc/${uid}/`, cursor })
    for (const obj of listed.objects) {
      if (obj.key.includes(docId)) {
        const item = await env.AUDIO_BUCKET.get(obj.key)
        if (item) return item.arrayBuffer()
      }
    }
    cursor = listed.truncated ? listed.cursor : undefined
  } while (cursor)
  return null
}

export async function storeHistoryMetadata(env: any, uid: string, genId: string, meta: HistoryMetadata): Promise<void> {
  const key = `history/${uid}/${genId}.json`
  await env.AUDIO_BUCKET.put(key, JSON.stringify(meta), {
    httpMetadata: { contentType: 'application/json' },
    customMetadata: { uid, genId, createdAt: meta.createdAt, expiresAt: meta.expiresAt },
  })
}

export async function deleteHistoryMetadata(env: any, uid: string, genId: string): Promise<void> {
  const key = `history/${uid}/${genId}.json`
  await env.AUDIO_BUCKET.delete(key)
}

export async function downloadHistoryAudio(env: any, uid: string, genId: string): Promise<{ buffer: ArrayBuffer; format: string } | null> {
  const key = `audio/${uid}/studio/${genId}.wav`
  const obj = await env.AUDIO_BUCKET.get(key)
  if (!obj) return null
  const buffer = await obj.arrayBuffer()
  const contentType = obj.httpMetadata?.contentType || 'audio/wav'
  const format = contentType.includes('mp3') || contentType.includes('mpeg') ? 'mp3' : 'wav'
  return { buffer, format }
}
