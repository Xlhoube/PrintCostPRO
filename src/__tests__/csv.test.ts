import { describe, expect, it } from 'vitest';
import { buildAccountingInvoiceCsv, buildQuotesCsv } from '@/utils/csv';
import { createTranslator } from '@/i18n';
import { calculateQuote, createDefaultLineItem, createEmptyQuoteDraft } from '@/engine/calculator';
import { createDefaultLogistics, createDefaultMaterials } from '@/data/defaultCatalog';
import type { SavedQuote } from '@/types';

describe('buildQuotesCsv', () => {
  it('prepends UTF-8 BOM, preserves #, escapes quotes, sanitizes formula injection, and exports multi-piece area', () => {
    const t = createTranslator('pt');
    const materials = createDefaultMaterials();
    const logistics = createDefaultLogistics();

    const draft = createEmptyQuoteDraft('ORC-2026-0001', 'metric');
    draft.clientName = '=cmd|"Banner #12"';
    draft.clientNotes = '+Note';
    draft.internalNotes = 'Private margin note';

    const item = createDefaultLineItem('metric', 'Autocolante "Pro" #5');
    item.width = '1';
    item.height = '2';
    item.piecesSold = '5'; // 10.000 m2 total printed area
    item.salePrice = '10';
    item.laborTime = '60';
    item.laborRate = '50'; // totalCost = 50, profit = -40
    draft.items = [item];

    const snapshot = calculateQuote(draft, materials, logistics);
    const quote: SavedQuote = {
      id: 'q1',
      quoteNumber: draft.quoteNumber,
      createdAt: '2026-12-07T10:00:00.000Z',
      updatedAt: '2026-12-07T10:00:00.000Z',
      validUntil: '2026-12-22',
      status: 'sent',
      currency: 'EUR',
      draft,
      snapshot,
    };

    const csv = buildQuotesCsv([quote], t);

    // Starts with UTF-8 BOM
    expect(csv.startsWith('\uFEFF')).toBe(true);
    // Preserves '#' without truncation
    expect(csv).toContain('#12');
    expect(csv).toContain('#5');
    // Escapes double quotes
    expect(csv).toContain('""Pro""');
    // Neutralizes formula triggers in text cells
    expect(csv).toContain('"\'=cmd|""Banner #12"""');
    expect(csv).toContain('"\'+Note"');
    // Keeps numeric area summed across piecesSold (10.000) and negative profit numeric (-40.00)
    expect(csv).toContain(',10.000,');
    expect(csv).toContain(',-40.00,');
  });

  it('builds line-by-line ERP accounting CSV filtered to approved/production/completed quotes', () => {
    const t = createTranslator('pt');
    const materials = createDefaultMaterials();
    const logistics = createDefaultLogistics();

    const draft = createEmptyQuoteDraft('ORC-2026-0050', 'metric');
    draft.clientName = 'Loja Sol';
    draft.clientTaxId = '501234567';
    draft.clientDiscountPct = '10';
    draft.taxRate = '23';

    const item1 = createDefaultLineItem('metric', 'Montra #1');
    item1.piecesSold = '2';
    item1.salePrice = '100';
    draft.items = [item1];

    const snapshot = calculateQuote(draft, materials, logistics);
    const approvedQuote: SavedQuote = {
      id: 'q-ok',
      quoteNumber: 'ORC-2026-0050',
      createdAt: '2026-12-07T12:00:00.000Z',
      updatedAt: '2026-12-07T12:00:00.000Z',
      validUntil: '2026-12-22',
      status: 'approved',
      currency: 'EUR',
      draft,
      snapshot,
    };
    const draftQuote: SavedQuote = {
      ...approvedQuote,
      id: 'q-skip',
      quoteNumber: 'ORC-2026-0051',
      status: 'draft',
    };

    const erpCsv = buildAccountingInvoiceCsv([approvedQuote, draftQuote], t);
    expect(erpCsv.startsWith('\uFEFF')).toBe(true);
    expect(erpCsv).toContain('ORC-2026-0050');
    expect(erpCsv).not.toContain('ORC-2026-0051');
    expect(erpCsv).toContain('501234567');
    // 100 - 10% = 90.00 net, 23% VAT = 20.70, total = 110.70
    expect(erpCsv).toContain(',90.00,23.0,20.70,110.70,');
  });
});
