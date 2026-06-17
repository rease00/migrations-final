import { resolveApiBaseUrl } from '@/shared/api/config';
import { extractAudioFromVideo as gatewayExtractAudioFromVideo } from '@/shared/api/gatewayClient';
import { canExtractClientSide, extractAudioClientSide } from '@/services/clientAudioExtractor';

const resolveMediaBackendBaseUrl = (backendUrl?: string): string => resolveApiBaseUrl(backendUrl);

export const extractAudioFromVideo = async (videoFile: File, backendUrl?: string): Promise<Blob> => {
  // Try client-side extraction first (no upload needed)
  if (canExtractClientSide(videoFile)) {
    try {
      const result = await extractAudioClientSide(videoFile);
      console.debug('[AudioExtract] Client-side extraction succeeded:', result.durationMs, 'ms');
      return result.blob;
    } catch (err) {
      console.warn('[AudioExtract] Client-side failed, falling back to server:', err);
      // Fall through to server-side
    }
  }

  // Server-side fallback
  const baseUrl = resolveMediaBackendBaseUrl(backendUrl);

  try {
    const audioBlob = await gatewayExtractAudioFromVideo(videoFile, {
      baseUrl,
    });
    if (!audioBlob.size) {
      throw new Error('Extracted audio is empty.');
    }
    return audioBlob;
  } catch (error: unknown) {
    const maybeHttp = error as { status?: number; detail?: string };
    if (maybeHttp?.status === 401 || maybeHttp?.status === 403) {
      throw new Error('Authentication failed while extracting audio. Sign in again and retry.');
    }
    if (maybeHttp?.status === 413) {
      throw new Error('Video file is too large. Maximum 500MB.');
    }
    if (maybeHttp?.status === 400) {
      const detail = String(maybeHttp?.detail || '').trim();
      throw new Error(`Invalid video format${detail ? `: ${detail}` : ''}`);
    }
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Unable to extract audio from video: ${message}`);
  }
};
