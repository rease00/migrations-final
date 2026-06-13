/* eslint-disable react-refresh/only-export-components */
import React from 'react';
import { 
  Bell, 
  CalendarClock, 
  CircleDollarSign, 
  CreditCard, 
  History, 
  MessageSquareText, 
  MonitorSmartphone, 
  Moon, 
  ShieldCheck, 
  Sparkles, 
  Sun, 
  Wallet, 
} from 'lucide-react';
import { EngineLogo } from '@/components/EngineLogo';
import { GenerationSettings, VfUsageWindow } from '@/types';
import { AccountBillingSummary } from '@services/accountService';
import { getEngineDisplayName } from '@services/engineDisplay';
import { cn } from '@/ui/cn';

export const ENGINE_ORDER: GenerationSettings['engine'][] = ['VECTOR', 'PRIME', 'PRIME_V2'];

export const surfaceClass = (isDarkUi: boolean): string =>
  isDarkUi
    ? 'border-white/5 bg-[color:var(--vf-color-bg-deep)] shadow-[0_32px_64px_-16px_rgba(0,0,0,0.8)] ring-1 ring-white/10'
    // DE-003: hex → token (was #0a0e14)
    : 'border-slate-200/60 bg-white shadow-[0_32px_60px_-16px_rgba(15,23,42,0.1)] ring-1 ring-slate-200/50';

export const mutedClass = (isDarkUi: boolean): string => cn(isDarkUi ? 'text-slate-400' : 'text-slate-500');
export const subduedClass = (isDarkUi: boolean): string => (isDarkUi ? 'text-slate-500' : 'text-slate-400');

export const cardInsetClass = (isDarkUi: boolean): string =>
  cn(isDarkUi 
    ? 'border-white/5 bg-slate-950 shadow-[inset_0_1px_1px_rgba(255,255,255,0.03)] ring-1 ring-white/5' 
    : 'border-slate-200/40 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.8),transparent)] shadow-[inset_0_1px_0_rgba(255,255,255,0.5)] ring-1 ring-slate-200/20');

export const labelClass = (isDarkUi: boolean): string =>
  cn('text-xs font-black uppercase tracking-[0.25em]', isDarkUi ? 'text-cyan-500/60' : 'text-cyan-600/50');

export const formatNumber = (value: number): string => new Intl.NumberFormat('en-IN').format(Math.max(0, Number(value || 0)));
export const formatCompactNumber = (value: number): string =>
  new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(Math.max(0, Number(value || 0)));

export const formatCurrencyMinor = (minor: number, currency: string): string => {
  const major = Number(minor || 0) / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: String(currency || 'INR').toUpperCase(),
    maximumFractionDigits: 0,
  }).format(major);
};

export const formatCurrencyInr = (amount: number): string =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.max(0, Number(amount || 0)));

export const formatVfValue = (value: number): string => (Number.isFinite(value) ? `${formatNumber(value)} VF` : 'Unlimited');

export const formatVfRatePerCharacter = (rate: number): string => `${formatNumber(rate)} VF / char`;
export const formatCharsPerVf = (rate: number): string => `${formatNumber(rate > 0 ? 1 / rate : 0)} chars / VF`;

export { Sparkles };

export const formatDate = (value?: string | null, options?: Intl.DateTimeFormatOptions): string => {
  const token = String(value || '').trim();
  if (!token) return '-';
  const parsed = Date.parse(token);
  if (!Number.isFinite(parsed)) return '-';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...options,
  }).format(parsed);
};

