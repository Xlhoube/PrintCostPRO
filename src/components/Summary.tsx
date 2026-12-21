import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  ClipboardCheck,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Printer,
  Receipt,
  TrendingDown,
} from 'lucide-react';
import type {
  CompanyProfile,
  CurrencyCode,
  Language,
  PlanEntitlements,
  QuoteCalculationResult,
  QuoteDraft,
} from '@/types';
import type { TranslatorFn } from '@/i18n';
import type { ToastType } from '@/hooks/useToast';
import { openPrintReport, type ReportType } from '@/utils/printReport';
import {
  buildPdfCoverMessage,
  buildQuoteShareText,
  resolveApprovalLinkForShare,
  shareQuotePdfChannel,
} from '@/utils/share';
import { HelpTip } from './HelpTip';

interface SummaryProps {
  draft: QuoteDraft;
  result: QuoteCalculationResult;
  companyProfile: CompanyProfile;
  lang: Language;
  currency: CurrencyCode;
  formatCurrency: (val: number) => string;
  entitlements?: PlanEntitlements;
  onOpenBilling?: () => void;
  onOpenCompanyProfile?: () => void;
  onApplySuggestedPvp?: () => void;
  onPublishPublicQuote?: (opts?: { silent?: boolean }) => Promise<string | null>;
  /** Already-published `/q/<token>` path for the active saved quote (Cloud Pro only). */
  existingPublicPath?: string | null;
  onOpenPublicUrl?: (path: string) => void;
  t: TranslatorFn;
  showToast: (message: string, type?: ToastType) => void;
}

const StatRow: React.FC<{ label: string; value: string; isTotal?: boolean; color?: string }> = ({
  label,
  value,
  isTotal,
  color,
}) => (
  <div
    className={`flex justify-between items-center py-2 ${
      isTotal
        ? 'border-t border-[var(--border-color)] mt-2 pt-3'
        : 'border-b border-dashed border-[var(--border-color)] last:border-0'
    }`}
  >
    <span className={isTotal ? 'font-bold text-sm' : 'text-xs sm:text-sm text-[var(--text-secondary)]'}>
      {label}
    </span>
    <span
      className={`tabular-nums ${isTotal ? 'font-extrabold text-lg' : 'font-semibold text-sm'} ${
        color || 'text-[var(--text-primary)]'
      }`}
    >
      {value}
    </span>
  </div>
);

