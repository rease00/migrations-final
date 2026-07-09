/**
 * Audio utilities extracted from watermark.ts.
 * SynthID (Google's free watermark) replaces custom DSP.
 * Spoken intro replaces audible brand tone for non-KYC users.
 */

/** No-op transcode — PCM is already in the desired format. */
export async function transcodePcmToMp3(pcmBuffer: ArrayBuffer): Promise<ArrayBuffer> {
  return pcmBuffer;
}

import type { WatermarkPayload } from './watermarkPayload';

/**
 * Analyze audio for forensic metadata.
 * SynthID detection will be added when Google provides the detection API.
 * Currently returns no metadata found (SynthID is embedded by Gemini automatically).
 */
export async function analyzeAudioForensics(
  buffer: ArrayBuffer
): Promise<{
  metadata: WatermarkPayload | null;
  fingerprintMatch: boolean;
  confidence: 'high' | 'medium' | 'low';
}> {
  // SynthID detection not yet available as standalone API.
  // Google maintains detection — check back for API access.
  return { metadata: null, fingerprintMatch: false, confidence: 'low' };
}