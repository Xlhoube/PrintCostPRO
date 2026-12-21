import type { CurrencyCode, Language } from '@/types';
import { CURRENCIES } from '@/i18n/constants';

export function parseNum(val: string | number | undefined | null): number {
  if (val === undefined || val === null || val === '') return 0;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : 0;
  }
  const cleanVal = String(val).trim().replace(',', '.');
  if (!cleanVal) return 0;
  const parsed = Number.parseFloat(cleanVal);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function parseNonNegative(val: string | number | undefined | null): number {
  return Math.max(0, parseNum(val));
}

export function parsePositiveInt(val: string | number | undefined | null, fallback = 1): number {
  const num = parseNonNegative(val);
  const floored = Math.floor(num);
  return floored >= 1 ? floored : Math.max(1, Math.floor(fallback));
}

export function roundMoney(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function getDiscountedPrice(price: number, discount?: number): number {
  const safePrice = Number.isFinite(price) ? Math.max(0, price) : 0;
  if (typeof discount !== 'number' || !Number.isFinite(discount)) {
    return safePrice;
  }
  const clampedDiscount = Math.min(100, Math.max(0, discount));
  return safePrice * (1 - clampedDiscount / 100);
}

const LOCALE_MAP: Record<Language, string> = {
  pt: 'pt-PT',
  en: 'en-US',
  fr: 'fr-FR',
  es: 'es-ES',
};

export function getLocaleForLang(lang: Language): string {
  return LOCALE_MAP[lang] ?? 'en-US';
}

export function formatCurrency(value: number, currency: CurrencyCode, lang: Language): string {
  const safeVal = Number.isFinite(value) ? value : 0;
  const symbol = CURRENCIES[currency]?.symbol ?? '€';
  const sign = safeVal < 0 ? '-' : '';
  const absVal = Math.abs(safeVal);
  const formatted = absVal.toLocaleString(getLocaleForLang(lang), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (currency === 'EUR' && (lang === 'pt' || lang === 'fr' || lang === 'es')) {
    return `${sign}${formatted} ${symbol}`;
  }
  if (currency === 'BRL') {
    return `${sign}${symbol} ${formatted}`;
  }
  return `${sign}${symbol}${formatted}`;
}

export function formatPriceCompact(value: number, currency: CurrencyCode, lang: Language): string {
  const safeVal = Number.isFinite(value) ? value : 0;
  const symbol = CURRENCIES[currency]?.symbol ?? '€';
  const sign = safeVal < 0 ? '-' : '';
  const absVal = Math.abs(safeVal);
  const isWhole = Math.abs(absVal - Math.round(absVal)) < 0.005;
  const formatted = absVal.toLocaleString(getLocaleForLang(lang), {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  });
  if (currency === 'EUR' && (lang === 'pt' || lang === 'fr' || lang === 'es')) {
    return `${sign}${formatted} ${symbol}`;
  }
  if (currency === 'BRL') {
    return `${sign}${symbol} ${formatted}`;
  }
  return `${sign}${symbol}${formatted}`;
}

export function formatLocalDate(rawIso: string | null | undefined, lang: Language): string {
  const clean = String(rawIso ?? '').trim();
  if (!clean) return '-';
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  const date = dateOnlyMatch
    ? new Date(
        Number.parseInt(dateOnlyMatch[1], 10),
        Number.parseInt(dateOnlyMatch[2], 10) - 1,
        Number.parseInt(dateOnlyMatch[3], 10)
      )
    : new Date(clean);
  if (Number.isNaN(date.getTime())) return clean;
  return date.toLocaleDateString(getLocaleForLang(lang), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function createId(prefix = 'id'): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return `${prefix}_${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}
