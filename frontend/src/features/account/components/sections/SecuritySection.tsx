import React from 'react';
import { 
  cardInsetClass, 
  labelClass, 
  StatusBadge,
  humanizeToken,
  subduedClass
} from '../AccountShared';
import { ShieldCheck, MonitorSmartphone, Smartphone, Globe, XCircle, ShieldAlert, Loader2 } from 'lucide-react';

interface SecurityHubProps {
  isDarkUi: boolean;
  userEmail: string;
  providerSummary: string;
  memberSinceLabel: string;
  isDeletingAccount: boolean;
  deleteConfirmPhrase: string;
  setDeleteConfirmPhrase: (val: string) => void;
  deleteAccountError: string | null;
  handleDeleteAccount: () => Promise<void>;
  ACCOUNT_DELETE_CONFIRM_PHRASE: string;
}

export const SecurityHub: React.FC<SecurityHubProps> = ({
  isDarkUi,
  userEmail,
  providerSummary,
  memberSinceLabel,
  isDeletingAccount,
  deleteConfirmPhrase,
  setDeleteConfirmPhrase,
  deleteAccountError,
  handleDeleteAccount,
  ACCOUNT_DELETE_CONFIRM_PHRASE,
}) => {
  const mockSessions = [
    { id: '1', device: 'Windows PC · Chrome', location: 'Mumbai, India', ip: '103.21.12.42', current: true, lastActive: 'Just now' },
    { id: '2', device: 'iPhone 15 · Safari', location: 'Mumbai, India', ip: '103.21.12.89', current: false, lastActive: '2 hours ago' },
  ];

  return (
    <div className="space-y-3">
      {/* Zero-Trust Identity Header */}
      <div className={`relative overflow-hidden rounded-xl border p-4 transition-all hover:shadow-2xl ${cardInsetClass(isDarkUi)}`}>
        <div className="absolute -left-12 -top-12 h-32 w-32 rounded-full bg-emerald-500/10 blur-[60px] opacity-80" />
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/[0.03] to-transparent pointer-events-none" />
        
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shadow-xl ring-2 ring-emerald-500/5`}>
              <ShieldCheck size={20} className="drop-shadow-[0_0_8px_rgba(52,211,153,0.4)]" />
            </div>
            <div>
              <h2 className={`text-sm font-black tracking-tighter ${isDarkUi ? 'text-white' : 'text-slate-900'}`}>Identity Integrity</h2>
              <p className={`mt-0.5 text-[10px] font-bold ${isDarkUi ? 'text-slate-400/80' : 'text-slate-500/80'} tracking-tight`}>Authenticated securely via {providerSummary} protocol</p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1.5">
             <StatusBadge isDarkUi={isDarkUi} tone="success" label="Active Integrity" />
             <p className={`text-[8px] font-black uppercase tracking-[0.2em] opacity-40`}>Genesis {memberSinceLabel}</p>
          </div>
        </div>
      </div>

      {/* Login Intelligence */}
      <div className="grid gap-2 lg:grid-cols-2">
        <div className={`rounded-xl border p-3 transition-all hover:shadow-xl ${cardInsetClass(isDarkUi)}`}>
          <div className={labelClass(isDarkUi)}>Primary Authority</div>
          <div className="mt-2 flex items-center gap-3">
             <div className={`p-2 rounded-xl ${isDarkUi ? 'bg-white/5 border border-white/5' : 'bg-slate-100'} shadow-inner`}>
                <Globe size={16} className="text-cyan-500/80" />
             </div>
             <div className="min-w-0">
                <div className={`text-sm font-black truncate ${isDarkUi ? 'text-white' : 'text-slate-900'}`}>{userEmail}</div>
                <div className={`text-[10px] mt-1 font-bold uppercase tracking-widest opacity-40`}>Verified account identifier</div>
             </div>
          </div>
        </div>

        <div className={`rounded-xl border p-3 transition-all hover:shadow-xl ${cardInsetClass(isDarkUi)}`}>
          <div className={labelClass(isDarkUi)}>Recovery Protocol</div>
          <div className="mt-2 flex items-center gap-3">
             <div className={`p-2 rounded-xl ${isDarkUi ? 'bg-white/5 border border-white/5' : 'bg-slate-100'} shadow-inner`}>
                <Smartphone size={16} className="text-emerald-500/80" />
             </div>
             <div>
                <div className={`text-sm font-black ${isDarkUi ? 'text-white' : 'text-slate-900'}`}>Zero-Password</div>
                <div className={`text-[10px] mt-1 font-bold uppercase tracking-widest opacity-40`}>Managed via {providerSummary} SSO</div>
             </div>
          </div>
        </div>
      </div>

      {/* Session Governance Hub */}
      <div className="space-y-2 pt-1">
        <div>
          <h3 className={`text-[8px] font-black uppercase tracking-[0.3em] ${isDarkUi ? 'text-white/30' : 'text-slate-900/30'}`}>Session Governance</h3>
        </div>

<div className="space-y-1.5">
          {mockSessions.map((session) => (
            <div key={session.id} className={`group relative rounded-xl border p-3 transition-all hover:border-cyan-500/30 hover:shadow-2xl ${cardInsetClass(isDarkUi)}`}>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <div className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-all shadow-inner ${isDarkUi ? 'border-white/10 bg-white/5 text-cyan-400 group-hover:bg-cyan-500/10' : 'border-slate-200 bg-white text-cyan-800 group-hover:bg-cyan-50'}`}>
                    {session.device.includes('iPhone') ? <Smartphone size={16} /> : <MonitorSmartphone size={16} />}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-3">
                      <span className={`text-sm font-black tracking-tight truncate ${isDarkUi ? 'text-white' : 'text-slate-900'}`}>{session.device}</span>
                      {session.current && <span className="rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 text-[9px] font-black uppercase tracking-widest text-emerald-400 shadow-sm animate-pulse">Active</span>}
                    </div>
                    <div className={`mt-0.5 text-[10px] font-bold opacity-40 tracking-tight`}>
                      {session.location} · {session.ip} · {session.lastActive}
                    </div>
                  </div>
                </div>
                {!session.current && (
                  <button className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-rose-500/20 bg-rose-500/5 px-3 text-[9px] font-black uppercase tracking-widest text-rose-500 transition-all hover:bg-rose-600 hover:text-white hover:shadow-[0_0_15px_rgba(225,29,72,0.3)] hover:scale-105 active:scale-95 shadow-sm">
                    <XCircle size={14} />
                    Revoke Access
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Critical Danger Zone */}
      <div className={`relative overflow-hidden rounded-xl border border-rose-500/30 p-4 md:p-6 bg-rose-500/[0.02] mt-3`}>
        <div className="absolute -right-12 -bottom-12 h-32 w-32 rounded-full bg-rose-500/5 blur-[60px] pointer-events-none" />
        <div className="relative z-10">
          <div className="flex items-center gap-2.5 text-rose-500 font-black uppercase tracking-[0.3em] text-[8px]">
            <ShieldAlert size={18} />
            Termination Protocol
          </div>
          
          <div className="mt-3 flex flex-col lg:flex-row lg:items-end justify-between gap-3">
            <div className="max-w-xl">
              <h3 className={`text-sm font-black tracking-tighter ${isDarkUi ? 'text-white' : 'text-slate-900'}`}>Purge Account Infrastructure</h3>
              <p className={`mt-1 text-xs font-bold leading-relaxed ${isDarkUi ? 'text-slate-400/80' : 'text-slate-500/80'} tracking-tight`}>
                Initiating account termination is an irreversible operation. This will immediately decommission your Novel workspaces, custom voice models, and all generation artifacts. 
                <span className="block mt-2 font-black text-rose-500/90 uppercase tracking-widest text-xs">Access will be permanently revoked.</span>
              </p>
            </div>
            
            <div className="shrink-0 w-full lg:w-auto">
<div className="space-y-2">
                  <div className={`${labelClass(isDarkUi)} flex justify-between text-[8px] px-1`}>
                    <span>Authorization Sequence</span>
                    <span className="text-rose-500 font-black tracking-[0.2em]">{ACCOUNT_DELETE_CONFIRM_PHRASE}</span>
                 </div>
                 <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={deleteConfirmPhrase}
                      onChange={(e) => setDeleteConfirmPhrase(e.target.value)}
                      placeholder={ACCOUNT_DELETE_CONFIRM_PHRASE}
                      className={`h-9 w-full sm:min-w-[240px] rounded-lg border px-3 text-[10px] font-black uppercase tracking-[0.15em] transition-all focus:ring-4 focus:ring-rose-500/10 ${
                        isDarkUi ? 'border-white/10 bg-slate-950/80 text-rose-100 placeholder:text-rose-900/50' : 'border-rose-200 bg-white text-rose-900 placeholder:text-rose-200'
                      } shadow-inner outline-none`}
                    />
                    <button
                      onClick={handleDeleteAccount}
                      disabled={isDeletingAccount || deleteConfirmPhrase.trim().toUpperCase() !== ACCOUNT_DELETE_CONFIRM_PHRASE}
                      className="inline-flex h-9 items-center justify-center rounded-lg bg-rose-600 px-5 text-[10px] font-black uppercase tracking-[0.2em] text-white transition-all hover:bg-rose-700 hover:scale-[1.03] disabled:opacity-30 disabled:cursor-not-allowed shadow-[0_10px_30px_-5px_rgba(225,29,72,0.4)] active:scale-95"
                    >
                      {isDeletingAccount ? <Loader2 size={18} className="animate-spin" /> : 'Execute Purge'}
                    </button>
                 </div>
                 {deleteAccountError && (
                    <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-[11px] font-black text-rose-400 animate-shake text-center shadow-lg">
                       PROTOCOL ERROR: {deleteAccountError.toUpperCase()}
                    </div>
                 )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
