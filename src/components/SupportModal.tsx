import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useModalFocusTrap } from '@/hooks/useModalFocusTrap';
import {
  Bug,
  Calculator,
  CheckCircle2,
  Copy,
  CreditCard,
  FileText,
  LifeBuoy,
  Lightbulb,
  Loader2,
  Mail,
  MessageCircle,
  MessageSquareHeart,
  PlusCircle,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  CompanyProfile,
  CurrencyCode,
  Language,
  PlanTier,
  SupportCategory,
  SupportDeliveryStatus,
  SupportPriority,
  SupportTicket,
  SyncStatus,
  UnitKey,
} from '@/types';
import type { TranslatorFn, TranslationKey } from '@/i18n';
import type { ToastType } from '@/hooks/useToast';
import {
  buildSupportMailtoUrl,
  buildSupportWhatsAppUrl,
  collectSafeDiagnostics,
  deleteLocalSupportTicket,
  filterSupportTickets,
  formatSupportTicketText,
  loadLocalSupportTickets,
  SUPPORT_CATEGORIES,
  submitSupportTicket,
} from '@/services/supportService';
import { SUPPORT_CONFIG } from '@/services/appwrite/config';
import { getLocaleForLang } from '@/engine/numbers';

interface SupportModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  currency: CurrencyCode;
  unit: UnitKey;
  plan: PlanTier;
  syncStatus: SyncStatus;
  user: AuthUser | null;
  workspaceId?: string | null;
  companyProfile: CompanyProfile;
  t: TranslatorFn;
  showToast: (message: string, type?: ToastType) => void;
}

interface CategoryConfig {
  labelKey: TranslationKey;
  descKey: TranslationKey;
  topics: readonly TranslationKey[];
  tips: readonly TranslationKey[];
  isFeedback: boolean;
  activeClass: string;
  badgeClass: string;
  icon: React.ReactNode;
}

const CATEGORY_MAP: Record<SupportCategory, CategoryConfig> = {
  bug: {
    labelKey: 'support_cat_bug',
    descKey: 'support_cat_bug_desc',
    topics: [
      'support_topic_bug_load',
      'support_topic_bug_save',
      'support_topic_bug_mobile',
      'support_topic_bug_other',
    ],
    tips: ['support_tip_bug_1', 'support_tip_bug_2'],
    isFeedback: false,
    activeClass: 'border-rose-500 bg-rose-500/10 text-rose-700 dark:text-rose-300 ring-1 ring-rose-500/30',
    badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
    icon: <Bug className="w-4 h-4 shrink-0" />,
  },
  calculation: {
    labelKey: 'support_cat_calculation',
    descKey: 'support_cat_calculation_desc',
    topics: [
      'support_topic_calc_nesting',
      'support_topic_calc_ink',
      'support_topic_calc_machine',
      'support_topic_calc_tax',
    ],
    tips: ['support_tip_calc_1', 'support_tip_calc_2'],
    isFeedback: false,
    activeClass: 'border-blue-500 bg-blue-500/10 text-blue-700 dark:text-blue-300 ring-1 ring-blue-500/30',
    badgeClass: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
    icon: <Calculator className="w-4 h-4 shrink-0" />,
  },
  billing: {
    labelKey: 'support_cat_billing',
    descKey: 'support_cat_billing_desc',
    topics: [
      'support_topic_bill_license',
      'support_topic_bill_cloud',
      'support_topic_bill_sync',
      'support_topic_bill_invoice',
    ],
    tips: ['support_tip_bill_1', 'support_tip_bill_2'],
    isFeedback: false,
    activeClass: 'border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/30',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    icon: <CreditCard className="w-4 h-4 shrink-0" />,
  },
  pdf_share: {
    labelKey: 'support_cat_pdf_share',
    descKey: 'support_cat_pdf_share_desc',
    topics: [
      'support_topic_pdf_whatsapp',
      'support_topic_pdf_email',
      'support_topic_pdf_logo',
      'support_topic_pdf_workorder',
    ],
    tips: ['support_tip_pdf_1', 'support_tip_pdf_2'],
    isFeedback: false,
    activeClass: 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/30',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    icon: <FileText className="w-4 h-4 shrink-0" />,
  },
  suggestion: {
    labelKey: 'support_cat_suggestion',
    descKey: 'support_cat_suggestion_desc',
    topics: [
      'support_topic_sug_material',
      'support_topic_sug_integration',
      'support_topic_sug_ux',
      'support_topic_sug_other',
    ],
    tips: [],
    isFeedback: true,
    activeClass: 'border-indigo-500 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-500/30',
    badgeClass: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
    icon: <Lightbulb className="w-4 h-4 shrink-0" />,
  },
  opinion: {
    labelKey: 'support_cat_opinion',
    descKey: 'support_cat_opinion_desc',
    topics: [
      'support_topic_op_praise',
      'support_topic_op_confusing',
      'support_topic_op_general',
    ],
    tips: [],
    isFeedback: true,
    activeClass: 'border-purple-500 bg-purple-500/10 text-purple-700 dark:text-purple-300 ring-1 ring-purple-500/30',
    badgeClass: 'bg-purple-500/15 text-purple-700 dark:text-purple-300',
    icon: <MessageSquareHeart className="w-4 h-4 shrink-0" />,
  },
};

