import { describe, expect, it } from 'vitest';
import {
  buildClientQuotePdfBytes,
  buildQuotePdfFilename,
  generateClientQuotePdfFile,
  sanitizePdfText,
} from '@/utils/quotePdf';
import { createTranslator } from '@/i18n';
import { calculateQuote, createDefaultLineItem, createEmptyQuoteDraft } from '@/engine/calculator';
import {
  createDefaultCompanyProfile,
  createDefaultLogistics,
  createDefaultMaterials,
} from '@/data/defaultCatalog';

const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('quotePdf generator', () => {
  it('sanitizes WinAnsi incompatible spaces and arrows and builds safe filenames', () => {
    expect(sanitizePdfText('1\u00A0250,00\u202F€ \u200B10\u00A0cm → 20\u00A0cm')).toBe(
      '1 250,00 € 10 cm -> 20 cm'
    );
    expect(buildQuotePdfFilename('ORC-2026/0042')).toBe('Orcamento_ORC-2026_0042.pdf');
    expect(buildQuotePdfFilename('   ')).toBe('Orcamento_ORC.pdf');
  });

  it('generates a real uncompressed A4 client PDF without leaking internalNotes or costs', async () => {
    const t = createTranslator('pt');
    const materials = createDefaultMaterials();
    const logistics = createDefaultLogistics();
    const company = createDefaultCompanyProfile();
    company.name = 'Grafica Horizonte Lda';
    company.taxId = '509123456';
    company.iban = 'PT50000201231234567890154';
    company.defaultTerms = 'Adjudicacao com sinal de 50%.';
    company.logoDataUrl = TINY_PNG_DATA_URL;

    const draft = createEmptyQuoteDraft('ORC-2026-0088', 'cm');
    draft.clientName = 'Padaria Boa Vista';
    draft.clientTaxId = '501999888';
    draft.clientNotes = 'Prazo de producao: 4 dias uteis.';
    draft.internalNotes = 'SEGREDO_INTERNO_999 CUSTO_REAL_SECRETO';

    const item = createDefaultLineItem('cm', 'Lona Exterior Ilhoses');
    item.width = '200';
    item.height = '100';
    item.piecesSold = '3';
    item.vinilId = materials.vinil[0].id;
    item.salePrice = '180';
    draft.items = [item];

    const result = calculateQuote(draft, materials, logistics);
    const bytes = await buildClientQuotePdfBytes({
      draft,
      result,
      companyProfile: company,
      lang: 'pt',
      currency: 'EUR',
      whiteLabelAllowed: false,
      t,
    });

    const rawPdf = Buffer.from(bytes).toString('latin1');
    expect(rawPdf.startsWith('%PDF-1.')).toBe(true);
    expect(rawPdf).toContain('Grafica Horizonte Lda');
    expect(rawPdf).toContain('ORC-2026-0088');
    expect(rawPdf).toContain('Padaria Boa Vista');
    expect(rawPdf).toContain('Lona Exterior Ilhoses');
    expect(rawPdf).toContain('Prazo de producao: 4 dias uteis.');
    expect(rawPdf).toContain('PT50000201231234567890154');
    expect(rawPdf).not.toContain('SEGREDO_INTERNO_999');
    expect(rawPdf).not.toContain('CUSTO_REAL_SECRETO');
    expect(rawPdf).toContain('Plano Gratuito');
  });

  it('omits free watermark when whiteLabelAllowed is true and survives invalid logo data', async () => {
    const t = createTranslator('en');
    const materials = createDefaultMaterials();
    const logistics = createDefaultLogistics();
    const company = createDefaultCompanyProfile();
    company.name = 'Pro Sign Factory';
    company.logoDataUrl = 'data:image/png;base64,NOT_VALID_BASE64!!!';

    const draft = createEmptyQuoteDraft('Q-2026-101', 'metric');
    draft.clientName = 'Retail Corp';
    const item = createDefaultLineItem('metric', 'Storefront Decal');
    item.width = '1.5';
    item.height = '0.8';
    item.piecesSold = '2';
    item.vinilId = materials.vinil[0].id;
    item.salePrice = '95';
    draft.items = [item];

    const result = calculateQuote(draft, materials, logistics);
    const file = await generateClientQuotePdfFile({
      draft,
      result,
      companyProfile: company,
      lang: 'en',
      currency: 'EUR',
      whiteLabelAllowed: true,
      t,
    });

    expect(file).toBeInstanceOf(File);
    expect(file.name).toBe('Orcamento_Q-2026-101.pdf');
    expect(file.type).toBe('application/pdf');

    const rawPdf = Buffer.from(await file.arrayBuffer()).toString('latin1');
    expect(rawPdf.startsWith('%PDF-1.')).toBe(true);
    expect(rawPdf).toContain('Pro Sign Factory');
    expect(rawPdf).not.toContain('Free Plan');
  });
});
