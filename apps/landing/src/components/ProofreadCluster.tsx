import React from 'react';
import { Book, BookOpenCheck, SpellCheck } from 'lucide-react';

interface ProofreadClusterProps {
  isBusy: boolean;
  onProofread: (mode: 'grammar' | 'flow' | 'novel') => void;
  novelLabel?: string;
  showOnlyNovel?: boolean;
}

export const ProofreadCluster: React.FC<ProofreadClusterProps> = ({
  isBusy,
  onProofread,
  novelLabel = 'AI Audio Novel',
  showOnlyNovel = false,
}) => {
  return (
    <div className="vf-proofread-cluster flex items-center p-0.5 sm:p-1 gap-0.5 bg-[color:var(--vf-surface-muted)]/80 backdrop-blur-xl border border-[color:var(--vf-border)]/40 rounded-full shadow-lg">
      {!showOnlyNovel && (
        <>
          <button
            onClick={() => onProofread('grammar')}
            disabled={isBusy}
            className="vf-proofread-action group relative inline-flex items-center justify-center gap-1 sm:gap-2 px-2 py-1 sm:px-2.5 sm:py-1.5 md:px-3 rounded-full bg-transparent hover:bg-[color:var(--vf-surface-soft)] text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] transition-all duration-200 active:scale-95 disabled:opacity-50 disabled:pointer-events-none"
            title="Strict Grammar Check"
          >
            <SpellCheck className="h-3 w-3 sm:h-3.5 sm:w-3.5 md:h-4 md:w-4 group-hover:text-amber-400 transition-colors" />
            <span className="text-xs sm:text-xs md:text-xs font-medium hidden sm:inline tracking-wide">Grammar</span>
          </button>
          
          <div className="w-px h-3 sm:h-3.5 bg-[color:var(--vf-border)]/30 hidden sm:block mx-0.5"></div>
          
          <button
            onClick={() => onProofread('flow')}
            disabled={isBusy}
            className="vf-proofread-action group relative inline-flex items-center justify-center gap-1 sm:gap-2 px-2 py-1 sm:px-2.5 sm:py-1.5 md:px-3 rounded-full bg-transparent hover:bg-[color:var(--vf-surface-soft)] text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] transition-all duration-200 active:scale-95 disabled:opacity-50 disabled:pointer-events-none"
            title="Optimize Flow & Naturalness"
          >
            <BookOpenCheck className="h-3 w-3 sm:h-3.5 sm:w-3.5 md:h-4 md:w-4 group-hover:text-blue-400 transition-colors" />
            <span className="text-xs sm:text-xs md:text-xs font-medium hidden sm:inline tracking-wide">Flow</span>
          </button>

          <div className="w-px h-3 sm:h-3.5 bg-[color:var(--vf-border)]/30 hidden sm:block mx-0.5"></div>
        </>
      )}
      
      <button
        onClick={() => onProofread('novel')}
        disabled={isBusy}
        className="vf-proofread-action group relative inline-flex items-center justify-center gap-1 sm:gap-2 px-2 py-1 sm:px-2.5 sm:py-1.5 md:px-3 rounded-full bg-transparent hover:bg-[color:var(--vf-surface-soft)] text-[color:var(--vf-text-muted)] hover:text-[color:var(--vf-text)] transition-all duration-200 active:scale-95 disabled:opacity-50 disabled:pointer-events-none"
        title="Enhance for AI Audio Novel"
      >
        <Book className="h-3 w-3 sm:h-3.5 sm:w-3.5 md:h-4 md:w-4 group-hover:text-purple-400 transition-colors" />
        <span className="text-xs sm:text-xs md:text-xs font-medium hidden sm:inline tracking-wide">{novelLabel}</span>
      </button>
    </div>
  );
};
