import type { CurrencyCode, CurrencyConfig, UnitConfig, UnitKey } from '@/types';

export const UNITS: Record<UnitKey, UnitConfig> = {
  metric: {
    conversion: 1,
    label: { pt: 'Largura (m)', en: 'Width (m)', fr: 'Largeur (m)', es: 'Ancho (m)' },
    labelHeight: { pt: 'Altura (m)', en: 'Height (m)', fr: 'Hauteur (m)', es: 'Altura (m)' },
    defaultUnit: 'm',
  },
  cm: {
    conversion: 0.01,
    label: { pt: 'Largura (cm)', en: 'Width (cm)', fr: 'Largeur (cm)', es: 'Ancho (cm)' },
    labelHeight: { pt: 'Altura (cm)', en: 'Height (cm)', fr: 'Hauteur (cm)', es: 'Altura (cm)' },
    defaultUnit: 'cm',
  },
  mm: {
    conversion: 0.001,
    label: { pt: 'Largura (mm)', en: 'Width (mm)', fr: 'Largeur (mm)', es: 'Ancho (mm)' },
    labelHeight: { pt: 'Altura (mm)', en: 'Height (mm)', fr: 'Hauteur (mm)', es: 'Altura (mm)' },
    defaultUnit: 'mm',
  },
  inch: {
    conversion: 0.0254,
    label: { pt: 'Largura (in)', en: 'Width (in)', fr: 'Largeur (in)', es: 'Ancho (in)' },
    labelHeight: { pt: 'Altura (in)', en: 'Height (in)', fr: 'Hauteur (in)', es: 'Altura (in)' },
    defaultUnit: 'in',
  },
  feet: {
    conversion: 0.3048,
    label: { pt: 'Largura (ft)', en: 'Width (ft)', fr: 'Largeur (ft)', es: 'Ancho (ft)' },
    labelHeight: { pt: 'Altura (ft)', en: 'Height (ft)', fr: 'Hauteur (ft)', es: 'Altura (ft)' },
    defaultUnit: 'ft',
  },
};

export const CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  EUR: { symbol: '€', label: 'Euro' },
  USD: { symbol: '$', label: 'Dollar' },
  BRL: { symbol: 'R$', label: 'Real' },
  GBP: { symbol: '£', label: 'Pound' },
};
