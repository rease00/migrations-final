/**
 * Client-Side Audio Extraction — uses built-in browser APIs to extract
 * audio from video files without uploading to server.
 *
 * Browser APIs used:
 * - URL.createObjectURL() → <video> element (via globalStreamPool)
 * - AudioContext.createMediaElementSource() for audio routing
 * - MediaRecorder to capture the audio stream
 *
 * Falls back to server-side extraction if browser APIs are unavailable.
 */
import { globalStreamPool } from '@/shared/audio/streamUrlPool';

interface ExtractionResult {
  blob: Blob;
  durationMs: number;
  format: string;
  sampleRate: number;
}

const SUPPORTED_VIDEO_TYPES = [
  'video/mp4',
  'video/webm',
  'video/ogg',
  'video/quicktime',  // .mov
  'video/x-msvideo',  // .avi
];

const SUPPORTED_AUDIO_OUTPUTS = [
  'audio/wav',
  'audio/mpeg',
  'audio/ogg',
];

export function canExtractClientSide(file: File): boolean {
  // Need: AudioContext + MediaRecorder + createObjectURL
  const hasAudioContext = typeof AudioContext !== 'undefined'
    || typeof (window as any).webkitAudioContext !== 'undefined';
  const hasMediaRecorder = typeof MediaRecorder !== 'undefined';
  const isVideo = SUPPORTED_VIDEO_TYPES.includes(file.type);

  return hasAudioContext && hasMediaRecorder && isVideo;
}

export async function extractAudioClientSide(
  file: File,
  outputFormat: 'audio/wav' | 'audio/mpeg' = 'audio/wav',
  targetSampleRate = 24000
): Promise<ExtractionResult> {

  return new Promise((resolve, reject) => {
    // Create video element
    const video = document.createElement('video');
    video.src = globalStreamPool.acquire(file, `audio-extract:${file.name}`);
    video.crossOrigin = 'anonymous';
    video.muted = true;

    let objectUrl: string | null = video.src;

    const cleanup = () => {
      if (objectUrl) {
        globalStreamPool.revoke(objectUrl);
        objectUrl = null;
      }
      video.remove();
    };

    video.onloadedmetadata = () => {
      const durationMs = video.duration * 1000;

      // Set up audio pipeline
      const AudioContextClass = AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioContextClass({ sampleRate: targetSampleRate });

      try {
        const source = ctx.createMediaElementSource(video);
        const dest = ctx.createMediaStreamDestination();
        source.connect(dest);

        // Start video playback (audio only)
        const chunks: Blob[] = [];
        const recorder = new MediaRecorder(dest.stream, {
          mimeType: MediaRecorder.isTypeSupported(outputFormat)
            ? outputFormat
            : 'audio/webm;codecs=opus',
        });

        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunks.push(e.data);
        };

        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: outputFormat });
          ctx.close();
          cleanup();
          resolve({
            blob,
            durationMs: Math.round(durationMs),
            format: outputFormat,
            sampleRate: targetSampleRate,
          });
        };

        recorder.onerror = () => {
          ctx.close();
          cleanup();
          reject(new Error('MediaRecorder error during audio extraction'));
        };

        // Start recording
        recorder.start(100); // collect data every 100ms
        video.play().catch(err => {
          recorder.stop();
          reject(new Error(`Failed to play video: ${err.message}`));
        });

        // Stop when video ends
        video.onended = () => {
          if (recorder.state !== 'inactive') {
            recorder.stop();
          }
        };

      } catch (err) {
        ctx.close();
        cleanup();
        reject(err);
      }
    };

    video.onerror = () => {
      cleanup();
      reject(new Error('Failed to load video file'));
    };
  });
}

/**
 * Check if client-side extraction is feasible.
 * Returns null if supported, or an error message explaining why not.
 */
export function checkExtractionSupport(): string | null {
  if (typeof AudioContext === 'undefined' && typeof (window as any).webkitAudioContext === 'undefined') {
    return 'AudioContext not available';
  }
  if (typeof MediaRecorder === 'undefined') {
    return 'MediaRecorder not available';
  }
  return null; // supported
}
