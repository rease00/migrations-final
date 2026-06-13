/**
 * TTS Storage Notice
 *
 * Displays the 7-day storage policy for TTS-generated audio files.
 * Required by legal compliance — generated audio is stored in Cloudflare R2
 * for a maximum of 7 days, after which it is automatically deleted by
 * lifecycle policy.
 *
 * This notice must be visible in:
 *  - TTS generation history
 *  - Audio download/preview pages
 *  - Studio workspace
 */

import { AlertTriangle, Clock, Info } from 'lucide-react';
import { TTS_STORAGE_DURATION_DAYS, TTS_STORAGE_NOTICE } from '@/lib/r2-native';

interface TtsStorageNoticeProps {
  /** Variant controls the visual style. */
  variant?: 'banner' | 'inline' | 'tooltip';
  /** Optional class name override. */
  className?: string;
  /** When the specific file expires (ISO 8601). Show countdown. */
  expiresAt?: string;
}

function getExpiresText(expiresAt?: string): string | null {
  if (!expiresAt) return null;
  const now = Date.now();
  const expiry = new Date(expiresAt).getTime();
  const remainingMs = expiry - now;

  if (remainingMs <= 0) return 'This file has expired and will be deleted shortly.';

  const remainingHours = Math.ceil(remainingMs / (1000 * 60 * 60));
  if (remainingHours < 24) return `Expires in ${remainingHours} hour${remainingHours === 1 ? '' : 's'}.`;

  const remainingDays = Math.ceil(remainingHours / 24);
  return `Expires in ${remainingDays} day${remainingDays === 1 ? '' : 's'}.`;
}

export function TtsStorageNotice({ variant = 'inline', className = '', expiresAt }: TtsStorageNoticeProps) {
  const expiresText = getExpiresText(expiresAt);

  if (variant === 'banner') {
    return (
      <div
        className={`
          flex items-start gap-3 rounded-lg border border-amber-500/20
          bg-amber-500/10 p-3 text-sm text-amber-200 ${className}
        `}
        role="alert"
        aria-live="polite"
      >
        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-medium text-amber-100">Storage Notice</p>
          <p className="text-amber-200/80">{TTS_STORAGE_NOTICE}</p>
          {expiresText && (
            <p className="text-amber-300/70 text-xs">{expiresText}</p>
          )}
        </div>
      </div>
    );
  }

  if (variant === 'tooltip') {
    return (
      <span
        className={`inline-flex items-center gap-1 text-xs text-vf-text-muted ${className}`}
        title={TTS_STORAGE_NOTICE}
      >
        <Info className="h-3 w-3" aria-hidden="true" />
        <span>Stored for {TTS_STORAGE_DURATION_DAYS} days</span>
      </span>
    );
  }

  // Default: inline
  return (
    <div className={`flex items-start gap-2 text-xs text-vf-text-muted ${className}`}>
      <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-400" aria-hidden="true" />
      <div>
        <p>{TTS_STORAGE_NOTICE}</p>
        {expiresText && <p className="text-amber-400/70 mt-0.5">{expiresText}</p>}
      </div>
    </div>
  );
}
