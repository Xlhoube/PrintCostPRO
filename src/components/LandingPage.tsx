import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  Cloud,
  Download,
  Droplets,
  FileText,
  Globe,
  Grid,
  HardDrive,
  Layers,
  Link2,
  Minus,
  Monitor,
  Moon,
  Settings2,
  Smartphone,
  Sun,
  TrendingUp,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import type { TranslatorFn } from '../i18n';
import {
  getCloudCyclePrice,
  getCloudPerUserMonthly,
  getLocalizedPricing,
} from '../engine/plans';
import { formatCurrency, formatPriceCompact, getLocaleForLang } from '../engine/numbers';
import { convertMoneyAmount } from '../utils/localeDetect';
import type { ToastType } from '../hooks/useToast';
import { BILLING_CONFIG } from '../services/appwrite/config';
import { DOWNLOAD_URLS } from '../utils/platform';
import { APP_VERSION } from '../data/changelog';
import type {
  AppRoute,
  BillingCycle,
  CurrencyCode,
  Language,
  ThemeMode,
} from '../types';

const LANGUAGE_CODES: readonly Language[] = ['pt', 'en', 'fr', 'es'];

interface LandingPageProps {
  lang: Language;
  setLang: (lang: Language) => void;
  currency: CurrencyCode;
  onCurrencyChange: (currency: CurrencyCode) => void;
  theme: ThemeMode;
  toggleTheme: () => void;
  t: TranslatorFn;
  navigate: (to: AppRoute | string) => void;
  isAuthenticated: boolean;
  initialSection?: 'pricing' | null;
  onOpenSupport?: () => void;
  onShowToast?: (message: string, type?: ToastType) => void;
}

const DEMO_SCENARIOS = [
  {
    id: 'banner',
    labelKey: 'demo_scenario_banner',
    efficiency: '84.6%',
    linearMeters: '3.28 m',
    linearMetersKey: null,
    unitCost: 14.8,
    unitPrice: 29.6,
    margin: '50.0%',
    cols: 2,
    rows: 3,
  },
  {
    id: 'stickers',
    labelKey: 'demo_scenario_stickers',
    efficiency: '91.2%',
    linearMeters: '1.08 m',
    linearMetersKey: null,
    unitCost: 0.42,
    unitPrice: 1.05,
    margin: '60.0%',
    cols: 8,
    rows: 6,
  },
  {
    id: 'forex',
    labelKey: 'demo_scenario_forex',
    efficiency: '89.5%',
    linearMeters: '2',
    linearMetersKey: 'demo_scenario_sheets_label',
    unitCost: 18.5,
    unitPrice: 37.0,
    margin: '50.0%',
    cols: 4,
    rows: 2,
  },
] as const;

