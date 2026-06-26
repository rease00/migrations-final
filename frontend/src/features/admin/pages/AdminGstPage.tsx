/**
 * AdminGstPage.tsx
 *
 * GST Compliance section — GST invoice generation from payment data,
 * filing helpers (quarterly/monthly summary), CSV export, HSN/SAC codes,
 * all designed for Micro Enterprise compliance.
 */

import React, { useState, useCallback, useEffect } from 'react';
import { useAdminPermissions } from '../context/AdminPermissionContext';
import { useManagedTabs } from '@/shared/ui/tabs';
import {
  fetchAdminGstRecords,
  fetchAdminGstInvoices,
  fetchAdminGstFilingSummary,
  generateAdminGstInvoice,
  exportAdminGstCsv,
  fetchAdminGstHsnCodes,
  markAdminGstPeriodFiled,
  fetchAdminGstAnnualTurnover,
  fetchAdminGstComplianceChecklist,
  fetchAdminGstRegistrationStatus,
} from '@/services/adminService';
import { asNumber, formatDate, formatInr } from '@/components/adminPanelHelpers';

interface AdminGstPageProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
}

const GST_RATE = 18;
const HSN_SAC_DEFAULT = '8523';

export const AdminGstPage: React.FC<AdminGstPageProps> = ({
  adminApiBaseUrl,
  onToast,
}) => {
  const perms = useAdminPermissions();
  const [gstView, setGstView] = useState<'invoices' | 'filing' | 'generate' | 'turnover' | 'compliance' | 'registration'>('invoices');

  // GST invoices state
  const [gstInvoices, setGstInvoices] = useState<any[]>([]);
  const [isLoadingInvoices, setIsLoadingInvoices] = useState(false);

  // GST filing summary state
  const [filingSummary, setFilingSummary] = useState<any[]>([]);
  const [isLoadingFiling, setIsLoadingFiling] = useState(false);

  // HSN codes state
  const [hsnCodes, setHsnCodes] = useState<any[]>([]);

  // Generate invoice form state
  const [generateUid, setGenerateUid] = useState('');
  const [generateAmount, setGenerateAmount] = useState('');
  const [generateDesc, setGenerateDesc] = useState('TTS Services');
  const [generateHsn, setGenerateHsn] = useState(HSN_SAC_DEFAULT);

  // Mark filing form state
  const [filingPeriodKey, setFilingPeriodKey] = useState('');
  const [filingGstin, setFilingGstin] = useState('');
  const [filingReturnType, setFilingReturnType] = useState('GSTR-3B');

  // Annual turnover state
  const [annualTurnover, setAnnualTurnover] = useState<any | null>(null);
  const [isLoadingTurnover, setIsLoadingTurnover] = useState(false);

  // Compliance checklist state
  const [complianceItems, setComplianceItems] = useState<any[]>([]);
  const [isLoadingCompliance, setIsLoadingCompliance] = useState(false);

  // GST registration state
  const [gstRegistration, setGstRegistration] = useState<any | null>(null);
  const [isLoadingRegistration, setIsLoadingRegistration] = useState(false);

  const reloadInvoices = useCallback(async () => {
    setIsLoadingInvoices(true);
    try {
      const items = await fetchAdminGstInvoices(adminApiBaseUrl);
      setGstInvoices(items);
    } catch {
      onToast('Failed to load GST invoices.', 'error');
    } finally {
      setIsLoadingInvoices(false);
    }
  }, [adminApiBaseUrl, onToast]);

  const reloadFiling = useCallback(async () => {
    setIsLoadingFiling(true);
    try {
      const items = await fetchAdminGstFilingSummary(adminApiBaseUrl);
      setFilingSummary(items);
    } catch {
      onToast('Failed to load filing summary.', 'error');
    } finally {
      setIsLoadingFiling(false);
    }
  }, [adminApiBaseUrl, onToast]);

  const loadHsnCodes = useCallback(async () => {
    try {
      const items = await fetchAdminGstHsnCodes(adminApiBaseUrl);
      setHsnCodes(items);
    } catch {
      // Non-critical
    }
  }, [adminApiBaseUrl]);

  const reloadTurnover = useCallback(async () => {
    setIsLoadingTurnover(true);
    try {
      const data = await fetchAdminGstAnnualTurnover(adminApiBaseUrl);
      setAnnualTurnover(data);
    } catch {
      onToast('Failed to load annual turnover.', 'error');
    } finally {
      setIsLoadingTurnover(false);
    }
  }, [adminApiBaseUrl, onToast]);

  const reloadCompliance = useCallback(async () => {
    setIsLoadingCompliance(true);
    try {
      const items = await fetchAdminGstComplianceChecklist(adminApiBaseUrl);
      setComplianceItems(items);
    } catch {
      onToast('Failed to load compliance checklist.', 'error');
    } finally {
      setIsLoadingCompliance(false);
    }
  }, [adminApiBaseUrl, onToast]);

  const reloadRegistration = useCallback(async () => {
    setIsLoadingRegistration(true);
    try {
      const data = await fetchAdminGstRegistrationStatus(adminApiBaseUrl);
      setGstRegistration(data);
    } catch {
      onToast('Failed to load GST registration status.', 'error');
    } finally {
      setIsLoadingRegistration(false);
    }
  }, [adminApiBaseUrl, onToast]);

  useEffect(() => {
    void reloadInvoices();
    void reloadFiling();
    void loadHsnCodes();
    void reloadTurnover();
    void reloadCompliance();
    void reloadRegistration();
  }, [reloadInvoices, reloadFiling, loadHsnCodes, reloadTurnover, reloadCompliance, reloadRegistration]);

  const handleGenerateInvoice = async () => {
    const uid = generateUid.trim();
    const amount = Math.round(asNumber(generateAmount));
    if (!uid || amount <= 0) {
      onToast('Enter a valid UID and amount.', 'info');
      return;
    }
    await perms.withSaving('gst_generate', async () => {
      await generateAdminGstInvoice(adminApiBaseUrl, {
        uid, amount, description: generateDesc, hsnSacCode: generateHsn,
      });
      setGenerateUid('');
      setGenerateAmount('');
      await reloadInvoices();
      onToast(`GST invoice generated for ₹${amount.toLocaleString()}.`, 'success');
    });
  };

  const handleExportCsv = async () => {
    try {
      const blob = await exportAdminGstCsv(adminApiBaseUrl);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `gst-invoices-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      onToast('GST CSV exported.', 'success');
    } catch {
      onToast('Failed to export CSV.', 'error');
    }
  };

  const handleMarkFiled = async () => {
    const periodKey = filingPeriodKey.trim() || new Date().toISOString().slice(0, 7);
    await perms.withSaving('gst_mark_filed', async () => {
      await markAdminGstPeriodFiled(adminApiBaseUrl, periodKey, {
        gstin: filingGstin.trim() || undefined,
        returnType: filingReturnType,
      });
      setFilingPeriodKey('');
      await reloadFiling();
      onToast(`Period ${periodKey} marked as filed.`, 'success');
    });
  };

  // GST period computation
  const currentPeriod = new Date().toISOString().slice(0, 7);
  const lastPeriod = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 7);

  const periodInvoices = gstInvoices.filter(
    (inv) => inv.periodKey === currentPeriod || inv.periodKey === lastPeriod,
  );
  const totalTaxable = periodInvoices.reduce((sum, inv) => sum + (inv.amount || 0), 0);
  const totalTax = periodInvoices.reduce((sum, inv) => sum + (inv.taxAmount || 0), 0);

  return (
    <section className="rounded-2xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] p-4 shadow-[var(--vf-shadow-soft)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-sm font-bold text-[color:var(--vf-text)]">
            GST Compliance (Micro Enterprise)
          </div>
          <p className="mt-1 text-xs text-[color:var(--vf-text-muted)]">
            Invoice generation, filing records, HSN/SAC tracking for Indian GST. HSN: {HSN_SAC_DEFAULT} (Audio/Video).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={handleExportCsv} className="rounded border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)] px-2.5 py-1.5 text-xs font-semibold text-[color:var(--vf-accent-primary)]">
            Export CSV
          </button>
          <button onClick={() => { void reloadInvoices(); void reloadFiling(); }} className="rounded border-[color:var(--vf-border)]/40 px-2.5 py-1.5 text-xs font-semibold text-[color:var(--vf-text)]">
            Refresh
          </button>
        </div>
      </div>

      {/* Period summary card */}
      <div className="mb-4 grid gap-3 md:grid-cols-4">
        <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3">
          <div className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Period</div>
          <div className="mt-1 text-lg font-bold text-[color:var(--vf-text)]">{currentPeriod}</div>
        </div>
        <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3">
          <div className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Taxable Value</div>
          <div className="mt-1 text-lg font-bold text-[color:var(--vf-text)]">{formatInr(totalTaxable)}</div>
        </div>
        <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3">
          <div className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">GST @{GST_RATE}%</div>
          <div className="mt-1 text-lg font-bold text-[color:var(--vf-text)]">{formatInr(totalTax)}</div>
        </div>
        <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3">
          <div className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">CGST / SGST</div>
          <div className="mt-1 text-lg font-bold text-[color:var(--vf-text)]">{formatInr(Math.round(totalTax / 2))} / {formatInr(Math.round(totalTax / 2))}</div>
        </div>
        <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3">
          <div className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">IGST (Inter-state)</div>
          <div className="mt-1 text-lg font-bold text-[color:var(--vf-text)]">{formatInr(0)}</div>
          <div className="mt-0.5 text-[8px] text-[color:var(--vf-text-muted)]">No interstate transactions</div>
        </div>
      </div>

      {/* View tabs */}
      <div className="mb-4 flex flex-wrap gap-2">
        {([
          ['invoices', 'Invoices'],
          ['filing', 'Filing Records'],
          ['turnover', 'Turnover'],
          ['compliance', 'Compliance'],
          ['registration', 'GST Reg'],
          ['generate', 'Generate Invoice'],
        ] as const).map(([tabId, label]) => (
          <button
            key={tabId}
            onClick={() => setGstView(tabId)}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
              gstView === tabId
                ? 'border-[color:var(--vf-accent-primary)]/30 bg-[color:var(--vf-accent-primary-soft)] text-[color:var(--vf-accent-primary)]'
                : 'border-[color:var(--vf-border)]/40 text-[color:var(--vf-text)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* GST Invoices */}
      {gstView === 'invoices' && (
        <div className="space-y-3">
          {isLoadingInvoices ? (
            <div className="py-4 text-center text-xs text-[color:var(--vf-text-muted)]">Loading invoices...</div>
          ) : gstInvoices.length === 0 ? (
            <div className="py-4 text-center text-xs text-[color:var(--vf-text-muted)]">No GST invoices found. Generate invoices from paid transactions.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[color:var(--vf-border)]/20 text-[color:var(--vf-text-muted)]">
                    <th className="px-2 py-1.5 text-left font-semibold">Invoice #</th>
                    <th className="px-2 py-1.5 text-left font-semibold">UID</th>
                    <th className="px-2 py-1.5 text-right font-semibold">Amount</th>
                    <th className="px-2 py-1.5 text-right font-semibold">GST ({GST_RATE}%)</th>
                    <th className="px-2 py-1.5 text-right font-semibold">Total</th>
                    <th className="px-2 py-1.5 text-left font-semibold">HSN</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Period</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {gstInvoices.map((inv, i) => (
                    <tr key={inv.id || i} className="border-b border-[color:var(--vf-border)]/10 hover:bg-[color:var(--vf-surface-soft)]/50">
                      <td className="px-2 py-1.5 font-mono text-[10px] font-semibold">{inv.invoiceNumber}</td>
                      <td className="px-2 py-1.5 font-mono text-[10px]">{inv.uid?.slice(0, 16)}</td>
                      <td className="px-2 py-1.5 text-right">{formatInr(inv.amount)}</td>
                      <td className="px-2 py-1.5 text-right">{formatInr(inv.taxAmount)}</td>
                      <td className="px-2 py-1.5 text-right font-bold">{formatInr(inv.totalAmount)}</td>
                      <td className="px-2 py-1.5 font-mono text-[10px]">{inv.hsnSacCode || HSN_SAC_DEFAULT}</td>
                      <td className="px-2 py-1.5">{inv.periodKey}</td>
                      <td className="px-2 py-1.5">{inv.createdAt ? new Date(inv.createdAt).toLocaleDateString() : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Filing Records */}
      {gstView === 'filing' && (
        <div className="space-y-4">
          {/* Existing filing periods */}
          {isLoadingFiling ? (
            <div className="py-4 text-center text-xs text-[color:var(--vf-text-muted)]">Loading filing records...</div>
          ) : filingSummary.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[color:var(--vf-border)]/20 text-[color:var(--vf-text-muted)]">
                    <th className="px-2 py-1.5 text-left font-semibold">Period</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Filed</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Filed At</th>
                    <th className="px-2 py-1.5 text-left font-semibold">Return Type</th>
                    <th className="px-2 py-1.5 text-left font-semibold">GSTIN</th>
                  </tr>
                </thead>
                <tbody>
                  {filingSummary.map((fs: any) => (
                    <tr key={fs.id || fs.periodKey} className="border-b border-[color:var(--vf-border)]/10 hover:bg-[color:var(--vf-surface-soft)]/50">
                      <td className="px-2 py-1.5 font-semibold">{fs.periodKey}</td>
                      <td className="px-2 py-1.5">
                        <span className={`inline-flex rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                          fs.filed ? 'bg-green-500/20 text-green-500' : 'bg-amber-500/20 text-amber-500'
                        }`}>
                          {fs.filed ? 'Filed' : 'Pending'}
                        </span>
                      </td>
                      <td className="px-2 py-1.5">{fs.filedAt ? new Date(fs.filedAt).toLocaleDateString() : '-'}</td>
                      <td className="px-2 py-1.5">{fs.returnType || 'GSTR-3B'}</td>
                      <td className="px-2 py-1.5 font-mono text-[10px]">{fs.gstin || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Mark period as filed */}
          <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-4">
            <div className="mb-2 text-xs font-semibold text-[color:var(--vf-text)]">Mark Period as Filed</div>
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label htmlFor="filing-period" className="block text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Period (YYYY-MM)</label>
                <input
                  id="filing-period"
                  type="text"
                  value={filingPeriodKey}
                  onChange={(e) => setFilingPeriodKey(e.target.value)}
                  placeholder={currentPeriod}
                  className="mt-1 w-28 rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1 text-xs"
                />
              </div>
              <div>
                <label htmlFor="filing-gstin" className="block text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">GSTIN (optional)</label>
                <input
                  id="filing-gstin"
                  type="text"
                  value={filingGstin}
                  onChange={(e) => setFilingGstin(e.target.value)}
                  placeholder="Micro enterprise"
                  className="mt-1 w-40 rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1 text-xs"
                />
              </div>
              <div>
                <label htmlFor="filing-return-type" className="block text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Return Type</label>
                <select
                  id="filing-return-type"
                  value={filingReturnType}
                  onChange={(e) => setFilingReturnType(e.target.value)}
                  className="mt-1 rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1 text-xs"
                >
                  <option value="GSTR-3B">GSTR-3B (Monthly)</option>
                  <option value="GSTR-4">GSTR-4 (Composition)</option>
                  <option value="GSTR-1">GSTR-1 (Outward)</option>
                </select>
              </div>
              <button
                onClick={handleMarkFiled}
                className="rounded bg-[color:var(--vf-accent-primary)] px-3 py-1.5 text-xs font-semibold text-white"
              >
                Mark Filed
              </button>
            </div>
          </div>

          {/* HSN/SAC Codes reference */}
          <details className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3">
            <summary className="cursor-pointer text-xs font-semibold text-[color:var(--vf-text)]">HSN/SAC Codes Reference</summary>
            <div className="mt-2 space-y-1">
              {hsnCodes.map((hc: any) => (
                <div key={hc.code} className="flex items-center gap-2 text-xs">
                  <code className="rounded bg-[color:var(--vf-surface)] px-1.5 py-0.5 font-mono text-[10px]">{hc.code}</code>
                  <span className="text-[color:var(--vf-text-muted)]">{hc.description}</span>
                  <span className="ml-auto font-semibold">{hc.gstRate}%</span>
                </div>
              ))}
            </div>
          </details>
        </div>
      )}

      {/* Annual Turnover */}
      {gstView === 'turnover' && (
        <div className="space-y-4">
          {isLoadingTurnover ? (
            <div className="py-8 text-center text-xs text-[color:var(--vf-text-muted)]">Loading annual turnover data...</div>
          ) : annualTurnover ? (
            <>
              {/* Annual summary cards */}
              <div className="grid gap-3 md:grid-cols-3">
                <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3">
                  <div className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">FY {annualTurnover.currentYear - 1}-{String(annualTurnover.currentYear).slice(2)}</div>
                  <div className="mt-1 text-lg font-bold text-[color:var(--vf-text)]">{formatInr(annualTurnover.totalInr)}</div>
                </div>
                <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3">
                  <div className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Projected Annual</div>
                  <div className="mt-1 text-lg font-bold text-[color:var(--vf-text)]">{formatInr(annualTurnover.projectedInr)}</div>
                </div>
                <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3">
                  <div className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Threshold</div>
                  <div className="mt-1 text-lg font-bold text-[color:var(--vf-text)]">₹20L / ₹5Cr</div>
                </div>
              </div>

              {/* Progress bar */}
              <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-4">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-semibold text-[color:var(--vf-text)]">Annual Turnover Progress</span>
                  <span className={annualTurnover.totalInr >= 5000000 ? 'text-red-500 font-bold' : annualTurnover.totalInr >= 2000000 ? 'text-amber-500 font-bold' : 'text-green-500 font-bold'}>
                    {Math.min(100, Math.round((annualTurnover.totalInr / 5000000) * 100))}%
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-[color:var(--vf-surface)]">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      annualTurnover.totalInr >= 5000000 ? 'bg-red-500' : annualTurnover.totalInr >= 2000000 ? 'bg-amber-500' : 'bg-gradient-to-r from-green-500 to-green-400'
                    }`}
                    style={{ width: `${Math.min(100, (annualTurnover.totalInr / 5000000) * 100)}%` }}
                  />
                </div>
                <div className="mt-1 flex justify-between text-[9px] text-[color:var(--vf-text-muted)]">
                  <span>₹0</span>
                  <span>₹20L (GST threshold)</span>
                  <span>₹5Cr (E-invoice threshold)</span>
                </div>
              </div>

              {/* Monthly bars */}
              <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-4">
                <div className="mb-2 text-xs font-semibold text-[color:var(--vf-text)]">Monthly Breakdown</div>
                <div className="space-y-1.5">
                  {annualTurnover.months?.map((m: any) => {
                    const maxVal = Math.max(...annualTurnover.months.map((x: any) => x.taxableInr), 1);
                    const pct = (m.taxableInr / maxVal) * 100;
                    return (
                      <div key={m.month} className="flex items-center gap-2 text-xs">
                        <span className="w-16 flex-shrink-0 text-[10px] text-[color:var(--vf-text-muted)]">{m.month}</span>
                        <div className="flex-1 overflow-hidden rounded-full bg-[color:var(--vf-surface)]" style={{ height: '16px' }}>
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-blue-500 to-blue-400"
                            style={{ width: `${Math.max(2, pct)}%` }}
                          />
                        </div>
                        <span className="w-20 text-right text-[10px] font-semibold text-[color:var(--vf-text)]">{formatInr(m.taxableInr)}</span>
                        <span className="w-16 text-right text-[9px] text-[color:var(--vf-text-muted)]">GST: {formatInr(m.taxInr)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="py-8 text-center text-xs text-[color:var(--vf-text-muted)]">No turnover data available.</div>
          )}
        </div>
      )}

      {/* Compliance Checklist */}
      {gstView === 'compliance' && (
        <div className="space-y-4">
          {isLoadingCompliance ? (
            <div className="py-8 text-center text-xs text-[color:var(--vf-text-muted)]">Loading compliance checklist...</div>
          ) : complianceItems.length > 0 ? (
            <div className="space-y-2">
              {complianceItems.map((item: any) => (
                <div key={item.id} className="flex items-center justify-between rounded-xl border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3">
                  <div className="flex items-center gap-3">
                    <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-bold ${
                      item.met ? 'bg-green-500/20 text-green-500' : 'bg-red-500/20 text-red-500'
                    }`}>
                      {item.met ? '✓' : '✗'}
                    </span>
                    <div>
                      <div className="text-xs font-semibold text-[color:var(--vf-text)]">{item.label}</div>
                      {item.note && <div className="mt-0.5 text-[9px] text-[color:var(--vf-text-muted)]">{item.note}</div>}
                    </div>
                  </div>
                  <span className={`rounded-full px-2 py-0.5 text-[9px] font-semibold ${
                    item.met ? 'bg-green-500/20 text-green-500' : 'bg-amber-500/20 text-amber-500'
                  }`}>
                    {item.met ? 'Compliant' : 'Pending'}
                  </span>
                </div>
              ))}
              {/* Summary */}
              <div className="mt-4 rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-3 text-center">
                <span className="text-xs text-[color:var(--vf-text)]">
                  Compliance Score: <strong>{complianceItems.filter((i: any) => i.met).length}/{complianceItems.length}</strong>
                  {' '}({Math.round((complianceItems.filter((i: any) => i.met).length / complianceItems.length) * 100)}%)
                </span>
              </div>
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-[color:var(--vf-text-muted)]">No compliance data available.</div>
          )}
        </div>
      )}

      {/* GST Registration Status */}
      {gstView === 'registration' && (
        <div className="space-y-4">
          {isLoadingRegistration ? (
            <div className="py-8 text-center text-xs text-[color:var(--vf-text-muted)]">Loading GST registration status...</div>
          ) : gstRegistration ? (
            <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-4">
              <div className="flex items-center gap-3">
                <span className={`flex h-10 w-10 items-center justify-center rounded-full text-lg ${
                  gstRegistration.registered ? 'bg-green-500/20 text-green-500' : 'bg-amber-500/20 text-amber-500'
                }`}>
                  {gstRegistration.registered ? '✓' : '!'}
                </span>
                <div>
                  <div className="text-sm font-bold text-[color:var(--vf-text)]">
                    {gstRegistration.registered ? 'GST Registered' : 'Not Registered'}
                  </div>
                  <div className="mt-0.5 text-[10px] text-[color:var(--vf-text-muted)]">{gstRegistration.statusMessage}</div>
                </div>
              </div>
              {gstRegistration.registered && (
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <div className="rounded-lg border border-[color:var(--vf-border)]/30 p-3">
                    <div className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">GSTIN</div>
                    <div className="mt-1 font-mono text-xs font-bold text-[color:var(--vf-text)]">{gstRegistration.gstin}</div>
                  </div>
                  <div className="rounded-lg border border-[color:var(--vf-border)]/30 p-3">
                    <div className="text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Trade Name</div>
                    <div className="mt-1 text-xs font-bold text-[color:var(--vf-text)]">{gstRegistration.tradeName}</div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-[color:var(--vf-text-muted)]">Registration data unavailable.</div>
          )}
        </div>
      )}

      {/* Generate Invoice */}
      {gstView === 'generate' && (
        <div className="rounded-xl border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface-soft)] p-4">
          <div className="mb-3 text-xs font-semibold text-[color:var(--vf-text)]">
            Generate GST Invoice from Payment Data
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">User UID
              <input
                type="text"
                value={generateUid}
                onChange={(e) => setGenerateUid(e.target.value)}
                placeholder="usr_..."
                className="mt-1 block w-full rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1.5 text-xs font-mono"
              /></label>
            </div>
            <div>
              <label className="block text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Amount (paise)
              <input
                type="number"
                value={generateAmount}
                onChange={(e) => setGenerateAmount(e.target.value)}
                placeholder="10000 = ₹100"
                className="mt-1 block w-full rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1.5 text-xs"
              /></label>
              {generateAmount && (
                <div className="mt-1 text-[10px] text-[color:var(--vf-text-muted)]">
                  Taxable: ₹{Math.round(asNumber(generateAmount) / 100).toLocaleString()} | 
                  GST: ₹{Math.round(asNumber(generateAmount) * GST_RATE / 10000).toLocaleString()} | 
                  Total: ₹{Math.round(asNumber(generateAmount) * (100 + GST_RATE) / 10000).toLocaleString()}
                </div>
              )}
            </div>
            <div>
              <label htmlFor="generate-hsn" className="block text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">HSN/SAC Code</label>
              <select
                id="generate-hsn"
                value={generateHsn}
                onChange={(e) => setGenerateHsn(e.target.value)}
                className="mt-1 block w-full rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1.5 text-xs"
              >
                {hsnCodes.map((hc: any) => (
                  <option key={hc.code} value={hc.code}>{hc.code} — {hc.description} ({hc.gstRate}%)</option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2 lg:col-span-3">
              <label className="block text-[9px] font-semibold uppercase tracking-wider text-[color:var(--vf-text-muted)]">Description
              <input
                type="text"
                value={generateDesc}
                onChange={(e) => setGenerateDesc(e.target.value)}
                placeholder="TTS Services"
                className="mt-1 block w-full rounded border border-[color:var(--vf-border)]/40 bg-[color:var(--vf-surface)] px-2 py-1.5 text-xs"
              /></label>
            </div>
          </div>
          <button
            onClick={handleGenerateInvoice}
            className="mt-4 rounded bg-[color:var(--vf-accent-primary)] px-4 py-2 text-xs font-semibold text-white"
          >
            Generate GST Invoice
          </button>
        </div>
      )}
    </section>
  );
};
