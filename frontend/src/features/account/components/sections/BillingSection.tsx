import React, { useState, useEffect, useCallback } from 'react';
import { 
  formatCurrencyInr,
  formatCurrencyMinor,
  formatDate,
  formatDateTime,
  humanizeToken,
} from '../AccountShared';
import { Loader2, ExternalLink, CreditCard, Sparkles } from 'lucide-react';
import { BillingProfileSaveState } from '../../model/types';
import { cn } from '@/ui/cn';
import { fetchKycRecords } from '@/services/accountService';

interface BillingSectionProps {
  isDarkUi: boolean;
  isPaidPlan: boolean;
  summary: any;
  planName: string;
  renewalHeadline: string;
  renewalDetail: string;
  allowedEngineSummary: string;
  paymentMethodLabel: string;
  canManageBilling: boolean;
  isOpeningBillingPortal: boolean;
  handleOpenBillingPortal: () => Promise<void>;
  setShowSubscriptionModal: (show: boolean) => void;
  setIsCancelDialogOpen: (open: boolean) => void;
  subscriptionAction: 'cancel' | 'resume' | null;
  handleRecurringAction: (action: 'resume') => Promise<void>;
  billingActionVisibility: any;
  billingProfileDraft: any;
  handleBillingProfileFieldChange: (field: string, value: string) => void;
  billingProfileSaveState: BillingProfileSaveState;
  billingProfileStatusMessage: string;
  billingProfileStatusTone: 'success' | 'warning' | 'neutral';
  canEditBillingProfile: boolean;
  BILLING_PROFILE_FIELDS: Array<{key: string; label: string; type?: string; autoComplete?: string; placeholder?: string; fullWidth?: boolean}>;
  visibleInvoices: any[];
  invoices: any[];
  showAllInvoices: boolean;
  setShowAllInvoices: React.Dispatch<React.SetStateAction<boolean>>;
  recurringBenefit: number;
}