const PRIORITY_KEY: Record<SupportPriority, TranslationKey> = {
  low: 'support_priority_low',
  normal: 'support_priority_normal',
  urgent: 'support_priority_urgent',
};

const DELIVERY_STATUS_KEY: Record<SupportDeliveryStatus, TranslationKey> = {
  cloud_synced: 'support_status_cloud',
  webhook_sent: 'support_status_webhook',
  local_saved: 'support_status_local',
};

export const SupportModal: React.FC<SupportModalProps> = ({
  isOpen,
  onClose,
  lang,
  currency,
  unit,
  plan,
  syncStatus,
  user,
  workspaceId,
  companyProfile,
  t,
  showToast,
}) => {
  const [activeTab, setActiveTab] = useState<'new' | 'history'>('new');
  const [category, setCategory] = useState<SupportCategory>('bug');
  const [selectedTopicKey, setSelectedTopicKey] = useState<TranslationKey | null>(null);
  const [autoFilledSubject, setAutoFilledSubject] = useState<string>('');
  const [priority, setPriority] = useState<SupportPriority>('normal');
  const [rating, setRating] = useState<number>(5);
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [attachDiagnostics, setAttachDiagnostics] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState<SupportTicket | null>(null);

  const [tickets, setTickets] = useState<SupportTicket[]>(() => loadLocalSupportTickets());
  const [historyFilter, setHistoryFilter] = useState<SupportCategory | 'all'>('all');
  const [historyQuery, setHistoryQuery] = useState('');
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocusTrap(isOpen, dialogRef, onClose);

  useEffect(() => {
    if (!isOpen) return;
    setTickets(loadLocalSupportTickets());
    setContactName((prev) => prev || user?.name || companyProfile.name || '');
    setContactEmail((prev) => prev || user?.email || companyProfile.email || '');
  }, [isOpen, user, companyProfile]);

  const diagnosticsPreview = useMemo(
    () => collectSafeDiagnostics({ plan, syncStatus, lang, currency, unit }),
    [plan, syncStatus, lang, currency, unit]
  );

  const filteredTickets = useMemo(
    () => filterSupportTickets(tickets, { category: historyFilter, query: historyQuery }),
    [tickets, historyFilter, historyQuery]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<SupportCategory, number> = {
      bug: 0,
      calculation: 0,
      billing: 0,
      pdf_share: 0,
      suggestion: 0,
      opinion: 0,
    };
    for (const ticket of tickets) {
      counts[ticket.category] = (counts[ticket.category] ?? 0) + 1;
    }
    return counts;
  }, [tickets]);

  if (!isOpen) return null;

  const currentConfig = CATEGORY_MAP[category];

  const handleSelectCategory = (nextCat: SupportCategory) => {
    setCategory(nextCat);
    setSelectedTopicKey(null);
    setAttachDiagnostics(!CATEGORY_MAP[nextCat].isFeedback);
    if (subject && subject === autoFilledSubject) {
      setSubject('');
      setAutoFilledSubject('');
    }
  };

  const handleSelectTopic = (topicKey: TranslationKey) => {
    const topicLabel = t(topicKey);
    setSelectedTopicKey(topicKey);
    if (!subject.trim() || subject === autoFilledSubject) {
      setSubject(topicLabel);
      setAutoFilledSubject(topicLabel);
    }
  };

  const resetForNewTicket = () => {
    setSubmittedTicket(null);
    setSubject('');
    setAutoFilledSubject('');
    setMessage('');
    setSelectedTopicKey(null);
    setPriority('normal');
    setRating(5);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) {
      showToast(t('support_validation_required'), 'warning');
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    try {
      const { ticket, allTickets } = await submitSupportTicket({
        category,
        topic: selectedTopicKey ? t(selectedTopicKey) : '',
        priority,
        rating: currentConfig.isFeedback ? rating : null,
        subject,
        message,
        contactName,
        contactEmail,
        diagnostics: attachDiagnostics ? diagnosticsPreview : null,
        userId: user?.id ?? null,
        workspaceId: workspaceId ?? null,
      });
      setTickets(allTickets);
      setSubmittedTicket(ticket);
      showToast(t('toast_support_submitted', { ref: ticket.reference }), 'success');
    } catch {
      showToast(t('support_validation_required'), 'warning');
    } finally {
      setSubmitting(false);
    }
  };

  const formatTicketForShare = (ticket: SupportTicket) => {
    const cfg = CATEGORY_MAP[ticket.category];
    return formatSupportTicketText(ticket, {
      categoryLabel: t(cfg.labelKey),
      priorityLabel: `${t('support_priority_label')}: ${t(PRIORITY_KEY[ticket.priority])}`,
      ratingLabel: t('support_rating_label'),
      diagnosticsLabel: t('support_attach_diagnostics'),
    });
  };

  const handleCopyTicket = async (ticket: SupportTicket) => {
    const body = formatTicketForShare(ticket);
    try {
      await navigator.clipboard.writeText(body);
      showToast(t('toast_support_copied'), 'success');
    } catch {
      showToast(t('toast_support_copied'), 'info');
    }
  };

  const handleEmailTicket = (ticket: SupportTicket) => {
    const body = formatTicketForShare(ticket);
    window.location.href = buildSupportMailtoUrl(ticket, SUPPORT_CONFIG.email, body);
  };

  const handleWhatsAppTicket = (ticket: SupportTicket) => {
    const body = formatTicketForShare(ticket);
    const url = buildSupportWhatsAppUrl(SUPPORT_CONFIG.whatsapp, body);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleDeleteTicket = (id: string) => {
    const updated = deleteLocalSupportTicket(id);
    setTickets(updated);
    showToast(t('toast_support_deleted'), 'info');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[var(--modal-overlay)] backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t('support_modal_title')}
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border-color)] flex items-start justify-between gap-3 bg-emerald-500/5">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)] flex items-center gap-2">
              <LifeBuoy className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{t('support_modal_title')}</span>
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">{t('support_modal_subtitle')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1 rounded-lg"
            aria-label={t('cancel_btn')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-5 pt-3 border-b border-[var(--border-color)] flex gap-2 bg-[var(--bg-tertiary)]/30">
          <button
            type="button"
            onClick={() => setActiveTab('new')}
            className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'new'
                ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>{t('support_tab_new')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'history'
                ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span>{t('support_tab_history')}</span>
            {tickets.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                {tickets.length}
              </span>
            )}
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5">
          {activeTab === 'new' ? (
            submittedTicket ? (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <h3 className="text-base font-bold text-[var(--text-primary)]">
                      {t('support_sent_title', { ref: submittedTicket.reference })}
                    </h3>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          CATEGORY_MAP[submittedTicket.category].badgeClass
                        }`}
                      >
                        {CATEGORY_MAP[submittedTicket.category].icon}
                        <span>{t(CATEGORY_MAP[submittedTicket.category].labelKey)}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--bg-secondary)] border border-[var(--border-color)] text-[var(--text-secondary)]">
                        {t(DELIVERY_STATUS_KEY[submittedTicket.deliveryStatus])}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] p-3 text-xs text-[var(--text-secondary)] whitespace-pre-wrap break-words">
                  <div className="font-bold text-[var(--text-primary)] mb-1">{submittedTicket.subject}</div>
                  {submittedTicket.message}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleEmailTicket(submittedTicket)}
                    className="btn-primary py-2.5 px-3 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Mail className="w-4 h-4" />
                    <span>{t('support_send_email_btn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleWhatsAppTicket(submittedTicket)}
                    className="btn-outline py-2.5 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 text-emerald-600 dark:text-emerald-400"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>{t('support_send_whatsapp_btn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyTicket(submittedTicket)}
                    className="btn-outline py-2.5 px-3 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Copy className="w-4 h-4" />
                    <span>{t('support_copy_ticket_btn')}</span>
                  </button>
                </div>

                <div className="pt-2 border-t border-[var(--border-color)] flex justify-end">
                  <button
                    type="button"
                    onClick={resetForNewTicket}
                    className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>{t('support_new_ticket_btn')}</span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {/* Step 1: Category / Problem Triage Filter Grid */}
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2.5">
                    {t('support_choose_category')}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {SUPPORT_CATEGORIES.map((catKey) => {
                      const cfg = CATEGORY_MAP[catKey];
                      const isSelected = category === catKey;
                      return (
                        <button
                          key={catKey}
                          type="button"
                          onClick={() => handleSelectCategory(catKey)}
                          className={`p-3 rounded-xl border text-left transition-all ${
                            isSelected
                              ? cfg.activeClass
                              : 'border-[var(--border-color)] bg-[var(--bg-tertiary)]/30 hover:border-slate-400 dark:hover:border-slate-500 text-[var(--text-primary)]'
                          }`}
                        >
                          <div className="flex items-center gap-2 font-bold text-xs mb-1">
                            {cfg.icon}
                            <span>{t(cfg.labelKey)}</span>
                          </div>
                          <p className="text-[11px] leading-snug text-[var(--text-secondary)]">
                            {t(cfg.descKey)}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Step 2: Sub-topic Filter Chips */}
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
                    {t('support_choose_topic')}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {currentConfig.topics.map((topicKey) => {
                      const isTopicActive = selectedTopicKey === topicKey;
                      return (
                        <button
                          key={topicKey}
                          type="button"
                          onClick={() => handleSelectTopic(topicKey)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                            isTopicActive
                              ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                              : 'border-[var(--border-color)] bg-[var(--bg-tertiary)]/40 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {t(topicKey)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Tips for Technical Categories */}
                {currentConfig.tips.length > 0 && (
                  <div className="rounded-xl border border-blue-500/25 bg-blue-500/5 p-3.5 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-blue-700 dark:text-blue-300">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>{t('support_quick_tips_title')}</span>
                    </div>
                    <ul className="list-disc pl-5 space-y-1 text-xs text-[var(--text-secondary)]">
                      {currentConfig.tips.map((tipKey) => (
                        <li key={tipKey}>{t(tipKey)}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Priority (Problems) OR Star Rating (Opinions & Suggestions) */}
                {currentConfig.isFeedback ? (
                  <div>
                    <span className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
                      {t('support_rating_label')}
                    </span>
                    <div role="group" aria-label={t('support_rating_label')} className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((starValue) => {
                        const active = starValue <= rating;
                        return (
                          <button
                            key={starValue}
                            type="button"
                            onClick={() => setRating(starValue)}
                            aria-label={`${starValue}/5`}
                            className="p-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-tertiary)]/40 hover:scale-105 transition-transform"
                          >
                            <Star
                              className={`w-5 h-5 ${
                                active
                                  ? 'text-amber-400 fill-amber-400'
                                  : 'text-slate-300 dark:text-slate-600'
                              }`}
                            />
                          </button>
                        );
                      })}
                      <span className="ml-2 text-xs font-bold text-[var(--text-secondary)]">
                        {rating}/5
                      </span>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
                      {t('support_priority_label')}
                    </div>
                    <div className="inline-flex rounded-lg border border-[var(--border-color)] p-0.5 bg-[var(--bg-tertiary)]/40">
                      {(['low', 'normal', 'urgent'] as const).map((level) => (
                        <button
                          key={level}
                          type="button"
                          onClick={() => setPriority(level)}
                          className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                            priority === level
                              ? level === 'urgent'
                                ? 'bg-rose-600 text-white'
                                : 'bg-[var(--bg-secondary)] text-[var(--text-primary)] shadow-sm'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {t(PRIORITY_KEY[level])}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Contact Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="support-contact-name"
                      className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
                    >
                      {t('support_contact_name')}
                    </label>
                    <input
                      id="support-contact-name"
                      type="text"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      className="w-full h-9 px-3 text-sm rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] text-[var(--text-primary)]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="support-contact-email"
                      className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
                    >
                      {t('support_contact_email')}
                    </label>
                    <input
                      id="support-contact-email"
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      className="w-full h-9 px-3 text-sm rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] text-[var(--text-primary)]"
                    />
                  </div>
                </div>

                {/* Subject & Message */}
                <div className="space-y-3">
                  <div>
                    <label
                      htmlFor="support-subject"
                      className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
                    >
                      {t('support_subject_label')} *
                    </label>
                    <input
                      id="support-subject"
                      type="text"
                      required
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder={t('support_subject_placeholder')}
                      className="w-full h-9 px-3 text-sm rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] text-[var(--text-primary)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="support-message"
                      className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
                    >
                      {t('support_message_label')} *
                    </label>
                    <textarea
                      id="support-message"
                      required
                      rows={4}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder={
                        currentConfig.isFeedback
                          ? t('support_message_placeholder_feedback')
                          : t('support_message_placeholder_problem')
                      }
                      className="w-full p-3 text-sm rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] text-[var(--text-primary)] resize-y"
                    />
                  </div>
                </div>

                {/* Safe Diagnostics Toggle */}
                <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-tertiary)]/30 p-3">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={attachDiagnostics}
                      onChange={(e) => setAttachDiagnostics(e.target.checked)}
                      className="mt-0.5 rounded border-slate-400 text-emerald-600 focus:ring-emerald-500"
                    />
                    <div className="text-xs">
                      <div className="font-semibold text-[var(--text-primary)]">
                        {t('support_attach_diagnostics')}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                        {t('support_diagnostics_note')}
                      </div>
                      {attachDiagnostics && (
                        <details className="mt-1.5">
                          <summary className="text-[11px] font-medium text-[var(--text-secondary)] cursor-pointer hover:text-[var(--text-primary)]">
                            {t('support_advanced_diagnostics')}
                          </summary>
                          <div className="mt-1 text-[11px] font-mono text-[var(--text-muted)]">
                            {diagnosticsPreview.appVersion} • {diagnosticsPreview.plan} • {diagnosticsPreview.syncStatus} •{' '}
                            {diagnosticsPreview.lang}/{diagnosticsPreview.currency}/{diagnosticsPreview.unit} •{' '}
                            {diagnosticsPreview.viewport}
                          </div>
                        </details>
                      )}
                    </div>
                  </label>
                </div>

                {/* Submit Bar */}
                <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-color)]">
                  <button
                    type="button"
                    onClick={onClose}
                    className="btn-outline px-4 py-2 text-xs font-semibold"
                  >
                    {t('cancel_btn')}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-primary px-5 py-2 text-xs font-semibold flex items-center gap-2 disabled:opacity-60"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>{t('support_submitting')}</span>
                      </>
                    ) : (
                      <span>{t('support_submit_btn')}</span>
                    )}
                  </button>
                </div>
              </form>
            )
          ) : (
            /* History Tab with Category Filter Chips + Search */
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={historyQuery}
                    onChange={(e) => setHistoryQuery(e.target.value)}
                    placeholder={t('support_search_placeholder')}
                    aria-label={t('support_search_placeholder')}
                    className="w-full h-9 pl-9 pr-3 text-xs rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setHistoryFilter('all')}
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                    historyFilter === 'all'
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t('support_cat_all')} ({tickets.length})
                </button>
                {SUPPORT_CATEGORIES.map((catKey) => {
                  const cfg = CATEGORY_MAP[catKey];
                  const active = historyFilter === catKey;
                  return (
                    <button
                      key={catKey}
                      type="button"
                      onClick={() => setHistoryFilter(catKey)}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium border flex items-center gap-1 transition-colors ${
                        active
                          ? cfg.activeClass
                          : 'border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {cfg.icon}
                      <span>
                        {t(cfg.labelKey)} ({categoryCounts[catKey]})
                      </span>
                    </button>
                  );
                })}
              </div>

              {filteredTickets.length === 0 ? (
                <div className="text-center py-10 px-4 rounded-xl border border-dashed border-[var(--border-color)] text-xs text-[var(--text-muted)]">
                  {t('support_empty_history')}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredTickets.map((ticket) => {
                    const cfg = CATEGORY_MAP[ticket.category];
                    return (
                      <div
                        key={ticket.id}
                        className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-tertiary)]/25 p-3.5 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-[var(--bg-secondary)] border border-[var(--border-color)] text-[var(--text-primary)]">
                              {ticket.reference}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${cfg.badgeClass}`}
                            >
                              {cfg.icon}
                              <span>{t(cfg.labelKey)}</span>
                            </span>
                            {ticket.rating !== null ? (
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-amber-500">
                                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                {ticket.rating}/5
                              </span>
                            ) : (
                              <span className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--bg-secondary)] text-[var(--text-secondary)]">
                                {t(PRIORITY_KEY[ticket.priority])}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {new Date(ticket.createdAt).toLocaleDateString(getLocaleForLang(lang))}
                          </span>
                        </div>

                        <div>
                          <div className="text-xs font-bold text-[var(--text-primary)]">
                            {ticket.subject}
                          </div>
                          {ticket.topic && ticket.topic !== ticket.subject && (
                            <div className="text-[11px] text-[var(--text-secondary)]">
                              {ticket.topic}
                            </div>
                          )}
                          <p className="text-xs text-[var(--text-secondary)] mt-1 whitespace-pre-wrap break-words">
                            {ticket.message}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-color)]/60">
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {t(DELIVERY_STATUS_KEY[ticket.deliveryStatus])}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCopyTicket(ticket)}
                              className="btn-outline px-2 py-1 text-[11px] flex items-center gap-1"
                            >
                              <Copy className="w-3 h-3" />
                              <span>{t('support_copy_ticket_btn')}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEmailTicket(ticket)}
                              className="btn-outline px-2 py-1 text-[11px] flex items-center gap-1"
                            >
                              <Mail className="w-3 h-3" />
                              <span>{t('support_send_email_btn')}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteTicket(ticket.id)}
                              title={t('support_delete_ticket')}
                              aria-label={t('support_delete_ticket')}
                              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
