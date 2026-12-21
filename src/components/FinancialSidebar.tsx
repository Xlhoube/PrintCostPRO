import React from 'react';
import {
  AlertTriangle,
  ChevronDown,
  FilePlus2,
  Lock,
  MessageSquareText,
  Save,
  UserPlus,
  Wallet,
} from 'lucide-react';
import type { ClientRecord, QuoteCalculationResult, QuoteDraft, QuoteStatus } from '@/types';
import type { TranslatorFn } from '@/i18n';
import { Card } from './Card';
import { HelpTip } from './HelpTip';

interface FinancialSidebarProps {
  draft: QuoteDraft;
  result: QuoteCalculationResult;
  clients: ClientRecord[];
  onSelectSavedClient: (clientId: string) => void;
  onSaveClientQuick: () => void;
  onApplyMinimumOrder: () => void;
  onUpdateDraft: (updater: (prev: QuoteDraft) => QuoteDraft) => void;
  onSaveQuote: (asNew?: boolean) => void;
  onNewQuote: () => void;
  formatCurrency: (val: number) => string;
  t: TranslatorFn;
}

const QUOTE_STATUSES: QuoteStatus[] = [
  'draft',
  'sent',
  'approved',
  'production',
  'completed',
  'rejected',
];

const TAX_PRESETS = ['0', '6', '13', '23'];

