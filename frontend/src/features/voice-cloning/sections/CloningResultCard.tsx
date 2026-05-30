import React from 'react';
import { SectionCard } from '@/components/SectionCard';
import { VoiceClonePreviewPlayer } from '../VoiceClonePreviewPlayer';

interface CloningResultCardProps {
  result: {
    fileName: string;
    previewUrl: string;
    downloadUrl: string;
    response: {
      consumedVcUnits?: number;
      vcBilling?: { consumedUnits: number };
      status?: string;
      artifact?: { downloadUrl: string };
    };
  } | null;
  isWorkspaceLayout: boolean;
  activeToolTab: string;
}

export const CloningResultCard: React.FC<CloningResultCardProps> = ({
  result,
  isWorkspaceLayout,
  activeToolTab,
}) => {
  if (isWorkspaceLayout || activeToolTab !== 'clone' || !result) return null;

  return (
    <SectionCard className="p-3 sm:p-3.5">
      <div className="flex items-start justify-between gap-2.5 sm:gap-3">
        <div>
          <h3 className="text-[14px] font-semibold text-slate-900 sm:text-[15px]">Cloning result</h3>
          <p className="mt-0.5 text-[10px] leading-4 text-slate-600 sm:text-[11px] sm:leading-5">
            The converted audio is ready to preview and download.
          </p>
          <p className="mt-0.5 text-[10px] text-slate-500 sm:text-[11px]">
            VC used: {Math.max(0, Number(result.response.consumedVcUnits || result.response.vcBilling?.consumedUnits || 0)).toFixed(2)} units
          </p>
        </div>
        {result.response.status ? (
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 sm:px-2.5 sm:py-1 sm:text-[11px]">
            {result.response.status}
          </span>
        ) : null}
      </div>

      <VoiceClonePreviewPlayer
        label="Output audio"
        name={result.fileName || 'Generated output'}
        meta={result.response.artifact?.downloadUrl
          ? 'Backend artifact URL available'
          : 'Inline audio data generated locally'}
        previewUrl={result.previewUrl}
        fallback="Output was generated, but no preview URL was returned by the backend."
        tone="output"
        downloadUrl={result.downloadUrl}
        downloadFileName={result.fileName}
        downloadLabel="Download"
      />
    </SectionCard>
  );
};
