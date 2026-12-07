import { describe, expect, it } from 'vitest';
import { computeAnalytics } from '@/engine/analytics';
import { calculateQuote, createDefaultLineItem, createEmptyQuoteDraft } from '@/engine/calculator';
import { createDefaultLogistics, createDefaultMaterials } from '@/data/defaultCatalog';
import type { QuoteStatus, SavedQuote } from '@/types';

function makeQuote(
  id: string,
  status: QuoteStatus,
  clientName: string,
  salePrice: number,
  costTimeMin: number,
  createdAt: string,
  currency: 'EUR' | 'USD' = 'EUR'
): SavedQuote {
  const materials = createDefaultMaterials();
  const logistics = createDefaultLogistics();
  const draft = createEmptyQuoteDraft(`ORC-${id}`, 'metric');
  draft.clientName = clientName;
  draft.status = status;
  const item = createDefaultLineItem('metric', 'Banner');
  item.width = '2';
  item.height = '1';
  item.vinilId = 'demo-vinil-mono';
  item.laborTime = String(costTimeMin);
  item.laborRate = '60'; // €1/min
  item.salePrice = String(salePrice);
  draft.items = [item];

  const snapshot = calculateQuote(draft, materials, logistics);
  return {
    id,
    quoteNumber: draft.quoteNumber,
    createdAt,
    updatedAt: createdAt,
    validUntil: '2026-12-31',
    status,
    currency,
    draft,
    snapshot,
  };
}

describe('computeAnalytics', () => {
  const refDate = new Date('2026-12-07T12:00:00.000Z');
  const quotes: SavedQuote[] = [
    makeQuote('1', 'approved', 'Cliente A', 200, 60, '2026-12-01T10:00:00.000Z', 'EUR'),
    makeQuote('2', 'completed', 'Cliente B', 300, 90, '2026-11-15T10:00:00.000Z', 'EUR'),
    makeQuote('3', 'sent', 'Cliente C', 150, 30, '2026-12-05T10:00:00.000Z', 'EUR'),
    makeQuote('4', 'rejected', 'Cliente D', 100, 30, '2026-12-02T10:00:00.000Z', 'EUR'),
    makeQuote('5', 'approved', 'Old Client', 500, 100, '2025-01-10T10:00:00.000Z', 'EUR'),
    makeQuote('6', 'approved', 'US Client', 400, 50, '2026-12-03T10:00:00.000Z', 'USD'),
  ];

  it('computes won revenue, open pipeline, conversion rate, top clients, and top materials with period & currency filters', () => {
    const res = computeAnalytics(quotes, {
      period: '30d',
      currency: 'EUR',
      referenceDate: refDate,
    });

    // In last 30d EUR: quote 1 (200 approved), quote 2 (300 completed, 22d ago), quote 3 (150 sent), quote 4 (100 rejected)
    expect(res.wonQuotesCount).toBe(2);
    expect(res.wonRevenue).toBeCloseTo(500, 2);
    expect(res.openPipelineValue).toBeCloseTo(150, 2);
    // Conversion: 2 won / (2 won + 1 sent + 1 rejected) = 50%
    expect(res.conversionRatePct).toBeCloseTo(50, 2);
    expect(res.avgTicket).toBeCloseTo(250, 2);
    expect(res.topClients[0].name).toBe('Cliente B');
    expect(res.topMaterials[0].name).toContain('Vinil Monomérico');
    expect(res.monthlySeries).toHaveLength(6);
  });

  it('filters properly for all time vs USD currency', () => {
    const usdOnly = computeAnalytics(quotes, {
      period: 'all',
      currency: 'USD',
      referenceDate: refDate,
    });
    expect(usdOnly.totalQuotesCount).toBe(1);
    expect(usdOnly.wonRevenue).toBeCloseTo(400, 2);
  });
});
