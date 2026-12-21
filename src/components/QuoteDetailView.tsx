import React from 'react';
import {
  ArrowLeft,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Link2,
  Loader2,
  Lock,
  MessageSquareText,
  Printer,
} from 'lucide-react';
import type {
  CompanyProfile,
  Language,
  QuoteStatus,
  SavedQuote,
} from '@/types';
import type { TranslatorFn } from '@/i18n';
import type { ToastType } from '@/hooks/useToast';
import { UNITS } from '@/i18n/constants';
import { formatCurrency, getLocaleForLang } from '@/engine/numbers';
import { openPrintReport, type ReportType } from '@/utils/printReport';
import { Card } from './Card';

interface QuoteDetailViewProps {
  quote: SavedQuote;
  companyProfile: CompanyProfile;
  lang: Language;
  t: TranslatorFn;
  onBack: () => void;
  onSendToCalculator: (quote: SavedQuote) => void;
  onStatusChange: (id: string, status: QuoteStatus) => void;
  whiteLabelAllowed?: boolean;
  productionPdfAllowed?: boolean;
  onSyncToAccounting?: (quote: SavedQuote) => void;
  accountingBridgeEnabled?: boolean;
  syncingQuoteId?: string | null;
  onUpgradeRequest?: () => void;
  onShowToast?: (message: string, type?: ToastType) => void;
}

const STATUS_BADGE_CLASS: Record<QuoteStatus, string> = {
  draft: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20',
  sent: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20',
  approved: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
  production: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
  completed: 'bg-teal-500/10 text-teal-600 dark:text-teal-400 border-teal-500/20',
  rejected: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20',
};

const ALL_STATUSES: QuoteStatus[] = [
  'draft',
  'sent',
  'approved',
  'production',
  'completed',
  'rejected',
];