export const LandingPage: React.FC<LandingPageProps> = ({
  lang,
  setLang,
  currency,
  onCurrencyChange,
  theme,
  toggleTheme,
  t,
  navigate,
  isAuthenticated,
  initialSection = null,
  onOpenSupport,
  onShowToast,
}) => {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('annual');
  const [selectedDemoIdx, setSelectedDemoIdx] = useState<number>(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const pricing = getLocalizedPricing(currency);
  const demo = DEMO_SCENARIOS[selectedDemoIdx];
  const locale = getLocaleForLang(lang);
  const fmtDemoNum = (val: string) => {
    const parsed = Number.parseFloat(val);
    if (!Number.isFinite(parsed)) return val;
    const isPct = val.endsWith('%');
    const isMeter = val.endsWith(' m');
    const formatted = parsed.toLocaleString(locale, {
      minimumFractionDigits: isPct ? 1 : 2,
      maximumFractionDigits: isPct ? 1 : 2,
    });
    if (isPct) return `${formatted}%`;
    if (isMeter) return `${formatted} m`;
    return formatted;
  };

  useEffect(() => {
    if (initialSection === 'pricing') {
      const el = document.getElementById('pricing');
      if (el) {
        setTimeout(() => el.scrollIntoView({ behavior: 'smooth' }), 60);
      }
    }
  }, [initialSection]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handlePlanCta = () => {
    navigate(isAuthenticated ? '/app' : '/register');
  };

  const features = [
    {
      icon: Grid,
      title: t('landing_feat1_title'),
      desc: t('landing_feat1_desc'),
    },
    {
      icon: Layers,
      title: t('landing_feat2_title'),
      desc: t('landing_feat2_desc'),
    },
    {
      icon: Settings2,
      title: t('landing_feat3_title'),
      desc: t('landing_feat3_desc'),
    },
    {
      icon: TrendingUp,
      title: t('landing_feat4_title'),
      desc: t('landing_feat4_desc'),
    },
    {
      icon: FileText,
      title: t('landing_feat5_title'),
      desc: t('landing_feat5_desc'),
    },
    {
      icon: BarChart3,
      title: t('landing_feat6_title'),
      desc: t('landing_feat6_desc'),
    },
    {
      icon: Droplets,
      title: t('landing_feat7_title'),
      desc: t('landing_feat7_desc'),
    },
    {
      icon: CheckSquare,
      title: t('landing_feat8_title'),
      desc: t('landing_feat8_desc'),
    },
    {
      icon: Link2,
      title: t('landing_feat9_title'),
      desc: t('landing_feat9_desc'),
    },
  ];

  const faqs = [
    { q: t('landing_faq1_q'), a: t('landing_faq1_a') },
    { q: t('landing_faq2_q'), a: t('landing_faq2_a') },
    { q: t('landing_faq3_q'), a: t('landing_faq3_a') },
    { q: t('landing_faq4_q'), a: t('landing_faq4_a') },
    { q: t('landing_faq5_q'), a: t('landing_faq5_a') },
    { q: t('landing_faq6_q'), a: t('landing_faq6_a') },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 transition-colors">
      {/* Sticky Navigation */}
      <header className="sticky top-0 z-40 backdrop-blur-md bg-white/85 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2 text-left shrink-0"
          >
            <BrandLogo className="w-8 h-8 sm:w-10 sm:h-10 shrink-0 shadow-sm" />
            <span className="font-bold text-sm sm:text-lg tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              {t('app_name')}
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => scrollToSection('features')}
              className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
            >
              {t('landing_nav_features')}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('download')}
              className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
            >
              {t('landing_nav_download')}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('pricing')}
              className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
            >
              {t('landing_nav_pricing')}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('faq')}
              className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
            >
              {t('landing_nav_faq')}
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-1 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
              <Globe className="w-3.5 h-3.5 text-slate-500" />
              <select
                aria-label={t('language_label')}
                value={lang}
                onChange={(e) => setLang(e.target.value as Language)}
                className="bg-transparent text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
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
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => navigate('/app')}
              className="px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              {t('landing_nav_open_app')}
            </button>

            {!isAuthenticated && (
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="hidden sm:inline-flex px-3 py-1.5 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-600 transition-colors whitespace-nowrap shrink-0"
              >
                {t('auth_login_btn')}
              </button>
            )}

            <button
              type="button"
              onClick={handlePlanCta}
              className="px-2.5 sm:px-3.5 py-1.5 rounded-lg text-[11px] sm:text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-colors whitespace-nowrap shrink-0"
            >
              {isAuthenticated ? t('landing_nav_open_app') : t('landing_nav_start_free')}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden py-16 lg:py-24 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
              {t('landing_hero_title')}
            </h1>

            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
              {t('landing_hero_subtitle')}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handlePlanCta}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-md shadow-emerald-600/20 transition-all"
              >
                <span>{t('landing_hero_cta_primary')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/app')}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <span>{t('landing_hero_cta_secondary')}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => scrollToSection('download')}
              className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-emerald-700 dark:text-emerald-400 hover:underline transition-colors text-left"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{t('landing_hero_platforms_hint')}</span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{t('landing_proof_1')}</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{t('landing_proof_2')}</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{t('landing_proof_3')}</span>
              </div>
            </div>
          </div>

          {/* Interactive Roll Nesting & ROI Preview Card */}
          <div className="lg:col-span-5">
            <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-2xl border border-slate-800 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  {t('nesting_title')}
                </span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold">
                  {t('nesting_efficiency')}: {demo.efficiency}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {DEMO_SCENARIOS.map((sc, idx) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setSelectedDemoIdx(idx)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                      selectedDemoIdx === idx
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {t(sc.labelKey).split('•')[0].trim()}
                  </button>
                ))}
              </div>

              {/* SVG Mini Nesting Diagram */}
              <div className="bg-slate-950 rounded-xl p-4 border border-slate-800">
                <div className="text-[11px] text-slate-400 mb-2 flex justify-between">
                  <span>{t(demo.labelKey)}</span>
                  <span className="font-mono text-emerald-400">
                    {demo.linearMetersKey ? t(demo.linearMetersKey) : fmtDemoNum(demo.linearMeters)}
                  </span>
                </div>
                <div
                  className="grid gap-1.5 p-2 rounded-lg bg-slate-900 border border-dashed border-slate-700"
                  style={{
                    gridTemplateColumns: `repeat(${demo.cols}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from({ length: demo.cols * demo.rows }).map((_, cellIdx) => (
                    <div
                      key={cellIdx}
                      className="h-7 rounded bg-emerald-500/25 border border-emerald-500/70 flex items-center justify-center text-[10px] font-mono text-emerald-200"
                    >
                      #{cellIdx + 1}
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="bg-slate-800/80 rounded-xl p-3">
                  <div className="text-[11px] text-slate-400">{t('unit_cost')}</div>
                  <div className="text-base font-bold text-slate-100 font-mono tabular-nums">
                    {formatCurrency(convertMoneyAmount(demo.unitCost, 'EUR', currency, 2), currency, lang)}
                  </div>
                </div>
                <div className="bg-slate-800/80 rounded-xl p-3">
                  <div className="text-[11px] text-slate-400">{t('pdf_unit_price_col')}</div>
                  <div className="text-base font-bold text-emerald-400 font-mono tabular-nums">
                    {formatCurrency(convertMoneyAmount(demo.unitPrice, 'EUR', currency, 2), currency, lang)}
                  </div>
                </div>
                <div className="bg-slate-800/80 rounded-xl p-3">
                  <div className="text-[11px] text-slate-400">{t('kpi_avg_margin')}</div>
                  <div className="text-base font-bold text-amber-300 font-mono tabular-nums">
                    {fmtDemoNum(demo.margin)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="py-20 bg-white dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 scroll-mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-14 space-y-3">
            <h2 className="text-2xl sm:text-4xl font-bold text-slate-900 dark:text-white">
              {t('landing_features_title')}
            </h2>
            <p className="text-slate-600 dark:text-slate-300">
              {t('landing_features_subtitle')}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((feat, i) => {
              const Icon = feat.icon;
              return (
                <div
                  key={i}
                  className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 hover:border-emerald-400 dark:hover:border-emerald-700 transition-colors"
                >
                  <div className="w-11 h-11 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
                    {feat.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {feat.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Download & Platforms Section */}
      <section
        id="download"
        className="py-20 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 scroll-mt-16"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12 space-y-3">
            <h2 className="text-2xl sm:text-4xl font-bold text-slate-900 dark:text-white">
              {t('landing_download_title')}
            </h2>
            <p className="text-slate-600 dark:text-slate-300">
              {t('landing_download_subtitle')}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto items-stretch">
            {/* Web App (PWA) */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between shadow-sm hover:border-emerald-400 dark:hover:border-emerald-700 transition-colors">
              <div>
                <div className="w-12 h-12 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mb-4">
                  <Globe className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {t('landing_download_web_title')}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                  {t('landing_download_web_desc')}
                </p>
              </div>
              <div className="mt-6 space-y-2.5">
                <button
                  type="button"
                  onClick={() => navigate('/app')}
                  className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
                >
                  <span>{t('landing_download_web_cta')}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
                  {t('landing_download_web_note')}
                </p>
              </div>
            </div>

            {/* Windows Desktop (.exe / .msi) */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between shadow-sm hover:border-blue-400 dark:hover:border-blue-700 transition-colors">
              <div>
                <div className="w-12 h-12 rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 flex items-center justify-center mb-4">
                  <Monitor className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {t('landing_download_win_title')}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                  {t('landing_download_win_desc')}
                </p>
              </div>
              <div className="mt-6 space-y-2.5">
                <a
                  href={DOWNLOAD_URLS.windowsExe}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3 px-4 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  <span>{t('landing_download_win_cta')}</span>
                </a>
                <div className="flex flex-col items-center gap-1">
                  <a
                    href={DOWNLOAD_URLS.windowsMsi}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    {t('landing_download_win_msi')}
                  </a>
                  <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
                    {t('landing_download_win_note')}
                  </p>
                </div>
              </div>
            </div>

            {/* Android App (.apk) */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between shadow-sm hover:border-teal-400 dark:hover:border-teal-700 transition-colors">
              <div>
                <div className="w-12 h-12 rounded-xl bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300 flex items-center justify-center mb-4">
                  <Smartphone className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {t('landing_download_android_title')}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                  {t('landing_download_android_desc')}
                </p>
              </div>
              <div className="mt-6 space-y-2.5">
                <a
                  href={DOWNLOAD_URLS.androidApk}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  <span>{t('landing_download_android_cta')}</span>
                </a>
                <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
                  {t('landing_download_android_note')}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-8 text-center">
            <a
              href={DOWNLOAD_URLS.releases}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:underline transition-colors"
            >
              {t('landing_download_all_releases')}
            </a>
          </div>
        </div>
      </section>

      {/* Interactive 2-Plan PPP Pricing Section */}
      <section id="pricing" className="py-20 scroll-mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-8 space-y-3">
            <h2 className="text-2xl sm:text-4xl font-bold text-slate-900 dark:text-white">
              {t('landing_pricing_title')}
            </h2>
            <p className="text-slate-600 dark:text-slate-300">
              {t('landing_pricing_subtitle')}
            </p>
          </div>

          {/* PPP Currency Bar */}
          <div className="flex items-center justify-center mb-10">
            <select
              aria-label={t('currency_label')}
              value={currency}
              onChange={(e) => onCurrencyChange(e.target.value as CurrencyCode)}
              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 shadow-sm"
            >
              <option value="EUR">{t('currency_eur')}</option>
              <option value="USD">{t('currency_usd')}</option>
              <option value="BRL">{t('currency_brl')}</option>
              <option value="GBP">{t('currency_gbp')}</option>
            </select>
          </div>

          {(() => {
            const cloudCycle = getCloudCyclePrice(pricing, billingCycle);
            const annualCloudCycle = getCloudCyclePrice(pricing, 'annual');
            const cloudPerUser = getCloudPerUserMonthly(cloudCycle.monthlyEquivalent, 5);
            const annualPerUser = getCloudPerUserMonthly(annualCloudCycle.monthlyEquivalent, 5);
            const semiannualSavings = getCloudCyclePrice(pricing, 'semiannual').savingsPct;
            const annualSavings = getCloudCyclePrice(pricing, 'annual').savingsPct;
            const cloudPeriodLabel =
              billingCycle === 'quarterly'
                ? t('billing_per_quarter')
                : billingCycle === 'semiannual'
                ? t('billing_per_semester')
                : t('billing_per_year');

            const comparisonRows = [
              {
                feature: t('pricing_cmp_cost'),
                localText: t('pricing_cmp_cost_local', {
                  amount: formatPriceCompact(pricing.localOneTime, currency, lang),
                }),
                localIncluded: true,
                cloudText: t('pricing_cmp_cost_cloud', {
                  amount: formatCurrency(annualCloudCycle.monthlyEquivalent, currency, lang),
                }),
                cloudIncluded: true,
              },
              {
                feature: t('pricing_cmp_core'),
                localText: t('pricing_cmp_included'),
                localIncluded: true,
                cloudText: t('pricing_cmp_included'),
                cloudIncluded: true,
              },
              {
                feature: t('pricing_cmp_storage'),
                localText: t('pricing_cmp_storage_local'),
                localIncluded: true,
                cloudText: t('pricing_cmp_storage_cloud'),
                cloudIncluded: true,
              },
              {
                feature: t('pricing_cmp_sync'),
                localText: t('pricing_cmp_not_included'),
                localIncluded: false,
                cloudText: t('pricing_cmp_sync_cloud'),
                cloudIncluded: true,
              },
              {
                feature: t('pricing_cmp_team'),
                localText: t('pricing_cmp_team_local'),
                localIncluded: true,
                cloudText: t('pricing_cmp_team_cloud', {
                  amount: formatCurrency(annualPerUser, currency, lang),
                }),
                cloudIncluded: true,
              },
              {
                feature: t('pricing_cmp_portal'),
                localText: t('pricing_cmp_not_included'),
                localIncluded: false,
                cloudText: t('pricing_cmp_included'),
                cloudIncluded: true,
              },
              {
                feature: t('pricing_cmp_accounting'),
                localText: t('pricing_cmp_accounting_local'),
                localIncluded: true,
                cloudText: t('pricing_cmp_accounting_cloud'),
                cloudIncluded: true,
              },
              {
                feature: t('pricing_cmp_updates'),
                localText: t('pricing_cmp_updates_local'),
                localIncluded: true,
                cloudText: t('pricing_cmp_updates_cloud'),
                cloudIncluded: true,
              },
            ];

            return (
              <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 max-w-5xl mx-auto items-stretch">
                {/* Plan 1: Local Lifetime (One-Time, No Appwrite Cloud) */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 flex flex-col justify-between shadow-sm">
                  <div>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <div className="p-2 rounded-lg bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
                          <HardDrive className="w-5 h-5" />
                        </div>
                        <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                          {t('plan_lifetime')}
                        </h3>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300 text-xs font-bold">
                        {t('landing_plan_local_badge')}
                      </span>
                    </div>

                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-3">
                      {t('landing_plan_local_desc')}
                    </p>

                    <div className="mt-6 flex items-baseline gap-2">
                      <span className="text-4xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                        {formatPriceCompact(pricing.localOneTime, currency, lang)}
                      </span>
                      <span className="text-sm font-medium text-slate-500">
                        {t('billing_one_time')}
                      </span>
                    </div>

                    <ul className="mt-7 space-y-3 text-sm text-slate-600 dark:text-slate-300">
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                        <span>{t('landing_local_feat_1')}</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                        <span>{t('landing_local_feat_2')}</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                        <span>{t('landing_local_feat_3')}</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                        <span>{t('landing_local_feat_4')}</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                        <span>{t('landing_local_feat_5')}</span>
                      </li>
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (BILLING_CONFIG.localLifetimeUrl) {
                        window.open(BILLING_CONFIG.localLifetimeUrl, '_blank', 'noopener,noreferrer');
                      } else {
                        onShowToast?.(t('billing_checkout_not_configured'), 'info');
                        navigate('/app?openBilling=1');
                      }
                    }}
                    className="mt-8 w-full py-3.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white font-semibold text-sm transition-colors"
                  >
                    {t('billing_buy_lifetime_btn')}
                  </button>
                </div>

                {/* Plan 2: Cloud Pro (Quarterly / Semiannual / Annual Subscription) */}
                <div className="relative bg-white dark:bg-slate-900 border-2 border-emerald-500 rounded-2xl p-8 shadow-xl shadow-emerald-500/10 flex flex-col justify-between">
                  <div className="absolute -top-3.5 right-6 px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-bold shadow">
                    {t('landing_popular_badge')}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                        <Cloud className="w-5 h-5" />
                      </div>
                      <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                        {t('plan_cloud')}
                      </h3>
                    </div>

                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-3">
                      {t('landing_plan_cloud_desc')}
                    </p>

                    {/* 3-Way Billing Cycle Selector */}
                    <div className="mt-5 grid grid-cols-3 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 gap-1">
                      <button
                        type="button"
                        onClick={() => setBillingCycle('quarterly')}
                        className={`px-2 py-2 rounded-lg text-xs font-semibold transition-colors ${
                          billingCycle === 'quarterly'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {t('billing_cycle_quarterly')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setBillingCycle('semiannual')}
                        className={`px-2 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors ${
                          billingCycle === 'semiannual'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <span>{t('billing_cycle_semiannual')}</span>
                        {semiannualSavings > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300 text-[10px] font-bold">
                            {t('billing_save_dynamic', { pct: semiannualSavings })}
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setBillingCycle('annual')}
                        className={`px-2 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors ${
                          billingCycle === 'annual'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <span>{t('billing_cycle_annual')}</span>
                        {annualSavings > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300 text-[10px] font-bold">
                            {t('billing_save_dynamic', { pct: annualSavings })}
                          </span>
                        )}
                      </button>
                    </div>

                    <div className="mt-5">
                      <div className="flex items-baseline gap-1">
                        <span className="text-4xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                          {formatCurrency(cloudCycle.monthlyEquivalent, currency, lang)}
                        </span>
                        <span className="text-sm text-slate-500">{t('billing_per_month')}</span>
                      </div>
                      <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                        {t('billing_billed_cycle', {
                          amount: formatPriceCompact(cloudCycle.total, currency, lang),
                          period: cloudPeriodLabel,
                        })}
                      </div>
                      <div className="mt-2 inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-semibold tabular-nums">
                        {t('pricing_cloud_per_user_badge', {
                          amount: formatCurrency(cloudPerUser, currency, lang),
                        })}
                      </div>
                    </div>

                    <ul className="mt-6 space-y-3 text-sm text-slate-600 dark:text-slate-300">
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{t('landing_cloud_feat_1')}</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{t('landing_cloud_feat_2')}</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{t('landing_cloud_feat_3')}</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{t('landing_cloud_feat_4')}</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{t('landing_cloud_feat_5')}</span>
                      </li>
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={handlePlanCta}
                    className="mt-8 w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-md transition-colors"
                  >
                    {t('landing_hero_cta_primary')}
                  </button>
                </div>
              </div>

              {/* Local vs. Cloud Pro Comparison */}
              <div className="max-w-5xl mx-auto mt-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-sm">
                <div className="max-w-3xl space-y-2 mb-6">
                  <h3 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                    {t('pricing_why_cloud_title')}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {t('pricing_why_cloud_subtitle')}
                  </p>
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-left">
                        <th className="py-3 pr-4 font-semibold text-slate-700 dark:text-slate-200">
                          {t('pricing_cmp_feature_col')}
                        </th>
                        <th className="py-3 px-4 font-semibold text-slate-700 dark:text-slate-200 w-[30%]">
                          {t('plan_lifetime')}
                        </th>
                        <th className="py-3 pl-4 font-semibold text-emerald-700 dark:text-emerald-300 w-[32%]">
                          {t('plan_cloud')}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {comparisonRows.map((row) => (
                        <tr key={row.feature} className="align-top">
                          <td className="py-3.5 pr-4 font-medium text-slate-800 dark:text-slate-100">
                            {row.feature}
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 tabular-nums">
                            <span className="inline-flex items-start gap-2">
                              {row.localIncluded ? (
                                <Check
                                  aria-hidden="true"
                                  className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5"
                                />
                              ) : (
                                <Minus
                                  aria-hidden="true"
                                  className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5"
                                />
                              )}
                              <span
                                className={
                                  row.localIncluded
                                    ? 'text-slate-600 dark:text-slate-300'
                                    : 'text-slate-400 dark:text-slate-500'
                                }
                              >
                                {row.localText}
                              </span>
                            </span>
                          </td>
                          <td className="py-3.5 pl-4 text-emerald-700 dark:text-emerald-300 font-medium tabular-nums">
                            <span className="inline-flex items-start gap-2">
                              <Check
                                aria-hidden="true"
                                className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                              />
                              <span>{row.cloudText}</span>
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Stacked Cards */}
                <div className="md:hidden space-y-3">
                  {comparisonRows.map((row) => (
                    <div
                      key={row.feature}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2.5"
                    >
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {row.feature}
                      </div>
                      <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
                        <div className="space-y-1">
                          <div className="font-semibold text-slate-500 dark:text-slate-400">
                            {t('plan_lifetime')}
                          </div>
                          <div className="flex items-start gap-1.5">
                            {row.localIncluded ? (
                              <Check
                                aria-hidden="true"
                                className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5"
                              />
                            ) : (
                              <Minus
                                aria-hidden="true"
                                className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5"
                              />
                            )}
                            <span
                              className={
                                row.localIncluded
                                  ? 'text-slate-600 dark:text-slate-300'
                                  : 'text-slate-400 dark:text-slate-500'
                              }
                            >
                              {row.localText}
                            </span>
                          </div>
                        </div>
                        <div className="space-y-1">
                          <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                            {t('plan_cloud')}
                          </div>
                          <div className="flex items-start gap-1.5 text-emerald-700 dark:text-emerald-300 font-medium">
                            <Check
                              aria-hidden="true"
                              className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                            />
                            <span>{row.cloudText}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              </>
            );
          })()}

          {/* Tax transparency note */}
          <p className="mt-6 max-w-5xl mx-auto text-center text-xs text-slate-500 dark:text-slate-400">
            {t('pricing_tax_note')}
          </p>

          {/* Free Demo & 14-Day Cloud Trial Entry Strip */}
          <div className="mt-10 max-w-5xl mx-auto rounded-2xl bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 text-white p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 border border-emerald-700/40">
            <div className="space-y-2 max-w-2xl">
              <span className="inline-block px-3 py-1 rounded-full bg-emerald-400/20 text-emerald-300 text-xs font-bold">
                {t('landing_free_strip_badge')}
              </span>
              <h3 className="text-xl sm:text-2xl font-bold">{t('landing_free_strip_title')}</h3>
              <p className="text-sm text-slate-300">{t('landing_free_strip_desc')}</p>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0 w-full md:w-auto">
              <button
                type="button"
                onClick={() => navigate('/app')}
                className="px-5 py-3 rounded-xl border border-slate-500 hover:border-white text-white font-semibold text-sm transition-colors text-center"
              >
                {t('landing_free_strip_demo_cta')}
              </button>
              <button
                type="button"
                onClick={handlePlanCta}
                className="px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors text-center"
              >
                {t('landing_free_strip_trial_cta')}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section id="faq" className="py-16 bg-white dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 scroll-mt-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-center text-slate-900 dark:text-white mb-10">
            {t('landing_faq_title')}
          </h2>

          <div className="space-y-3">
            {faqs.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  className="border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-900 overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 font-semibold text-sm sm:text-base text-slate-900 dark:text-white"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-16 border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center space-y-6">
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {t('landing_final_cta_title')}
          </h2>
          <button
            type="button"
            onClick={handlePlanCta}
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-md transition-colors"
          >
            <span>{t('landing_final_cta_btn')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* SaaS Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div>
            © {new Date().getFullYear()} PrintCost Pro v{APP_VERSION} • {t('footer_rights')}
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => navigate('/app')}
              className="hover:text-emerald-600 transition-colors"
            >
              {t('landing_nav_open_app')}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('download')}
              className="hover:text-emerald-600 transition-colors"
            >
              {t('landing_nav_download')}
            </button>
            {onOpenSupport && (
              <button
                type="button"
                onClick={onOpenSupport}
                className="hover:text-emerald-600 transition-colors"
              >
                {t('support_menu_btn')}
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/privacy')}
              className="hover:text-emerald-600 transition-colors"
            >
              {t('legal_privacy_title')}
            </button>
            <button
              type="button"
              onClick={() => navigate('/terms')}
              className="hover:text-emerald-600 transition-colors"
            >
              {t('legal_terms_title')}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
