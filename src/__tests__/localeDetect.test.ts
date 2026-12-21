import { describe, expect, it } from 'vitest';
import {
  convertMoneyAmount,
  convertWorkspaceMonetaryData,
  detectInitialLocaleSync,
  FX_RATES_FROM_EUR,
  resolveLocaleFromCountry,
} from '@/utils/localeDetect';
import { formatCurrency, formatLocalDate, formatPriceCompact } from '@/engine/numbers';
import {
  createDefaultBusinessSettings,
  createDefaultLogistics,
  createDefaultMachines,
  createDefaultMaterials,
} from '@/data/defaultCatalog';
import { createEmptyQuoteDraft } from '@/engine/calculator';

describe('Geo locale detection, FX conversion & PT-PT formatting', () => {
  it('maps country codes to expected language and currency', () => {
    expect(resolveLocaleFromCountry('PT')).toEqual({ lang: 'pt', currency: 'EUR' });
    expect(resolveLocaleFromCountry('AO')).toEqual({ lang: 'pt', currency: 'EUR' });
    expect(resolveLocaleFromCountry('BR')).toEqual({ lang: 'pt', currency: 'BRL' });
    expect(resolveLocaleFromCountry('GB')).toEqual({ lang: 'en', currency: 'GBP' });
    expect(resolveLocaleFromCountry('US')).toEqual({ lang: 'en', currency: 'USD' });
    expect(resolveLocaleFromCountry('ES')).toEqual({ lang: 'es', currency: 'EUR' });
    expect(resolveLocaleFromCountry('MX')).toEqual({ lang: 'es', currency: 'USD' });
    expect(resolveLocaleFromCountry('FR')).toEqual({ lang: 'fr', currency: 'EUR' });
    expect(resolveLocaleFromCountry('DE', 'pt-PT')).toEqual({ lang: 'pt', currency: 'EUR' });
    expect(resolveLocaleFromCountry('DE', 'de-DE')).toEqual({ lang: 'en', currency: 'EUR' });
  });

  it('detects initial locale synchronously from browser language and timezone', () => {
    expect(detectInitialLocaleSync('pt-PT', 'Europe/Lisbon')).toEqual({ lang: 'pt', currency: 'EUR' });
    expect(detectInitialLocaleSync('pt-BR', 'America/Sao_Paulo')).toEqual({ lang: 'pt', currency: 'BRL' });
    expect(detectInitialLocaleSync('en-US', 'Europe/London')).toEqual({ lang: 'en', currency: 'GBP' });
    expect(detectInitialLocaleSync('en-US', 'America/New_York')).toEqual({ lang: 'en', currency: 'USD' });
    expect(detectInitialLocaleSync('es-ES', 'Europe/Madrid')).toEqual({ lang: 'es', currency: 'EUR' });
  });

  it('converts catalog, machines, settings, and draft monetary fields when switching currency', () => {
    const materials = createDefaultMaterials();
    const logistics = createDefaultLogistics();
    const machines = createDefaultMachines();
    const businessSettings = createDefaultBusinessSettings();
    const draft = createEmptyQuoteDraft('ORC-2026-0001', 'cm', '23');
    draft.items[0].salePrice = '100.00';
    draft.items[0].unitSalePrice = '50.00';
    draft.items[0].laborRate = '30.00';

    const identity = convertWorkspaceMonetaryData('EUR', 'EUR', {
      materials,
      logistics,
      machines,
      businessSettings,
      draft,
    });
    expect(identity.materials.vinil[0].preco).toBe(materials.vinil[0].preco);

    const usd = convertWorkspaceMonetaryData('EUR', 'USD', {
      materials,
      logistics,
      machines,
      businessSettings,
      draft,
    });
    expect(usd.materials.vinil[0].preco).toBeCloseTo(
      convertMoneyAmount(materials.vinil[0].preco, 'EUR', 'USD'),
      2
    );
    expect(usd.machines[0].hourlyCost).toBeCloseTo(machines[0].hourlyCost * FX_RATES_FROM_EUR.USD, 2);
    expect(usd.businessSettings.defaultLaborRate).toBeCloseTo(
      businessSettings.defaultLaborRate * FX_RATES_FROM_EUR.USD,
      2
    );
    expect(usd.draft.items[0].salePrice).toBe('108.00');
    expect(usd.draft.items[0].unitSalePrice).toBe('54.00');
    expect(usd.draft.items[0].laborRate).toBe('32.40');
  });

  it('formats currencies and dates accurately for PT-PT, EN, and BRL', () => {
    expect(formatCurrency(14.92, 'EUR', 'pt')).toBe('14,92 €');
    expect(formatCurrency(-36.82, 'EUR', 'pt')).toBe('-36,82 €');
    expect(formatCurrency(10, 'USD', 'en')).toBe('$10.00');
    expect(formatCurrency(55, 'BRL', 'pt')).toBe('R$ 55,00');
    expect(formatPriceCompact(10, 'EUR', 'pt')).toBe('10 €');
    expect(formatPriceCompact(360, 'EUR', 'pt')).toBe('360 €');
    expect(formatPriceCompact(14.92, 'EUR', 'pt')).toBe('14,92 €');
    expect(formatLocalDate('2026-12-21', 'pt')).toBe('21/12/2026');
  });
});
