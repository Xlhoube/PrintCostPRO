import React from 'react';
import { Download, Monitor, RefreshCw, Smartphone, Sparkles, X } from 'lucide-react';
import type { TranslatorFn } from '@/i18n';
import { DOWNLOAD_URLS } from '@/utils/platform';
import { BrandLogo } from './BrandLogo';

interface PwaBannerProps {
  isInstalled: boolean;
  canInstallPrompt: boolean;
  isIosInstallable: boolean;
  installBannerDismissed: boolean;
  updateAvailable: boolean;
  onDismissInstall: () => void;
  onInstall: () => void;
  onApplyUpdate: () => void;
  onOpenWhatsNew: () => void;
  t: TranslatorFn;
}

export const PwaBanner: React.FC<PwaBannerProps> = ({
  isInstalled,
  canInstallPrompt,
  isIosInstallable,
  installBannerDismissed,
  updateAvailable,
  onDismissInstall,
  onInstall,
  onApplyUpdate,
  onOpenWhatsNew,
  t,
}) => {
  if (updateAvailable) {
    return (
      <div
        role="status"
        className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-md z-40 rounded-2xl border border-emerald-500/40 bg-[var(--bg-secondary)]/95 backdrop-blur-lg shadow-2xl p-3.5"
      >
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-bold text-[var(--text-primary)]">
              {t('pwa_banner_update_title')}
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
              {t('pwa_banner_update_desc')}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onApplyUpdate}
                className="btn-primary px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{t('pwa_banner_update_cta')}</span>
              </button>
              <button
                type="button"
                onClick={onOpenWhatsNew}
                className="btn-outline px-2.5 py-1.5 text-xs font-medium"
              >
                {t('pwa_banner_whats_new_cta')}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (isInstalled || installBannerDismissed || (!canInstallPrompt && !isIosInstallable)) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label={t('pwa_banner_install_title')}
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-md z-40 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-secondary)]/95 backdrop-blur-lg shadow-2xl p-3.5"
    >
      <div className="flex items-start gap-3">
        <BrandLogo className="w-9 h-9 shrink-0 shadow-sm" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-[var(--text-primary)]">
              {t('pwa_banner_install_title')}
            </div>
            <button
              type="button"
              onClick={onDismissInstall}
              aria-label={t('cancel_btn')}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-0.5 rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
            {isIosInstallable ? t('pwa_install_ios_steps') : t('pwa_banner_install_desc')}
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {canInstallPrompt && (
              <button
                type="button"
                onClick={onInstall}
                className="btn-primary px-2.5 py-1.5 text-xs font-semibold flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t('pwa_banner_install_cta')}</span>
              </button>
            )}
            <a
              href={DOWNLOAD_URLS.windowsExe}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-outline px-2.5 py-1.5 text-xs font-semibold flex items-center gap-1"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Windows (.exe)</span>
            </a>
            <a
              href={DOWNLOAD_URLS.androidApk}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-outline px-2.5 py-1.5 text-xs font-semibold flex items-center gap-1"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Android (.apk)</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
