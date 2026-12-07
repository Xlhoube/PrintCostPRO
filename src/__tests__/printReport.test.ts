import { describe, expect, it } from 'vitest';
import { buildReportHtml } from '@/utils/printReport';
import { createTranslator } from '@/i18n';
import { calculateQuote, createDefaultLineItem, createEmptyQuoteDraft } from '@/engine/calculator';
import { createDefaultCompanyProfile, createDefaultLogistics, createDefaultMaterials } from '@/data/defaultCatalog';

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
    item.salePrice = '10'; // Loss scenario for internal styling test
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

    // Privacy: internal notes MUST NEVER appear in client quote
    expect(clientHtml).not.toContain('SEGREDO INTERNO');
    expect(clientHtml).toContain('Prazo de entrega: 3 dias úteis.');

    // XSS protection
    expect(clientHtml).not.toContain('<img src=x onerror=alert(1)>');
    expect(clientHtml).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(clientHtml).not.toContain('<b>Promo</b>');
    expect(clientHtml).toContain('&lt;b&gt;Promo&lt;/b&gt;');
    expect(clientHtml).not.toContain('data:image/svg+xml');

    // Zero external CDNs
    expect(clientHtml).not.toMatch(/jsdelivr|tailwindcss\.com|fonts\.googleapis|i\.ibb\.co|adsbygoogle/i);

    // Internal report DOES include internal notes and red negative profit styling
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
});
