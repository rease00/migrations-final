import React from 'react';
import { Search, Loader2, Pause, Play } from 'lucide-react';
import { resolvePublicVoiceLabel } from '@/shared/voices/voicePublicName';
import type { VoiceOption } from '@/types';

interface VoiceLibrarySectionProps {
  voiceLibraryAuditSummary: {
    totalCount: number;
    filteredCount: number;
    freeCount: number;
    proCount: number;
    clonedCount: number;
  };
  selectedEngine?: string;
  voiceLibrarySearch: string;
  setVoiceLibrarySearch: (search: string) => void;
  filteredVoiceLibraryCatalog: VoiceOption[];
  maleVoiceLibraryCatalog: VoiceOption[];
  femaleVoiceLibraryCatalog: VoiceOption[];
  voicePreviewState?: { id: string; status: 'loading' | 'playing' } | null;
  onPreviewVoice?: (voiceId: string, name: string) => Promise<void> | void;
  voiceUtilityTabs: any; // Type this better if possible
}

const VOICE_LIBRARY_CARD_RENDER_STYLE: React.CSSProperties = {
  contentVisibility: 'auto',
  containIntrinsicSize: '110px 140px',
};

export const VoiceLibrarySection: React.FC<VoiceLibrarySectionProps> = ({
  voiceLibraryAuditSummary,
  selectedEngine,
  voiceLibrarySearch,
  setVoiceLibrarySearch,
  filteredVoiceLibraryCatalog,
  maleVoiceLibraryCatalog,
  femaleVoiceLibraryCatalog,
  voicePreviewState,
  onPreviewVoice,
  voiceUtilityTabs,
}) => {
  return (
    <div className="mt-2.5 space-y-2.5 sm:mt-3 sm:space-y-3" {...voiceUtilityTabs.getPanelProps('library')}>
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 sm:rounded-2xl sm:px-3.5 sm:py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-slate-900 sm:text-[12px]">All Voices</div>
            <p className="mt-0.5 text-[10px] text-slate-600 sm:text-[11px]">
              {voiceLibraryAuditSummary.filteredCount} visible of {voiceLibraryAuditSummary.totalCount} total for {String(selectedEngine || 'current engine')}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-semibold text-emerald-700 sm:text-[10px]">{voiceLibraryAuditSummary.freeCount} free</span>
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[9px] font-semibold text-amber-700 sm:text-[10px]">{voiceLibraryAuditSummary.proCount} pro</span>
            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[9px] font-semibold text-indigo-700 sm:text-[10px]">{voiceLibraryAuditSummary.clonedCount} cloned</span>
          </div>
        </div>
      </div>

      <label className="relative block">
        <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={voiceLibrarySearch}
          onChange={(event) => setVoiceLibrarySearch(event.target.value)}
          placeholder="Search voices by name, id, accent, country, gender..."
          className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-3 text-[11px] text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 sm:rounded-xl sm:text-[12px]"
        />
      </label>

      <div className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 sm:rounded-2xl sm:p-2">
        <div className="vf-scrollbar-invisible max-h-[58vh] overflow-x-hidden overflow-y-auto pr-0.5">
          {filteredVoiceLibraryCatalog.length <= 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white px-3 py-5 text-center text-[11px] text-slate-500 sm:rounded-xl sm:text-[12px]">
              No voices matched the current filter.
            </div>
          ) : (
            <div className="space-y-2.5 sm:space-y-3">
              <VoiceGroup
                title="Male Voices"
                count={maleVoiceLibraryCatalog.length}
                voices={maleVoiceLibraryCatalog}
                voicePreviewState={voicePreviewState || null}
                onPreviewVoice={onPreviewVoice || undefined}
                selectedEngine={selectedEngine}
              />
              <VoiceGroup
                title="Female Voices"
                count={femaleVoiceLibraryCatalog.length}
                voices={femaleVoiceLibraryCatalog}
                voicePreviewState={voicePreviewState || null}
                onPreviewVoice={onPreviewVoice || undefined}
                selectedEngine={selectedEngine}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface VoiceGroupProps {
  title: string;
  count: number;
  voices: VoiceOption[];
  voicePreviewState?: { id: string; status: 'loading' | 'playing' } | null;
  onPreviewVoice?: ((voiceId: string, name: string) => Promise<void> | void) | undefined;
  selectedEngine?: string | undefined;
}

const VoiceGroup: React.FC<VoiceGroupProps> = ({ title, count, voices, voicePreviewState, onPreviewVoice, selectedEngine }) => (
  <section className="space-y-1.5">
    <div className="flex items-center justify-between gap-2">
      <h3 className="text-[11px] font-semibold text-slate-800 sm:text-[12px]">{title}</h3>
      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-semibold text-slate-600 sm:text-[10px]">{count}</span>
    </div>
    {voices.length <= 0 ? (
      <div className="rounded-lg border border-dashed border-slate-300 bg-white px-3 py-3 text-[10px] text-slate-500 sm:text-[11px]">
        No {title.toLowerCase()} matched the current filter.
      </div>
    ) : (
      <div className="grid grid-cols-4 gap-1.5 sm:gap-2 lg:grid-cols-6 xl:grid-cols-8">
        {voices.map((voice) => (
          <VoiceCard
            key={voice.id}
            voice={voice}
            voicePreviewState={voicePreviewState || null}
            onPreviewVoice={onPreviewVoice || undefined}
            selectedEngine={selectedEngine || undefined}
          />
        ))}
      </div>
    )}
  </section>
);

const VoiceCard: React.FC<{
  voice: VoiceOption;
  voicePreviewState?: { id: string; status: 'loading' | 'playing' } | null;
  onPreviewVoice?: ((voiceId: string, name: string) => Promise<void> | void) | undefined;
  selectedEngine?: string | undefined;
}> = ({ voice, voicePreviewState, onPreviewVoice, selectedEngine }) => {
  const voiceTier = String(voice.accessTier || (voice.isPlanRestricted ? 'pro' : 'free')).trim().toLowerCase();
  const voiceCountry = String(voice.country || voice.accent || 'Unknown').trim() || 'Unknown';
  const voiceEngine = String(voice.engine || selectedEngine || 'Unknown').trim() || 'Unknown';
  const displayName = String(resolvePublicVoiceLabel(voice.name, voice.geminiVoiceName, voice.id) || voice.name || voice.id || 'Voice').trim() || 'Voice';
  const previewStatus = voicePreviewState?.id === voice.id ? voicePreviewState.status : 'idle';

  return (
    <article className="min-h-[6.85rem] rounded-lg border border-slate-200 bg-white/95 p-1.5 shadow-sm sm:rounded-xl sm:p-2" style={VOICE_LIBRARY_CARD_RENDER_STYLE}>
      <div className="flex items-start justify-between gap-1">
        <p className="truncate text-[10px] font-semibold text-slate-900 sm:text-[11px]" title={displayName}>
          {displayName}
        </p>
        <span
          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
            voiceTier === 'pro'
              ? 'bg-amber-50 text-amber-700'
              : 'bg-emerald-50 text-emerald-700'
          }`}
        >
          {voiceTier.toUpperCase()}
        </span>
      </div>
      <p className="mt-0.5 truncate text-[9px] text-slate-500 sm:text-[10px]" title={String(voice.id || 'unknown-id')}>
        {String(voice.id || 'unknown-id')}
      </p>
      <div className="mt-1 flex flex-wrap gap-1">
        <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] text-slate-600" title={voiceCountry}>{voiceCountry}</span>
        {voice.isCloned ? <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[9px] font-medium text-indigo-700">Clone</span> : null}
      </div>
      <p className="mt-1 truncate text-[9px] text-slate-500" title={voiceEngine}>
        {voiceEngine}
      </p>
      <button
        type="button"
        onClick={() => {
          if (!onPreviewVoice) return;
          void onPreviewVoice(String(voice.id || ''), displayName);
        }}
        disabled={!onPreviewVoice}
        className={`mt-1 inline-flex w-full items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[9px] font-semibold transition sm:text-[10px] ${
          !onPreviewVoice
            ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
            : previewStatus === 'playing'
              ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
              : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-700'
        }`}
        aria-label={`Play preview for ${displayName}`}
      >
        {previewStatus === 'loading'
          ? <Loader2 size={11} className="animate-spin" />
          : previewStatus === 'playing'
            ? <Pause size={11} />
            : <Play size={11} />}
        <span>{previewStatus === 'playing' ? 'Pause' : 'Play'}</span>
      </button>
    </article>
  );
};
