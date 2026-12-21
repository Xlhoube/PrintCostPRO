import type {
  BusinessSettings,
  CurrencyCode,
  Language,
  LogisticsCatalog,
  MachineProfile,
  MaterialsCatalog,
  QuoteDraft,
} from '@/types';
import { parseNum } from '@/engine/numbers';

export const LOCALE_MANUAL_STORAGE_KEY = 'pcp_v4_locale_manual';

/**
 * Reference FX rates anchored to EUR for instant client-side catalog conversion
 * when the user switches currency or when country geo-detection selects a currency.
 */
export const FX_RATES_FROM_EUR: Record<CurrencyCode, number> = {
  EUR: 1,
  USD: 1.08,
  GBP: 0.85,
  BRL: 5.5,
};

const PT_EUR_COUNTRIES = new Set(['PT', 'AO', 'MZ', 'CV', 'GW', 'ST', 'TL']);
const ES_EUR_COUNTRIES = new Set(['ES', 'AD']);
const ES_USD_COUNTRIES = new Set([
  'MX', 'AR', 'CO', 'CL', 'PE', 'UY', 'EC', 'VE', 'CR', 'PA',
  'DO', 'GT', 'BO', 'PY', 'SV', 'HN', 'NI', 'PR',
]);
const FR_EUR_COUNTRIES = new Set(['FR', 'MC', 'BE', 'LU', 'CH']);
const GBP_COUNTRIES = new Set(['GB', 'UK', 'GG', 'JE', 'IM']);
const EUROZONE_OTHER = new Set([
  'IE', 'DE', 'NL', 'IT', 'AT', 'FI', 'GR', 'SK', 'SI',
  'EE', 'LV', 'LT', 'CY', 'MT', 'HR',
]);

const BRAZIL_TIMEZONES = new Set([
  'America/Sao_Paulo',
  'America/Fortaleza',
  'America/Recife',
  'America/Bahia',
  'America/Manaus',
  'America/Belem',
  'America/Cuiaba',
  'America/Porto_Velho',
  'America/Campo_Grande',
  'America/Maceio',
  'America/Araguaina',
  'America/Boa_Vista',
  'America/Rio_Branco',
  'America/Noronha',
  'America/Santarem',
  'America/Eirunepe',
]);

function inferLangFromBrowser(browserLang?: string): Language {
  const raw = (browserLang || '').toLowerCase();
  if (raw.startsWith('pt')) return 'pt';
  if (raw.startsWith('es')) return 'es';
  if (raw.startsWith('fr')) return 'fr';
  return 'en';
}

export function resolveLocaleFromCountry(
  countryCode: string | null | undefined,
  browserLang?: string
): { lang: Language; currency: CurrencyCode } {
  const code = (countryCode || '').trim().toUpperCase();
  if (PT_EUR_COUNTRIES.has(code)) return { lang: 'pt', currency: 'EUR' };
  if (code === 'BR') return { lang: 'pt', currency: 'BRL' };
  if (ES_EUR_COUNTRIES.has(code)) return { lang: 'es', currency: 'EUR' };
  if (ES_USD_COUNTRIES.has(code)) return { lang: 'es', currency: 'USD' };
  if (FR_EUR_COUNTRIES.has(code)) return { lang: 'fr', currency: 'EUR' };
  if (GBP_COUNTRIES.has(code)) return { lang: 'en', currency: 'GBP' };
  if (EUROZONE_OTHER.has(code)) {
    const inferred = browserLang ? inferLangFromBrowser(browserLang) : 'en';
    return { lang: inferred, currency: 'EUR' };
  }
  if (code === 'CA') {
    const raw = (browserLang || '').toLowerCase();
    return { lang: raw.startsWith('fr') ? 'fr' : 'en', currency: 'USD' };
  }
  const inferred = browserLang ? inferLangFromBrowser(browserLang) : 'en';
  return { lang: inferred, currency: 'USD' };
}

function inferCountryFromTimeZone(timeZone: string): string | null {
  const tz = (timeZone || '').trim();
  if (!tz) return null;
  if (tz === 'Europe/Lisbon' || tz === 'Atlantic/Azores' || tz === 'Atlantic/Madeira') return 'PT';
  if (BRAZIL_TIMEZONES.has(tz)) return 'BR';
  if (tz === 'Europe/London' || tz === 'Europe/Belfast') return 'GB';
  if (tz === 'Europe/Madrid' || tz === 'Atlantic/Canary') return 'ES';
  if (tz === 'Europe/Paris' || tz === 'Europe/Brussels' || tz === 'Europe/Luxembourg') return 'FR';
  if (tz.startsWith('Europe/')) return 'DE';
  if (tz.startsWith('America/')) return 'US';
  return null;
}

