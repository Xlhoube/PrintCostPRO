import { describe, expect, it } from 'vitest';
import {
  buildPublicQuoteRecord,
  sanitizePublicLogoUrl,
} from '@/utils/publicQuote';
import {
  applyDecisionToPublicQuote,
  validateDecisionPayload,
} from '../../functions/public-quote-approval/src/handler.mjs';
import { calculateQuote, createDefaultLineItem, createEmptyQuoteDraft } from '@/engine/calculator';
import {
  createDefaultCompanyProfile,
  createDefaultLogistics,
  createDefaultMachines,
  createDefaultMaterials,
} from '@/data/defaultCatalog';

describe('Public Quote Approval Portal & Cloud Function Handler', () => {
  it('builds a strictly client-safe PublicQuoteRecord without internalNotes, costs, margins, or unsafe logos', () => {
    const materials = createDefaultMaterials();
    const logistics = createDefaultLogistics();
    const machines = createDefaultMachines();
    const company = createDefaultCompanyProfile();
    company.name = 'Gráfica Horizonte Lda';
    company.taxId = '501999888';
    company.iban = 'PT5000001234567890';
    company.logoDataUrl = 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=';

    const draft = createEmptyQuoteDraft('ORC-2026-0777', 'metric');
    draft.clientName = 'Padaria Central';
    draft.clientTaxId = '509111222';
    draft.clientNotes = 'Prazo: 4 dias úteis.';
    draft.internalNotes = 'TOP_SECRET_INTERNAL_COST_MARGIN_48%';
    draft.clientDiscountPct = '10';
    draft.taxRate = '23';

    const item = createDefaultLineItem('metric', 'Lona Fachada');
    item.width = '3';
    item.height = '1';
    item.piecesSold = '2';
    item.vinilId = materials.vinil[0].id;
    item.machineId = machines[0].id;
    item.finishings = [{ finishingId: 'demo-fin-grommets', qty: '1' }];
    item.salePrice = '200';
    item.unitSalePrice = '100';
    item.laborTime = '30';
    item.laborRate = '40';
    draft.items = [item];

    const result = calculateQuote(draft, materials, logistics, machines);
    const pub = buildPublicQuoteRecord({
      token: 'q_testtoken123456',
      workspaceId: 'ws-1',
      quoteId: 'quote-777',
      draft,
      result,
      companyProfile: company,
      currency: 'EUR',
      lang: 'pt',
      whiteLabelAllowed: true,
    });

    const serialized = JSON.stringify(pub);
    expect(serialized).not.toContain('TOP_SECRET_INTERNAL_COST_MARGIN_48%');
    expect(serialized).not.toContain('internalNotes');
    expect(serialized).not.toContain('totalCost');
    expect(serialized).not.toContain('totalProfit');
    expect(pub.company.logoDataUrl).toBe('');
    expect(pub.items[0].totalSalePrice).toBeCloseTo(200, 2);
    expect(pub.subtotalExTax).toBeCloseTo(180, 2); // 200 minus 10% client discount
    expect(pub.taxAmount).toBeCloseTo(41.4, 2);
    expect(pub.totalPriceWithTax).toBeCloseTo(221.4, 2);
    expect(pub.decision).toBe('pending');
  });

  it('sanitizes logo URLs properly', () => {
    expect(sanitizePublicLogoUrl('https://cdn.example.com/logo.png')).toBe(
      'https://cdn.example.com/logo.png'
    );
    expect(sanitizePublicLogoUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(
      'data:image/png;base64,iVBORw0KGgo='
    );
    expect(sanitizePublicLogoUrl('javascript:alert(1)')).toBe('');
    expect(sanitizePublicLogoUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe('');
  });

  it('validates decision payloads and applies immutable approval preventing double-submit', () => {
    expect(validateDecisionPayload(null).ok).toBe(false);
    expect(validateDecisionPayload({ token: 'bad!', decision: 'approved', approvedByName: 'Ana' }).ok).toBe(false);
    expect(validateDecisionPayload({ token: 'q_validtoken123', decision: 'maybe', approvedByName: 'Ana' }).ok).toBe(false);
    expect(validateDecisionPayload({ token: 'q_validtoken123', decision: 'approved', approvedByName: '   ' }).ok).toBe(false);

    const valid = validateDecisionPayload({
      token: 'q_validtoken123',
      decision: 'approved',
      approvedByName: '  João Silva  ',
      clientComment: '  Avançar conforme combinado. ',
    });
    expect(valid.ok).toBe(true);
    if (!valid.ok) return;

    const draft = createEmptyQuoteDraft('ORC-2026-0888', 'metric');
    const result = calculateQuote(draft, createDefaultMaterials(), createDefaultLogistics());
    const record = buildPublicQuoteRecord({
      token: valid.value.token,
      workspaceId: 'ws-1',
      quoteId: 'quote-888',
      draft,
      result,
      companyProfile: createDefaultCompanyProfile(),
      currency: 'EUR',
      lang: 'pt',
      whiteLabelAllowed: true,
    });

    const applied = applyDecisionToPublicQuote(record, valid.value, '2026-12-07T18:00:00.000Z');
    expect(applied.ok).toBe(true);
    if (!applied.ok) return;

    expect(applied.quoteStatus).toBe('approved');
    expect(applied.updatedPublicRecord.decision).toBe('approved');
    expect(applied.updatedPublicRecord.approvedByName).toBe('João Silva');
    expect(applied.updatedPublicRecord.decidedAt).toBe('2026-12-07T18:00:00.000Z');

    // Second decision attempt on already decided quote must return conflict
    const secondTry = applyDecisionToPublicQuote(
      applied.updatedPublicRecord,
      { decision: 'rejected', approvedByName: 'Outro', clientComment: null },
      '2026-12-07T19:00:00.000Z'
    );
    expect(secondTry.ok).toBe(false);
    if (!secondTry.ok) {
      expect(secondTry.error).toBe('already_decided');
    }
  });
});
