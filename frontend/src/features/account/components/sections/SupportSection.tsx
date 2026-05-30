import React from 'react';
import { 
  cardInsetClass, 
  labelClass, 
  subduedClass, 
  formatDateTime,
  StatusBadge,
} from '../AccountShared';
import { Loader2, MessageSquareText, ShieldAlert } from 'lucide-react';
import { SupportLoadState } from '../../model/types';

interface SupportSectionProps {
  isDarkUi: boolean;
  supportText: string;
  setSupportText: (val: string) => void;
  handleSendSupport: () => Promise<void>;
  isSendingSupport: boolean;
  isLoadingSupport: boolean;
  supportLoadState: SupportLoadState;
  supportLoadError: string;
  loadSupportData: (announce: boolean, options?: { force?: boolean }) => Promise<void>;
  supportConversationCards: any[];
  highlightedConversationId: string;
  setHighlightedConversationId: (id: string) => void;
  handleMarkUnresolved: (id: string) => Promise<void>;
  conversationRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
}

export const SupportSection: React.FC<SupportSectionProps> = ({
  isDarkUi,
  supportText,
  setSupportText,
  handleSendSupport,
  isSendingSupport,
  isLoadingSupport,
  supportLoadState,
  supportLoadError,
  loadSupportData,
  supportConversationCards,
  highlightedConversationId,
  setHighlightedConversationId,
  handleMarkUnresolved,
  conversationRefs,
}) => {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {/* Request Transmission Section */}
      <div className={`relative overflow-hidden rounded-xl border p-4 md:p-6 transition-all hover:shadow-2xl ${cardInsetClass(isDarkUi)}`}>
        <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-cyan-500/5 blur-[40px] pointer-events-none" />
        <div className={labelClass(isDarkUi)}>Request Transmission</div>
        <div className={`mt-1 text-sm font-black tracking-tight ${isDarkUi ? 'text-white' : 'text-slate-950'}`}>Consult an operator</div>
        <p className={`mt-0.5 text-xs font-bold leading-relaxed opacity-50 tracking-tight`}>
          Our support engineering team typically responds to production-grade tickets within 24 hours.
        </p>

        <div className="mt-3 space-y-3">
          <div className="space-y-1.5">
             <label htmlFor="support-message" className={`${labelClass(isDarkUi)} flex justify-between`}>
                <span>Message Payload</span>
                <span className={`${(supportText?.length || 0) > 500 ? 'text-amber-500' : 'opacity-40'}`}>{supportText?.length || 0} chars</span>
             </label>
             <textarea
               id="support-message"
               value={supportText || ''}
               onChange={(e) => setSupportText(e.target.value)}
rows={5}
                placeholder="Identify the core issue, specify expected vs actual behavior, and include any error reference IDs."
                className={`w-full rounded-xl border p-4 text-sm font-bold leading-relaxed transition-all focus:ring-4 focus:ring-cyan-500/10 ${
                  isDarkUi ? 'border-white/10 bg-slate-950/60 text-white placeholder:text-slate-800' : 'border-slate-200 bg-white text-slate-950 placeholder:text-slate-400'
                } shadow-inner`}
             />
          </div>
          
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className={`text-[8px] font-black uppercase tracking-[0.2em] opacity-40 max-w-[200px] leading-tight`}>System telemetry is automatically attached to this ticket.</p>
            <button
              onClick={handleSendSupport}
              disabled={isSendingSupport || !(supportText || '').trim()}
              className="w-full sm:w-auto inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-cyan-600 text-white px-6 text-xs font-black uppercase tracking-widest transition-all hover:bg-cyan-500 hover:scale-[1.02] disabled:opacity-30 shadow-xl shadow-cyan-900/40"
            >
              {isSendingSupport ? <Loader2 size={14} className="animate-spin" /> : <MessageSquareText size={14} />}
              Transmit Ticket
            </button>
          </div>
        </div>
      </div>

      {/* Intelligence Feed (History) */}
      <div className={`relative overflow-hidden rounded-xl border p-4 md:p-6 transition-all hover:shadow-2xl ${cardInsetClass(isDarkUi)}`}>
        <div className="absolute -left-12 -bottom-12 h-32 w-32 rounded-full bg-blue-500/5 blur-[40px] pointer-events-none" />
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className={labelClass(isDarkUi)}>Intelligence Feed</div>
            <div className={`mt-1 text-sm font-black tracking-tight ${isDarkUi ? 'text-white' : 'text-slate-950'}`}>Support Audit</div>
          </div>
          {isLoadingSupport && <Loader2 size={16} className="animate-spin text-cyan-500" />}
        </div>

        <div className="mt-3 space-y-2">
          {supportLoadState === 'error' && (supportConversationCards?.length || 0) === 0 ? (
            <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-6 text-center shadow-inner">
              <ShieldAlert size={24} className="mx-auto mb-2 text-rose-500 opacity-40" />
              <p className="text-base font-black text-rose-400 uppercase tracking-widest">Link Failure</p>
              <button onClick={() => loadSupportData(true, { force: true })} className="mt-6 inline-flex h-9 items-center px-5 rounded-lg border border-rose-500/30 text-[9px] font-black uppercase tracking-[0.2em] text-rose-500 hover:bg-rose-500 hover:text-white transition-all">Reconnect Sync</button>
            </div>
          ) : (supportConversationCards?.length || 0) === 0 ? (
            <div className={`rounded-xl border p-10 text-center ${isDarkUi ? 'border-white/5 bg-black/10' : 'border-slate-100 bg-slate-50'} shadow-inner`}>
              <MessageSquareText size={24} className="mx-auto mb-3 opacity-10" />
              <p className={`text-[10px] font-black uppercase tracking-[0.3em] opacity-30`}>Zero historical records.</p>
            </div>
          ) : (
            <div className="grid gap-1.5">
              {supportConversationCards?.map((conv) => {
                const active = highlightedConversationId === conv.conversationId;
                return (
                  <div
                    key={conv.conversationId}
                    ref={(el) => { conversationRefs.current[conv.conversationId] = el; }}
                    className={`group relative rounded-lg border p-3 transition-all hover:scale-[1.01] ${active ? 'border-cyan-500 bg-cyan-500/10 ring-1 ring-cyan-500/20 shadow-2xl' : `bg-black/10 backdrop-blur-3xl border-white/5`}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <button onClick={() => setHighlightedConversationId(conv.conversationId)} className={`text-[10px] font-black tracking-widest uppercase transition-all ${active ? 'text-cyan-400' : 'text-white/40 group-hover:text-cyan-400'}`}>
                          Ref: {conv.conversationId.slice(0, 12).toUpperCase()}
                        </button>
                        <p className={`mt-1 text-[9px] font-bold uppercase tracking-widest opacity-40`}>Synced {formatDateTime(conv.lastUpdated)}</p>
                      </div>
                      <StatusBadge isDarkUi={isDarkUi} tone={conv.statusTone} label={conv.statusLabel} />
                    </div>
                    {conv.canReopen && (
                      <button onClick={() => handleMarkUnresolved(conv.conversationId)} className="mt-5 inline-flex h-7 items-center px-3 rounded border border-cyan-500/30 bg-cyan-500/5 text-[8px] font-black uppercase tracking-widest text-cyan-400 hover:bg-cyan-500 hover:text-white transition-all shadow-sm">
                        Reopen Case
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
