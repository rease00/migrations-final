import React from 'react';
import { Clock, Activity, Loader2, Mic, Sparkles } from 'lucide-react';
import { 
  cardInsetClass, 
  labelClass, 
  StatusBadge,
} from '../AccountShared';

interface ActivitySectionProps {
  isDarkUi: boolean;
  isLoadingActivity: boolean;
  activityRows: any[];
}

export const ActivitySection: React.FC<ActivitySectionProps> = ({
  isDarkUi,
  isLoadingActivity,
  activityRows,
}) => {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-4 px-1">
         <div>
            <h3 className={`text-base font-black tracking-tight ${isDarkUi ? 'text-white' : 'text-slate-950'}`}>Production Audit</h3>
            <p className={`mt-0.5 text-xs font-medium opacity-50`}>Historical record of generation activity and engine allocation.</p>
         </div>
         {isLoadingActivity && <Loader2 size={16} className="animate-spin text-cyan-500" />}
      </div>

      {isLoadingActivity && activityRows.length === 0 ? (
        <div className={`rounded-xl border p-8 text-center text-sm font-black uppercase tracking-[0.2em] animate-pulse ${cardInsetClass(isDarkUi)}`}>
          Synchronizing intelligence feed...
        </div>
      ) : activityRows.length === 0 ? (
        <div className={`rounded-xl border p-10 text-center ${cardInsetClass(isDarkUi)}`}>
          <Activity size={32} className="mx-auto mb-4 opacity-10" />
          <p className="text-[10px] font-black uppercase tracking-[0.4em] opacity-20">No production events logged.</p>
        </div>
      ) : (
        <div className="grid gap-2">
          {activityRows.map((item) => (
            <div key={item.id} className={`group relative overflow-hidden rounded-xl border p-3 transition-all hover:scale-[1.005] hover:shadow-2xl hover:border-cyan-500/30 ${cardInsetClass(isDarkUi)}`}>
              <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-cyan-500/5 blur-[30px] opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
              
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex items-start gap-3">
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border shadow-sm transition-transform group-hover:scale-110 ${isDarkUi ? 'border-white/10 bg-white/5 text-cyan-400' : 'border-slate-200 bg-white text-cyan-700'}`}>
                    <Mic size={16} />
                  </div>
                  <div className="min-w-0">
                    <div className={`text-sm font-black truncate tracking-tighter ${isDarkUi ? 'text-white' : 'text-slate-950'}`}>
                      {item.voiceLabel}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[9px] font-black uppercase tracking-widest opacity-40">
                      <span className="flex items-center gap-1.5"><Clock size={12} className="text-cyan-500" /> {item.timestampLabel}</span>
                      <span className="h-1 w-1 rounded-full bg-slate-500/50" />
                      <span className="flex items-center gap-1.5"><Sparkles size={12} className="text-cyan-500" /> {item.engineLabel}</span>
                      <span className="h-1 w-1 rounded-full bg-slate-500/50" />
                      <span className="tracking-tight">{item.charCount.toLocaleString()} Chars</span>
                    </div>
                  </div>
                </div>
                <StatusBadge isDarkUi={isDarkUi} tone={item.statusTone} label={item.statusLabel} />
              </div>
              <div className="mt-2">
                <div className={`line-clamp-2 text-xs font-bold leading-relaxed p-3 rounded-lg border border-white/5 bg-black/10 backdrop-blur-3xl italic shadow-inner ${isDarkUi ? 'text-slate-300' : 'text-slate-700'}`}>
                  &ldquo;{item.preview}&rdquo;
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
