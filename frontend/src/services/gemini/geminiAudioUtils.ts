import { resolveApiBaseUrl } from '@/shared/api/config';
import { extractAudioFromVideo as gatewayExtractAudioFromVideo } from '@/shared/api/gatewayClient';
import { concatenateAudioBuffersInWorker, audioBufferToWavInWorker, decodeAudio } from "../audioWorkerService";
import { canExtractClientSide, extractAudioClientSide } from '@/services/clientAudioExtractor';

const resolveMediaBackendBaseUrl = (baseUrl?: string): string => {
  return resolveApiBaseUrl(baseUrl || '/api/v1');
};

// --- VALID GEMINI VOICES ---
export const VALID_VOICE_NAMES = [
  "achernar", "achird", "algenib", "algieba", "alnilam", "aoede", "autonoe", 
  "callirrhoe", "charon", "despina", "enceladus", "erinome", "fenrir", "gacrux", 
  "iapetus", "kore", "laomedeia", "leda", "orus", "puck", "pulcherrima", 
  "rasalgethi", "sadachbia", "sadaltager", "schedar", "sulafat", "umbriel", 
  "vindemiatrix", "zephyr", "zubenelgenubi"
];

// Singleton AudioContext - Lazy Initialization
let audioContextInstance: AudioContext | null = null;

export function getAudioContext(): AudioContext {
  if (!audioContextInstance || audioContextInstance.state === 'closed') {
    try {
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      audioContextInstance = new AudioContext();
    } catch (e) {
      console.error("AudioContext not supported", e);
      throw new Error("Audio playback is not supported in this browser.");
    }
  }
  
  // Attempt to resume if suspended (browser policy)
  if (audioContextInstance.state === 'suspended') {
    audioContextInstance.resume().catch(err => { // kept for prod error visibility
      console.warn("Auto-resume AudioContext:", err);
    });
  }
  
  return audioContextInstance;
}

// Helper to parse API error message nicely
export function cleanErrorMessage(error: unknown): string {
  let msg = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(msg);
    if (parsed.error && parsed.error.message) msg = parsed.error.message;
  } catch (parseError) {
    // kept for prod error visibility
    console.warn("JSON parse in cleanErrorMessage failed:", parseError);
  }
  
  const lowerMsg = msg.toLowerCase();
  if (lowerMsg.includes('429') || lowerMsg.includes('quota') || lowerMsg.includes('resource_exhausted') || lowerMsg.includes('resource exhausted')) {
    return "Usage limit exceeded. Please check your API keys in settings.";
  }
  if (lowerMsg.includes('503') || lowerMsg.includes('overloaded')) {
    return "AI Service is currently overloaded. Please retry.";
  }
  if (
    lowerMsg.includes('is not found for api version') ||
    lowerMsg.includes('not supported for generatecontent') ||
    lowerMsg.includes('call listmodels')
  ) {
    return "Gemini model is unavailable/deprecated for this API version. Retry now (defaults updated) or check model access in your Google AI project.";
  }
  if (
    lowerMsg.includes('only supports text output') ||
    lowerMsg.includes('response modalities') ||
    lowerMsg.includes('audio output')
  ) {
    return "Selected Gemini model is text-only. Switch to a Gemini TTS model (for example gemini-2.5-flash-preview-tts).";
  }
  if (lowerMsg.includes('fetch failed') || lowerMsg.includes('network request failed')) {
    return "Network Error: Could not connect to the AI service or Backend. Check your internet or Colab URL.";
  }
  if (lowerMsg.includes('502') || lowerMsg.includes('504')) {
    return "Gateway Error: The backend (Colab/Ngrok) is unreachable or timing out.";
  }
  if (msg.length > 200) return msg.substring(0, 200) + "...";
  return msg;
}

// Helper to extract JSON from LLM response
export function extractJSON(text: string): unknown {
  try {
    let cleanText = text.replace(/```json/g, '').replace(/```/g, '').trim();
    const start = cleanText.indexOf('{');
    const end = cleanText.lastIndexOf('}');
    if (start !== -1 && end !== -1) {
      const jsonStr = cleanText.substring(start, end + 1);
      return JSON.parse(jsonStr);
    }
  } catch (e) {
    // kept for prod error visibility
    console.warn("JSON Extraction failed", e);
  }
  return null;
}

// Helper to decode base64
function decode(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

export async function arrayBufferToBase64(buffer: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 8192;
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + chunkSize, bytes.byteLength)));
  }
  return btoa(binary);
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  return arrayBufferToBase64(buffer);
}

// Helper for raw PCM
function pcm16ToAudioBuffer(
  int16Data: Int16Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number
): AudioBuffer {
  if (int16Data.length === 0) {
    return ctx.createBuffer(1, sampleRate, sampleRate);
  }
  
  const frameCount = int16Data.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);
  
  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = (int16Data[i * numChannels + channel] ?? 0) / 32768.0;
    }
  }
  
  return buffer;
}

// Helper to fetch audio from URL and decode
export async function fetchAudioBuffer(url: string): Promise<AudioBuffer> {
  const ctx = getAudioContext();
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const arrayBuffer = await response.arrayBuffer();
    if (!arrayBuffer.byteLength) throw new Error("Empty audio response");
    // Offload decodeAudioData to the worker — avoids 10-50ms main-thread blocking
    const { channels, sampleRate } = await decodeAudio(arrayBuffer);
    // Reconstruct AudioBuffer on main thread (copyToChannel is near-zero cost)
    const buffer = ctx.createBuffer(channels.length, channels[0]!.length, sampleRate);
    for (let i = 0; i < channels.length; i++) {
      buffer.copyToChannel(channels[i]!, i);
    }
    return buffer;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to decode audio from ${url}: ${message}`);
  }
}

// Helper to concatenate AudioBuffers
export async function concatenateAudioBuffers(ctx: AudioContext, buffers: AudioBuffer[]): Promise<AudioBuffer> {
  return concatenateAudioBuffersInWorker(ctx, buffers);
}

export async function audioBufferToWav(buffer: AudioBuffer): Promise<Blob> {
  return audioBufferToWavInWorker(buffer);
}

export const extractAudioFromVideo = async (videoFile: File, backendUrl?: string): Promise<Blob> => {
  // Try client-side extraction first (no upload needed)
  if (canExtractClientSide(videoFile)) {
    try {
      const result = await extractAudioClientSide(videoFile);
      console.debug('[GeminiAudio] Client-side extraction succeeded:', result.durationMs, 'ms');
      return result.blob;
    } catch (err) {
      console.warn('[GeminiAudio] Client-side failed, falling back to server:', err);
      // Fall through to server-side
    }
  }

  // Server-side fallback
  const baseUrl = backendUrl || resolveMediaBackendBaseUrl();

  try {
    const audioBlob = await gatewayExtractAudioFromVideo(videoFile, {
      baseUrl,
    });
    if (!audioBlob.size) {
      throw new Error("Extracted audio is empty.");
    }
    return audioBlob;
  } catch (error: unknown) {
    const maybeHttp = error as { status?: number; detail?: string };
    if (maybeHttp?.status === 401 || maybeHttp?.status === 403) {
      throw new Error("Authentication failed while extracting audio. Sign in again and retry.");
    }
    if (maybeHttp?.status === 413) {
      throw new Error("Video file is too large. Maximum 500MB.");
    }
    if (maybeHttp?.status === 400) {
      const detail = String(maybeHttp?.detail || '').trim();
      throw new Error(`Invalid video format${detail ? `: ${detail}` : ''}`);
    }
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Unable to extract audio from video: ${message}`);
  }
};