export const BillingSection: React.FC<BillingSectionProps> = ({
  isDarkUi,
  isPaidPlan,
  summary,
  planName,
  renewalHeadline,
  renewalDetail,
  allowedEngineSummary,
  paymentMethodLabel,
  canManageBilling,
  isOpeningBillingPortal,
  handleOpenBillingPortal,
  setShowSubscriptionModal,
  setIsCancelDialogOpen,
  subscriptionAction,
  handleRecurringAction,
  billingActionVisibility,
  billingProfileDraft,
  handleBillingProfileFieldChange,
  billingProfileSaveState,
  billingProfileStatusMessage,
  billingProfileStatusTone,
  canEditBillingProfile,
  BILLING_PROFILE_FIELDS,
  visibleInvoices,
  invoices,
  showAllInvoices,
  setShowAllInvoices,
  recurringBenefit,
}) => {
  // KYC / Payment Identity state
  const [kycRecords, setKycRecords] = useState<any[]>([]);
  const [kycStatus, setKycStatus] = useState<string>('none');
  const [isLoadingKyc, setIsLoadingKyc] = useState(false);

  const loadKycRecords = useCallback(async () => {
    setIsLoadingKyc(true);
    try {
      const data = await fetchKycRecords();
      setKycRecords(data.records);
      setKycStatus(data.kycStatus);
    } catch {
      // silently fail — non-critical section
    } finally {
      setIsLoadingKyc(false);
    }
  }, []);

  useEffect(() => { void loadKycRecords(); }, [loadKycRecords]);

  return (
    <div className="space-y-4">
      {/* Strategic Action Bar */}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => { if (typeof window !== 'undefined') window.location.href = '/app/billing'; }}
          className={cn('inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition-all hover:-translate-y-0.5 active:translate-y-0 shadow-sm', isDarkUi ? 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10 hover:border-white/20 hover:text-white' : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:border-slate-300 hover:text-slate-900')}
        >
          <CreditCard size={14} className="opacity-70" />
          View Plans
        </button>
        {billingActionVisibility.showChangePlan && (
          <button
            type="button"
            onClick={() => setShowSubscriptionModal(true)}
            className={cn('inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all hover:-translate-y-0.5 active:translate-y-0 shadow-[0_0_20px_-5px_rgba(255,255,255,0.15)]', isDarkUi ? 'bg-white text-black hover:bg-slate-200' : 'bg-slate-900 text-white hover:bg-slate-800')}
          >
            <Sparkles size={14} />
            Upgrade Plan
          </button>
        )}
        <button
          type="button"
          onClick={() => void handleOpenBillingPortal()}
          disabled={isOpeningBillingPortal || !canManageBilling}
          className={cn('inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition-all hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 shadow-sm', isDarkUi ? 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10 hover:border-white/20 hover:text-white' : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:border-slate-300 hover:text-slate-900')}
        >
          {isOpeningBillingPortal ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <ExternalLink size={14} className="opacity-70" />
          )}
          Billing Portal
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Plan Governance Dashboard */}
        <div className={cn('relative overflow-hidden rounded-2xl border p-5 transition-all duration-300', isDarkUi ? 'border-white/10 bg-[#0a0a0c] hover:border-white/20 hover:shadow-[0_8px_30px_rgba(0,0,0,0.5)]' : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-[0_8px_30px_rgba(0,0,0,0.04)]')}>
          <div className="flex items-center justify-between gap-3">
            <span className={cn('text-xs font-semibold uppercase tracking-wider', isDarkUi ? 'text-cyan-400' : 'text-cyan-600')}>
              Subscription Lifecycle
            </span>
          </div>
          
          <div className="mt-4 flex flex-col gap-4">
            <div>
              <div className="text-xl font-semibold tracking-tight text-vf-text">{planName}</div>
              <div className="flex items-center gap-2 mt-1.5">
                 {summary.subscription.active ? (
                   <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-all', isDarkUi ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400' : 'border-emerald-200 bg-emerald-50 text-emerald-700')}>
                     <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                     {humanizeToken(summary.subscription.status || 'Active')}
                   </span>
                 ) : (
                   <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-all', isDarkUi ? 'border-white/10 bg-white/5 text-slate-400' : 'border-slate-200 bg-slate-100 text-slate-600')}>
                     <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                     {humanizeToken(summary.subscription.status || 'Inactive')}
                   </span>
                 )}
                 <span className={cn('text-xs font-medium tracking-wide', isDarkUi ? 'text-slate-500' : 'text-slate-400')}>
                   Member since {formatDate(summary.subscription.startedAt)}
                 </span>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className={cn('p-4 rounded-xl border transition-all', isDarkUi ? 'border-white/5 bg-white/[0.02] hover:bg-white/[0.04]' : 'border-slate-100 bg-slate-50/50 hover:bg-slate-50')}>
                <div className={cn('text-xs font-semibold uppercase tracking-wider', isDarkUi ? 'text-slate-400' : 'text-slate-500')}>Next Renewal</div>
                <>
                  <div className="text-sm font-semibold truncate mt-1 text-vf-text">{renewalHeadline || 'Monthly Cycle'}</div>
                  <div className={cn('text-xs mt-0.5', isDarkUi ? 'text-slate-500' : 'text-slate-400')}>{renewalDetail || 'Auto-renewal active'}</div>
                </>
              </div>
              <div className={cn('p-4 rounded-xl border transition-all', isDarkUi ? 'border-white/5 bg-white/[0.02] hover:bg-white/[0.04]' : 'border-slate-100 bg-slate-50/50 hover:bg-slate-50')}>
                <div className={cn('text-xs font-semibold uppercase tracking-wider', isDarkUi ? 'text-slate-400' : 'text-slate-500')}>Standard Rate</div>
                <div className="text-sm font-semibold mt-1 text-vf-text">{isPaidPlan ? formatCurrencyInr(summary.plan.pricing.recurringInr || 0) : 'Gratis Tier'}</div>
                <div className={cn('text-xs mt-0.5', isDarkUi ? 'text-slate-500' : 'text-slate-400')}>Billed securely</div>
              </div>
            </div>
          </div>
        </div>

        {/* Financial Logistics */}
        <div className={cn('relative overflow-hidden rounded-2xl border p-5 transition-all duration-300', isDarkUi ? 'border-white/10 bg-[#0a0a0c] hover:border-white/20 hover:shadow-[0_8px_30px_rgba(0,0,0,0.5)]' : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-[0_8px_30px_rgba(0,0,0,0.04)]')}>
          <div className="flex items-center justify-between gap-3">
             <span className={cn('text-xs font-semibold uppercase tracking-wider', isDarkUi ? 'text-cyan-400' : 'text-cyan-600')}>
               Payment Logistics
             </span>
             {recurringBenefit > 0 && (
               <span className={cn('text-xs font-semibold px-2.5 py-0.5 rounded-full border transition-all', isDarkUi ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400 shadow-sm' : 'border-emerald-200 bg-emerald-50 text-emerald-700 shadow-sm')}>
                 {recurringBenefit}% Benefit
               </span>
             )}
          </div>
          <div className="mt-4">
             <div className="text-xl font-semibold tracking-tight text-vf-text">
               {paymentMethodLabel}
             </div>
             <p className={cn('mt-1.5 text-xs leading-relaxed tracking-tight', isDarkUi ? 'text-slate-500' : 'text-slate-400')}>
                {summary.paymentMethod?.expMonth 
                  ? `Active through ${String(summary.paymentMethod.expMonth).padStart(2, '0')}/${summary.paymentMethod.expYear}.`
                  : 'Payment credentials managed via encrypted vault.'}
             </p>

             <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className={cn('p-4 rounded-xl border transition-all', isDarkUi ? 'border-white/5 bg-white/[0.02] hover:bg-white/[0.04]' : 'border-slate-100 bg-slate-50/50 hover:bg-slate-50')}>
                  <div className={cn('text-xs font-semibold uppercase tracking-wider', isDarkUi ? 'text-slate-400' : 'text-slate-500')}>Region Origin</div>
                  <div className="text-sm font-semibold truncate mt-1 text-vf-text">{summary.billing.billingCountry || 'International'}</div>
                </div>
                <div className={cn('p-4 rounded-xl border transition-all', isDarkUi ? 'border-white/5 bg-white/[0.02] hover:bg-white/[0.04]' : 'border-slate-100 bg-slate-50/50 hover:bg-slate-50')}>
                  <div className={cn('text-xs font-semibold uppercase tracking-wider', isDarkUi ? 'text-slate-400' : 'text-slate-500')}>Ledger Currency</div>
                  <div className="text-sm font-semibold truncate mt-1 text-vf-text">{summary.billing.currencyMode || 'INR'}</div>
                </div>
             </div>
          </div>
        </div>
      </div>

      {/* Billing Profile Infrastructure */}
      <div className={cn('relative overflow-hidden rounded-2xl border p-5 md:p-6 transition-all duration-300 mt-4', isDarkUi ? 'border-white/10 bg-[#0a0a0c] hover:border-white/20 hover:shadow-[0_8px_30px_rgba(0,0,0,0.5)]' : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-[0_8px_30px_rgba(0,0,0,0.04)]')}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
          <div>
            <span className={cn('text-xs font-semibold uppercase tracking-wider', isDarkUi ? 'text-cyan-400' : 'text-cyan-600')}>
              Registry Update
            </span>
            <h3 className="mt-1.5 text-lg font-semibold tracking-tight text-vf-text">
              Billing Identity
            </h3>
            <p className={cn('mt-0.5 text-xs', isDarkUi ? 'text-slate-400' : 'text-slate-500')}>
              Details used for automated invoice generation.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
             <span className={cn('text-xs font-semibold transition-all', billingProfileStatusTone === 'success' ? 'text-emerald-400' : (billingProfileStatusTone === 'warning' ? 'text-amber-400' : 'text-slate-400'))}>
               {billingProfileStatusMessage}
             </span>
             {billingProfileSaveState === 'saving' && (
               <Loader2 size={14} className="animate-spin text-cyan-400" />
             )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {BILLING_PROFILE_FIELDS.map((field) => (
            <div key={field.key} className={field.fullWidth ? 'sm:col-span-2' : ''}>
              <label htmlFor={`billing-${field.key}`} className={cn('block text-xs font-medium mb-2 px-1', isDarkUi ? 'text-slate-300' : 'text-slate-700')}>
                {field.label}
              </label>
              <input
                id={`billing-${field.key}`}
                type={field.type || 'text'}
                autoComplete={field.autoComplete}
                placeholder={field.placeholder}
                value={billingProfileDraft[field.key] || ''}
                disabled={!canEditBillingProfile || billingProfileSaveState === 'saving'}
                onChange={(e) => handleBillingProfileFieldChange(field.key, e.target.value)}
                className={cn('w-full h-10 rounded-xl border px-3.5 text-sm transition-all focus:ring-1 outline-none disabled:opacity-40', isDarkUi ? 'border-white/10 bg-[#070708] text-white placeholder:text-slate-700 focus:border-cyan-500/50 focus:ring-cyan-500/30' : 'border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:ring-cyan-600/30')}
              />
            </div>
          ))}
        </div>
        
        <div className="mt-6 pt-5 border-t border-white/5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
           <p className={cn('text-xs max-w-md leading-relaxed', isDarkUi ? 'text-slate-500' : 'text-slate-400')}>
              Changes to your billing identity will be applied to all future invoices. 
              Existing invoices remain locked for compliance.
           </p>
           {!canEditBillingProfile && (
              <div className="flex items-center gap-1.5 self-start sm:self-center px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-semibold uppercase tracking-wider">
                 Read Only Mode
              </div>
           )}
        </div>
      </div>

      {/* Invoice Intelligence Hub */}
      <div className="space-y-4 pt-4">
        <div className="flex items-center justify-between gap-2.5">
          <h3 className={cn('text-xs font-semibold uppercase tracking-wider', isDarkUi ? 'text-slate-400' : 'text-slate-500')}>
            Recent Invoices
          </h3>
          {invoices.length > 4 && (
            <button
              type="button"
              onClick={() => setShowAllInvoices((prev) => !prev)}
              className={cn('shrink-0 border px-3 py-1.5 text-xs font-semibold rounded-lg transition-all hover:-translate-y-0.5 active:translate-y-0 shadow-sm', isDarkUi ? 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white' : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-950')}
            >
              {showAllInvoices ? 'Collapse' : `All ${invoices.length}`}
            </button>
          )}
        </div>

        <div className="grid gap-2">
          {visibleInvoices.length === 0 ? (
            <div className={cn('rounded-xl border p-5 text-center text-xs font-medium', isDarkUi ? 'border-white/5 bg-white/[0.01] text-slate-600' : 'border-slate-100 bg-slate-50 text-slate-400')}>
              No invoices available.
            </div>
          ) : (
            visibleInvoices.map((invoice) => (
              <div key={invoice.id} className={`group relative overflow-hidden rounded-xl border p-4 transition-all hover:-translate-y-0.5 hover:shadow-md ${
                isDarkUi 
                  ? 'border-white/5 bg-white/[0.01] hover:border-white/10 hover:bg-white/[0.03]' 
                  : 'border-slate-100 bg-slate-50/50 hover:border-slate-200 hover:bg-slate-50'
              }`}>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className={`text-sm font-semibold tracking-tight truncate text-vf-text`}>
                      {invoice.description || invoice.number || `Ref: ${invoice.id.slice(-8).toUpperCase()}`}
                    </div>
                    <div className={`text-xs ${isDarkUi ? 'text-slate-500' : 'text-slate-400'} mt-0.5`}>
                      {formatDateTime(invoice.createdAt)}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="text-right">
                       <div className={`text-sm font-semibold tabular-nums tracking-tight text-vf-text`}>
                         {formatCurrencyMinor(invoice.amountPaidMinor || invoice.amountDueMinor, invoice.currency)}
                       </div>
                    </div>
                    
                    {invoice.status === 'paid' ? (
                      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-all ${
                        isDarkUi ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400' : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      }`}>
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        Paid
                      </span>
                    ) : (
                      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-all ${
                        isDarkUi ? 'border-amber-500/20 bg-amber-500/10 text-amber-400' : 'border-amber-200 bg-amber-50 text-amber-700'
                      }`}>
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                        {humanizeToken(invoice.status)}
                      </span>
                    )}

                    {invoice.hostedInvoiceUrl && (
                      <a 
                        href={invoice.hostedInvoiceUrl} 
                        target="_blank" 
                        rel="noreferrer" 
                        className={`p-2 rounded-lg border transition-all shadow-sm hover:scale-105 ${
                          isDarkUi 
                            ? 'border-white/10 bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white' 
                            : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100 hover:text-slate-950'
                        }`}
                      >
                        <ExternalLink size={14} />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Payment Identity */}
      <div className={cn('relative overflow-hidden rounded-2xl border p-5 md:p-6 transition-all duration-300 mt-4', isDarkUi ? 'border-white/10 bg-[#0a0a0c] hover:border-white/20 hover:shadow-[0_8px_30px_rgba(0,0,0,0.5)]' : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-[0_8px_30px_rgba(0,0,0,0.04)]')}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
          <div>
            <span className={cn('text-xs font-semibold uppercase tracking-wider', isDarkUi ? 'text-cyan-400' : 'text-cyan-600')}>
              Verification
            </span>
            <h3 className="mt-1.5 text-lg font-semibold tracking-tight text-vf-text">
              Payment Identity
            </h3>
            <p className={cn('mt-0.5 text-xs', isDarkUi ? 'text-slate-400' : 'text-slate-500')}>
              KYC records linked to your payment activity.
            </p>
          </div>
          <span className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-all',
            kycStatus === 'verified'
              ? (isDarkUi ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400' : 'border-emerald-200 bg-emerald-50 text-emerald-700')
              : (isDarkUi ? 'border-amber-500/20 bg-amber-500/10 text-amber-400' : 'border-amber-200 bg-amber-50 text-amber-700')
          )}>
            <span className={`h-1.5 w-1.5 rounded-full ${kycStatus === 'verified' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
            {kycStatus === 'verified' ? 'Verified' : kycStatus === 'none' ? 'No Records' : humanizeToken(kycStatus)}
          </span>
        </div>

        {isLoadingKyc ? (
          <div className="py-4 text-center">
            <Loader2 size={16} className="mx-auto animate-spin text-cyan-400" />
          </div>
        ) : kycRecords.length === 0 ? (
          <div className={cn('rounded-xl border p-5 text-center text-xs font-medium', isDarkUi ? 'border-white/5 bg-white/[0.01] text-slate-600' : 'border-slate-100 bg-slate-50 text-slate-400')}>
            No payment identity records yet.
          </div>
        ) : (
          <div className="grid gap-2">
            {kycRecords.map((r: any) => (
              <div key={r.id} className={cn(
                'group relative overflow-hidden rounded-xl border p-4 transition-all hover:-translate-y-0.5 hover:shadow-md',
                isDarkUi
                  ? 'border-white/5 bg-white/[0.01] hover:border-white/10 hover:bg-white/[0.03]'
                  : 'border-slate-100 bg-slate-50/50 hover:border-slate-200 hover:bg-slate-50'
              )}>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold tracking-tight truncate text-vf-text">
                      {r.method?.toUpperCase() || 'Payment'}
                      {r.methodDetails ? (
                        <span className={cn('ml-2 text-xs font-normal', isDarkUi ? 'text-slate-500' : 'text-slate-400')}>
                          {Object.entries(r.methodDetails).filter(([, v]) => v).map(([k, v]) => {
                            let displayValue = String(v);
                            if (k === 'card_last4') {
                              displayValue = `****${displayValue}`;
                            } else if (k === 'vpa' || k === 'upi_id') {
                              const [user, domain] = displayValue.split('@');
                              if (user && domain) {
                                displayValue = `${user.charAt(0)}***@${domain}`;
                              } else {
                                displayValue = `***`;
                              }
                            } else if (k.toLowerCase().includes('id') || k.toLowerCase().includes('number')) {
                                displayValue = `***${displayValue.slice(-4)}`;
                            }
                            return `${k}: ${displayValue}`;
                          }).join(', ')}
                        </span>
                      ) : null}
                    </div>
                    <div className={cn('text-xs mt-0.5', isDarkUi ? 'text-slate-500' : 'text-slate-400')}>
                      {r.createdAt ? formatDateTime(r.createdAt) : '—'}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="text-right">
                      <div className="text-sm font-semibold tabular-nums tracking-tight text-vf-text">
                        {formatCurrencyInr(r.amountInr || 0)}
                      </div>
                    </div>
                    <span className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-all',
                      isDarkUi ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400' : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    )}>
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      {r.billingKind || 'Payment'}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
