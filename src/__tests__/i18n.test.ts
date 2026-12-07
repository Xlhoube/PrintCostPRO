import { describe, expect, it } from 'vitest';
import { createTranslator, LANGUAGES } from '@/i18n';
import type { Language } from '@/types';

describe('i18n translation parity', () => {
  const langs: Language[] = ['pt', 'en', 'fr', 'es'];
  const ptKeys = Object.keys(LANGUAGES.pt).sort();

  it('has exact key parity across pt, en, fr, and es with non-empty values', () => {
    for (const lang of langs) {
      const dict = LANGUAGES[lang];
      const keys = Object.keys(dict).sort();
      expect(keys).toEqual(ptKeys);

      for (const k of keys) {
        const value = dict[k as keyof typeof dict];
        expect(typeof value).toBe('string');
        expect(value.trim().length, `Empty translation for ${lang}.${k}`).toBeGreaterThan(0);
      }
    }
  });

  it('interpolates variables properly with createTranslator', () => {
    const t = createTranslator('pt');
    const msg = t('nesting_more_pieces', { n: 14 });
    expect(msg).toContain('14');
    expect(msg).not.toContain('{n}');
  });
});
