import React from 'react';
import { Building2, ChevronDown, Cpu, Download, Moon, Sun, Upload } from 'lucide-react';
import type { CurrencyCode, Language, ThemeMode, UnitKey } from '@/types';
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
  hasCompanyProfile: boolean;
  theme: ThemeMode;
  toggleTheme: () => void;
}

interface SelectControlProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  ariaLabel: string;
}

function SelectControl<T extends string>({ value, onChange, options, ariaLabel }: SelectControlProps<T>) {
  return (
    <div className="relative min-w-[120px]">
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="w-full h-9 pl-3 pr-8 text-sm bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-lg appearance-none cursor-pointer font-medium"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-[var(--text-secondary)]">
        <ChevronDown className="w-4 h-4" />
      </div>
    </div>
  );
}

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
  hasCompanyProfile,
  theme,
  toggleTheme,
}) => {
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

  return (
    <header className="mb-5">
      <div className="flex flex-col lg:flex-row justify-between items-center gap-4 pb-5 border-b border-[var(--border-color)]">
        <div className="flex items-center gap-3.5">
          <BrandLogo className="h-12 w-12 shrink-0 shadow-sm" />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] tracking-tight">
                {t('app_name')}
              </h1>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-[var(--accent-primary)] border border-blue-500/20">
                v2.0
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] font-medium">
              {t('app_subtitle')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap justify-center items-center gap-2.5">
          <SelectControl value={lang} onChange={setLang} options={langOptions} ariaLabel="Language" />
          <SelectControl value={unit} onChange={setUnit} options={unitOptions} ariaLabel={t('measurement_unit')} />
          <SelectControl value={currency} onChange={onCurrencyChange} options={currencyOptions} ariaLabel="Currency" />
          <button
            type="button"
            onClick={toggleTheme}
            title={t('toggle_theme')}
            aria-label={t('toggle_theme')}
            className="h-9 w-9 flex items-center justify-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)]"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div className="flex justify-end gap-2 sm:gap-3 mt-3 items-center flex-wrap">
        <button
          type="button"
          onClick={onOpenMachinesSettings}
          className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--accent-primary)] flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-tertiary)]"
        >
          <Cpu className="w-3.5 h-3.5" />
          <span>{t('machines_settings_btn')}</span>
        </button>
        <span className="text-[var(--border-color)]">|</span>
        <button
          type="button"
          onClick={onOpenCompanyProfile}
          className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--accent-primary)] flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-tertiary)]"
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>{t('company_profile')}</span>
          {hasCompanyProfile && (
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
          )}
        </button>
        <span className="text-[var(--border-color)]">|</span>
        <button
          type="button"
          onClick={onBackup}
          className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent-primary)] flex items-center gap-1.5 px-2 py-1.5 rounded-lg hover:bg-[var(--bg-tertiary)]"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{t('backup_export')}</span>
        </button>
        <span className="text-[var(--border-color)]">|</span>
        <button
          type="button"
          onClick={onRestoreClick}
          className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent-primary)] flex items-center gap-1.5 px-2 py-1.5 rounded-lg hover:bg-[var(--bg-tertiary)]"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>{t('backup_restore')}</span>
        </button>
      </div>
    </header>
  );
};
