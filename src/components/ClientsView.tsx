import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FilePlus2,
  FolderOpen,
  History,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import type { ClientRecord, ClientTier, CurrencyCode, Language, QuoteStatus, SavedQuote } from '@/types';
import type { TranslatorFn } from '@/i18n';
import type { ToastType } from '@/hooks/useToast';
import { createId, formatCurrency, getLocaleForLang, parseNonNegative } from '@/engine/numbers';
import { Card } from './Card';

interface ClientsViewProps {
  clients: ClientRecord[];
  setClients: React.Dispatch<React.SetStateAction<ClientRecord[]>>;
  quotes: SavedQuote[];
  onCreateQuoteForClient: (client: ClientRecord) => void;
  onLoadQuote?: (quote: SavedQuote) => void;
  onRequestConfirm: (message: string, onConfirm: () => void, danger?: boolean) => void;
  maxClients?: number | null;
  onUpgradeRequest?: () => void;
  onClientSaved?: (client: ClientRecord) => void;
  onClientDeleted?: (id: string) => void;
  lang: Language;
  currency: CurrencyCode;
  t: TranslatorFn;
  showToast: (message: string, type?: ToastType) => void;
}

const CLIENT_TIERS: ClientTier[] = ['retail', 'reseller', 'agency', 'vip'];

const TIER_BADGES: Record<ClientTier, string> = {
  retail: 'bg-slate-500/10 text-slate-600 dark:text-slate-300',
  reseller: 'bg-blue-500/15 text-blue-600 dark:text-blue-400',
  agency: 'bg-purple-500/15 text-purple-600 dark:text-purple-400',
  vip: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
};

const QUOTE_STATUS_BADGE_CLASS: Record<QuoteStatus, string> = {
  draft: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20',
  sent: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20',
  approved: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
  production: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
  completed: 'bg-teal-500/10 text-teal-600 dark:text-teal-400 border-teal-500/20',
  rejected: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20',
};

interface ClientFormState {
  name: string;
  company: string;
  taxId: string;
  email: string;
  phone: string;
  address: string;
  tier: ClientTier;
  defaultDiscountPct: string;
  notes: string;
}

const EMPTY_CLIENT_FORM: ClientFormState = {
  name: '',
  company: '',
  taxId: '',
  email: '',
  phone: '',
  address: '',
  tier: 'retail',
  defaultDiscountPct: '0',
  notes: '',
};

