import { R2_BUCKET_NAME, isR2Configured, r2Client } from '../../lib/r2';
import { readStreamToUint8Array } from '../bytes';

export const readLegacyReaderObject = async (
  objectKey: string,
): Promise<{ body: Uint8Array; contentType: string } | null> => {
  const safeKey = String(objectKey || '').trim();
  if (!safeKey || !isR2Configured) {
    return null;
  }

  try {
    const response = await r2Client.send({
      Bucket: R2_BUCKET_NAME,
      Key: safeKey,
    } as never) as { Body?: AsyncIterable<Uint8Array> | null; ContentType?: string } | undefined;
    if (!response || !response.Body) {
      return null;
    }
    return {
      body: await readStreamToUint8Array(response.Body as AsyncIterable<Uint8Array>),
      contentType: response.ContentType || 'application/octet-stream',
    };
  } catch {
    return null;
  }
};
