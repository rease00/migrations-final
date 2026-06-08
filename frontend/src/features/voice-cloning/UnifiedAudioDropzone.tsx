import React, { useId, useRef, useState } from 'react';
import { FileAudio, UploadCloud, Trash2, Replace } from 'lucide-react';
import { formatFileSize } from './voiceCloneUtils';

interface UnifiedAudioDropzoneProps {
  accept?: string;
  disabled?: boolean;
  file: File | null;
  previewUrl: string | null;
  label: string;
  hint: string;
  dragLabel?: string;
  className?: string;
  tone?: 'source' | 'output' | 'stem';
  chipLabel?: string;
  meta?: string | null;
  onFilesSelected: (files: File[]) => void;
}

export const UnifiedAudioDropzone: React.FC<UnifiedAudioDropzoneProps> = ({
  accept,
  disabled = false,
  file,
  previewUrl,
  label,
  hint,
  dragLabel = 'Drop to upload',
  className = '',
  tone = 'source',
  chipLabel = 'Source',
  meta,
  onFilesSelected,
}) => {
  const [isDragActive, setIsDragActive] = useState(false);
  const inputId = useId();
  const inputLabelId = useId();
  const hintId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (disabled) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    inputRef.current?.click();
  };

  const handleFiles = (list: FileList | null): void => {
    if (!list || disabled) return;
    const incoming = Array.from(list);
    if (incoming.length === 0) return;
    const firstFile = incoming[0];
    if (firstFile) {
      onFilesSelected([firstFile]);
    }
  };

  const handleDragOver = (event: React.DragEvent): void => {
    if (disabled) return;
    event.preventDefault();
    setIsDragActive(true);
  };

  const handleDragEnter = (event: React.DragEvent): void => {
    if (disabled) return;
    event.preventDefault();
    setIsDragActive(true);
  };

  const handleDragLeave = (event: React.DragEvent): void => {
    if (disabled) return;
    event.preventDefault();
    const related = event.relatedTarget as Node | null;
    if (!related || !event.currentTarget.contains(related)) {
      setIsDragActive(false);
    }
  };

  const handleDrop = (event: React.DragEvent): void => {
    if (disabled) return;
    event.preventDefault();
    setIsDragActive(false);
    handleFiles(event.dataTransfer?.files || null);
  };

  const clearFile = (event: React.MouseEvent): void => {
    event.stopPropagation();
    if (disabled) return;
    onFilesSelected([]);
  };

  const replaceFile = (event: React.MouseEvent): void => {
    event.stopPropagation();
    if (disabled) return;
    inputRef.current?.click();
  };

  return (
    <div className={`relative ${className}`}>
      {/* Hidden input field required for file picker dialog and smoke tests */}
      <label id={inputLabelId} htmlFor={inputId} className="sr-only">
        {label}
      </label>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accept}
        onChange={(event) => {
          handleFiles(event.currentTarget.files);
          event.currentTarget.value = '';
        }}
        aria-labelledby={inputLabelId}
        aria-describedby={hintId}
        aria-required="true"
        aria-disabled={disabled}
        tabIndex={-1}
        className="hidden"
        disabled={disabled}
      />

      {file ? (
        <div
          onDragOver={handleDragOver}
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`vf-voice-clone-player vf-voice-clone-player--${tone} relative overflow-hidden transition-all duration-300 ${
            isDragActive ? 'border-indigo-400/80 ring-2 ring-indigo-400/20' : ''
          }`}
        >
          {/* Interactive Drag-to-Replace Overlay */}
          {isDragActive && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-950/85 backdrop-blur-xs text-indigo-400 pointer-events-none transition-all duration-200">
              <UploadCloud className="animate-bounce mb-1 h-5 w-5 sm:h-6 sm:w-6" />
              <span className="text-xs sm:text-xs font-bold tracking-wide uppercase">{dragLabel}</span>
            </div>
          )}

          <div className="vf-voice-clone-player__header items-center">
            <div className="vf-voice-clone-player__copy min-w-0 flex-1">
              <div className="vf-voice-clone-preview-label text-xs sm:text-xs md:text-xs tracking-wider text-slate-400 font-bold uppercase">{label}</div>
              <div className="vf-voice-clone-preview-name text-xs sm:text-[12px] md:text-[13px] font-bold text-slate-100 truncate mt-0.5 sm:mt-1 flex items-center gap-1 sm:gap-1.5" title={file.name}>
                <FileAudio className="text-indigo-400 shrink-0 h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span className="truncate">{file.name}</span>
              </div>
              <div className="vf-voice-clone-player__meta text-xs sm:text-xs md:text-xs text-slate-400 mt-0.5">{meta || formatFileSize(file)}</div>
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 ml-2">
              {chipLabel && (
                <span className="vf-voice-clone-player__chip px-1.5 py-0.5 sm:px-2 text-xs sm:text-xs md:text-xs font-extrabold uppercase tracking-wider">
                  {chipLabel}
                </span>
              )}
              <button
                type="button"
                disabled={disabled}
                onClick={replaceFile}
                className="flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-lg border border-slate-700/50 bg-slate-800/40 text-slate-300 hover:bg-slate-800 hover:text-white transition disabled:opacity-50"
                title="Replace file"
                aria-label="Replace file"
              >
                <Replace aria-hidden="true" className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={clearFile}
                className="flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-lg border border-rose-900/30 bg-rose-950/30 text-rose-300 hover:bg-rose-900/40 hover:text-rose-200 transition disabled:opacity-50"
                title="Remove file"
                aria-label="Remove file"
              >
                <Trash2 aria-hidden="true" className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              </button>
            </div>
          </div>

          {previewUrl && (
            <div className="vf-voice-clone-player__media mt-1.5 sm:mt-2">
              <audio
                className="vf-voice-clone-player__audio"
                controls
                controlsList="nodownload noplaybackrate noremoteplayback"
                preload="metadata"
                src={previewUrl}
                aria-label={`${label} preview`}
              />
            </div>
          )}
        </div>
      ) : (
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          aria-describedby={hintId}
          aria-disabled={disabled}
          onClick={() => {
            if (disabled) return;
            inputRef.current?.click();
          }}
          onKeyDown={handleKeyDown}
          onDragOver={handleDragOver}
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`vf-upload-dropzone relative overflow-hidden rounded-xl border-2 border-dashed px-2 py-4 sm:px-3 sm:py-6 md:py-8 text-center transition-[background-color,border-color,color,box-shadow,transform,opacity,filter] focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 ${
            isDragActive
              ? 'vf-upload-dropzone--active border-indigo-400 bg-indigo-50/70'
              : ''
          } ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-white/5'}`}
        >
          <div className="space-y-1 sm:space-y-1.5">
            <UploadCloud
              className={`mx-auto h-5 w-5 sm:h-6 sm:w-6 md:h-7 md:w-7 vf-upload-dropzone__icon ${isDragActive ? 'animate-bounce' : ''}`}
            />
            <p className="text-xs sm:text-xs md:text-sm font-bold leading-snug vf-upload-dropzone__title">
              {isDragActive ? dragLabel : label}
            </p>
            <p 
              id={hintId} 
              className="text-xs sm:text-xs md:text-xs leading-normal max-w-[260px] sm:max-w-none mx-auto vf-upload-dropzone__hint"
            >
              {hint}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
