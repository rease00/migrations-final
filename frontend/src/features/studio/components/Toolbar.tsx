import React from 'react';
import { Trash2, UploadCloud, Loader2 } from 'lucide-react';
import type { StudioDirectorPreviewState } from '../../../app/workspace/studioTypes';

interface ToolbarProps {
  isDarkUi: boolean;
  isPhone: boolean;
  isAiWriting: boolean;
  isStudioImporting: boolean;
  detectedLang: string | null;
  text: string;
  studioDirectorPreview: StudioDirectorPreviewState | null;
  onClear: () => void;
  onImportClick: () => void;
  onProofread: (mode: 'grammar' | 'flow' | 'creative' | 'novel') => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  isDarkUi,
  isPhone,
  isAiWriting,
  isStudioImporting,
  detectedLang,
  text,
  studioDirectorPreview,
  onClear,
  onImportClick,
  onProofread,
}) => {
  return (
    <div className="vf-studio-toolbar vf-studio-toolbar--compact border-b px-2 py-1.5 sm:px-3 sm:py-2.5">
      <div className="vf-toolbar-primary vf-toolbar-primary--end flex min-w-0 flex-nowrap items-center gap-1 overflow-x-auto pb-0.5">
        <button
          type="button"
          onClick={() => onProofread('grammar')}
          disabled={isAiWriting}
          className="vf-toolbar-action text-xs font-bold disabled:opacity-50 transition-colors"
        >
          <UploadCloud size={13} />
          <span>Proofread</span>
        </button>

        {!isPhone && detectedLang && (
          <span className="vf-toolbar-tag text-[10px] font-bold border px-2 py-1 rounded-md uppercase">
            {detectedLang}
          </span>
        )}

        <button
          type="button"
          onClick={onImportClick}
          disabled={isStudioImporting || isAiWriting}
          className="vf-toolbar-action text-xs font-bold disabled:opacity-50 transition-colors"
          title="Import local files"
        >
          {isStudioImporting ? (
            <Loader2 size={13} className="animate-spin" />
          ) : (
            <UploadCloud size={13} />
          )}
          <span>{isStudioImporting ? 'Importing...' : 'Import'}</span>
        </button>

        <button
          onClick={onClear}
          className="vf-toolbar-action vf-toolbar-action--danger text-xs font-bold transition-colors"
          title="Clear"
          aria-label="Clear studio script"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
};
