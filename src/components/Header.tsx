import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  ChevronDown,
  Cloud,
  CloudOff,
  Cpu,
  Crown,
  Download,
  LifeBuoy,
  Link2,
  Lock,
  LogIn,
  LogOut,
  Moon,
  RefreshCw,
  Settings,
  Smartphone,
  Sparkles,
  Sun,
  Upload,
  Users,
} from 'lucide-react';
import type {
  AppRoute,
  AuthUser,
  CurrencyCode,
  Language,
  PlanEntitlements,
  PlanTier,
  SyncStatus,
  ThemeMode,
  UnitKey,
} from '@/types';
import type { TranslatorFn } from '@/i18n';
import { BrandLogo } from './BrandLogo';

interface HeaderProps {
  lang: Language;
  setLang: (lang: Language) => void;
  unit: UnitKey;
  setUnit: (unit: UnitKey) => void;
  currency: CurrencyCode;
  onCurrencyChange: (currency: CurrencyCode) => void;
  t: TranslatorFn;
  onBackup: () => void;
  onRestoreClick: () => void;
  onOpenCompanyProfile: () => void;
  onOpenMachinesSettings: () => void;
  onOpenAccountingBridge?: () => void;
  hasAccountingBridge?: boolean;
  hasCompanyProfile: boolean;
  theme: ThemeMode;
  toggleTheme: () => void;
  syncStatus: SyncStatus;
  hasActiveLocalLicense?: boolean;
  entitlements: PlanEntitlements;
  onOpenBilling: () => void;
  onOpenTeam: () => void;
  onOpenSupport?: () => void;
  onOpenWhatsNew?: () => void;
  onInstallPwa?: () => void;
  isPwaInstalled?: boolean;
  hasPwaUpdate?: boolean;
  hasUnseenChangelog?: boolean;
  notificationCenterSlot?: React.ReactNode;
  user: AuthUser | null;
  onLogout: () => void;
  onNavigate: (to: AppRoute | string) => void;
}

interface SelectControlProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  ariaLabel: string;
}

function SelectControl<T extends string>({ value, onChange, options, ariaLabel }: SelectControlProps<T>) {
  return (
    <div className="relative w-full">
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="w-full h-9 pl-3 pr-8 text-xs bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg appearance-none cursor-pointer font-medium text-[var(--text-primary)]"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-[var(--text-secondary)]">
        <ChevronDown className="w-3.5 h-3.5" />
      </div>
    </div>
  );
}

const PLAN_KEY: Record<PlanTier, 'plan_free' | 'plan_lifetime' | 'plan_cloud'> = {
  free: 'plan_free',
  lifetime: 'plan_lifetime',
  cloud: 'plan_cloud',
};

