export async function cleanupExpiredObjects(env: any): Promise<{ deleted: number; checkedAt: string }> {
  const checkedAt = new Date().toISOString()
  let deleted = 0
  let cursor: string | undefined
  do {
    const listed = await env.AUDIO_BUCKET.list({
      prefix: 'audio/',
      cursor,
    })
    cursor = listed.truncated ? listed.cursor : undefined
    for (const obj of listed.objects) {
      const expiresAt = obj.customMetadata?.expiresAt
      if (expiresAt && new Date(expiresAt).getTime() < Date.now()) {
        await env.AUDIO_BUCKET.delete(obj.key)
        deleted++
      }
    }
  } while (cursor)
  return { deleted, checkedAt }
}

export async function moveToPublished(
  env: any, uid: string, bookId: string, chapterId: string, audioKey: string
): Promise<string> {
  const publishedKey = `books/${bookId}/chapters/${chapterId}_audio.wav`
  const sourceObj = await env.AUDIO_BUCKET.get(audioKey)
  if (!sourceObj) throw new Error('Source audio not found in R2.')
  await env.AUDIO_BUCKET.put(publishedKey, sourceObj.body, {
    httpMetadata: sourceObj.httpMetadata,
    customMetadata: {
      ...sourceObj.customMetadata,
      uid,
      publishedAt: new Date().toISOString(),
    },
  })
  await env.AUDIO_BUCKET.delete(audioKey)
  return publishedKey
}

export async function deleteDraftAudio(
  env: any, uid: string, bookId: string, chapterId: string
): Promise<void> {
  const key = `audio/${uid}/novel/draft/${bookId}/${chapterId}.wav`
  await env.AUDIO_BUCKET.delete(key)
}

/**
 * Store a billing receipt in the BILLING_RECEIPTS R2 bucket.
 * Receipts are stored under `receipts/{uid}/{stripeSessionId}.json`
 * and kept for compliance (no automatic expiry).
 */
export async function storeBillingReceipt(
  env: any,
  uid: string,
  sessionId: string,
  receipt: Record<string, unknown>,
): Promise<string> {
  const key = `receipts/${uid}/${sessionId}.json`
  const bucket = (env as Record<string, unknown>).BILLING_RECEIPTS as
    | { put: (key: string, body: string, opts?: { customMetadata?: Record<string, string> }) => Promise<unknown> }
    | undefined
  if (!bucket) {
    console.warn('[r2-lifecycle] BILLING_RECEIPTS bucket not bound — receipt not persisted')
    return key
  }
  await bucket.put(key, JSON.stringify(receipt, null, 2), {
    customMetadata: {
      uid,
      sessionId,
      storedAt: new Date().toISOString(),
      contentType: 'application/json',
    },
  })
  return key
}