export function detectInitialLocaleSync(
  browserLang?: string,
  timeZone?: string
): { lang: Language; currency: CurrencyCode } {
  const rawLang =
    browserLang !== undefined
      ? browserLang
      : typeof navigator !== 'undefined'
      ? navigator.language || navigator.languages?.[0] || ''
      : '';
  const rawTz =
    timeZone !== undefined
      ? timeZone
      : typeof Intl !== 'undefined'
      ? (() => {
          try {
            return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
          } catch {
            return '';
          }
        })()
      : '';

  const lower = rawLang.toLowerCase();
  if (lower.startsWith('pt-br')) return { lang: 'pt', currency: 'BRL' };
  if (lower.startsWith('pt-pt') || lower === 'pt') return { lang: 'pt', currency: 'EUR' };
  if (lower.startsWith('en-gb')) return { lang: 'en', currency: 'GBP' };
  if (lower.startsWith('es-es')) return { lang: 'es', currency: 'EUR' };
  if (lower.startsWith('fr-fr') || lower.startsWith('fr-be') || lower.startsWith('fr-lu')) {
    return { lang: 'fr', currency: 'EUR' };
  }

  const tzCountry = inferCountryFromTimeZone(rawTz);
  if (tzCountry) {
    return resolveLocaleFromCountry(tzCountry, rawLang);
  }

  if (lower.startsWith('es')) return { lang: 'es', currency: 'EUR' };
  if (lower.startsWith('fr')) return { lang: 'fr', currency: 'EUR' };
  if (lower.startsWith('en')) return { lang: 'en', currency: 'USD' };
  return { lang: 'pt', currency: 'EUR' };
}

export async function fetchGeoCountry(): Promise<string | null> {
  if (typeof fetch !== 'function') return null;
  try {
    const res = await fetch('/api/geo', {
      method: 'GET',
      cache: 'no-store',
      signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
        ? AbortSignal.timeout(3000)
        : undefined,
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as { country?: unknown } | null;
    if (data && typeof data.country === 'string' && /^[A-Z]{2}$/.test(data.country)) {
      return data.country;
    }
    return null;
  } catch {
    return null;
  }
}

export function convertMoneyAmount(
  value: number,
  from: CurrencyCode,
  to: CurrencyCode,
  decimals?: number
): number {
  if (!Number.isFinite(value)) return 0;
  if (from === to) return value;
  const fromRate = FX_RATES_FROM_EUR[from] ?? 1;
  const toRate = FX_RATES_FROM_EUR[to] ?? 1;
  const converted = (value / fromRate) * toRate;
  const targetDecimals = decimals ?? (Math.abs(converted) > 0 && Math.abs(converted) < 1 ? 3 : 2);
  const factor = 10 ** targetDecimals;
  return Math.round((converted + Number.EPSILON) * factor) / factor;
}

export function convertMoneyString(raw: string, from: CurrencyCode, to: CurrencyCode): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed || from === to) return raw;
  const parsed = parseNum(trimmed);
  if (!Number.isFinite(parsed) || parsed === 0) return raw;
  const converted = convertMoneyAmount(parsed, from, to, 2);
  return converted.toFixed(2);
}

export function convertWorkspaceMonetaryData(
  from: CurrencyCode,
  to: CurrencyCode,
  data: {
    materials: MaterialsCatalog;
    logistics: LogisticsCatalog;
    machines: MachineProfile[];
    businessSettings: BusinessSettings;
    draft: QuoteDraft;
  }
): {
  materials: MaterialsCatalog;
  logistics: LogisticsCatalog;
  machines: MachineProfile[];
  businessSettings: BusinessSettings;
  draft: QuoteDraft;
} {
  if (from === to) return data;

  const mapPrice = <T extends { preco: number }>(item: T): T => ({
    ...item,
    preco: convertMoneyAmount(item.preco, from, to),
  });

  const materials: MaterialsCatalog = {
    vinil: data.materials.vinil.map(mapPrice),
    chapas: (data.materials.chapas ?? []).map(mapPrice),
    laminacao: data.materials.laminacao.map(mapPrice),
    tinta: data.materials.tinta.map(mapPrice),
    acabamentos: (data.materials.acabamentos ?? []).map(mapPrice),
    extras: data.materials.extras.map(mapPrice),
  };

  const logistics: LogisticsCatalog = {
    shipping: data.logistics.shipping.map(mapPrice),
    packaging: data.logistics.packaging.map(mapPrice),
  };

  const machines: MachineProfile[] = data.machines.map((m) => ({
    ...m,
    hourlyCost: convertMoneyAmount(m.hourlyCost, from, to, 2),
    ...(m.cartridgePrice !== undefined
      ? { cartridgePrice: convertMoneyAmount(m.cartridgePrice, from, to, 2) }
      : {}),
    ...(m.specialInkPrice !== undefined
      ? { specialInkPrice: convertMoneyAmount(m.specialInkPrice, from, to, 2) }
      : {}),
    ...(m.inkChannels
      ? {
          inkChannels: m.inkChannels.map((ch) => ({
            ...ch,
            price: convertMoneyAmount(ch.price, from, to, 2),
          })),
        }
      : {}),
  }));

  const businessSettings: BusinessSettings = {
    ...data.businessSettings,
    minimumOrderPrice: convertMoneyAmount(data.businessSettings.minimumOrderPrice, from, to, 2),
    defaultLaborRate: convertMoneyAmount(data.businessSettings.defaultLaborRate, from, to, 2),
  };

  const draft: QuoteDraft = {
    ...data.draft,
    items: data.draft.items.map((item) => ({
      ...item,
      salePrice: convertMoneyString(item.salePrice, from, to),
      unitSalePrice: convertMoneyString(item.unitSalePrice, from, to),
      laborRate: convertMoneyString(item.laborRate, from, to),
    })),
  };

  return { materials, logistics, machines, businessSettings, draft };
}