export const Summary: React.FC<SummaryProps> = ({
  draft,
  result,
  companyProfile,
  lang,
  currency,
  formatCurrency,
  entitlements,
  onOpenBilling,
  onOpenCompanyProfile,
  onApplySuggestedPvp,
  onPublishPublicQuote,
  existingPublicPath = null,
  onOpenPublicUrl,
  t,
  showToast,
}) => {
  const [publishedPath, setPublishedPath] = useState<string | null>(existingPublicPath);
  const [includeApprovalLink, setIncludeApprovalLink] = useState(true);
  const [publishingPublic, setPublishingPublic] = useState(false);
  const [printingClient, setPrintingClient] = useState(false);
  const [sharingChannel, setSharingChannel] = useState<'whatsapp' | 'email' | null>(null);

  const profitPositive = result.totalProfit >= 0;
  const whiteLabelAllowed = entitlements ? entitlements.whiteLabelPdf : true;
  const productionPdfAllowed = entitlements ? entitlements.productionOrderPdf : true;
  const shareAllowed = entitlements ? entitlements.csvAndShare : true;
  const publicPortalAllowed = entitlements ? entitlements.publicPortal : true;
  const approvalLinkActive = publicPortalAllowed && includeApprovalLink && Boolean(onPublishPublicQuote);

  useEffect(() => {
    setPublishedPath(publicPortalAllowed ? existingPublicPath : null);
  }, [existingPublicPath, publicPortalAllowed, draft.id]);

  /**
   * Cloud Pro only: silently publishes (or re-publishes) the quote to the public
   * approval portal and returns the absolute `/q/<token>` URL. Never throws, never
   * writes to the clipboard, never shows paywall toasts - share flows keep working.
   */
  const resolveApprovalUrl = async (): Promise<string | null> => {
    const resolved = await resolveApprovalLinkForShare({
      approvalLinkActive,
      existingPath: publishedPath,
      publishSilent: onPublishPublicQuote
        ? () => onPublishPublicQuote({ silent: true })
        : undefined,
    });
    if (resolved.path) {
      setPublishedPath(resolved.path);
    }
    return resolved.absoluteUrl;
  };

  const handleLockedFeature = () => {
    showToast(t('paywall_feature_locked'), 'info');
    onOpenBilling?.();
  };

  const validateClientSendReadiness = (): boolean => {
    if (!draft.clientName.trim()) {
      showToast(t('send_requires_client_name'), 'warning');
      if (typeof document !== 'undefined') {
        const el = document.getElementById('client_name');
        el?.focus();
      }
      return false;
    }
    if (!companyProfile.name.trim()) {
      showToast(t('send_requires_company_profile'), 'warning');
      onOpenCompanyProfile?.();
      return false;
    }
    return true;
  };

  const handlePublishPublic = async () => {
    if (!publicPortalAllowed) {
      handleLockedFeature();
      return;
    }
    if (!onPublishPublicQuote) return;
    if (!validateClientSendReadiness()) return;
    setPublishingPublic(true);
    try {
      const path = await onPublishPublicQuote();
      if (path) {
        setPublishedPath(path);
      }
    } finally {
      setPublishingPublic(false);
    }
  };

  const handlePrint = async (reportType: ReportType) => {
    if (reportType === 'production' && !productionPdfAllowed) {
      handleLockedFeature();
      return;
    }

    if (reportType === 'client') {
      if (!validateClientSendReadiness()) return;
      if (printingClient) return;
      setPrintingClient(true);
      try {
        const approvalUrl = approvalLinkActive ? await resolveApprovalUrl() : null;
        const res = openPrintReport({
          reportType,
          draft,
          result,
          companyProfile,
          lang,
          currency,
          whiteLabelAllowed,
          approvalUrl,
          t,
        });
        if (!res.ok) {
          showToast(t('pdf_popup_blocked'), 'error');
        }
      } finally {
        setPrintingClient(false);
      }
      return;
    }

    const res = openPrintReport({
      reportType,
      draft,
      result,
      companyProfile,
      lang,
      currency,
      whiteLabelAllowed,
      approvalUrl: null,
      t,
    });
    if (!res.ok) {
      showToast(t('pdf_popup_blocked'), 'error');
    }
  };

  const handleCopySummary = async () => {
    if (!shareAllowed) {
      handleLockedFeature();
      return;
    }
    if (!validateClientSendReadiness()) return;
    const approvalUrl = await resolveApprovalUrl();
    const shareText = buildQuoteShareText({
      draft,
      result,
      companyProfile,
      lang,
      currency,
      approvalUrl,
      t,
    });
    try {
      await navigator.clipboard.writeText(shareText);
      showToast(t('toast_summary_copied'), 'success');
    } catch {
      showToast(t('toast_summary_copied'), 'info');
    }
  };

  const handleSharePdf = async (channel: 'whatsapp' | 'email') => {
    if (!shareAllowed) {
      handleLockedFeature();
      return;
    }
    if (!validateClientSendReadiness()) return;
    if (sharingChannel) return;
    setSharingChannel(channel);
    try {
      const [approvalUrl, { generateClientQuotePdfFile }] = await Promise.all([
        resolveApprovalUrl(),
        import('@/utils/quotePdf'),
      ]);
      const pdfFile = await generateClientQuotePdfFile({
        draft,
        result,
        companyProfile,
        lang,
        currency,
        whiteLabelAllowed,
        approvalUrl,
        t,
      });
      const coverMessage = buildPdfCoverMessage({
        draft,
        result,
        companyProfile,
        lang,
        currency,
        approvalUrl,
        channel,
        t,
      });
      const subject = `${t('pdf_quote_title')} ${draft.quoteNumber} - ${companyProfile.name.trim() || 'PrintCost Pro'}`;
      const outcome = await shareQuotePdfChannel({
        channel,
        pdfFile,
        draft,
        title: subject,
        coverMessage,
        subject,
      });

      if (outcome.mode === 'native_share') {
        showToast(
          t(approvalUrl ? 'toast_pdf_shared_with_link' : 'toast_pdf_shared_success', {
            filename: outcome.filename,
          }),
          'success'
        );
      } else if (outcome.mode === 'fallback_download') {
        showToast(
          t(channel === 'whatsapp' ? 'toast_pdf_downloaded_whatsapp' : 'toast_pdf_downloaded_email', {
            filename: outcome.filename,
          }),
          'info'
        );
      }
    } catch {
      showToast(t('toast_pdf_error'), 'error');
    } finally {
      setSharingChannel(null);
    }
  };

  const handleWhatsAppShare = () => {
    void handleSharePdf('whatsapp');
  };

  const handleEmailShare = () => {
    void handleSharePdf('email');
  };

  interface TableRow {
    itemLabel: string;
    description: string;
    consumption: string;
    total: number;
  }

  const rows: TableRow[] = [];
  result.items.forEach((item, idx) => {
    const itemTag = item.name.trim() || `${t('item_default_name')} #${idx + 1}`;
    const b = item.costs.breakdown;

    if (b.vinil && item.costs.vinil > 0) {
      const extraInfo = b.vinil.nesting?.fitsOnRoll
        ? ` • ${b.vinil.nesting.linearMeters.toFixed(2)}m (${t('nesting_waste')} ${b.vinil.nesting.wastePercent.toFixed(1)}%)`
        : '';
      rows.push({
        itemLabel: itemTag,
        description: `${t('vinyl')}: ${b.vinil.name}`,
        consumption: `${b.vinil.billedAreaM2.toFixed(2)} m²${extraInfo}`,
        total: item.costs.vinil,
      });
    }
    if (b.sheet && item.costs.sheet > 0) {
      const extraInfo = b.sheet.nesting?.fitsOnSheet
        ? ` • ${b.sheet.nesting.sheetsNeeded} ${t('sheets_short')} (${t('nesting_waste')} ${b.sheet.nesting.wastePercent.toFixed(1)}%)`
        : '';
      rows.push({
        itemLabel: itemTag,
        description: `${t('rigid_sheet')}: ${b.sheet.name}`,
        consumption: `${b.sheet.billedAreaM2.toFixed(2)} m²${extraInfo}`,
        total: item.costs.sheet,
      });
    }
    if (b.lamination && item.costs.lamination > 0) {
      rows.push({
        itemLabel: itemTag,
        description: `${t('lamination')}: ${b.lamination.name}`,
        consumption: `${b.lamination.billedAreaM2.toFixed(2)} m²`,
        total: item.costs.lamination,
      });
    }
    if (b.ink && item.costs.ink > 0) {
      rows.push({
        itemLabel: itemTag,
        description: `${t('ink')}: ${b.ink.name}`,
        consumption: `${b.ink.totalMl.toFixed(1)} ml`,
        total: item.costs.ink,
      });
    }
    b.finishings.forEach((fin) => {
      rows.push({
        itemLabel: itemTag,
        description: `${t('finishing_label')}: ${fin.name}`,
        consumption: `${Number(fin.computedUnits.toFixed(2))} ${fin.unitLabel}`,
        total: fin.totalCost,
      });
    });
    b.extras.forEach((ex) => {
      rows.push({
        itemLabel: itemTag,
        description: `${t('extra')}: ${ex.name}`,
        consumption: `${ex.totalQty} (${ex.mode === 'per_job' ? t('billing_per_job') : t('billing_per_unit')})`,
        total: ex.totalCost,
      });
    });
    if (b.machine && b.machine.totalCost > 0) {
      rows.push({
        itemLabel: itemTag,
        description: `${t('machine_cost_label')}: ${b.machine.name}`,
        consumption: `${Math.round(b.machine.totalHours * 60)} min`,
        total: b.machine.totalCost,
      });
    }
    if (b.cutter && b.cutter.totalCost > 0) {
      rows.push({
        itemLabel: itemTag,
        description: `${t('cutter_select_label')}: ${b.cutter.name}`,
        consumption: `${Math.round(b.cutter.totalHours * 60)} min`,
        total: b.cutter.totalCost,
      });
    }
    if (b.labor && item.costs.labor > 0) {
      rows.push({
        itemLabel: itemTag,
        description: t('labor_label'),
        consumption: `${b.labor.totalMinutes} min (${
          b.labor.mode === 'per_job' ? t('billing_per_job') : t('billing_per_unit')
        })`,
        total: item.costs.labor,
      });
    }
    if (b.shipping && item.costs.shipping > 0) {
      rows.push({
        itemLabel: itemTag,
        description: `${t('shipping_label')}: ${b.shipping.name}`,
        consumption: `${b.shipping.multiplier}x (${
          b.shipping.mode === 'per_job' ? t('billing_per_job') : t('billing_per_unit')
        })`,
        total: item.costs.shipping,
      });
    }
    if (b.packaging && item.costs.packaging > 0) {
      rows.push({
        itemLabel: itemTag,
        description: `${t('packaging_label')}: ${b.packaging.name}`,
        consumption: `${b.packaging.totalQty} (${
          b.packaging.mode === 'per_job' ? t('billing_per_job') : t('billing_per_unit')
        })`,
        total: item.costs.packaging,
      });
    }
    if (item.costs.overhead > 0) {
      rows.push({
        itemLabel: itemTag,
        description: t('overhead_label'),
        consumption: `${b.overheadPercent.toFixed(1)}%`,
        total: item.costs.overhead,
      });
    }
  });

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6" id="resumo">
      {/* Cost Breakdown Table */}
      <div className="xl:col-span-2 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
            <span className="p-1.5 bg-red-500/10 text-red-500 rounded-lg">
              <TrendingDown className="w-4 h-4" />
            </span>
            <span>{t('cost_structure')}</span>
          </h3>
          <div className="text-xs text-[var(--text-secondary)] bg-[var(--bg-tertiary)] px-3 py-1 rounded-full tabular-nums">
            {t('total_printed_area')}:{' '}
            <strong className="text-[var(--text-primary)]">{result.totalPrintedAreaM2.toFixed(2)} m²</strong>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] card-shadow">
          {rows.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[var(--bg-tertiary)] text-[var(--text-secondary)] font-semibold text-xs uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">{t('material_column')}</th>
                    <th className="px-4 py-3 text-right hidden sm:table-cell">{t('consumption_column')}</th>
                    <th className="px-4 py-3 text-right">{t('total_column')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {rows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-[var(--bg-tertiary)]/40 transition-colors">
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-[var(--text-primary)]">{row.description}</div>
                        <div className="text-xs text-[var(--text-muted)]">
                          {result.items.length > 1 ? `${row.itemLabel} • ` : ''}
                          <span className="sm:hidden">{row.consumption}</span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right text-xs text-[var(--text-secondary)] hidden sm:table-cell tabular-nums">
                        {row.consumption}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-[var(--text-primary)] tabular-nums">
                        {formatCurrency(row.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-[var(--bg-tertiary)]/60">
                  <tr>
                    <td colSpan={2} className="px-4 py-3 text-right font-bold text-[var(--text-primary)]">
                      {t('total_cost')}
                    </td>
                    <td className="px-4 py-3 text-right font-extrabold text-red-500 tabular-nums text-base">
                      {formatCurrency(result.totalCost)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center text-sm text-[var(--text-muted)] italic">
              {t('add_materials_prompt')}
            </div>
          )}
        </div>
      </div>

      {/* Right Summary Cards + PDF & Share Actions */}
      <div className="xl:col-span-1 space-y-5">
        {result.totalCost > 0 && result.totalSalePrice === 0 && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-2.5">
            <p className="text-xs font-medium text-amber-800 dark:text-amber-200 leading-relaxed">
              {t('pvp_pending_notice')}
            </p>
            {onApplySuggestedPvp && (
              <button
                type="button"
                onClick={onApplySuggestedPvp}
                className="btn-success btn-sm text-xs w-full font-semibold"
              >
                {t('apply_suggested_price')}
              </button>
            )}
          </div>
        )}

        <div className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl p-5 card-shadow">
          <h3 className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider mb-3 border-b border-[var(--border-color)] pb-2 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-emerald-500" />
            <span>{t('financial_analysis')}</span>
          </h3>
          <div>
            <StatRow label={t('total_sale')} value={formatCurrency(result.totalSalePrice)} />
            <StatRow label={t('total_cost')} value={`-${formatCurrency(result.totalCost)}`} color="text-red-500" />
            <StatRow
              label={t('net_profit')}
              value={`${result.totalProfit > 0 ? '+' : ''}${formatCurrency(result.totalProfit)}`}
              isTotal
              color={profitPositive ? 'text-emerald-500' : 'text-red-500'}
            />
          </div>
        </div>

        <div className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl p-5 card-shadow">
          <h3 className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider mb-3 border-b border-[var(--border-color)] pb-2 flex items-center gap-2">
            <Receipt className="w-4 h-4 text-[var(--accent-primary)]" />
            <span>{t('billing_summary')}</span>
          </h3>
          <div>
            <StatRow label={t('subtotal_ex_tax')} value={formatCurrency(result.totalSalePrice)} />
            <StatRow
              label={`${t('tax_amount')} (${result.taxRate.toFixed(1)}%)`}
              value={formatCurrency(result.taxAmount)}
              color="text-[var(--text-secondary)]"
            />
            <StatRow
              label={t('final_price_inc_tax')}
              value={formatCurrency(result.totalPriceWithTax)}
              isTotal
              color="text-[var(--accent-primary)]"
            />
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between px-0.5 pt-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              {t('pdf_and_portal_label')}
            </span>
            <HelpTip title={t('pdf_and_portal_label')} text={t('help_documents_pdf')} />
          </div>
          <button
            type="button"
            disabled={printingClient}
            onClick={() => void handlePrint('client')}
            className="btn-primary btn-lg w-full flex items-center justify-center gap-2 font-bold shadow-md disabled:opacity-60"
          >
            {printingClient ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileText className="w-4 h-4" />
            )}
            <span>{t('client_quote_pdf')}</span>
          </button>
          <button
            type="button"
            onClick={() => handlePrint('production')}
            className="btn-success w-full py-2.5 flex items-center justify-center gap-2 text-sm font-semibold"
          >
            {productionPdfAllowed ? <ClipboardCheck className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            <span>{t('production_order_pdf')}</span>
            {!productionPdfAllowed && (
              <span className="px-1.5 py-0.5 rounded bg-black/20 text-[10px] font-bold">
                {t('pro_lock_badge')}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => handlePrint('internal')}
            className="btn-outline w-full py-2.5 flex items-center justify-center gap-2 text-sm font-semibold"
          >
            <Printer className="w-4 h-4" />
            <span>{t('internal_report_pdf')}</span>
          </button>

          {/* Cloud Pro: auto-attach online approval link to WhatsApp / Email / Copy / Client PDF */}
          {onPublishPublicQuote &&
            (publicPortalAllowed ? (
              <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeApprovalLink}
                  onChange={(e) => setIncludeApprovalLink(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600"
                />
                <Globe className="w-3.5 h-3.5 shrink-0" />
                <span className="flex-1">{t('share_include_approval_link')}</span>
              </label>
            ) : (
              <button
                type="button"
                onClick={() => {
                  showToast(t('paywall_cloud_feature_locked'), 'info');
                  onOpenBilling?.();
                }}
                className="flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-emerald-500/40 text-xs font-semibold text-[var(--text-secondary)] hover:bg-emerald-500/10 transition-colors text-left"
              >
                <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="flex-1">{t('share_include_approval_link')}</span>
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                  {t('cloud_lock_badge')}
                </span>
              </button>
            ))}

          {/* Quick Share Row */}
          <div className="grid grid-cols-3 gap-2 pt-1">
            <button
              type="button"
              disabled={sharingChannel !== null}
              onClick={handleWhatsAppShare}
              className="btn-outline btn-sm text-xs flex items-center justify-center gap-1 text-emerald-600 dark:text-emerald-400 disabled:opacity-60"
            >
              {sharingChannel === 'whatsapp' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : shareAllowed ? (
                <MessageCircle className="w-3.5 h-3.5" />
              ) : (
                <Lock className="w-3 h-3 text-amber-500" />
              )}
              <span>{sharingChannel === 'whatsapp' ? t('share_pdf_generating') : `${t('share_whatsapp')} PDF`}</span>
            </button>
            <button
              type="button"
              disabled={sharingChannel !== null}
              onClick={handleEmailShare}
              className="btn-outline btn-sm text-xs flex items-center justify-center gap-1 disabled:opacity-60"
            >
              {sharingChannel === 'email' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : shareAllowed ? (
                <Mail className="w-3.5 h-3.5" />
              ) : (
                <Lock className="w-3 h-3 text-amber-500" />
              )}
              <span>{sharingChannel === 'email' ? t('share_pdf_generating') : `${t('share_email')} PDF`}</span>
            </button>
            <button
              type="button"
              onClick={handleCopySummary}
              className="btn-outline btn-sm text-xs flex items-center justify-center gap-1"
            >
              {shareAllowed ? <Copy className="w-3.5 h-3.5" /> : <Lock className="w-3 h-3 text-amber-500" />}
              <span>{t('copy_summary')}</span>
            </button>
          </div>

          {onPublishPublicQuote && (
            <button
              type="button"
              disabled={publishingPublic}
              onClick={handlePublishPublic}
              className="btn-outline w-full py-2.5 flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10"
            >
              {publicPortalAllowed ? <Globe className="w-4 h-4" /> : <Lock className="w-4 h-4 text-amber-500" />}
              <span>{t('public_portal_btn')}</span>
              {!publicPortalAllowed && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                  {t('cloud_lock_badge')}
                </span>
              )}
            </button>
          )}

          {publishedPath && onOpenPublicUrl && (
            <button
              type="button"
              onClick={() => onOpenPublicUrl(publishedPath)}
              className="w-full px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2 hover:bg-emerald-500/20 transition-colors"
            >
              <span className="truncate font-mono">{publishedPath}</span>
              <span className="inline-flex items-center gap-1 shrink-0">
                <span>{t('public_portal_open')}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
