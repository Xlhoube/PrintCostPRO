import React, { useEffect, useRef, useState } from 'react';
import { useModalFocusTrap } from '@/hooks/useModalFocusTrap';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Link2,
  Loader2,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AccountingBridgeConfig,
  AccountingProviderPreset,
  AccountingSyncLogEntry,
  CompanyProfile,
  Language,
} from '@/types';
import type { TranslatorFn } from '@/i18n';
import type { ToastType } from '@/hooks/useToast';
import { getLocaleForLang } from '@/engine/numbers';
import {
  ACCOUNTING_PROVIDER_PRESETS,
  buildAccountingTestPayload,
  dispatchAccountingWebhook,
  generateSigningSecret,
  validateWebhookUrl,
} from '@/services/accountingBridgeService';

interface AccountingBridgeModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: AccountingBridgeConfig;
  onSaveConfig: (config: AccountingBridgeConfig) => void;
  logs: AccountingSyncLogEntry[];
  onAppendLog: (entry: AccountingSyncLogEntry) => void;
  onClearLogs: () => void;
  companyProfile: CompanyProfile;
  functionUrl?: string;
  lang: Language;
  t: TranslatorFn;
  showToast: (message: string, type?: ToastType) => void;
}

export const AccountingBridgeModal: React.FC<AccountingBridgeModalProps> = ({
  isOpen,
  onClose,
  config,
  onSaveConfig,
  logs,
  onAppendLog,
  onClearLogs,
  companyProfile,
  functionUrl,
  lang,
  t,
  showToast,
}) => {
  const [form, setForm] = useState<AccountingBridgeConfig>(config);
  const [showSecret, setShowSecret] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocusTrap(isOpen, dialogRef, onClose);

  useEffect(() => {
    if (isOpen) {
      setForm(config);
      setTestResult(null);
    }
  }, [isOpen, config]);

  if (!isOpen) return null;

  const activePreset =
    ACCOUNTING_PROVIDER_PRESETS.find((p) => p.id === form.providerPreset) ??
    ACCOUNTING_PROVIDER_PRESETS[0];

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedUrl = form.webhookUrl.trim();
    if ((form.enabled || cleanedUrl) && !validateWebhookUrl(cleanedUrl)) {
      showToast(t('accounting_invalid_url_toast'), 'error');
      return;
    }

    onSaveConfig({
      ...form,
      webhookUrl: cleanedUrl,
      signingSecret: form.signingSecret.trim(),
      customHeaderName: form.customHeaderName.trim(),
      customHeaderValue: form.customHeaderValue.trim(),
    });
    showToast(t('accounting_saved_toast'), 'success');
    onClose();
  };

  const handleTestConnection = async () => {
    const cleanedUrl = form.webhookUrl.trim();
    if (!validateWebhookUrl(cleanedUrl)) {
      showToast(t('accounting_invalid_url_toast'), 'error');
      return;
    }

    setTesting(true);
    setTestResult(null);
    try {
      const payload = buildAccountingTestPayload({
        companyProfile,
        providerPreset: form.providerPreset,
      });
      const res = await dispatchAccountingWebhook({
        config: {
          ...form,
          webhookUrl: cleanedUrl,
        },
        payload,
        functionUrl,
      });

      setTestResult({ ok: res.ok, message: res.message });
      onAppendLog({
        id: `acclog_${Date.now()}`,
        quoteId: null,
        quoteNumber: 'TEST',
        event: 'bridge.test',
        providerPreset: form.providerPreset,
        status: res.ok ? 'synced' : 'error',
        httpStatus: res.httpStatus,
        message: res.message,
        timestamp: new Date().toISOString(),
      });

      if (res.ok) {
        showToast(t('accounting_sync_success_toast', { quoteNumber: 'TEST' }), 'success');
      } else {
        showToast(t('accounting_sync_error_toast', { error: res.message }), 'error');
      }
    } finally {
      setTesting(false);
    }
  };

  const handleCopySampleJson = async () => {
    const sample = buildAccountingTestPayload({
      companyProfile,
      providerPreset: form.providerPreset,
    });
    try {
      await navigator.clipboard.writeText(JSON.stringify(sample, null, 2));
      showToast(t('accounting_sample_copied_toast'), 'success');
    } catch {
      showToast(t('accounting_sample_copied_toast'), 'info');
    }
  };

  const formatTimestamp = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(getLocaleForLang(lang));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--modal-overlay)] backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="accounting-modal-title"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative bg-[var(--glass-bg)] backdrop-blur-xl border border-[var(--border-color)] rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-[var(--border-color)] bg-[var(--bg-secondary)]">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-[var(--accent-primary)] flex items-center justify-center shrink-0">
              <Link2 className="w-5 h-5" />
            </div>
            <div>
              <h2 id="accounting-modal-title" className="text-base font-bold text-[var(--text-primary)]">
                {t('accounting_modal_title')}
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {t('accounting_modal_subtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)]"
            aria-label={t('cancel_btn')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSave} className="overflow-y-auto px-6 py-5 space-y-5 flex-1">
          {/* Enable Switch */}
          <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] cursor-pointer">
            <span className="text-sm font-semibold text-[var(--text-primary)]">
              {t('accounting_enable_label')}
            </span>
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(e) => setForm((prev) => ({ ...prev, enabled: e.target.checked }))}
              className="w-4 h-4 accent-[var(--accent-primary)]"
            />
          </label>

          {/* Provider preset */}
          <div className="space-y-1.5">
            <label htmlFor="accounting_provider_preset" className="block text-xs font-semibold text-[var(--text-secondary)]">
              {t('accounting_provider_label')}
            </label>
            <select
              id="accounting_provider_preset"
              value={form.providerPreset}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  providerPreset: e.target.value as AccountingProviderPreset,
                }))
              }
              className="w-full h-10 px-3 text-sm bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-lg"
            >
              {ACCOUNTING_PROVIDER_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>
            <p className="text-xs text-[var(--text-secondary)] flex items-start gap-1.5 pt-1">
              <Info className="w-3.5 h-3.5 mt-0.5 text-[var(--accent-primary)] shrink-0" />
              <span>{activePreset.hint[lang]}</span>
            </p>
          </div>

          {/* Webhook URL */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--text-secondary)]" htmlFor="accounting_webhook_url">
              {t('accounting_webhook_url_label')}
            </label>
            <input
              id="accounting_webhook_url"
              type="url"
              value={form.webhookUrl}
              onChange={(e) => setForm((prev) => ({ ...prev, webhookUrl: e.target.value }))}
              placeholder={t('accounting_webhook_url_placeholder')}
              className="w-full h-10 px-3 text-sm font-mono bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-lg"
            />
          </div>

          {/* Signing secret */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--text-secondary)]" htmlFor="accounting_signing_secret">
              {t('accounting_secret_label')}
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  id="accounting_signing_secret"
                  type={showSecret ? 'text' : 'password'}
                  value={form.signingSecret}
                  onChange={(e) => setForm((prev) => ({ ...prev, signingSecret: e.target.value }))}
                  placeholder={t('accounting_secret_placeholder')}
                  className="w-full h-10 pl-3 pr-9 text-sm font-mono bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => setShowSecret((v) => !v)}
                  className="absolute inset-y-0 right-0 px-2.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  aria-label={t('toggle_secret_visibility_label')}
                >
                  {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setForm((prev) => ({ ...prev, signingSecret: generateSigningSecret() }));
                  setShowSecret(true);
                }}
                className="btn-outline btn-sm flex items-center gap-1.5 shrink-0"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>{t('accounting_generate_secret_btn')}</span>
              </button>
            </div>
          </div>

          {/* Custom Header */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[var(--text-secondary)]" htmlFor="accounting_header_name">
                {t('accounting_custom_header_name')}
              </label>
              <input
                id="accounting_header_name"
                type="text"
                value={form.customHeaderName}
                onChange={(e) => setForm((prev) => ({ ...prev, customHeaderName: e.target.value }))}
                placeholder="X-API-Key"
                className="w-full h-9 px-3 text-xs font-mono bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-lg"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[var(--text-secondary)]" htmlFor="accounting_header_val">
                {t('accounting_custom_header_value')}
              </label>
              <input
                id="accounting_header_val"
                type="password"
                value={form.customHeaderValue}
                onChange={(e) => setForm((prev) => ({ ...prev, customHeaderValue: e.target.value }))}
                placeholder="••••••••"
                className="w-full h-9 px-3 text-xs font-mono bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-lg"
              />
            </div>
          </div>

          {/* Toggles */}
          <div className="space-y-2.5 p-3.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-tertiary)]/40">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.autoSyncOnApproved}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, autoSyncOnApproved: e.target.checked }))
                }
                className="mt-0.5 w-4 h-4 accent-[var(--accent-primary)]"
              />
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  {t('accounting_auto_sync_label')}
                </div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  {t('accounting_auto_sync_hint')}
                </div>
              </div>
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer pt-1 border-t border-[var(--border-color)]">
              <input
                type="checkbox"
                checked={form.includeInternalNotes}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, includeInternalNotes: e.target.checked }))
                }
                className="w-4 h-4 accent-[var(--accent-primary)]"
              />
              <span className="text-xs font-medium text-[var(--text-primary)]">
                {t('accounting_include_internal_notes_label')}
              </span>
            </label>
          </div>

          {/* Test + Sample actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleTestConnection()}
              disabled={testing}
              className="btn-outline btn-sm flex items-center gap-1.5"
            >
              {testing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>{testing ? t('accounting_testing_btn') : t('accounting_test_btn')}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopySampleJson()}
              className="btn-outline btn-sm flex items-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{t('accounting_copy_sample_btn')}</span>
            </button>

            {testResult && (
              <span
                className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full ${
                  testResult.ok
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    : 'bg-red-500/10 text-red-500'
                }`}
              >
                {testResult.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5" />
                )}
                <span>{testResult.message}</span>
              </span>
            )}
          </div>

          {/* Setup guide */}
          <div className="p-3.5 rounded-xl border border-blue-500/20 bg-blue-500/5 text-xs space-y-1.5">
            <div className="font-bold text-[var(--text-primary)]">
              {t('accounting_setup_guide_title')}
            </div>
            <p className="text-[var(--text-secondary)]">{t('accounting_setup_guide_body')}</p>
            {!functionUrl && (
              <p className="text-[11px] text-[var(--text-muted)]">{t('accounting_cors_hint')}</p>
            )}
          </div>

          {/* Recent Logs */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                {t('accounting_logs_title')}
              </h3>
              {logs.length > 0 && (
                <button
                  type="button"
                  onClick={onClearLogs}
                  className="text-[11px] text-red-500 hover:underline flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>{t('accounting_logs_clear')}</span>
                </button>
              )}
            </div>

            {logs.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-3 text-center border border-dashed border-[var(--border-color)] rounded-xl">
                {t('accounting_logs_empty')}
              </p>
            ) : (
              <div className="max-h-40 overflow-y-auto divide-y divide-[var(--border-color)] border border-[var(--border-color)] rounded-xl bg-[var(--bg-secondary)]">
                {logs.slice(0, 15).map((entry) => (
                  <div key={entry.id} className="px-3 py-2 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-mono font-semibold text-[var(--text-primary)] truncate">
                        {entry.quoteNumber} • {entry.event}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {formatTimestamp(entry.timestamp)}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        entry.status === 'synced'
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-red-500/10 text-red-500'
                      }`}
                    >
                      {entry.status === 'synced' ? t('accounting_synced_badge') : entry.message}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer actions */}
          <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border-color)]">
            <button type="button" onClick={onClose} className="btn-outline btn-sm">
              {t('cancel_btn')}
            </button>
            <button type="submit" className="btn-primary btn-sm font-semibold">
              {t('accounting_save_btn')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
