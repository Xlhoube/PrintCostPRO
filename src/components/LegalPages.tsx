import React from 'react';
import { ArrowLeft, Globe, Moon, ShieldCheck, Sun } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { APP_VERSION } from '@/data/changelog';
import type { TranslatorFn } from '../i18n';
import type { AppRoute, Language, ThemeMode } from '../types';

const LANGUAGE_CODES: readonly Language[] = ['pt', 'en', 'fr', 'es'];

interface LegalPagesProps {
  page: 'privacy' | 'terms';
  lang: Language;
  setLang: (lang: Language) => void;
  theme: ThemeMode;
  toggleTheme: () => void;
  t: TranslatorFn;
  navigate: (to: AppRoute | string) => void;
}

export const LegalPages: React.FC<LegalPagesProps> = ({
  page,
  lang,
  setLang,
  theme,
  toggleTheme,
  t,
  navigate,
}) => {
  const title = page === 'privacy' ? t('legal_privacy_title') : t('legal_terms_title');
  const body = page === 'privacy' ? t('legal_privacy_body') : t('legal_terms_body');
  const paragraphs = body.split('\n\n');

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5"
          >
            <BrandLogo className="w-9 h-9 shrink-0 shadow-sm" />
            <span className="font-bold text-lg">{t('app_name')}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate(page === 'privacy' ? '/terms' : '/privacy')}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {page === 'privacy' ? t('legal_terms_title') : t('legal_privacy_title')}
            </button>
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
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-10 space-y-6">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{t('legal_back_home')}</span>
        </button>

        <article className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-10 shadow-sm space-y-6">
          <div className="flex items-start gap-3 pb-5 border-b border-slate-200 dark:border-slate-800">
            <ShieldCheck className="w-6 h-6 text-emerald-600 shrink-0 mt-1" />
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                {title}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {t('legal_last_updated')}
              </p>
            </div>
          </div>

          <div className="space-y-4 text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
            {paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        </article>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-6 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} PrintCost Pro v{APP_VERSION} • {t('footer_rights')}
      </footer>
    </div>
  );
};