export const QuoteDetailView: React.FC<QuoteDetailViewProps> = ({
  quote,
  companyProfile,
  lang,
  t,
  onBack,
  onSendToCalculator,
  onStatusChange,
  whiteLabelAllowed = true,
  productionPdfAllowed = true,
  onSyncToAccounting,
  accountingBridgeEnabled = false,
  syncingQuoteId = null,
  onUpgradeRequest,
  onShowToast,
}) => {
  const formatQuoteDate = (isoOrStr: string) => {
    const parsed = new Date(isoOrStr);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString(getLocaleForLang(lang));
    }
    return isoOrStr;
  };

  const handlePrint = (reportType: ReportType) => {
    if (reportType === 'production' && !productionPdfAllowed) {
      onShowToast?.(t('paywall_feature_locked'), 'info');
      onUpgradeRequest?.();
      return;
    }

    const approvalUrl =
      reportType === 'client' && quote.publicToken && typeof window !== 'undefined'
        ? `${window.location.origin}/q/${quote.publicToken}`
        : null;

    const res = openPrintReport({
      reportType,
      draft: quote.draft,
      result: quote.snapshot,
      companyProfile,
      lang,
      currency: quote.currency,
      whiteLabelAllowed,
      approvalUrl,
      t,
    });
    if (!res.ok) {
      onShowToast?.(t('pdf_popup_blocked'), 'error');
    }
  };

  const fmt = (val: number) => formatCurrency(val, quote.currency, lang);
  const { snapshot, draft } = quote;
  const profitPositive = snapshot.totalProfit >= 0;

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="btn-outline btn-sm self-start flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t('back_to_history')}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSendToCalculator(quote)}
            className="btn-primary btn-sm flex items-center gap-1.5 font-semibold"
          >
            <Calculator className="w-4 h-4" />
            <span>{t('send_to_calculator')}</span>
          </button>

          <button
            type="button"
            onClick={() => handlePrint('client')}
            className="btn-outline btn-sm flex items-center gap-1.5 font-semibold"
          >
            <Printer className="w-4 h-4" />
            <span>{t('print_quote_action')}</span>
          </button>

          <button
            type="button"
            onClick={() => handlePrint('production')}
            className="btn-outline btn-sm flex items-center gap-1.5"
          >
            {productionPdfAllowed ? (
              <ClipboardCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-amber-500" />
            )}
            <span>{t('production_order_pdf')}</span>
            {!productionPdfAllowed && (
              <span className="px-1 py-0.2 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                {t('pro_lock_badge')}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => handlePrint('internal')}
            className="btn-outline btn-sm flex items-center gap-1.5"
          >
            <FileText className="w-4 h-4 text-[var(--text-secondary)]" />
            <span>{t('internal_report_pdf')}</span>
          </button>

          {onSyncToAccounting && (
            <button
              type="button"
              onClick={() => onSyncToAccounting(quote)}
              disabled={syncingQuoteId === quote.id}
              className="btn-outline btn-sm flex items-center gap-1.5"
              title={
                accountingBridgeEnabled
                  ? t('accounting_send_quote_btn')
                  : t('accounting_not_configured_toast')
              }
            >
              {syncingQuoteId === quote.id ? (
                <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-primary)]" />
              ) : quote.accountingSyncedAt ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              ) : (
                <Link2 className="w-4 h-4 text-[var(--accent-primary)]" />
              )}
              <span>
                {syncingQuoteId === quote.id
                  ? t('accounting_sending_btn')
                  : t('accounting_send_quote_btn')}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Quote Header & Metadata */}
      <Card title={t('quote_detail_title')} icon={<FileText className="w-4 h-4" />}>
        <div className="flex flex-col md:flex-row justify-between items-start gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-lg font-extrabold text-[var(--text-primary)]">
                {quote.quoteNumber}
              </span>
              <select
                value={quote.status}
                onChange={(e) => onStatusChange(quote.id, e.target.value as QuoteStatus)}
                className={`text-xs font-semibold px-2.5 py-1 rounded-full border cursor-pointer ${
                  STATUS_BADGE_CLASS[quote.status]
                }`}
                aria-label={t('quote_status')}
              >
                {ALL_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {t(`status_${st}`)}
                  </option>
                ))}
              </select>
            </div>
            <div className="text-base font-bold text-[var(--text-primary)]">
              {draft.clientName.trim() || draft.items[0]?.name?.trim() || quote.quoteNumber}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
              {draft.clientTaxId && (
                <span>
                  {t('client_tax_id')}: <strong className="text-[var(--text-primary)]">{draft.clientTaxId}</strong>
                </span>
              )}
              {draft.clientEmail && (
                <span>
                  {t('client_email')}: <strong className="text-[var(--text-primary)]">{draft.clientEmail}</strong>
                </span>
              )}
              {draft.clientPhone && (
                <span>
                  {t('client_phone')}: <strong className="text-[var(--text-primary)]">{draft.clientPhone}</strong>
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs text-[var(--text-secondary)] bg-[var(--bg-tertiary)]/50 border border-[var(--border-color)] rounded-xl px-4 py-3">
            <span>{t('pdf_issue_date')}:</span>
            <span className="font-semibold text-[var(--text-primary)] text-right">
              {formatQuoteDate(quote.createdAt)}
            </span>
            <span>{t('pdf_valid_until')}:</span>
            <span className="font-semibold text-[var(--text-primary)] text-right">
              {quote.validUntil ? formatQuoteDate(quote.validUntil) : '—'}
            </span>
            <span>{t('total_printed_area')}:</span>
            <span className="font-semibold text-[var(--text-primary)] text-right tabular-nums">
              {snapshot.totalPrintedAreaM2.toFixed(2)} m²
            </span>
            <span>{t('pieces_qty')}:</span>
            <span className="font-semibold text-[var(--text-primary)] text-right tabular-nums">
              {snapshot.totalPieces} {t('pieces_short')}
            </span>
            {snapshot.totalInkMl > 0 && (
              <>
                <span>{t('ink')}:</span>
                <span className="font-semibold text-[var(--text-primary)] text-right tabular-nums">
                  {snapshot.totalInkMl.toFixed(1)} ml
                </span>
              </>
            )}
            {quote.accountingSyncedAt && (
              <>
                <span>{t('accounting_synced_badge')}:</span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400 text-right">
                  {formatQuoteDate(quote.accountingSyncedAt)}
                </span>
              </>
            )}
          </div>
        </div>

        {(quote.approvedByName || quote.approvedAt || quote.clientComment) && (
          <div
            className={`mt-4 p-3 rounded-xl border text-xs ${
              quote.status === 'rejected'
                ? 'bg-red-500/5 border-red-500/25 text-red-700 dark:text-red-300'
                : 'bg-emerald-500/5 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            <div className="font-bold">
              {quote.status === 'rejected'
                ? t('public_portal_rejected_banner')
                : t('public_portal_approved_banner')}
            </div>
            {(quote.approvedByName || quote.approvedAt) && (
              <div className="mt-0.5 opacity-90">
                {quote.approvedByName ? t('client_decided_by', { name: quote.approvedByName }) : ''}
                {quote.approvedByName && quote.approvedAt ? ' • ' : ''}
                {quote.approvedAt ? formatQuoteDate(quote.approvedAt) : ''}
              </div>
            )}
            {quote.clientComment && (
              <div className="mt-1 italic opacity-90">&ldquo;{quote.clientComment}&rdquo;</div>
            )}
          </div>
        )}
      </Card>

      {/* Financial Summary KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            {t('total_cost')}
          </div>
          <div className="mt-1 text-lg font-extrabold text-red-500 tabular-nums">
            {fmt(snapshot.totalCost)}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            {t('subtotal_ex_tax')}
          </div>
          <div className="mt-1 text-lg font-extrabold text-[var(--text-primary)] tabular-nums">
            {fmt(snapshot.totalSalePrice)}
          </div>
          {snapshot.clientDiscountAmount > 0 && (
            <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5 tabular-nums">
              -{snapshot.clientDiscountPct}% ({fmt(snapshot.clientDiscountAmount)})
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            {t('tax_amount')} ({snapshot.taxRate.toFixed(1)}%)
          </div>
          <div className="mt-1 text-lg font-extrabold text-[var(--text-primary)] tabular-nums">
            {fmt(snapshot.taxAmount)}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--accent-primary)]/30 bg-blue-500/5 p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
            {t('final_price_inc_tax')}
          </div>
          <div className="mt-1 text-lg font-extrabold text-[var(--accent-primary)] tabular-nums">
            {fmt(snapshot.totalPriceWithTax)}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-4 col-span-2 md:col-span-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            {t('net_profit')}
          </div>
          <div
            className={`mt-1 text-lg font-extrabold tabular-nums ${
              profitPositive ? 'text-emerald-500' : 'text-red-500'
            }`}
          >
            {fmt(snapshot.totalProfit)}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)] mt-0.5 tabular-nums">
            {t('real_margin')}: <strong>{snapshot.margin.toFixed(1)}%</strong>
          </div>
        </div>
      </div>

      {/* Line Items Breakdown */}
      <Card title={t('quote_items_title')}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-blue-500/10 text-xs text-[var(--text-primary)] uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">{t('pdf_item_col')}</th>
                <th className="px-4 py-3">{t('pdf_dims_col')}</th>
                <th className="px-4 py-3 text-right">{t('pdf_qty_col')}</th>
                <th className="px-4 py-3 text-right">{t('total_cost')}</th>
                <th className="px-4 py-3 text-right">{t('pdf_unit_price_col')}</th>
                <th className="px-4 py-3 text-right">{t('pdf_subtotal_col')}</th>
                <th className="px-4 py-3 text-right">{t('net_profit')}</th>
                <th className="px-4 py-3 text-right">{t('real_margin')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {snapshot.items.map((itemCalc, index) => {
                const draftItem = draft.items.find((d) => d.id === itemCalc.itemId) ?? draft.items[index];
                const unitLabel = UNITS[itemCalc.unit]?.defaultUnit ?? itemCalc.unit;
                const itemMarginClass =
                  itemCalc.pricing.margin < 0
                    ? 'text-red-500'
                    : itemCalc.pricing.margin < 25
                    ? 'text-amber-500'
                    : 'text-emerald-500';
                const itemProfitClass =
                  itemCalc.pricing.totalProfit >= 0 ? 'text-emerald-500' : 'text-red-500';

                return (
                  <tr key={itemCalc.itemId || index} className="hover:bg-blue-500/5 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[var(--text-primary)]">
                        {itemCalc.name?.trim() || draftItem?.name?.trim() || `${t('item_default_name')} ${index + 1}`}
                      </div>
                      <div className="text-xs text-[var(--text-muted)]">
                        {itemCalc.substrateType === 'sheet' ? t('substrate_sheet') : t('substrate_roll')}
                        {itemCalc.doubleSided ? ` • ${t('double_sided')}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--text-secondary)] whitespace-nowrap tabular-nums">
                      <div>
                        {itemCalc.width} × {itemCalc.height} {unitLabel}
                      </div>
                      <div className="text-[var(--text-muted)]">
                        {itemCalc.printedAreaM2.toFixed(2)} m²
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[var(--text-primary)]">
                      {itemCalc.piecesSold} {t('pieces_short')}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-red-500 font-medium">
                      {fmt(itemCalc.costs.total)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[var(--text-secondary)]">
                      {fmt(itemCalc.pricing.unitSalePrice)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold text-[var(--text-primary)]">
                      {fmt(itemCalc.pricing.totalSalePrice)}
                    </td>
                    <td className={`px-4 py-3 text-right tabular-nums font-semibold ${itemProfitClass}`}>
                      {fmt(itemCalc.pricing.totalProfit)}
                    </td>
                    <td className={`px-4 py-3 text-right tabular-nums font-bold ${itemMarginClass}`}>
                      {itemCalc.pricing.margin.toFixed(1)}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Notes */}
      {(draft.clientNotes?.trim() || draft.internalNotes?.trim()) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {draft.clientNotes?.trim() && (
            <Card title={t('client_notes')} icon={<MessageSquareText className="w-4 h-4 text-emerald-500" />}>
              <p className="text-sm text-[var(--text-secondary)] whitespace-pre-wrap">
                {draft.clientNotes}
              </p>
            </Card>
          )}
          {draft.internalNotes?.trim() && (
            <Card title={t('internal_notes')} icon={<Lock className="w-4 h-4 text-amber-500" />}>
              <p className="text-sm text-[var(--text-secondary)] whitespace-pre-wrap">
                {draft.internalNotes}
              </p>
            </Card>
          )}
        </div>
      )}
    </div>
  );
};
