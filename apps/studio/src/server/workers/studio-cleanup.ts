export async function studioCleanup(env: any): Promise<{ deleted: number; checkedAt: string }> {
  const checkedAt = new Date().toISOString()
  let deleted = 0
  let cursor: string | undefined
  let iterations = 0
  const MAX_ITERATIONS = 100
  do {
    if (++iterations > MAX_ITERATIONS) break
    const listed = await env.AUDIO_BUCKET.list({
      prefix: 'audio/',
      cursor,
    })
    cursor = listed.truncated ? listed.cursor : undefined
    for (const obj of listed.objects) {
      if (!obj.key.includes('/studio/')) continue
      const expiresAt = obj.customMetadata?.expiresAt
      if (expiresAt && new Date(expiresAt).getTime() < Date.now()) {
        await env.AUDIO_BUCKET.delete(obj.key)
        deleted++
      }
    }
  } while (cursor)
  return { deleted, checkedAt }
}
