import { useEffect, useState } from 'react';
import { getSharedAudioContext } from '../../../src/shared/audio/audioContext';
import { globalStreamPool } from '@/shared/audio/streamUrlPool';

export const toAudioFileName = (label: string, fallback: string): string => {
  const safeLabel = String(label || '').trim().replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '');
  return `${safeLabel || fallback}.wav`;
};

export const makeRequestId = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `vc_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
};

export const measureAudioDurationSec = async (file: File): Promise<number> => {
  try {
    const context = getSharedAudioContext();
    const bytes = await file.arrayBuffer();
    const audioBuffer = await context.decodeAudioData(bytes.slice(0));
    const duration = Number(audioBuffer?.duration || 0);
    if (Number.isFinite(duration) && duration > 0) {
      return Math.max(1, Math.ceil(duration));
    }
  } catch {
    // Fall back to the minimum billable unit when duration detection fails.
  }
  return 1;
};

export const measureAudioDurationSecPrecise = async (file: File): Promise<number> => {
  try {
    const context = getSharedAudioContext();
    const bytes = await file.arrayBuffer();
    const audioBuffer = await context.decodeAudioData(bytes.slice(0));
    const duration = Number(audioBuffer?.duration || 0);
    if (Number.isFinite(duration) && duration > 0) {
      return duration;
    }
  } catch {
    // Fall back to the minimum duration unit when duration detection fails.
  }
  return 1;
};

export const formatFileSize = (file: File | null): string => {
  if (!file) return 'No file selected';
  const sizeKb = Math.max(1, Math.round(file.size / 1024));
  return `${sizeKb.toLocaleString()} KB`;
};

export const formatDuration = (durationSec: number): string => {
  const safeDuration = Math.max(0, Number(durationSec || 0));
  const wholeSeconds = Math.round(safeDuration);
  const minutes = Math.floor(wholeSeconds / 60);
  const seconds = wholeSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};

export const formatBytes = (bytes: number): string => {
  const safeBytes = Math.max(0, Number(bytes || 0));
  if (safeBytes < 1024) return `${safeBytes} B`;
  const kb = safeBytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
};

export const deriveStemFileName = (artifactName: string | undefined, fallbackName: string): string => {
  const safeArtifactName = String(artifactName || '').trim();
  return safeArtifactName || fallbackName;
};

export const toStemFallbackBaseName = (inputName: string): string => {
  const safeName = String(inputName || '').trim();
  if (!safeName) return 'source-audio';
  const withoutExt = safeName.replace(/\.[^./\\]+$/, '').trim();
  return withoutExt || 'source-audio';
};

export const formatTrimSeconds = (seconds: number): string => {
  if (!Number.isFinite(seconds)) return '0';
  const rounded = Math.round(seconds * 1000) / 1000;
  return Number.isInteger(rounded)
    ? String(rounded)
    : String(rounded).replace(/0+$/, '').replace(/\.$/, '');
};

export const splitFileName = (fileName: string): { baseName: string; extension: string } => {
  const safeName = String(fileName || '').trim();
  if (!safeName) {
    return { baseName: 'audio', extension: '.wav' };
  }
  const dotIndex = safeName.lastIndexOf('.');
  if (dotIndex <= 0) {
    return { baseName: safeName, extension: '.wav' };
  }
  return {
    baseName: safeName.slice(0, dotIndex),
    extension: safeName.slice(dotIndex),
  };
};

export const formatTrimLabelForFileName = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'start';
  return `+${formatTrimSeconds(seconds)}s`;
};

export const buildTrimmedStemFileName = (fileName: string, trimStartSec: number, trimEndSec: number): string => {
  const { baseName, extension } = splitFileName(fileName);
  const label = `${formatTrimLabelForFileName(trimStartSec)}-${formatTrimLabelForFileName(trimEndSec)}`;
  return `${baseName}_trimmed_${label}${extension}`;
};

export const useFilePreviewUrl = (file: File | null): string => {
  const [previewUrl, setPreviewUrl] = useState('');

  useEffect(() => {
    if (!file) {
      setPreviewUrl('');
      return;
    }

    const objectUrl = globalStreamPool.acquire(file, `file-preview:${file.name}:${file.size}`);
    setPreviewUrl(objectUrl);

    return () => {
      globalStreamPool.release(objectUrl);
    };
  }, [file]);

  return previewUrl;
};
