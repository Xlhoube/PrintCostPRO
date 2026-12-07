import { describe, expect, it } from 'vitest';
import { calculateLineItem, calculateQuote, createDefaultLineItem, createEmptyQuoteDraft } from '@/engine/calculator';
import type { LogisticsCatalog, MaterialsCatalog } from '@/types';

const TEST_MATERIALS: MaterialsCatalog = {
  vinil: [
    { id: 'v1', nome: 'Vinil 1.37x50', preco: 137, largura: 1.37, comprimento: 50 }, // 68.5 m2 => 2.00 €/m2
    { id: 'v2', nome: 'Vinil c/ Desconto', preco: 200, largura: 1.0, comprimento: 50, discount: 25 }, // 150 / 50 => 3.00 €/m2
  ],
  laminacao: [
    { id: 'l1', nome: 'Lam 1.37x50', preco: 68.5, largura: 1.37, comprimento: 50 }, // 1.00 €/m2
  ],
  tinta: [
    { id: 'i1', nome: 'Tinta 1000ml', preco: 100, ml: 1000 }, // 0.10 €/ml
  ],
  extras: [
    { id: 'e1', nome: 'Ilhos Pack 100', preco: 10, qtd: 100, discount: 10 }, // 9.00 / 100 => 0.09 €/un
  ],
};

const TEST_LOGISTICS: LogisticsCatalog = {
  shipping: [
    { id: 's1', nome: 'Expresso', preco: 10 },
    { id: 's0', nome: 'Pickup', preco: 0 },
  ],
  packaging: [
    { id: 'p1', nome: 'Caixa Pack 10', preco: 20, qtd: 10 }, // 2.00 €/un
  ],
};

