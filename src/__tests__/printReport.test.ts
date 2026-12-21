import { describe, expect, it } from 'vitest';
import { buildReportHtml } from '@/utils/printReport';
import { APP_VERSION } from '@/data/changelog';
import { createTranslator } from '@/i18n';
import { calculateQuote, createDefaultLineItem, createEmptyQuoteDraft } from '@/engine/calculator';
import {
  createDefaultCompanyProfile,
  createDefaultLogistics,
  createDefaultMachines,
  createDefaultMaterials,
} from '@/data/defaultCatalog';

describe('buildReportHtml', () => {
  it('excludes internalNotes from client PDF, escapes XSS payloads, strips SVG logos, and uses zero external CDNs', () => {
    const t = createTranslator('pt');
    const materials = createDefaultMaterials();
    const logistics = createDefaultLogistics();
    const company = createDefaultCompanyProfile();
    company.name = 'Gráfica <Script> & Co';
    company.logoDataUrl = 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+';

    const draft = createEmptyQuoteDraft('ORC-2026-0099', 'metric');
    draft.clientName = '<img src=x onerror=alert(1)>';
    draft.clientNotes = 'Prazo de entrega: 3 dias úteis.';
    draft.internalNotes = 'SEGREDO INTERNO: cliente chato margem 55%';

    const item = createDefaultLineItem('metric', 'Lona <b>Promo</b>');
    item.width = '2';
    item.height = '1';
    item.piecesSold = '1';
    item.vinilId = materials.vinil[0].id;
    item.salePrice = '10';
    item.laborTime = '60';
    item.laborRate = '40';
    draft.items = [item];

    const result = calculateQuote(draft, materials, logistics);

    const clientHtml = buildReportHtml({
      reportType: 'client',
      draft,
      result,
      companyProfile: company,
      lang: 'pt',
      currency: 'EUR',
      t,
    });

    expect(clientHtml).not.toContain('SEGREDO INTERNO');
    expect(clientHtml).toContain('Prazo de entrega: 3 dias úteis.');
    expect(clientHtml).not.toContain('<img src=x onerror=alert(1)>');
    expect(clientHtml).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(clientHtml).not.toContain('<b>Promo</b>');
    expect(clientHtml).toContain('&lt;b&gt;Promo&lt;/b&gt;');
    expect(clientHtml).not.toContain('data:image/svg+xml');
    expect(clientHtml).not.toMatch(/jsdelivr|tailwindcss\.com|fonts\.googleapis|i\.ibb\.co|adsbygoogle/i);

    const internalHtml = buildReportHtml({
      reportType: 'internal',
      draft,
      result,
      companyProfile: company,
      lang: 'pt',
      currency: 'EUR',
      t,
    });
    expect(internalHtml).toContain('SEGREDO INTERNO');
    expect(internalHtml).toContain('text-profit-neg');
  });

  it('generates a zero-price Production Work Order with shop floor specs, checklist, and internalNotes', () => {
    const t = createTranslator('pt');
    const materials = createDefaultMaterials();
    const logistics = createDefaultLogistics();
    const machines = createDefaultMachines();
    const company = createDefaultCompanyProfile();
    company.name = 'Gráfica Central';

    const draft = createEmptyQuoteDraft('ORC-2026-0123', 'metric');
    draft.clientName = 'Padaria Moderna';
    draft.internalNotes = 'Cortar com 3mm de sangria e aplicar ilhoses reforçados.';

    const item = createDefaultLineItem('metric', 'Lona Fachada');
    item.width = '3';
    item.height = '1';
    item.piecesSold = '2';
    item.doubleSided = true;
    item.vinilId = materials.vinil[0].id;
    item.machineId = machines[0].id;
    item.finishings = [{ finishingId: 'demo-fin-grommets', qty: '1' }];
    item.salePrice = '245.50';
    draft.items = [item];

    const result = calculateQuote(draft, materials, logistics, machines);

    const prodHtml = buildReportHtml({
      reportType: 'production',
      draft,
      result,
      companyProfile: company,
      lang: 'pt',
      currency: 'EUR',
      t,
    });

    // Must contain technical shop-floor info & checklist
    expect(prodHtml).toContain('ORC-2026-0123');
    expect(prodHtml).toContain('Padaria Moderna');
    expect(prodHtml).toContain('Lona Fachada');
    expect(prodHtml).toContain(machines[0].nome);
    expect(prodHtml).toContain('Ilhoses Metálicos');
    expect(prodHtml).toContain('Cortar com 3mm de sangria');
    expect(prodHtml).toContain(t('pdf_checklist_title'));

    // Must NEVER expose prices, currency symbols, or margins!
    expect(prodHtml).not.toContain('245');
    expect(prodHtml).not.toContain('€');
    expect(prodHtml).not.toContain(t('subtotal_ex_tax'));
    expect(prodHtml).not.toContain(t('net_profit'));
  });

  it('adds Free plan watermark footer on client PDF only when whiteLabelAllowed is false', () => {
    const t = createTranslator('pt');
    const materials = createDefaultMaterials();
    const logistics = createDefaultLogistics();
    const company = createDefaultCompanyProfile();
    company.name = 'Gráfica Teste';

    const draft = createEmptyQuoteDraft('ORC-2026-0300', 'metric');
    const result = calculateQuote(draft, materials, logistics);

    const freeHtml = buildReportHtml({
      reportType: 'client',
      draft,
      result,
      companyProfile: company,
      lang: 'pt',
      currency: 'EUR',
      whiteLabelAllowed: false,
      t,
    });
    expect(freeHtml).toContain(t('pdf_free_watermark'));

    const paidHtml = buildReportHtml({
      reportType: 'client',
      draft,
      result,
      companyProfile: company,
      lang: 'pt',
      currency: 'EUR',
      whiteLabelAllowed: true,
      t,
    });
    expect(paidHtml).not.toContain(t('pdf_free_watermark'));
    expect(paidHtml).toContain(`v${APP_VERSION}`);
    expect(paidHtml).not.toContain('v3.0.0');
  });

  it('includes cutter/CNC machine specs in both production and internal HTML reports', () => {
    const t = createTranslator('pt');
    const materials = createDefaultMaterials();
    const logistics = createDefaultLogistics();
    const machines = [
      ...createDefaultMachines(),
      {
        id: 'cut_demo',
        nome: 'Zünd G3 Plotter',
        category: 'cut' as const,
        hourlyCost: 40,
        speedM2PerHour: 10,
        setupMinutes: 15,
      },
    ];
    const company = createDefaultCompanyProfile();
    const draft = createEmptyQuoteDraft('ORC-2026-0404', 'metric');
    const item = createDefaultLineItem('metric', 'Chapa Cortada');
    item.width = '2';
    item.height = '1';
    item.piecesSold = '1';
    item.cutterMachineId = 'cut_demo';
    draft.items = [item];

    const result = calculateQuote(draft, materials, logistics, machines);

    const internalHtml = buildReportHtml({
      reportType: 'internal',
      draft,
      result,
      companyProfile: company,
      lang: 'pt',
      currency: 'EUR',
      t,
    });
    expect(internalHtml).toContain('Zünd G3 Plotter');

    const prodHtml = buildReportHtml({
      reportType: 'production',
      draft,
      result,
      companyProfile: company,
      lang: 'pt',
      currency: 'EUR',
      t,
    });
    expect(prodHtml).toContain('Zünd G3 Plotter');
    expect(prodHtml).not.toContain('€');
  });
});