export const Header: React.FC<HeaderProps> = ({
  lang,
  setLang,
  unit,
  setUnit,
  currency,
  onCurrencyChange,
  t,
  onBackup,
  onRestoreClick,
  onOpenCompanyProfile,
  onOpenMachinesSettings,
  onOpenAccountingBridge,
  hasAccountingBridge = false,
  hasCompanyProfile,
  theme,
  toggleTheme,
  syncStatus,
  hasActiveLocalLicense = false,
  entitlements,
  onOpenBilling,
  onOpenTeam,
  onOpenSupport,
  onOpenWhatsNew,
  onInstallPwa,
  isPwaInstalled = false,
  hasPwaUpdate = false,
  hasUnseenChangelog = false,
  notificationCenterSlot,
  user,
  onLogout,
  onNavigate,
}) => {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!settingsOpen) return;

    const handleMouseDown = (event: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(event.target as Node)) {
        setSettingsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSettingsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [settingsOpen]);

  const runMenuAction = (action: () => void) => {
    setSettingsOpen(false);
    action();
  };

  const langOptions: { value: Language; label: string }[] = [
    { value: 'pt', label: '🇵🇹 PT' },
    { value: 'en', label: '🇬🇧 EN' },
    { value: 'fr', label: '🇫🇷 FR' },
    { value: 'es', label: '🇪🇸 ES' },
  ];

  const unitOptions: { value: UnitKey; label: string }[] = [
    { value: 'metric', label: t('unit_metric') },
    { value: 'cm', label: t('unit_cm') },
    { value: 'mm', label: t('unit_mm') },
    { value: 'inch', label: t('unit_inch') },
    { value: 'feet', label: t('unit_feet') },
  ];

  const currencyOptions: { value: CurrencyCode; label: string }[] = [
    { value: 'EUR', label: t('currency_eur') },
    { value: 'USD', label: t('currency_usd') },
    { value: 'BRL', label: t('currency_brl') },
    { value: 'GBP', label: t('currency_gbp') },
  ];

  const planBadgeText = entitlements.isTrialActive
    ? t('plan_trial_badge', { d: entitlements.trialDaysRemaining })
    : t(PLAN_KEY[entitlements.effectivePlan]);

  const renderSyncPill = () => {
    if (syncStatus === 'local' && hasActiveLocalLicense) {
      return (
        <button
          type="button"
          onClick={onOpenBilling}
          className="h-9 px-2.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border-indigo-500/30 hover:border-indigo-500/60"
        >
          <CloudOff className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{t('sync_local_licensed')}</span>
        </button>
      );
    }

    const config: Record<
      SyncStatus,
      { label: string; badgeClass: string; icon: React.ReactNode }
    > = {
      local: {
        label: t('sync_local_mode'),
        badgeClass:
          'bg-slate-500/10 text-[var(--text-secondary)] border-[var(--border-color)] hover:border-emerald-500/50',
        icon: <CloudOff className="w-3.5 h-3.5 text-slate-400" />,
      },
      idle: {
        label: t('sync_idle'),
        badgeClass:
          'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20',
        icon: <Cloud className="w-3.5 h-3.5" />,
      },
      syncing: {
        label: t('sync_syncing'),
        badgeClass:
          'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
        icon: <RefreshCw className="w-3.5 h-3.5 animate-spin" />,
      },
      synced: {
        label: t('sync_synced'),
        badgeClass:
          'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
        icon: <Cloud className="w-3.5 h-3.5" />,
      },
      error: {
        label: t('sync_error'),
        badgeClass:
          'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20',
        icon: <CloudOff className="w-3.5 h-3.5" />,
      },
    };

    const current = config[syncStatus];
    if (user) {
      return (
        <span
          role="status"
          className={`h-9 px-2.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 ${current.badgeClass}`}
        >
          {current.icon}
          <span className="hidden sm:inline">{current.label}</span>
        </span>
      );
    }
    return (
      <button
        type="button"
        onClick={() => onNavigate('/login')}
        className={`h-9 px-2.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors ${current.badgeClass}`}
      >
        {current.icon}
        <span className="hidden sm:inline">{current.label}</span>
      </button>
    );
  };

  return (
    <header className="mb-5">
      <div className="flex flex-col lg:flex-row justify-between items-center gap-4 pb-5 border-b border-[var(--border-color)]">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="flex items-center gap-3.5 text-left group"
          title={t('legal_back_home')}
        >
          <BrandLogo className="h-12 w-12 shrink-0 shadow-sm group-hover:scale-105 transition-transform" />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] tracking-tight">
                {t('app_name')}
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] font-medium">
              {t('app_subtitle')}
            </p>
          </div>
        </button>

        <div className="flex flex-wrap justify-center items-center gap-2">
          {renderSyncPill()}

          <button
            type="button"
            onClick={onOpenBilling}
            className="h-9 px-3 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-xs font-bold flex items-center gap-1.5 transition-colors"
          >
            <Crown className="w-3.5 h-3.5" />
            <span>{planBadgeText}</span>
          </button>

          {notificationCenterSlot}

          <div ref={settingsRef} className="relative">
            <button
              type="button"
              onClick={() => setSettingsOpen((prev) => !prev)}
              title={t('settings_menu_btn')}
              aria-label={t('settings_menu_btn')}
              aria-haspopup="menu"
              aria-expanded={settingsOpen}
              className={`relative h-9 w-9 flex items-center justify-center rounded-lg border transition-colors ${
                settingsOpen
                  ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)]'
              }`}
            >
              <Settings
                className={`w-4 h-4 transition-transform duration-200 ${settingsOpen ? 'rotate-45' : ''}`}
              />
              {(hasPwaUpdate || hasUnseenChangelog) && (
                <span
                  className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-[var(--bg-secondary)]"
                  aria-hidden="true"
                />
              )}
            </button>

            {settingsOpen && (
              <>
                <div
                  className="fixed inset-0 z-40 bg-black/25 sm:hidden"
                  aria-hidden="true"
                  onClick={() => setSettingsOpen(false)}
                />
                <div
                  role="menu"
                  aria-label={t('settings_menu_btn')}
                  className="fixed inset-x-4 top-20 mx-auto max-w-[320px] sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-72 sm:max-w-none sm:mx-0 max-h-[85vh] overflow-y-auto z-50 rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] shadow-xl py-2 text-left"
                >
                  <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    {t('settings_menu_section_preferences')}
                  </div>

                  <div className="px-3 py-1.5 space-y-2.5">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
                        {t('language_label')}
                      </label>
                      <SelectControl value={lang} onChange={setLang} options={langOptions} ariaLabel={t('language_label')} />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
                        {t('measurement_unit')}
                      </label>
                      <SelectControl value={unit} onChange={setUnit} options={unitOptions} ariaLabel={t('measurement_unit')} />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
                        {t('currency_label')}
                      </label>
                      <SelectControl value={currency} onChange={onCurrencyChange} options={currencyOptions} ariaLabel={t('currency_label')} />
                    </div>

                    <div className="flex items-center justify-between pt-0.5">
                      <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                        {t('theme_label')}
                      </span>
                      <button
                        type="button"
                        onClick={toggleTheme}
                        title={t('toggle_theme')}
                        aria-label={t('toggle_theme')}
                        className="h-8 px-2.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] flex items-center gap-1.5 transition-colors"
                      >
                        {theme === 'dark' ? (
                          <>
                            <Sun className="w-3.5 h-3.5 text-amber-400" />
                            <span>{t('theme_dark')}</span>
                          </>
                        ) : (
                          <>
                            <Moon className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                            <span>{t('theme_light')}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="my-1.5 border-t border-[var(--border-color)]" />

                  <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    {t('settings_menu_section_workspace')}
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(onOpenMachinesSettings)}
                    className="w-full px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Cpu className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                      <span>{t('machines_settings_btn')}</span>
                    </span>
                    {!entitlements.machinesAndOverhead && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                        <Lock className="w-2.5 h-2.5" />
                        {t('pro_lock_badge')}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(onOpenCompanyProfile)}
                    className="w-full px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Building2 className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                      <span>{t('company_profile')}</span>
                    </span>
                    {hasCompanyProfile && (
                      <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                    )}
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(onOpenTeam)}
                    className="w-full px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Users className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                      <span>{t('team_btn')}</span>
                    </span>
                    {entitlements.maxTeamMembers <= 1 && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                        <Lock className="w-2.5 h-2.5" />
                        {t('cloud_lock_badge')}
                      </span>
                    )}
                  </button>

                  {onOpenAccountingBridge && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(onOpenAccountingBridge)}
                      className="w-full px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] flex items-center justify-between gap-2 transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <Link2 className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                        <span>{t('accounting_menu_btn')}</span>
                      </span>
                      {!entitlements.csvAndShare ? (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                          <Lock className="w-2.5 h-2.5" />
                          {t('pro_lock_badge')}
                        </span>
                      ) : hasAccountingBridge ? (
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                      ) : null}
                    </button>
                  )}

                  <div className="my-1.5 border-t border-[var(--border-color)]" />

                  <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    {t('settings_menu_section_backup')}
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(onBackup)}
                    className="w-full px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Download className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                      <span>{t('backup_export')}</span>
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(onRestoreClick)}
                    className="w-full px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Upload className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                      <span>{t('backup_restore')}</span>
                    </span>
                  </button>

                  {(onOpenSupport || onOpenWhatsNew || (!isPwaInstalled && onInstallPwa)) && (
                    <>
                      <div className="my-1.5 border-t border-[var(--border-color)]" />

                      <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                        {t('support_section_help')}
                      </div>

                      {!isPwaInstalled && onInstallPwa && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => runMenuAction(onInstallPwa)}
                          className="w-full px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] flex items-center justify-between gap-2 transition-colors"
                        >
                          <span className="flex items-center gap-2">
                            <Smartphone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>{t('pwa_install_menu_btn')}</span>
                          </span>
                        </button>
                      )}

                      {onOpenWhatsNew && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => runMenuAction(onOpenWhatsNew)}
                          className="w-full px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] flex items-center justify-between gap-2 transition-colors"
                        >
                          <span className="flex items-center gap-2">
                            <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>{t('pwa_updates_menu_btn')}</span>
                          </span>
                          {(hasPwaUpdate || hasUnseenChangelog) && (
                            <span
                              className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      )}

                      {onOpenSupport && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => runMenuAction(onOpenSupport)}
                          className="w-full px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] flex items-center justify-between gap-2 transition-colors"
                        >
                          <span className="flex items-center gap-2">
                            <LifeBuoy className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>{t('support_menu_btn')}</span>
                          </span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </>
            )}
          </div>

          {user ? (
            <button
              type="button"
              onClick={onLogout}
              title={t('auth_logout')}
              className="h-9 px-2.5 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)] text-xs font-medium text-[var(--text-secondary)] hover:text-rose-500 hover:border-rose-500/40 flex items-center gap-1.5 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden md:inline max-w-[120px] truncate">{user.name || user.email}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="h-9 px-3 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)] text-xs font-semibold text-[var(--text-primary)] hover:border-emerald-500/50 flex items-center gap-1.5 transition-colors"
            >
              <LogIn className="w-3.5 h-3.5 text-emerald-600" />
              <span>{t('auth_account_btn')}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