describe('calculateLineItem & calculateQuote', () => {
  it('charges shipping, labor, and packaging per_job once regardless of piecesSold (fixes 100x bug)', () => {
    const item = createDefaultLineItem('metric', 'Autocolantes');
    item.width = '0.5';
    item.height = '0.5';
    item.piecesSold = '100';
    item.rollMode = 'net_area';
    item.extraWastePct = '0';
    item.shippingId = 's1';
    item.shippingMode = 'per_job';
    item.laborTime = '30'; // 30 min
    item.laborRate = '40'; // €40/h => €20
    item.laborMode = 'per_job';
    item.packagingId = 'p1';
    item.packagingQty = '2'; // 2 * €2 = €4
    item.packagingMode = 'per_job';
    item.extras = [{ materialId: 'e1', qty: '4', mode: 'per_unit' }]; // 4 * 100 * 0.09 = €36

    const res = calculateLineItem(item, TEST_MATERIALS, TEST_LOGISTICS);

    expect(res.costs.shipping).toBeCloseTo(10, 5); // NOT 1000!
    expect(res.costs.labor).toBeCloseTo(20, 5); // NOT 2000!
    expect(res.costs.packaging).toBeCloseTo(4, 5); // NOT 400!
    expect(res.costs.extras).toBeCloseTo(36, 5);
    expect(res.costs.total).toBeCloseTo(70, 5);
  });

  it('supports per_unit mode explicitly when requested', () => {
    const item = createDefaultLineItem('metric', 'Banners');
    item.piecesSold = '5';
    item.shippingId = 's1';
    item.shippingMode = 'per_unit';
    item.laborTime = '12'; // 12 min/pc => 60 min total => €30
    item.laborRate = '30';
    item.laborMode = 'per_unit';
    item.packagingId = 'p1';
    item.packagingQty = '1'; // 5 * €2 = €10
    item.packagingMode = 'per_unit';

    const res = calculateLineItem(item, TEST_MATERIALS, TEST_LOGISTICS);
    expect(res.costs.shipping).toBeCloseTo(50, 5);
    expect(res.costs.labor).toBeCloseTo(30, 5);
    expect(res.costs.packaging).toBeCloseTo(10, 5);
  });

  it('applies supplier discounts clamped to [0,100] and computes ml_per_m2 vs total_ml ink modes', () => {
    const item = createDefaultLineItem('metric', 'Montra');
    item.width = '2';
    item.height = '1';
    item.piecesSold = '3'; // printed area = 6 m2
    item.rollMode = 'net_area';
    item.extraWastePct = '0';
    item.vinilId = 'v2'; // €3/m2 after 25% discount => €18
    item.inkId = 'i1'; // €0.10/ml
    item.inkMode = 'ml_per_m2';
    item.inkValue = '10'; // 60 ml => €6

    const resPerM2 = calculateLineItem(item, TEST_MATERIALS, TEST_LOGISTICS);
    expect(resPerM2.printedAreaM2).toBeCloseTo(6, 5);
    expect(resPerM2.costs.vinil).toBeCloseTo(18, 5);
    expect(resPerM2.totalInkMl).toBeCloseTo(60, 5);
    expect(resPerM2.costs.ink).toBeCloseTo(6, 5);

    item.inkMode = 'total_ml';
    item.inkValue = '25';
    const resTotalMl = calculateLineItem(item, TEST_MATERIALS, TEST_LOGISTICS);
    expect(resTotalMl.totalInkMl).toBeCloseTo(25, 5);
    expect(resTotalMl.costs.ink).toBeCloseTo(2.5, 5);
  });

  it('avoids rounding drift when priceSource is unit and guards desiredMargin >= 100', () => {
    const item = createDefaultLineItem('metric', 'Autocolante');
    item.piecesSold = '3';
    item.unitSalePrice = '33.33';
    item.salePrice = '99.99';
    item.priceSource = 'unit';
    item.laborTime = '60';
    item.laborRate = '50';
    item.desiredMargin = '100';

    const res = calculateLineItem(item, TEST_MATERIALS, TEST_LOGISTICS);
    expect(res.pricing.unitSalePrice).toBeCloseTo(33.33, 5);
    expect(res.pricing.totalSalePrice).toBeCloseTo(99.99, 5);
    expect(res.pricing.marginError).toBe('margin_under_100');
    expect(res.pricing.suggestedTotalPrice).toBe(0);
  });

  it('clamps negative inputs safely to zero', () => {
    const item = createDefaultLineItem('metric', 'Negativo');
    item.width = '-10';
    item.height = '-2';
    item.piecesSold = '-5';
    item.laborTime = '-30';
    item.laborRate = '-20';
    item.salePrice = '-100';

    const res = calculateLineItem(item, TEST_MATERIALS, TEST_LOGISTICS);
    expect(res.width).toBe(0);
    expect(res.height).toBe(0);
    expect(res.piecesSold).toBe(1);
    expect(res.costs.total).toBe(0);
    expect(res.pricing.totalSalePrice).toBe(0);
  });

  it('aggregates multi-item quotes and VAT cleanly', () => {
    const draft = createEmptyQuoteDraft('ORC-2026-0001', 'metric');
    const item1 = createDefaultLineItem('metric', 'Lona');
    item1.width = '2';
    item1.height = '1';
    item1.piecesSold = '2';
    item1.rollMode = 'net_area';
    item1.vinilId = 'v1'; // 4 m2 * €2 = €8
    item1.salePrice = '40';
    item1.priceSource = 'total';

    const item2 = createDefaultLineItem('metric', 'Montagem');
    item2.piecesSold = '1';
    item2.laborTime = '60';
    item2.laborRate = '30'; // €30
    item2.salePrice = '60';
    item2.priceSource = 'total';

    draft.items = [item1, item2];
    draft.taxRate = '23';

    const q = calculateQuote(draft, TEST_MATERIALS, TEST_LOGISTICS);
    expect(q.items).toHaveLength(2);
    expect(q.totalPieces).toBe(3);
    expect(q.totalPrintedAreaM2).toBeCloseTo(4, 5);
    expect(q.totalCost).toBeCloseTo(38, 5);
    expect(q.totalSalePrice).toBeCloseTo(100, 5);
    expect(q.totalProfit).toBeCloseTo(62, 5);
    expect(q.margin).toBeCloseTo(62, 5);
    expect(q.taxAmount).toBeCloseTo(23, 5);
    expect(q.totalPriceWithTax).toBeCloseTo(123, 5);
  });
});
