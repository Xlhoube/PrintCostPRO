import React, { useEffect, useMemo, useState } from 'react';
import { Copy, Download, Eye, FileSpreadsheet, History, Lock, Search, Trash2 } from 'lucide-react';
import type { CompanyProfile, Language, QuoteStatus, SavedQuote } from '@/types';
import type { TranslatorFn } from '@/i18n';
import type { ToastType } from '@/hooks/useToast';
import { formatCurrency, formatLocalDate } from '@/engine/numbers';
import { downloadAccountingInvoiceCsv, downloadQuotesCsv } from '@/utils/csv';
import { Card } from './Card';
import { QuoteDetailView } from './QuoteDetailView';

interface HistoryTableProps {
  quotes: SavedQuote[];
  companyProfile: CompanyProfile;
  whiteLabelAllowed?: boolean;
  productionPdfAllowed?: boolean;
  onSyncToAccounting?: (quote: SavedQuote) => void;
  accountingBridgeEnabled?: boolean;
  syncingQuoteId?: string | null;
  onLoadQuote: (quote: SavedQuote) => void;
  onDuplicateQuote: (quote: SavedQuote) => void;
  onDeleteQuote: (id: string) => void;
  onStatusChange: (id: string, status: QuoteStatus) => void;
  onClearHistory: () => void;
  canExportCsv?: boolean;
  onUpgradeRequest?: () => void;
  onShowToast?: (message: string, type?: ToastType) => void;
  lang: Language;
  t: TranslatorFn;
}

const ITEMS_PER_PAGE = 10;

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

