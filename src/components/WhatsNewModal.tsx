import React, { useEffect } from 'react';
import {
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import type { TranslatorFn } from '@/i18n';
import type { ToastType } from '@/hooks/useToast';
import { APP_VERSION, RELEASE_NOTES } from '@/data/changelog';
import { BrandLogo } from './BrandLogo';

interface WhatsNewModalProps {
  isOpen: boolean;
  onClose: () => void;
  isInstalled: boolean;
  canInstallPrompt: boolean;
  isIosInstallable: boolean;
  updateAvailable: boolean;
  checkingUpdate: boolean;
  onInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  onCheckForUpdates: () => Promise<'update_found' | 'up_to_date'>;
  onApplyUpdate: () => void;
  onMarkSeen: () => void;
  t: TranslatorFn;
  showToast: (message: string, type?: ToastType) => void;
}

export const WhatsNewModal: React.FC<WhatsNewModalProps> = ({
  isOpen,
  onClose,
  isInstalled,
  canInstallPrompt,
  isIosInstallable,
  updateAvailable,
  checkingUpdate,
  onInstall,
  onCheckForUpdates,
  onApplyUpdate,
  onMarkSeen,
  t,
  showToast,
}) => {
  useEffect(() => {
    if (isOpen) {
      onMarkSeen();
    }
  }, [isOpen, onMarkSeen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleInstallClick = async () => {
    const outcome = await onInstall();
    if (outcome === 'accepted') {
      showToast(t('toast_pwa_installed'), 'success');
    }
  };

  const handleCheckClick = async () => {
    const status = await onCheckForUpdates();
    if (status === 'update_found') {
      showToast(t('toast_pwa_update_found'), 'success');
    } else {
      showToast(t('toast_pwa_up_to_date'), 'info');
    }
  };

  const handleApplyClick = () => {
    showToast(t('toast_pwa_updating'), 'info');
    onApplyUpdate();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[var(--modal-overlay)] backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t('pwa_modal_title')}
      onClick={onClose}
    >
      <div
        className="relative bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border-color)] flex items-start justify-between gap-3 bg-emerald-500/5">
          <div className="flex items-center gap-3">
            <BrandLogo className="w-10 h-10 shrink-0 shadow-sm" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
                  {t('pwa_modal_title')}
                </h2>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                  v{APP_VERSION}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">{t('pwa_modal_subtitle')}</p>
            </div>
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

        {/* Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5">
          {/* Update & Runtime Status Bar */}
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-tertiary)]/30 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold">
              {updateAvailable ? (
                <>
                  <Sparkles className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span className="text-emerald-700 dark:text-emerald-300">
                    {t('pwa_status_update_ready')}
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="text-[var(--text-primary)]">
                    {isInstalled ? t('pwa_status_installed') : t('pwa_status_browser')}
                  </span>
                </>
              )}
            </div>

            {updateAvailable ? (
              <button
                type="button"
                onClick={handleApplyClick}
                className="btn-primary px-3.5 py-1.5 text-xs font-semibold flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{t('pwa_apply_update_btn')}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={checkingUpdate}
                onClick={handleCheckClick}
                className="btn-outline px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-60"
              >
                {checkingUpdate ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{t('pwa_checking_updates')}</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{t('pwa_check_updates_btn')}</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* PWA Install Section */}
          {!isInstalled && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Smartphone className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-bold text-[var(--text-primary)]">
                      {t('pwa_install_card_title')}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      {t('pwa_install_card_desc')}
                    </p>
                  </div>
                </div>
              </div>

              {canInstallPrompt ? (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="btn-primary px-4 py-2 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t('pwa_banner_install_cta')}</span>
                </button>
              ) : (
                <p className="text-xs text-[var(--text-secondary)] bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-lg px-3 py-2">
                  {isIosInstallable ? t('pwa_install_ios_steps') : t('pwa_install_browser_hint')}
                </p>
              )}
            </div>
          )}

          {/* Release Changelog */}
          <div className="space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              {t('pwa_changelog_title')}
            </div>

            {RELEASE_NOTES.map((release) => (
              <div
                key={release.version}
                className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-tertiary)]/25 p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                    {t(release.titleKey)}
                  </h3>
                  <span className="text-[11px] font-mono text-[var(--text-muted)]">
                    {release.date}
                  </span>
                </div>
                <ul className="space-y-1.5 text-xs text-[var(--text-secondary)] list-disc pl-5">
                  {release.highlightKeys.map((itemKey) => (
                    <li key={itemKey} className="leading-relaxed">
                      {t(itemKey)}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
