import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FileUp, Loader2 } from 'lucide-react';
import { UploadDropzone } from './ui/UploadDropzone';
import { NovelImportExtractDiagnostics } from '../types';
import { extractNovelTextFromFile, splitImportedTextToChapters } from '../services/novelImportService';

export interface EditableImportChapter {
  id: string;
  title: string;
  text: string;
  sourceFileName?: string;
  index: number;
}

export interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  isPhone: boolean;
  selectedProjectId: string;
  onApplyImportChapters: (chapters: { title: string; text: string }[]) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  toNovelPublicError: (errorLike: unknown, fallback: string, context?: 'auth' | 'media' | 'runtime') => string;
}

const createLocalId = (prefix: 'import'): string =>
  `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const collapseWhitespace = (value: string): string => value.replace(/\s+/g, ' ').trim();
const sanitizeLabel = (value: string, fallback: string): string => {
  const cleaned = collapseWhitespace(String(value || '').replace(/[\\/:*?"<>|]/g, ''));
  return cleaned.slice(0, 120) || fallback;
};

export const ImportModal: React.FC<ImportModalProps> = ({
  isOpen,
  onClose,
  isPhone,
  selectedProjectId,
  onApplyImportChapters,
  onToast,
  toNovelPublicError,
}) => {
  const [importFiles, setImportFiles] = useState<File[]>([]);
  const [importRawText, setImportRawText] = useState('');
  const [importDiagnostics, setImportDiagnostics] = useState<NovelImportExtractDiagnostics | null>(null);
  const [, setImportWarnings] = useState<string[]>([]);
  const [importPreviewChapters, setImportPreviewChapters] = useState<EditableImportChapter[]>([]);
  const [isImportExtracting, setIsImportExtracting] = useState(false);
  const [isImportSplitting, setIsImportSplitting] = useState(false);

  const importModalRef = useRef<HTMLDivElement>(null);

  const resetImportState = useCallback(() => {
    setImportFiles([]);
    setImportRawText('');
    setImportWarnings([]);
    setImportDiagnostics(null);
    setImportPreviewChapters([]);
  }, []);

  const addImportFiles = useCallback((incoming: FileList | File[] | null | undefined): void => {
    if (!incoming) return;
    const next = Array.from(incoming);
    if (next.length === 0) return;
    setImportFiles((previous) => {
      const seen = new Set(previous.map((file) => `${file.name}::${file.size}::${file.lastModified}`));
      const merged = [...previous];
      next.forEach((file) => {
        const key = `${file.name}::${file.size}::${file.lastModified}`;
        if (seen.has(key)) return;
        seen.add(key);
        merged.push(file);
      });
      return merged;
    });
  }, []);

  const handleExtractImport = async (): Promise<void> => {
    if (importFiles.length === 0) return;
    setIsImportExtracting(true);
    try {
      const collectedRawText: string[] = [];
      const collectedWarnings: string[] = [];
      const collectedChapters: EditableImportChapter[] = [];
      let primaryDiagnostics: NovelImportExtractDiagnostics | null = null;

      setIsImportSplitting(true);
      for (const file of importFiles) {
        const extracted = await extractNovelTextFromFile(file, 'auto');
        if (!primaryDiagnostics) primaryDiagnostics = extracted.diagnostics;
        collectedWarnings.push(
          ...extracted.diagnostics.warnings.map((warning) => `${file.name}: ${warning}`)
        );
        collectedRawText.push(`\n\n===== ${file.name} =====\n${extracted.rawText}`);
        const split = await splitImportedTextToChapters(extracted.rawText, 'auto');
        collectedWarnings.push(
          ...split.warnings.map((warning) => `${file.name}: ${warning}`)
        );
        split.chapters.forEach((chapter, index) => {
          collectedChapters.push({
            ...chapter,
            id: createLocalId('import'),
            sourceFileName: file.name,
            index,
          });
        });
      }

      setImportRawText(collectedRawText.join('\n'));
      setImportDiagnostics(primaryDiagnostics);
      setImportWarnings(collectedWarnings);
      setImportPreviewChapters(collectedChapters);
      onToast(
        `Prepared ${collectedChapters.length} chapter(s) from ${importFiles.length} file(s).`,
        'success'
      );
    } catch (error: any) {
      onToast(`Import failed: ${toNovelPublicError(error, 'Import failed.')}`, 'error');
    } finally {
      setIsImportExtracting(false);
      setIsImportSplitting(false);
    }
  };

  const handleApply = (): void => {
    if (!selectedProjectId) return;
    const valid = importPreviewChapters.filter((chapter) => chapter.text.trim());
    if (valid.length === 0) return;
    onApplyImportChapters(valid.map((row) => ({
      title: sanitizeLabel(row.title || 'Chapter', 'Chapter'),
      text: row.text,
    })));
    resetImportState();
  };

  useEffect(() => {
    if (!isOpen) return;
    const modal = importModalRef.current;
    const previousActive = document.activeElement as HTMLElement | null;
    const focusableSelector = [
      'button:not([disabled])',
      '[href]',
      'input:not([disabled])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      '[tabindex]:not([tabindex="-1"])',
    ].join(',');
    const getFocusable = (): HTMLElement[] => {
      if (!modal) return [];
      return (Array.from(modal.querySelectorAll(focusableSelector)) as HTMLElement[])
        .filter((element) => element.offsetParent !== null);
    };
    const focusable = getFocusable();
    (focusable[0] || modal)?.focus();

    const onKeydown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        resetImportState();
        return;
      }
      if (event.key !== 'Tab') return;
      const current = getFocusable();
      if (current.length === 0) return;
      const first = current[0];
      const last = current[current.length - 1];
      if (!first || !last) return;
      const active = document.activeElement as HTMLElement | null;
      if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      }
    };
    window.addEventListener('keydown', onKeydown);
    return () => {
      window.removeEventListener('keydown', onKeydown);
      if (previousActive && typeof previousActive.focus === 'function') {
        previousActive.focus();
      }
    };
  }, [isOpen, onClose, resetImportState]);

  if (!isOpen) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex bg-black/60 backdrop-blur-sm ${isPhone ? 'items-stretch justify-stretch p-0' : 'items-center justify-center p-4'} lg:left-64 lg:p-6`}
      role="dialog"
      aria-modal="true"
      aria-label="Import novel files"
      onClick={(e) => { if (e.target === e.currentTarget) { onClose(); resetImportState(); } }}
    >
      <div
        ref={importModalRef}
        tabIndex={-1}
        className={`w-full border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] backdrop-blur-sm shadow-xl ${isPhone ? 'flex h-full max-w-none flex-col rounded-none border-x-0 border-y-0 p-4' : 'max-w-3xl rounded-2xl p-4'}`}
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold text-gray-800">Import Novel File(s)</h3>
          <button
            onClick={() => { onClose(); resetImportState(); }}
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-gray-200 px-4 text-sm font-semibold text-gray-600 hover:bg-gray-50"
            aria-label="Close import dialog"
          >
            Close
          </button>
        </div>
        
        <div className={isPhone ? 'min-h-0 flex-1 overflow-y-auto pr-1' : ''}>
          <div className="mb-2">
            <UploadDropzone
              accept=".txt,.pdf,.png,.jpg,.jpeg,.webp"
              multiple
              files={importFiles}
              onFilesSelected={(incoming) => addImportFiles(incoming)}
              label="Drag and drop files here"
              hint="TXT, PDF, PNG, JPG, JPEG, WEBP"
              dragLabel="Drop files to import"
              className="min-h-[96px] flex items-center justify-center"
            />
            
            {importFiles.length > 0 && (
              <div className="mt-2 max-h-24 space-y-1 overflow-y-auto custom-scrollbar">
                {importFiles.map((file) => (
                  <div key={`${file.name}_${file.size}_${file.lastModified}`} className="flex items-center justify-between rounded-md border border-gray-200 bg-white px-2 py-1">
                    <span className="truncate text-[11px] text-gray-700">{file.name}</span>
                    <button
                      type="button"
                      onClick={() => setImportFiles((prev) => prev.filter((item) => !(item.name === file.name && item.size === file.size && item.lastModified === file.lastModified)))}
                      className="ml-2 text-[11px] font-semibold text-red-600 hover:text-red-700"
                      aria-label={`Remove ${file.name}`}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          
          <div className="mb-2 flex flex-col gap-2 sm:flex-row">
            <button
              onClick={() => { void handleExtractImport(); }}
              disabled={importFiles.length === 0 || isImportExtracting || isImportSplitting}
              className="px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 disabled:opacity-50"
            >
              {isImportExtracting ? 'Extracting...' : 'Extract + Auto Split'}
            </button>
            <button
              onClick={handleApply}
              disabled={importPreviewChapters.length === 0 || !selectedProjectId}
              className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50"
            >
              Create Chapters
            </button>
          </div>
          
          {importFiles.length > 0 && (
            <div className="text-[11px] text-gray-500 mb-2">{importFiles.length} file(s) selected</div>
          )}
          
          {importDiagnostics && (
            <div className="text-xs text-indigo-700 mb-2">
              Mode: {importDiagnostics.mode} | AI fallback: {importDiagnostics.usedAiFallback ? 'Yes' : 'No'}
            </div>
          )}
          
          <textarea
            value={importRawText}
            onChange={(e) => setImportRawText(e.target.value)}
            title="Import raw text"
            aria-label="Import raw text"
            className="w-full h-40 p-2 border border-gray-200 rounded-xl text-xs mb-2"
          />
          
          <div className="space-y-2 max-h-44 overflow-y-auto custom-scrollbar">
            {importPreviewChapters.map((chapter) => (
              <div key={chapter.id} className="p-2 border border-gray-200 rounded-lg bg-gray-50">
                {chapter.sourceFileName && (
                  <div className="mb-1 text-[10px] font-semibold text-gray-500">{chapter.sourceFileName}</div>
                )}
                <input
                  value={chapter.title}
                  onChange={(e) => setImportPreviewChapters((prev) => prev.map((row) => row.id === chapter.id ? { ...row, title: e.target.value } : row))}
                  title="Chapter title"
                  aria-label="Chapter title"
                  className="w-full p-1.5 border border-gray-200 rounded text-xs mb-1"
                />
                <textarea
                  value={chapter.text}
                  onChange={(e) => setImportPreviewChapters((prev) => prev.map((row) => row.id === chapter.id ? { ...row, text: e.target.value } : row))}
                  title="Chapter text"
                  aria-label="Chapter text"
                  className="w-full h-20 p-1.5 border border-gray-200 rounded text-xs"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