export const ClientsView: React.FC<ClientsViewProps> = ({
  clients,
  setClients,
  quotes,
  onCreateQuoteForClient,
  onLoadQuote,
  onRequestConfirm,
  maxClients = null,
  onUpgradeRequest,
  onClientSaved,
  onClientDeleted,
  lang,
  currency,
  t,
  showToast,
}) => {
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<ClientTier | 'all'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<ClientFormState>(EMPTY_CLIENT_FORM);
  const [expandedClientId, setExpandedClientId] = useState<string | null>(null);

  const clientQuotesMap = useMemo(() => {
    const byId = new Map<string, SavedQuote[]>();
    const byName = new Map<string, SavedQuote[]>();
    for (const q of quotes) {
      const idKey = q.draft.clientId?.trim();
      const nameKey = q.draft.clientName.trim().toLowerCase();
      if (idKey) {
        const list = byId.get(idKey) ?? [];
        list.push(q);
        byId.set(idKey, list);
      } else if (nameKey) {
        const list = byName.get(nameKey) ?? [];
        list.push(q);
        byName.set(nameKey, list);
      }
    }

    const result = new Map<string, SavedQuote[]>();
    for (const c of clients) {
      const matched = [
        ...(byId.get(c.id) ?? []),
        ...(byName.get(c.name.trim().toLowerCase()) ?? []),
      ].sort((a, b) => {
        const tA = new Date(a.updatedAt || a.createdAt).getTime() || 0;
        const tB = new Date(b.updatedAt || b.createdAt).getTime() || 0;
        return tB - tA;
      });
      result.set(c.id, matched);
    }
    return result;
  }, [clients, quotes]);

  const formatQuoteDate = (isoOrStr: string) => {
    const parsed = new Date(isoOrStr);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString(getLocaleForLang(lang));
    }
    return isoOrStr;
  };

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      if (tierFilter !== 'all' && c.tier !== tierFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.company.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.taxId.toLowerCase().includes(q)
      );
    });
  }, [clients, search, tierFilter]);

  const handleOpenNew = () => {
    if (maxClients !== null && clients.length >= maxClients) {
      showToast(t('paywall_clients_limit'), 'info');
      onUpgradeRequest?.();
      return;
    }
    setEditingId(null);
    setForm(EMPTY_CLIENT_FORM);
    setIsFormOpen(true);
  };

  const handleEdit = (c: ClientRecord) => {
    setEditingId(c.id);
    setForm({
      name: c.name,
      company: c.company,
      taxId: c.taxId,
      email: c.email,
      phone: c.phone,
      address: c.address,
      tier: c.tier,
      defaultDiscountPct: String(c.defaultDiscountPct),
      notes: c.notes,
    });
    setIsFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return;

    if (!editingId && maxClients !== null && clients.length >= maxClients) {
      showToast(t('paywall_clients_limit'), 'info');
      onUpgradeRequest?.();
      return;
    }

    const discount = Math.min(100, parseNonNegative(form.defaultDiscountPct));
    const existing = editingId ? clients.find((c) => c.id === editingId) : undefined;

    const record: ClientRecord = {
      id: editingId ?? createId('cli'),
      name,
      company: form.company.trim(),
      taxId: form.taxId.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      address: form.address.trim(),
      tier: form.tier,
      defaultDiscountPct: discount,
      notes: form.notes.trim(),
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };

    if (editingId) {
      setClients((prev) => prev.map((c) => (c.id === editingId ? record : c)));
    } else {
      setClients((prev) => [record, ...prev]);
    }

    onClientSaved?.(record);
    showToast(t('toast_client_saved'), 'success');
    setIsFormOpen(false);
    setEditingId(null);
    setForm(EMPTY_CLIENT_FORM);
  };

  const handleDelete = (id: string) => {
    onRequestConfirm(
      t('confirm_delete_client'),
      () => {
        setClients((prev) => prev.filter((c) => c.id !== id));
        onClientDeleted?.(id);
        showToast(t('toast_client_deleted'), 'success');
      },
      true
    );
  };

  return (
    <div className="space-y-6">
      <Card
        title={t('clients_title')}
        icon={<Users className="w-4 h-4" />}
        action={
          <button
            type="button"
            onClick={handleOpenNew}
            className="btn-primary btn-sm text-xs flex items-center gap-1.5 font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>{t('add_client')}</span>
          </button>
        }
      >
        {isFormOpen && (
          <form
            onSubmit={handleSubmit}
            className="mb-6 p-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-tertiary)]/50 space-y-4"
          >
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              {editingId ? t('edit_client') : t('add_client')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label htmlFor="crm_client_name" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  {t('client_name')} *
                </label>
                <input
                  id="crm_client_name"
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  className="modal-input"
                  required
                />
              </div>
              <div>
                <label htmlFor="crm_client_company" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  {t('client_company')}
                </label>
                <input
                  id="crm_client_company"
                  value={form.company}
                  onChange={(e) => setForm((p) => ({ ...p, company: e.target.value }))}
                  className="modal-input"
                />
              </div>
              <div>
                <label htmlFor="crm_client_tax_id" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  {t('client_tax_id')}
                </label>
                <input
                  id="crm_client_tax_id"
                  value={form.taxId}
                  onChange={(e) => setForm((p) => ({ ...p, taxId: e.target.value }))}
                  className="modal-input"
                />
              </div>
              <div>
                <label htmlFor="crm_client_email" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  {t('client_email')}
                </label>
                <input
                  id="crm_client_email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  className="modal-input"
                />
              </div>
              <div>
                <label htmlFor="crm_client_phone" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  {t('client_phone')}
                </label>
                <input
                  id="crm_client_phone"
                  value={form.phone}
                  onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                  className="modal-input"
                />
              </div>
              <div>
                <label htmlFor="crm_client_tier" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  {t('client_tier')}
                </label>
                <select
                  id="crm_client_tier"
                  value={form.tier}
                  onChange={(e) => setForm((p) => ({ ...p, tier: e.target.value as ClientTier }))}
                  className="modal-input"
                >
                  {CLIENT_TIERS.map((tier) => (
                    <option key={tier} value={tier}>
                      {t(`tier_${tier}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="crm_client_discount" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  {t('client_default_discount')}
                </label>
                <input
                  id="crm_client_discount"
                  type="text"
                  inputMode="decimal"
                  value={form.defaultDiscountPct}
                  onChange={(e) => setForm((p) => ({ ...p, defaultDiscountPct: e.target.value }))}
                  className="modal-input"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="crm_client_address" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  {t('client_address')}
                </label>
                <input
                  id="crm_client_address"
                  value={form.address}
                  onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                  className="modal-input"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label htmlFor="crm_client_notes" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  {t('client_notes_crm')}
                </label>
                <input
                  id="crm_client_notes"
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                  className="modal-input"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsFormOpen(false);
                  setEditingId(null);
                }}
                className="btn-outline btn-sm"
              >
                {t('cancel_btn')}
              </button>
              <button type="submit" className="btn-primary btn-sm px-5">
                {editingId ? t('update_btn') : t('save_btn')}
              </button>
            </div>
          </form>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5 mb-4">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('crm_search_placeholder')}
              aria-label={t('crm_search_placeholder')}
              className="w-full h-9 pl-9 pr-3 text-sm"
            />
          </div>
          <select
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value as ClientTier | 'all')}
            aria-label={t('crm_filter_all_tiers')}
            className="h-9 px-3 text-xs font-semibold min-w-[160px]"
          >
            <option value="all">{t('crm_filter_all_tiers')}</option>
            {CLIENT_TIERS.map((tier) => (
              <option key={tier} value={tier}>
                {t(`tier_${tier}`)}
              </option>
            ))}
          </select>
        </div>

        {filteredClients.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredClients.map((client) => {
              const clientQuotes = clientQuotesMap.get(client.id) ?? [];
              const wonRevenueByCurrency = new Map<CurrencyCode, number>();
              for (const q of clientQuotes) {
                if (q.status === 'approved' || q.status === 'production' || q.status === 'completed') {
                  wonRevenueByCurrency.set(
                    q.currency,
                    (wonRevenueByCurrency.get(q.currency) ?? 0) + q.snapshot.totalSalePrice
                  );
                }
              }
              const wonRevenueEntries = Array.from(wonRevenueByCurrency.entries());
              const approvedCount = clientQuotes.filter(
                (q) => q.status === 'approved' || q.status === 'production' || q.status === 'completed'
              ).length;
              const rejectedCount = clientQuotes.filter((q) => q.status === 'rejected').length;
              const pendingCount = clientQuotes.filter((q) => q.status === 'sent').length;
              const isExpanded = expandedClientId === client.id;

              return (
                <div
                  key={client.id}
                  className="p-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] flex flex-col justify-between gap-3 hover:border-[var(--accent-primary)]/40 transition-colors"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="font-bold text-sm text-[var(--text-primary)] truncate">
                          {client.name}
                        </h4>
                        {client.company && (
                          <div className="text-xs text-[var(--text-secondary)] truncate">
                            {client.company}
                          </div>
                        )}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          TIER_BADGES[client.tier]
                        }`}
                      >
                        {t(`tier_${client.tier}`)}
                      </span>
                    </div>

                    <div className="text-xs text-[var(--text-muted)] space-y-0.5 pt-1">
                      {client.taxId && <div>{t('client_tax_id')}: {client.taxId}</div>}
                      {client.email && <div className="truncate">{client.email}</div>}
                      {client.phone && <div>{client.phone}</div>}
                      {client.defaultDiscountPct > 0 && (
                        <div className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          {t('client_default_discount')}: -{client.defaultDiscountPct}%
                        </div>
                      )}
                    </div>

                    {clientQuotes.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                        {approvedCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>
                              {approvedCount} {t('status_approved')}
                            </span>
                          </span>
                        )}
                        {rejectedCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20">
                            <XCircle className="w-3 h-3" />
                            <span>
                              {rejectedCount} {t('status_rejected')}
                            </span>
                          </span>
                        )}
                        {pendingCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20">
                            <Clock className="w-3 h-3" />
                            <span>
                              {pendingCount} {t('status_sent')}
                            </span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-[var(--border-color)] space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        <span>
                          <strong>{clientQuotes.length}</strong> {t('client_quotes_count').toLowerCase()}
                        </span>
                        {' • '}
                        <strong className="text-[var(--text-primary)] tabular-nums">
                          {wonRevenueEntries.length > 0
                            ? wonRevenueEntries
                                .map(([cur, total]) => formatCurrency(total, cur, lang))
                                .join(' + ')
                            : formatCurrency(0, currency, lang)}
                        </strong>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedClientId((prev) => (prev === client.id ? null : client.id))
                          }
                          aria-expanded={isExpanded}
                          className="btn-outline btn-sm text-[11px] py-1 px-2 flex items-center gap-1"
                        >
                          <History className="w-3.5 h-3.5" />
                          <span>{t('client_history_btn')}</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onCreateQuoteForClient(client)}
                          className="btn-primary btn-sm text-[11px] py-1 px-2.5 flex items-center gap-1"
                        >
                          <FilePlus2 className="w-3.5 h-3.5" />
                          <span>{t('create_quote_for_client')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEdit(client)}
                          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--accent-primary)] hover:bg-blue-500/10"
                          aria-label={t('edit_client')}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(client.id)}
                          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-red-500 hover:bg-red-500/10"
                          aria-label={t('delete_action')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="pt-2 border-t border-[var(--border-color)]/70 space-y-2">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                          {t('client_history_title')}
                        </div>
                        {clientQuotes.length === 0 ? (
                          <div className="text-xs text-[var(--text-muted)] py-2">
                            {t('client_history_empty')}
                          </div>
                        ) : (
                          <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                            {clientQuotes.map((q) => (
                              <div
                                key={q.id}
                                onClick={() => onLoadQuote?.(q)}
                                role={onLoadQuote ? 'button' : undefined}
                                tabIndex={onLoadQuote ? 0 : undefined}
                                onKeyDown={(e) => {
                                  if (onLoadQuote && (e.key === 'Enter' || e.key === ' ')) {
                                    e.preventDefault();
                                    onLoadQuote(q);
                                  }
                                }}
                                className={`p-2.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-tertiary)]/40 text-xs space-y-1 ${
                                  onLoadQuote ? 'cursor-pointer hover:border-[var(--accent-primary)]/50 transition-colors' : ''
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="min-w-0 flex items-center gap-1.5">
                                    <span className="font-mono font-bold text-[var(--text-primary)] truncate">
                                      {q.quoteNumber}
                                    </span>
                                    <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                                      {formatQuoteDate(q.createdAt)}
                                    </span>
                                  </div>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                                      QUOTE_STATUS_BADGE_CLASS[q.status]
                                    }`}
                                  >
                                    {t(`status_${q.status}`)}
                                  </span>
                                </div>

                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                                    {formatCurrency(q.snapshot.totalPriceWithTax, q.currency, lang)}
                                  </span>
                                  {onLoadQuote && (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--accent-primary)]">
                                      <FolderOpen className="w-3 h-3" />
                                      <span>{t('open_action')}</span>
                                    </span>
                                  )}
                                </div>

                                {(q.approvedByName || q.approvedAt) &&
                                  (q.status === 'approved' || q.status === 'rejected') && (
                                    <div className="text-[10px] text-[var(--text-muted)]">
                                      {q.approvedByName
                                        ? t('client_decided_by', { name: q.approvedByName })
                                        : ''}
                                      {q.approvedByName && q.approvedAt ? ' • ' : ''}
                                      {q.approvedAt ? formatQuoteDate(q.approvedAt) : ''}
                                    </div>
                                  )}

                                {q.clientComment && (
                                  <div className="text-[10px] italic text-[var(--text-secondary)]">
                                    “{q.clientComment}”
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-10 text-sm text-[var(--text-muted)]">{t('clients_empty')}</div>
        )}
      </Card>
    </div>
  );
};
