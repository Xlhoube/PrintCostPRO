import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  Globe,
  Loader2,
  Moon,
  Printer,
  Send,
  Sun,
  XCircle,
} from 'lucide-react';
import type { TranslatorFn } from '@/i18n';
import type { ToastType } from '@/hooks/useToast';
import { formatCurrency, formatLocalDate } from '@/engine/numbers';
import {
  fetchPublicQuote,
  submitPublicQuoteDecision,
} from '@/services/appwrite/publicQuoteService';
import type {
  AppRoute,
  Language,
  PublicQuoteRecord,
  ThemeMode,
} from '@/types';

const LANGUAGE_CODES: readonly Language[] = ['pt', 'en', 'fr', 'es'];

interface PublicQuoteViewProps {
  token: string | null;
  lang: Language;
  setLang: (lang: Language) => void;
  theme: ThemeMode;
  toggleTheme: () => void;
  t: TranslatorFn;
  navigate: (to: AppRoute | string) => void;
  onDecisionApplied?: (updated: PublicQuoteRecord) => void;
  showToast: (message: string, type?: ToastType) => void;
}

export const PublicQuoteView: React.FC<PublicQuoteViewProps> = ({
  token,
  lang,
  setLang,
  theme,
  toggleTheme,
  t,
  navigate,
  onDecisionApplied,
  showToast,
}) => {
  const [record, setRecord] = useState<PublicQuoteRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [approverName, setApproverName] = useState('');
  const [clientComment, setClientComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [preselectedAction] = useState<'approved' | 'rejected' | null>(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('action')?.toLowerCase();
    if (raw === 'approve' || raw === 'approved') return 'approved';
    if (raw === 'reject' || raw === 'rejected') return 'rejected';
    return null;
  });
  const decisionSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    if (!token) {
      setRecord(null);
      setLoading(false);
      return;
    }

    fetchPublicQuote(token)
      .then((found) => {
        if (!cancelled) {
          setRecord(found);
          if (found?.clientName) {
            setApproverName((prev) => prev || found.clientName);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setRecord(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (!loading && record?.decision === 'pending' && preselectedAction && decisionSectionRef.current) {
      decisionSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [loading, record?.decision, preselectedAction]);

  const handleDecision = async (decision: 'approved' | 'rejected') => {
    if (!record || !token) return;
    const cleanName = approverName.trim();
    if (!cleanName) {
      showToast(t('public_portal_approver_name'), 'error');
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitPublicQuoteDecision(
        token,
        decision,
        cleanName,
        clientComment.trim()
      );
      if (result.ok) {
        setRecord(result.quote);
        onDecisionApplied?.(result.quote);
        showToast(
          decision === 'approved'
            ? t('public_portal_approved_banner')
            : t('public_portal_rejected_banner'),
          decision === 'approved' ? 'success' : 'info'
        );
      } else if (result.error === 'already_decided') {
        if (result.quote) {
          setRecord(result.quote);
          onDecisionApplied?.(result.quote);
        }
        showToast(t('public_portal_already_decided'), 'info');
      } else {
        showToast(t('public_portal_submit_error'), 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const fmt = (val: number) =>
    formatCurrency(val, record?.currency ?? 'EUR', lang);

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Toolbar */}
      <header className="print:hidden border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-600 rounded-lg text-white">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                {record?.company.name || t('app_name')}
              </div>
              {record && (
                <div className="text-[11px] font-mono text-slate-500">
                  {record.quoteNumber}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {record && (
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-800"
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t('public_portal_print_btn')}</span>
              </button>
            )}

            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
              <Globe className="w-3.5 h-3.5 text-slate-500" />
              <select
                aria-label={t('language_label')}
                value={lang}
                onChange={(e) => setLang(e.target.value as Language)}
                className="bg-transparent text-xs font-medium focus:outline-none"
              >
                {LANGUAGE_CODES.map((code) => (
                  <option key={code} value={code} className="dark:bg-slate-800">
                    {code.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              title={t('toggle_theme')}
              aria-label={t('toggle_theme')}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => navigate('/app')}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{t('public_portal_back_app')}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-8 space-y-6">
        {loading ? (
          <div
            role="status"
            aria-busy="true"
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-12 text-center text-sm text-slate-500 flex items-center justify-center gap-2"
          >
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>{t('loading_label')}</span>
          </div>
        ) : !record ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-4">
            <XCircle className="w-10 h-10 text-rose-500 mx-auto" />
            <h1 className="text-lg font-bold">{t('public_portal_not_found')}</h1>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
            >
              {t('legal_back_home')}
            </button>
          </div>
        ) : (
          <>
            {/* Status Banner if Decided */}
            {record.decision === 'approved' && (
              <div className="rounded-2xl border border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 p-5 flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-1 text-sm">
                  <div className="font-bold text-emerald-800 dark:text-emerald-200">
                    {t('public_portal_approved_banner')}
                  </div>
                  <div className="text-xs text-emerald-700 dark:text-emerald-300">
                    {record.approvedByName} • {formatLocalDate(record.decidedAt, lang)}
                  </div>
                  {record.clientComment && (
                    <div className="text-xs text-slate-700 dark:text-slate-300 italic pt-1">
                      “{record.clientComment}”
                    </div>
                  )}
                </div>
              </div>
            )}

            {record.decision === 'rejected' && (
              <div className="rounded-2xl border border-rose-400 bg-rose-50 dark:bg-rose-950/40 p-5 flex items-start gap-3">
                <XCircle className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-1 text-sm">
                  <div className="font-bold text-rose-800 dark:text-rose-200">
                    {t('public_portal_rejected_banner')}
                  </div>
                  <div className="text-xs text-rose-700 dark:text-rose-300">
                    {record.approvedByName} • {formatLocalDate(record.decidedAt, lang)}
                  </div>
                  {record.clientComment && (
                    <div className="text-xs text-slate-700 dark:text-slate-300 italic pt-1">
                      “{record.clientComment}”
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Commercial Quote Document */}
            <article className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-lg p-6 sm:p-10 space-y-8">
              {/* Company + Quote Metadata */}
              <div className="flex flex-col sm:flex-row justify-between items-start gap-6 pb-6 border-b border-slate-200 dark:border-slate-800">
                <div className="space-y-2">
                  {record.company.logoDataUrl && (
                    <img
                      src={record.company.logoDataUrl}
                      alt={record.company.name || 'Logo'}
                      className="max-h-14 w-auto object-contain mb-2"
                    />
                  )}
                  <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                    {record.company.name || 'PrintCost Pro'}
                  </h1>
                  <div className="text-xs text-slate-500 dark:text-slate-400 space-y-0.5">
                    {record.company.taxId && (
                      <div>
                        {t('client_tax_id')}: {record.company.taxId}
                      </div>
                    )}
                    {record.company.address && <div>{record.company.address}</div>}
                    {(record.company.email || record.company.phone) && (
                      <div>
                        {[record.company.email, record.company.phone].filter(Boolean).join(' • ')}
                      </div>
                    )}
                  </div>
                </div>

                <div className="sm:text-right space-y-1">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-600">
                    {t('pdf_quote_title')}
                  </div>
                  <div className="text-2xl font-extrabold font-mono text-slate-900 dark:text-white">
                    {record.quoteNumber}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {t('pdf_issue_date')}: {formatLocalDate(record.issuedAt, lang)}
                  </div>
                  {record.validUntil && (
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {t('pdf_valid_until')}: {formatLocalDate(record.validUntil, lang)}
                    </div>
                  )}
                </div>
              </div>

              {/* Client Block */}
              {(record.clientName || record.clientTaxId) && (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    {t('pdf_billed_to')}
                  </div>
                  <div className="font-semibold text-sm text-slate-900 dark:text-white">
                    {record.clientName}
                  </div>
                  {record.clientTaxId && (
                    <div className="text-xs text-slate-500">
                      {t('client_tax_id')}: {record.clientTaxId}
                    </div>
                  )}
                </div>
              )}

              {/* Mobile Line Items Cards (no clipped SUBTOTAL column) */}
              <div className="sm:hidden space-y-3">
                {record.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 p-3.5 space-y-2"
                  >
                    <div className="font-semibold text-sm text-slate-900 dark:text-white">
                      {item.name}
                    </div>
                    {(item.substrateSummary || item.finishingsSummary.length > 0 || item.doubleSided) && (
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {[
                          item.substrateSummary,
                          item.doubleSided ? t('double_sided') : '',
                          ...item.finishingsSummary,
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                      </div>
                    )}
                    <div className="text-xs font-mono text-slate-600 dark:text-slate-300">
                      {item.dimensionsLabel} • {item.piecesSold} {t('pieces_short')}
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-700 text-xs tabular-nums">
                      <span className="text-slate-500 dark:text-slate-400">
                        {t('pdf_unit_price_col')}: <strong className="font-mono text-slate-700 dark:text-slate-200">{fmt(item.unitSalePrice)}</strong>
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {t('pdf_subtotal_col')}: <span className="font-mono">{fmt(item.totalSalePrice)}</span>
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Line Items Table */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="border-b-2 border-slate-200 dark:border-slate-700 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-3 pr-4">{t('pdf_item_col')}</th>
                      <th className="py-3 pr-4">{t('pdf_dims_col')}</th>
                      <th className="py-3 pr-4 text-right">{t('pdf_qty_col')}</th>
                      <th className="py-3 pr-4 text-right">{t('pdf_unit_price_col')}</th>
                      <th className="py-3 text-right">{t('pdf_subtotal_col')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {record.items.map((item, idx) => (
                      <tr key={idx}>
                        <td className="py-3.5 pr-4">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {item.name}
                          </div>
                          {(item.substrateSummary || item.finishingsSummary.length > 0 || item.doubleSided) && (
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              {[
                                item.substrateSummary,
                                item.doubleSided ? t('double_sided') : '',
                                ...item.finishingsSummary,
                              ]
                                .filter(Boolean)
                                .join(' • ')}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 pr-4 font-mono text-xs text-slate-600 dark:text-slate-300">
                          {item.dimensionsLabel}
                        </td>
                        <td className="py-3.5 pr-4 text-right font-mono tabular-nums">{item.piecesSold}</td>
                        <td className="py-3.5 pr-4 text-right font-mono tabular-nums">{fmt(item.unitSalePrice)}</td>
                        <td className="py-3.5 text-right font-mono tabular-nums font-bold">
                          {fmt(item.totalSalePrice)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Financial Totals */}
              <div className="flex justify-end">
                <div className="w-full sm:w-80 space-y-2 text-sm border-t border-slate-200 dark:border-slate-800 pt-4">
                  {record.clientDiscountPct > 0 && (
                    <>
                      <div className="flex justify-between text-slate-500">
                        <span>{t('gross_subtotal')}</span>
                        <span className="font-mono tabular-nums">{fmt(record.grossSalePrice)}</span>
                      </div>
                      <div className="flex justify-between text-amber-600">
                        <span>
                          {t('client_discount_applied')} ({record.clientDiscountPct}%)
                        </span>
                        <span className="font-mono tabular-nums">-{fmt(record.clientDiscountAmount)}</span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-slate-300">{t('subtotal_ex_tax')}</span>
                    <span className="font-mono tabular-nums font-semibold">{fmt(record.subtotalExTax)}</span>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>
                      {t('tax_amount')} ({record.taxRate.toFixed(1)}%)
                    </span>
                    <span className="font-mono tabular-nums">{fmt(record.taxAmount)}</span>
                  </div>
                  <div className="flex justify-between text-lg font-extrabold text-emerald-600 dark:text-emerald-400 border-t border-slate-200 dark:border-slate-700 pt-2">
                    <span>{t('final_price_inc_tax')}</span>
                    <span className="font-mono tabular-nums">{fmt(record.totalPriceWithTax)}</span>
                  </div>
                </div>
              </div>

              {/* Client Notes & Company Terms */}
              {(record.clientNotes || record.company.terms || record.company.iban) && (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 p-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <div className="font-bold text-slate-800 dark:text-slate-200">
                    {t('pdf_terms_title')}
                  </div>
                  {record.clientNotes && <p className="whitespace-pre-line">{record.clientNotes}</p>}
                  {record.company.terms && (
                    <p className="whitespace-pre-line">{record.company.terms}</p>
                  )}
                  {record.company.iban && (
                    <div className="font-mono pt-1">IBAN: {record.company.iban}</div>
                  )}
                </div>
              )}

              {!record.whiteLabelAllowed && (
                <div className="text-center text-[11px] text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800">
                  {t('pdf_free_watermark')}
                </div>
              )}
            </article>

            {/* Interactive Client Decision Panel */}
            {record.decision === 'pending' && (
              <section
                ref={decisionSectionRef}
                className={`print:hidden bg-white dark:bg-slate-900 rounded-2xl border-2 p-6 shadow-md space-y-4 ${
                  preselectedAction === 'rejected'
                    ? 'border-rose-500/60'
                    : 'border-emerald-500/40'
                }`}
              >
                {preselectedAction && (
                  <div
                    className={`rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center gap-2 ${
                      preselectedAction === 'approved'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
                        : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-700'
                    }`}
                  >
                    {preselectedAction === 'approved' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {t(
                        preselectedAction === 'approved'
                          ? 'public_portal_action_selected_approve'
                          : 'public_portal_action_selected_reject'
                      )}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="public_approver_name"
                      className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
                    >
                      {t('public_portal_approver_name')}
                    </label>
                    <input
                      id="public_approver_name"
                      type="text"
                      value={approverName}
                      onChange={(e) => setApproverName(e.target.value)}
                      placeholder={record.clientName || t('public_portal_approver_placeholder')}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <textarea
                      rows={2}
                      value={clientComment}
                      onChange={(e) => setClientComment(e.target.value)}
                      placeholder={t('public_portal_comment_placeholder')}
                      aria-label={t('public_portal_comment_placeholder')}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 justify-end">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDecision('rejected')}
                    className={`px-4 py-2.5 rounded-xl border border-rose-300 dark:border-rose-700 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50 ${
                      preselectedAction === 'rejected'
                        ? 'bg-rose-600 !text-white border-rose-600 ring-2 ring-rose-500 ring-offset-2 dark:ring-offset-slate-900 hover:!bg-rose-700'
                        : ''
                    }`}
                  >
                    {t('public_portal_reject_btn')}
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDecision('approved')}
                    className={`px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-sm disabled:opacity-50 ${
                      preselectedAction === 'approved'
                        ? 'ring-2 ring-emerald-500 ring-offset-2 dark:ring-offset-slate-900'
                        : ''
                    }`}
                  >
                    <Send className="w-4 h-4" />
                    <span>{t('public_portal_approve_btn')}</span>
                  </button>
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
};
