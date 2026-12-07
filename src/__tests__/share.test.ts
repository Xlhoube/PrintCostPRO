import { describe, expect, it } from 'vitest';
import { buildMailtoUrl, buildQuoteShareText, buildWhatsAppUrl } from '@/utils/share';
import { createTranslator } from '@/i18n';
import { calculateQuote, createDefaultLineItem, createEmptyQuoteDraft } from '@/engine/calculator';
import {
  createDefaultCompanyProfile,
  createDefaultLogistics,
  createDefaultMaterials,
} from '@/data/defaultCatalog';

describe('quote sharing helpers', () => {
  it('builds customer-safe share text without internalNotes or cost/margin leaks', () => {
    const t = createTranslator('pt');
    const materials = createDefaultMaterials();
    const logistics = createDefaultLogistics();
    const company = createDefaultCompanyProfile();
    company.name = 'PrintLab Studio';

    const draft = createEmptyQuoteDraft('ORC-2026-0077', 'cm');
    draft.clientName = 'Café Central';
    draft.clientPhone = '+351 912 345 678';
    draft.clientEmail = 'cafe@example.com';
    draft.clientNotes = 'Entrega prevista em 48h.';
    draft.internalNotes = 'MARGEM INTERNA SECRETA 65% CUSTO 20';

    const item = createDefaultLineItem('cm', 'Vinil Montra');
    item.width = '100';
    item.height = '50';
    item.piecesSold = '2';
    item.vinilId = materials.vinil[0].id;
    item.salePrice = '100';
    draft.items = [item];

    const result = calculateQuote(draft, materials, logistics);
    const text = buildQuoteShareText({
      draft,
      result,
      companyProfile: company,
      lang: 'pt',
      currency: 'EUR',
      t,
    });

    expect(text).toContain('PrintLab Studio');
    expect(text).toContain('ORC-2026-0077');
    expect(text).toContain('Vinil Montra');
    expect(text).toContain('Entrega prevista em 48h.');
    expect(text).not.toContain('MARGEM INTERNA SECRETA');

    const waUrl = buildWhatsAppUrl(draft.clientPhone, text);
    expect(waUrl.startsWith('https://wa.me/351912345678?text=')).toBe(true);

    const mailUrl = buildMailtoUrl(draft.clientEmail, 'Orçamento ORC-2026-0077', text);
    expect(mailUrl.startsWith('mailto:cafe@example.com?subject=')).toBe(true);
  });
});