export const formatDateTime = (value?: string | null): string =>
  formatDate(value, { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

export const titleCase = (value: string): string =>
  String(value || '').trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').replace(/\b\w/g, (match) => match.toUpperCase());

export const humanizeToken = (value?: string | null, fallback = '-'): string => {
  const token = String(value || '').trim();
  if (!token) return fallback;
  return titleCase(token);
};

export const describePaymentMethod = (summary: AccountBillingSummary): string => {
  if (summary.paymentMethod?.brand && summary.paymentMethod?.last4) {
    return `${String(summary.paymentMethod.brand).toUpperCase()} ending in ${summary.paymentMethod.last4}`;
  }
  if (summary.billing.hasBillingManagement || summary.billing.hasPortalAccess) return 'Payment method managed in Billing';
  return 'No payment method on file';
};

export const statusToneFromPriority = (priority?: string): 'success' | 'warning' | 'neutral' => {
  const token = String(priority || '').trim().toLowerCase();
  if (token === 'green') return 'success';
  if (token === 'yellow' || token === 'red') return 'warning';
  return 'neutral';
};

export const statusToneFromConversation = (status?: string): 'success' | 'warning' | 'neutral' => {
  const token = String(status || '').trim().toLowerCase();
  if (token === 'resolved') return 'success';
  if (token === 'ai_answered' || token === 'needs_human') return 'warning';   
  return 'neutral';
};

export const InfoRow: React.FC<{ isDarkUi: boolean; label: string; value: string }> = React.memo(({ isDarkUi, label, value }) => (
  <div className={cn('group rounded-xl border p-3 transition-all hover:scale-[1.01]', cardInsetClass(isDarkUi))}>
    <div className={labelClass(isDarkUi)}>{label}</div>
    <div className={cn('mt-1 break-words text-sm font-bold leading-tight', isDarkUi ? 'text-white' : 'text-slate-900')}>{value}</div>
  </div>
));

export const StatusBadge: React.FC<{ isDarkUi: boolean; tone: 'success' | 'warning' | 'neutral'; label: string }> = React.memo(({ isDarkUi, tone, label }) => {
  const tones = {
    success: isDarkUi ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400' : 'border-emerald-200 bg-emerald-50 text-emerald-700',
    warning: isDarkUi ? 'border-amber-500/20 bg-amber-500/10 text-amber-400' : 'border-amber-200 bg-amber-50 text-amber-700',
    neutral: isDarkUi ? 'border-white/10 bg-white/5 text-slate-400' : 'border-slate-200 bg-slate-100 text-slate-600'
  };
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-black uppercase tracking-wider', tones[tone])}>
      <span className={cn('h-1 w-1 rounded-full', tone === 'success' ? 'bg-emerald-500 animate-pulse' : tone === 'warning' ? 'bg-amber-500' : 'bg-slate-400')} />
      {label}
    </span>
  );
});

export const AccountSummaryStrip: React.FC<{ isDarkUi: boolean; items: Array<{ id: string; label: string; value: string; detail: string }> }> = React.memo(({ isDarkUi, items }) => (
  <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
    {items.map((item) => (
      <div key={item.id} className={cn('rounded-lg border px-3 py-2', cardInsetClass(isDarkUi))}>
        <div className={labelClass(isDarkUi)}>{item.label}</div>
        <div className={cn('mt-0.5 text-[12px] font-bold leading-tight', isDarkUi ? 'text-white' : 'text-slate-950')}>{item.value}</div>
        <div className="mt-0.5 line-clamp-1 text-xs leading-tight opacity-50">{item.detail}</div>
      </div>
    ))}
  </div>
));

export const ThemeButton: React.FC<{ active: boolean; isDarkUi: boolean; icon: React.ReactNode; title: string; onClick: () => void }> = React.memo(({ active, isDarkUi, icon, title, onClick }) => (
  <button type="button" onClick={onClick} className={cn('flex min-h-9 w-full min-w-0 items-center justify-center gap-1.5 rounded-lg border px-3 text-[12px] font-semibold transition sm:gap-2 sm:px-3 sm:text-[12px]', active ? (isDarkUi ? 'border-cyan-300/45 bg-cyan-400/15 text-white' : 'border-cyan-300 bg-cyan-50 text-cyan-900') : `${cardInsetClass(isDarkUi)} ${mutedClass(isDarkUi)}`)}>{icon}{title}</button>
));

export const PreferenceToggle: React.FC<{ isDarkUi: boolean; title: string; detail: string; checked: boolean; onToggle: () => void }> = React.memo(({ isDarkUi, title, detail, checked, onToggle }) => (
  <button type="button" onClick={onToggle} className={cn('flex w-full items-center justify-between rounded-xl border px-2.5 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/70 focus-visible:ring-offset-2 sm:px-3 sm:py-2', cardInsetClass(isDarkUi), isDarkUi ? 'hover:bg-white/[0.06]' : 'hover:bg-white')}>
    <div className="pr-4">
      <div className={cn('text-[12px] font-semibold sm:text-[13px]', isDarkUi ? 'text-slate-100' : 'text-slate-900')}>{title}</div>
      <div className={cn('mt-0.5 text-xs leading-4 sm:text-[12px]', subduedClass(isDarkUi))}>{detail}</div>
    </div>
    <div className={cn('relative h-5 w-8 rounded-full transition sm:h-6 sm:w-10', checked ? (isDarkUi ? 'bg-cyan-400' : 'bg-cyan-500') : (isDarkUi ? 'bg-slate-700' : 'bg-slate-300'))}>
      <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition sm:h-5 sm:w-5', checked ? 'left-3.5 sm:left-4' : 'left-0.5')} />
    </div>
  </button>
));

export const MetricCard: React.FC<{ isDarkUi: boolean; icon: React.ReactNode; eyebrow: string; title: string; detail: string }> = React.memo(({ isDarkUi, icon, eyebrow, title, detail }) => (
  <div className={cn('rounded-xl border p-2 sm:p-3', cardInsetClass(isDarkUi))}>
    <div className={cn('mb-1.5 inline-flex h-6 w-6 items-center justify-center rounded-lg border sm:h-8 sm:w-8', cardInsetClass(isDarkUi), isDarkUi ? 'text-cyan-200' : 'text-cyan-800')}>{icon}</div>
    <p className={labelClass(isDarkUi)}>{eyebrow}</p>
    <div className={cn('mt-0.5 text-[13px] font-semibold leading-4 sm:mt-1 sm:text-[14px]', isDarkUi ? 'text-white' : 'text-slate-950')}>{title}</div>
    <div className={cn('mt-0.5 text-xs leading-4 sm:mt-1 sm:text-[12px]', subduedClass(isDarkUi))}>{detail}</div>
  </div>
));

export const WindowCard: React.FC<{ title: string; data: VfUsageWindow; isDarkUi: boolean }> = React.memo(({ title, data, isDarkUi }) => (
  <div className={cn('rounded-xl border p-2 sm:p-3', cardInsetClass(isDarkUi))}>
    <div className="mb-2 flex items-center justify-between gap-2 sm:mb-2">
      <div>
        <p className={labelClass(isDarkUi)}>{title}</p>
        <h3 className={cn('mt-0.5 text-[13px] font-semibold sm:mt-1 sm:text-base', isDarkUi ? 'text-white' : 'text-slate-950')}>{formatNumber(data.totalVf)} VF</h3>
      </div>
      <div className={cn('rounded-full border px-2 py-0.5 text-xs font-semibold sm:px-2.5 sm:py-1 sm:text-xs', cardInsetClass(isDarkUi), mutedClass(isDarkUi))}>{formatCompactNumber(data.totalChars)} chars</div>
    </div>
    <div className="space-y-1.5">
      {ENGINE_ORDER.map((engine) => (
        <div key={engine} className={`flex items-center justify-between rounded-lg border px-2 py-1 sm:px-2.5 sm:py-1 ${cardInsetClass(isDarkUi)}`}>
          <div className={`flex items-center gap-2 ${mutedClass(isDarkUi)}`}>
            <EngineLogo engine={engine} size="sm" variant="ringed" />
            <span className="text-xs font-medium sm:text-[12px]">{getEngineDisplayName(engine)}</span>
          </div>
          <span className={`text-xs font-semibold sm:text-[12px] ${isDarkUi ? 'text-cyan-200' : 'text-cyan-800'}`}>{formatNumber(data.byEngine[engine]?.vf || 0)} VF</span>
        </div>
      ))}
    </div>
  </div>
));

export const SUMMARY_ICONS = {
  account: <ShieldCheck size={18} />,
  billing: <CreditCard size={18} />,
  usage: <History size={18} />,
  preferences: <MonitorSmartphone size={18} />,
  support: <MessageSquareText size={18} />,
  activity: <Bell size={18} />,
  currentPlan: <CircleDollarSign size={18} />,
  renewal: <CalendarClock size={18} />,
  balance: <Wallet size={18} />,
  spendable: <Sparkles size={18} />,
  light: <Sun size={16} />,
  dark: <Moon size={16} />,
} as const;