export const HistoryTable: React.FC<HistoryTableProps> = ({
  quotes,
  companyProfile,
  whiteLabelAllowed = true,
  productionPdfAllowed = true,
  onSyncToAccounting,
  accountingBridgeEnabled = false,
  syncingQuoteId = null,
  onLoadQuote,
  onDuplicateQuote,
  onDeleteQuote,
  onStatusChange,
  onClearHistory,
  canExportCsv = true,
  onUpgradeRequest,
  onShowToast,
  lang,
  t,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<QuoteStatus | 'all'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedQuoteId, setSelectedQuoteId] = useState<string | null>(null);

  const selectedQuote = useMemo(
    () => (selectedQuoteId ? quotes.find((q) => q.id === selectedQuoteId) ?? null : null),
    [quotes, selectedQuoteId]
  );

  const filteredQuotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return quotes.filter((quote) => {
      if (statusFilter !== 'all' && quote.status !== statusFilter) return false;
      if (!q) return true;
      const inNumber = quote.quoteNumber.toLowerCase().includes(q);
      const inClient = quote.draft.clientName.toLowerCase().includes(q);
      const inItems = quote.draft.items.some((item) => item.name.toLowerCase().includes(q));
      return inNumber || inClient || inItems;
    });
  }, [quotes, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredQuotes.length / ITEMS_PER_PAGE));

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const paginatedQuotes = filteredQuotes.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const handleExportCSV = () => {
    if (!canExportCsv) {
      onUpgradeRequest?.();
      return;
    }
    if (filteredQuotes.length === 0) return;
    downloadQuotesCsv(filteredQuotes, t);
  };

  const handleExportERP = () => {
    if (!canExportCsv) {
      onUpgradeRequest?.();
      return;
    }
    const exportedCount = downloadAccountingInvoiceCsv(filteredQuotes, t);
    if (exportedCount === 0) {
      onShowToast?.(t('toast_erp_csv_empty'), 'info');
    }
  };

  const formatQuoteDate = (isoOrStr: string) => formatLocalDate(isoOrStr, lang);

  if (selectedQuote) {
    return (
      <QuoteDetailView
        quote={selectedQuote}
        companyProfile={companyProfile}
        lang={lang}
        t={t}
        onBack={() => setSelectedQuoteId(null)}
        onSendToCalculator={(q) => {
          setSelectedQuoteId(null);
          onLoadQuote(q);
        }}
        onStatusChange={onStatusChange}
        whiteLabelAllowed={whiteLabelAllowed}
        productionPdfAllowed={productionPdfAllowed}
        onSyncToAccounting={onSyncToAccounting}
        accountingBridgeEnabled={accountingBridgeEnabled}
        syncingQuoteId={syncingQuoteId}
        onUpgradeRequest={onUpgradeRequest}
        onShowToast={onShowToast}
      />
    );
  }

  return (
    <Card title={t('history_title')} icon={<History className="w-4 h-4" />}>
      <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-3 mb-4">
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder={t('search_placeholder')}
              aria-label={t('search_placeholder')}
              className="w-full h-9 pl-9 pr-3 text-sm"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as QuoteStatus | 'all');
              setCurrentPage(1);
            }}
            className="h-9 px-3 text-xs font-semibold min-w-[150px]"
            aria-label={t('quote_status')}
          >
            <option value="all">{t('filter_all_statuses')}</option>
            {ALL_STATUSES.map((st) => (
              <option key={st} value={st}>
                {t(`status_${st}`)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 justify-end">
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={canExportCsv && filteredQuotes.length === 0}
            className="btn-outline btn-sm flex items-center gap-1.5"
          >
            {canExportCsv ? <Download className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5 text-amber-500" />}
            <span>{t('export_csv')}</span>
            {!canExportCsv && (
              <span className="px-1 py-0.2 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                {t('pro_lock_badge')}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={handleExportERP}
            disabled={canExportCsv && filteredQuotes.length === 0}
            className="btn-outline btn-sm flex items-center gap-1.5"
          >
            {canExportCsv ? <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> : <Lock className="w-3.5 h-3.5 text-amber-500" />}
            <span>{t('export_erp_csv')}</span>
          </button>
          <button
            type="button"
            onClick={onClearHistory}
            disabled={quotes.length === 0}
            className="btn-danger btn-sm flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t('clear_all')}</span>
          </button>
        </div>
      </div>

      {/* Mobile Card List (no clipped columns or truncated status badges) */}
      <div className="md:hidden space-y-3">
        {paginatedQuotes.length > 0 ? (
          paginatedQuotes.map((quote) => {
            const profit = quote.snapshot.totalProfit;
            const profitClass =
              profit > 0 ? 'text-emerald-500' : profit < 0 ? 'text-red-500' : 'text-amber-500';
            const itemCount = quote.draft.items.length;
            const itemLabel =
              itemCount === 1 ? t('quote_item_singular') : t('quote_items_title').toLowerCase();
            const firstItemName = quote.draft.items[0]?.name?.trim() || '';

            return (
              <div
                key={quote.id}
                className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-bold text-[var(--text-primary)]">
                      {quote.quoteNumber}
                    </div>
                    <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {quote.draft.clientName.trim() || firstItemName || quote.quoteNumber}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {formatQuoteDate(quote.createdAt)} • {itemCount} {itemLabel} •{' '}
                      {quote.snapshot.totalPieces} {t('pieces_short')}
                    </div>
                  </div>
                  <select
                    value={quote.status}
                    onChange={(e) => onStatusChange(quote.id, e.target.value as QuoteStatus)}
                    className={`shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full border cursor-pointer ${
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

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-color)] text-xs tabular-nums">
                  <div>
                    <div className="text-[10px] text-[var(--text-muted)]">{t('total_cost')}</div>
                    <div className="font-semibold text-red-500">
                      {formatCurrency(quote.snapshot.totalCost, quote.currency, lang)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--text-muted)]">{t('subtotal_ex_tax')}</div>
                    <div className="font-semibold text-[var(--text-primary)]">
                      {formatCurrency(quote.snapshot.totalSalePrice, quote.currency, lang)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-[var(--text-muted)]">{t('net_profit')}</div>
                    <div className={`font-bold ${profitClass}`}>
                      {formatCurrency(profit, quote.currency, lang)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSelectedQuoteId(quote.id)}
                    aria-label={t('view_quote_action')}
                    className="btn-outline btn-sm text-xs flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{t('view_quote_action')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateQuote(quote)}
                    title={t('duplicate_action')}
                    aria-label={t('duplicate_action')}
                    className="p-2 rounded-lg border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--accent-primary)]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteQuote(quote.id)}
                    title={t('delete_action')}
                    aria-label={t('delete_action')}
                    className="p-2 rounded-lg border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-red-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        ) : (
          <div className="py-10 text-center text-sm text-[var(--text-muted)]">
            {t('history_empty')}
          </div>
        )}
      </div>

      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-blue-500/10 text-xs text-[var(--text-primary)] uppercase tracking-wider">
            <tr>
              <th className="px-4 py-3">{t('date_col')}</th>
              <th className="px-4 py-3">{t('quote_col')}</th>
              <th className="px-4 py-3">{t('quote_status')}</th>
              <th className="px-4 py-3">{t('consumption_col')}</th>
              <th className="px-4 py-3 text-right">{t('total_cost')}</th>
              <th className="px-4 py-3 text-right">{t('subtotal_ex_tax')}</th>
              <th className="px-4 py-3 text-right">{t('net_profit')}</th>
              <th className="px-4 py-3 text-center">{t('actions_col')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-color)]">
            {paginatedQuotes.length > 0 ? (
              paginatedQuotes.map((quote) => {
                const profit = quote.snapshot.totalProfit;
                const profitClass =
                  profit > 0 ? 'text-emerald-500' : profit < 0 ? 'text-red-500' : 'text-amber-500';
                const itemCount = quote.draft.items.length;
                const firstItemName = quote.draft.items[0]?.name?.trim() || '';

                return (
                  <tr
                    key={quote.id}
                    tabIndex={0}
                    onClick={() => setSelectedQuoteId(quote.id)}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedQuoteId(quote.id);
                      }
                    }}
                    className="hover:bg-blue-500/5 focus-visible:bg-blue-500/10 transition-colors cursor-pointer group"
                  >
                    <td className="px-4 py-3 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                      <div className="font-mono font-bold text-[var(--text-primary)]">{quote.quoteNumber}</div>
                      <div>{formatQuoteDate(quote.createdAt)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] transition-colors">
                        {quote.draft.clientName.trim() || firstItemName || quote.quoteNumber}
                      </div>
                      <div className="text-xs text-[var(--text-muted)]">
                        {itemCount}{' '}
                        {itemCount === 1
                          ? t('quote_item_singular')
                          : t('quote_items_title').toLowerCase()}{' '}
                        • {quote.snapshot.totalPieces} {t('pieces_short')}
                      </div>
                    </td>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={quote.status}
                        onChange={(e) => onStatusChange(quote.id, e.target.value as QuoteStatus)}
                        className={`text-xs font-semibold px-2 py-1 rounded-full border cursor-pointer ${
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
                      {(quote.status === 'approved' || quote.status === 'rejected') &&
                        (quote.approvedByName || quote.approvedAt) && (
                          <div
                            className="mt-1 text-[10px] leading-tight text-[var(--text-muted)] max-w-[170px] truncate"
                            title={
                              quote.clientComment
                                ? `${quote.approvedByName ? `${t('client_decided_by', { name: quote.approvedByName })} — ` : ''}"${quote.clientComment}"`
                                : quote.approvedByName
                                ? t('client_decided_by', { name: quote.approvedByName })
                                : undefined
                            }
                          >
                            {quote.approvedByName ? t('client_decided_by', { name: quote.approvedByName }) : ''}
                            {quote.approvedByName && quote.approvedAt ? ' • ' : ''}
                            {quote.approvedAt ? formatQuoteDate(quote.approvedAt) : ''}
                          </div>
                        )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--text-secondary)] whitespace-nowrap tabular-nums">
                      <div>{quote.snapshot.totalPrintedAreaM2.toFixed(2)} m²</div>
                      {quote.snapshot.totalInkMl > 0 && <div>{quote.snapshot.totalInkMl.toFixed(1)} ml</div>}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-red-500/10 text-red-500">
                        {formatCurrency(quote.snapshot.totalCost, quote.currency, lang)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-[var(--text-primary)] tabular-nums">
                      {formatCurrency(quote.snapshot.totalSalePrice, quote.currency, lang)}
                    </td>
                    <td className={`px-4 py-3 text-right font-bold tabular-nums ${profitClass}`}>
                      {formatCurrency(profit, quote.currency, lang)}
                    </td>
                    <td className="px-4 py-3 text-center" onClick={(e) => e.stopPropagation()}>
                      <div className="flex justify-center items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedQuoteId(quote.id)}
                          title={t('view_quote_action')}
                          aria-label={t('view_quote_action')}
                          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--accent-primary)] hover:bg-blue-500/10"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateQuote(quote)}
                          title={t('duplicate_action')}
                          aria-label={t('duplicate_action')}
                          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--accent-primary)] hover:bg-blue-500/10"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteQuote(quote.id)}
                          title={t('delete_action')}
                          aria-label={t('delete_action')}
                          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-red-500 hover:bg-red-500/10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={8} className="text-center py-8 text-[var(--text-muted)]">
                  {t('history_empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {filteredQuotes.length > ITEMS_PER_PAGE && (
        <div className="flex flex-col sm:flex-row justify-between items-center mt-5 text-xs text-[var(--text-secondary)] gap-3">
          <span>
            {t('showing_label')} {startIndex + 1} {t('to_label')}{' '}
            {Math.min(startIndex + ITEMS_PER_PAGE, filteredQuotes.length)} {t('of_label')}{' '}
            {filteredQuotes.length} {t('results_label')}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="btn-outline btn-sm"
            >
              {t('prev_page')}
            </button>
            <span>
              {t('page_label')} {currentPage} {t('of_label')} {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="btn-outline btn-sm"
            >
              {t('next_page')}
            </button>
          </div>
        </div>
      )}
    </Card>
  );
};
