import type { Language } from '@/types';
import { CURRENCIES, UNITS } from './constants';
import { pt, type TranslationKey } from './translations/pt';
import { en } from './translations/en';
import { fr } from './translations/fr';
import { es } from './translations/es';

export const LANGUAGES: Record<Language, Record<TranslationKey, string>> = {
  pt,
  en,
  fr,
  es,
};

export type TranslatorFn = (key: TranslationKey, vars?: Record<string, string | number>) => string;

export function createTranslator(lang: Language): TranslatorFn {
  const dict = LANGUAGES[lang] ?? LANGUAGES.pt;
  return (key: TranslationKey, vars?: Record<string, string | number>) => {
    let text = dict[key] ?? LANGUAGES.en[key] ?? key;
    if (vars) {
      for (const [varKey, varVal] of Object.entries(vars)) {
        text = text.replace(new RegExp(`\\{${varKey}\\}`, 'g'), String(varVal));
      }
    }
    return text;
  };
}

export { UNITS, CURRENCIES };
export type { TranslationKey };