export const FinancialSidebar: React.FC<FinancialSidebarProps> = ({
  draft,
  result,
  clients,
  onSelectSavedClient,
  onSaveClientQuick,
  onApplyMinimumOrder,
  onUpdateDraft,
  onSaveQuote,
  onNewQuote,
  formatCurrency,
  t,
}) => {
  const isEditingSaved = Boolean(draft.id);
  const profitPositive = result.totalProfit >= 0;

  return (
    <div className="space-y-6">
      <Card
        title={t('quote_summary_title')}
        icon={<Wallet className="w-4 h-4" />}
        action={
          <button
            type="button"
            onClick={onNewQuote}
            className="text-xs font-semibold text-[var(--accent-primary)] hover:underline flex items-center gap-1"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>{t('new_quote')}</span>
          </button>
        }
      >
        <div className="space-y-4">
          {/* Saved CRM Client Picker */}
          <div className="space-y-3">
            {clients.length > 0 && (
              <div>
                <label htmlFor="sidebar_saved_client" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  {t('select_saved_client')}
                </label>
                <div className="relative">
                  <select
                    id="sidebar_saved_client"
                    value={draft.clientId ?? ''}
                    onChange={(e) => onSelectSavedClient(e.target.value)}
                    className="w-full h-9 pl-3 pr-8 text-xs font-semibold appearance-none cursor-pointer"
                  >
                    <option value="">{t('select_none')}</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                        {c.company ? ` (${c.company})` : ''}
                        {c.defaultDiscountPct > 0 ? ` [-${c.defaultDiscountPct}%]` : ''}
                      </option>
                    ))}
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-[var(--text-secondary)]">
                    <ChevronDown className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-[var(--text-secondary)]" htmlFor="client_name">
                  {t('client_name')}
                </label>
                {draft.clientName.trim() && !draft.clientId && (
                  <button
                    type="button"
                    onClick={onSaveClientQuick}
                    className="text-[11px] font-semibold text-[var(--accent-primary)] hover:underline flex items-center gap-1"
                  >
                    <UserPlus className="w-3 h-3" />
                    <span>{t('save_client_quick')}</span>
                  </button>
                )}
              </div>
              <input
                id="client_name"
                type="text"
                value={draft.clientName}
                onChange={(e) =>
                  onUpdateDraft((prev) => ({ ...prev, clientId: null, clientName: e.target.value }))
                }
                placeholder={t('client_name_placeholder')}
                className="w-full h-10 px-3 text-sm font-medium"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="quote_number">
                  {t('quote_number')}
                </label>
                <input
                  id="quote_number"
                  type="text"
                  value={draft.quoteNumber}
                  onChange={(e) => onUpdateDraft((prev) => ({ ...prev, quoteNumber: e.target.value }))}
                  className="w-full h-9 px-2.5 text-xs font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="quote_status">
                  {t('quote_status')}
                </label>
                <div className="relative">
                  <select
                    id="quote_status"
                    value={draft.status}
                    onChange={(e) =>
                      onUpdateDraft((prev) => ({ ...prev, status: e.target.value as QuoteStatus }))
                    }
                    className="w-full h-9 pl-2.5 pr-7 text-xs font-semibold appearance-none cursor-pointer"
                  >
                    {QUOTE_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {t(`status_${st}`)}
                      </option>
                    ))}
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-[var(--text-secondary)]">
                    <ChevronDown className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="valid_until">
                  {t('valid_until')}
                </label>
                <input
                  id="valid_until"
                  type="date"
                  value={draft.validUntil}
                  onChange={(e) => onUpdateDraft((prev) => ({ ...prev, validUntil: e.target.value }))}
                  className="w-full h-9 px-2.5 text-xs"
                />
              </div>

              <div>
                <label className="flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="client_discount">
                  <span>{t('client_discount_label')}</span>
                  <HelpTip title={t('client_discount_label')} text={t('help_client_discount')} />
                </label>
                <input
                  id="client_discount"
                  type="text"
                  inputMode="decimal"
                  value={draft.clientDiscountPct}
                  onChange={(e) =>
                    onUpdateDraft((prev) => ({ ...prev, clientDiscountPct: e.target.value }))
                  }
                  placeholder="0"
                  className="w-full h-9 px-2.5 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1 truncate" htmlFor="sidebar_client_tax_id">
                  {t('client_tax_id')}
                </label>
                <input
                  id="sidebar_client_tax_id"
                  type="text"
                  value={draft.clientTaxId}
                  onChange={(e) => onUpdateDraft((prev) => ({ ...prev, clientTaxId: e.target.value }))}
                  placeholder={t('client_tax_id')}
                  aria-label={t('client_tax_id')}
                  className="w-full h-8 px-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1 truncate" htmlFor="sidebar_client_email">
                  {t('client_email')}
                </label>
                <input
                  id="sidebar_client_email"
                  type="email"
                  value={draft.clientEmail}
                  onChange={(e) => onUpdateDraft((prev) => ({ ...prev, clientEmail: e.target.value }))}
                  placeholder={t('client_email')}
                  aria-label={t('client_email')}
                  className="w-full h-8 px-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1 truncate" htmlFor="sidebar_client_phone">
                  {t('client_phone')}
                </label>
                <input
                  id="sidebar_client_phone"
                  type="text"
                  value={draft.clientPhone}
                  onChange={(e) => onUpdateDraft((prev) => ({ ...prev, clientPhone: e.target.value }))}
                  placeholder={t('client_phone')}
                  aria-label={t('client_phone')}
                  className="w-full h-8 px-2 text-xs"
                />
              </div>
            </div>
          </div>

          {/* Minimum Order Warning */}
          {result.belowMinimumOrder && (
            <div className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                <span>
                  {t('below_minimum_warning', { min: formatCurrency(result.minimumOrderPrice) })}
                </span>
              </div>
              <button
                type="button"
                onClick={onApplyMinimumOrder}
                className="px-2 py-1 rounded-md bg-amber-500 text-white font-bold text-[11px] shrink-0 hover:bg-amber-600"
              >
                {t('apply_minimum_order')}
              </button>
            </div>
          )}

          {/* Aggregated Totals */}
          <div className="bg-[var(--bg-tertiary)]/50 rounded-xl p-4 border border-[var(--border-color)] space-y-2.5">
            {result.clientDiscountAmount > 0 && (
              <>
                <div className="flex justify-between items-baseline text-xs text-[var(--text-secondary)]">
                  <span>{t('gross_subtotal')}</span>
                  <span className="tabular-nums">{formatCurrency(result.grossSalePrice)}</span>
                </div>
                <div className="flex justify-between items-baseline text-xs text-emerald-600 dark:text-emerald-400 font-semibold border-b border-dashed border-[var(--border-color)] pb-2">
                  <span>
                    {t('client_discount_applied')} (-{result.clientDiscountPct.toFixed(1)}%)
                  </span>
                  <span className="tabular-nums">-{formatCurrency(result.clientDiscountAmount)}</span>
                </div>
              </>
            )}

            <div className="flex justify-between items-baseline border-b border-dashed border-[var(--border-color)] pb-2.5">
              <span className="text-xs font-bold uppercase text-[var(--text-secondary)]">
                {t('subtotal_ex_tax')}
              </span>
              <span className="text-lg font-extrabold text-[var(--text-primary)] tabular-nums">
                {formatCurrency(result.totalSalePrice)}
              </span>
            </div>

            <div className="flex justify-between items-baseline border-b border-dashed border-[var(--border-color)] pb-2.5">
              <span className="text-xs font-bold uppercase text-[var(--text-secondary)]">
                {t('total_cost')}
              </span>
              <span className="text-lg font-bold text-red-500 tabular-nums">
                -{formatCurrency(result.totalCost)}
              </span>
            </div>

            <div className="flex justify-between items-center pt-0.5">
              <span
                className={`text-xs font-black uppercase ${
                  profitPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'
                }`}
              >
                {t('net_profit')}
              </span>
              <span
                className={`text-xl font-black px-2.5 py-0.5 rounded-lg tabular-nums ${
                  profitPositive
                    ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                    : 'text-red-500 bg-red-500/10'
                }`}
              >
                {result.totalProfit > 0 ? '+' : ''}
                {formatCurrency(result.totalProfit)}
              </span>
            </div>

            <div className="pt-2 border-t border-[var(--border-color)]">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[var(--text-secondary)] font-medium">{t('real_margin')}</span>
                <span
                  className={`font-bold tabular-nums ${
                    result.margin < 0
                      ? 'text-red-500'
                      : result.margin < 25
                      ? 'text-amber-500'
                      : 'text-emerald-500'
                  }`}
                >
                  {result.margin.toFixed(1)}%
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[var(--bg-secondary)] overflow-hidden border border-[var(--border-color)]">
                <div
                  className={`h-full transition-all ${
                    result.margin < 0
                      ? 'bg-red-500'
                      : result.margin < 25
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.min(Math.max(result.margin, 0), 100)}%` }}
                />
              </div>
            </div>
          </div>

          {/* VAT / Tax */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[var(--text-secondary)]" htmlFor="tax_rate">
                {t('tax_rate_pct')}
              </label>
              <div className="flex gap-1">
                {TAX_PRESETS.map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => onUpdateDraft((prev) => ({ ...prev, taxRate: rate }))}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold border transition-colors ${
                      draft.taxRate === rate
                        ? 'border-[var(--accent-primary)] bg-blue-500/15 text-[var(--accent-primary)]'
                        : 'border-[var(--border-color)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {rate}%
                  </button>
                ))}
              </div>
            </div>
            <input
              id="tax_rate"
              type="text"
              inputMode="decimal"
              value={draft.taxRate}
              onChange={(e) => onUpdateDraft((prev) => ({ ...prev, taxRate: e.target.value }))}
              className="w-full h-9 px-3 text-sm"
            />
            <div className="flex justify-between items-center text-xs text-[var(--text-secondary)] pt-1">
              <span>
                {t('tax_amount')} ({result.taxRate.toFixed(1)}%)
              </span>
              <span className="font-semibold tabular-nums">{formatCurrency(result.taxAmount)}</span>
            </div>
            <div className="flex justify-between items-center pt-2 border-t border-dashed border-[var(--border-color)]">
              <span className="font-bold text-sm text-[var(--text-primary)]">{t('final_price_inc_tax')}</span>
              <span className="text-2xl font-extrabold text-[var(--accent-primary)] tabular-nums">
                {formatCurrency(result.totalPriceWithTax)}
              </span>
            </div>
          </div>

          {/* Separated Client vs Internal Notes */}
          <div className="space-y-3 pt-2 border-t border-[var(--border-color)]">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="client_notes"
                  className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5"
                >
                  <MessageSquareText className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{t('client_notes')}</span>
                </label>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  {t('client_notes_badge')}
                </span>
              </div>
              <textarea
                id="client_notes"
                rows={2}
                value={draft.clientNotes}
                onChange={(e) => onUpdateDraft((prev) => ({ ...prev, clientNotes: e.target.value }))}
                placeholder={t('client_notes_placeholder')}
                className="w-full p-2.5 text-xs resize-y"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="internal_notes"
                  className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5"
                >
                  <Lock className="w-3.5 h-3.5 text-amber-500" />
                  <span>{t('internal_notes')}</span>
                </label>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">
                  {t('internal_notes_badge')}
                </span>
              </div>
              <textarea
                id="internal_notes"
                rows={2}
                value={draft.internalNotes}
                onChange={(e) => onUpdateDraft((prev) => ({ ...prev, internalNotes: e.target.value }))}
                placeholder={t('internal_notes_placeholder')}
                className="w-full p-2.5 text-xs resize-y border-amber-500/30"
              />
            </div>
          </div>

          <div className="pt-1 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => onSaveQuote(false)}
              className="btn-primary w-full py-3 text-sm font-bold shadow-md flex items-center justify-center gap-2"
            >
              <Save className="w-4 h-4" />
              <span>{isEditingSaved ? t('update_quote') : t('save_quote')}</span>
            </button>
            {isEditingSaved && (
              <button
                type="button"
                onClick={() => onSaveQuote(true)}
                className="btn-outline w-full py-2 text-xs font-semibold"
              >
                {t('save_as_new_quote')}
              </button>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
};
