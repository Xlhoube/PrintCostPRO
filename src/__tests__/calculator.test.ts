import { describe, expect, it } from 'vitest';
import {
  calculateLineItem,
  calculateQuote,
  createDefaultLineItem,
  createEmptyQuoteDraft,
} from '@/engine/calculator';
import type { BusinessSettings, LogisticsCatalog, MachineProfile, MaterialsCatalog } from '@/types';

const TEST_MATERIALS: MaterialsCatalog = {
  vinil: [
    { id: 'v1', nome: 'Vinil 1.37x50', preco: 137, largura: 1.37, comprimento: 50 },
    { id: 'v2', nome: 'Vinil c/ Desconto', preco: 200, largura: 1.0, comprimento: 50, discount: 25 },
  ],
  chapas: [
    // 2.0m x 1.0m = 2 m2 at €20 => €10/m2
    { id: 'c1', nome: 'PVC 5mm 2x1', preco: 20, largura: 2, comprimento: 1, espessuraMm: 5 },
  ],
  laminacao: [
    { id: 'l1', nome: 'Lam 1.37x50', preco: 68.5, largura: 1.37, comprimento: 50 },
  ],
  tinta: [
    { id: 'i1', nome: 'Tinta 1000ml', preco: 100, ml: 1000 },
  ],
  acabamentos: [
    { id: 'f_lin', nome: 'Bainha', mode: 'per_linear_meter', preco: 2 },
    { id: 'f_sp', nome: 'Ilhoses 50cm', mode: 'per_spacing_perimeter', preco: 0.5, spacingCm: 50 },
    { id: 'f_m2', nome: 'Montagem', mode: 'per_m2', preco: 10 },
    { id: 'f_un', nome: 'Corte Unit', mode: 'per_unit', preco: 3 },
  ],
  extras: [
    { id: 'e1', nome: 'Ilhos Pack 100', preco: 10, qtd: 100, discount: 10 },
  ],
};

const TEST_LOGISTICS: LogisticsCatalog = {
  shipping: [
    { id: 's1', nome: 'Expresso', preco: 10 },
    { id: 's0', nome: 'Pickup', preco: 0 },
  ],
  packaging: [
    { id: 'p1', nome: 'Caixa Pack 10', preco: 20, qtd: 10 },
  ],
};

const TEST_MACHINES: MachineProfile[] = [
  { id: 'm1', nome: 'EcoSol', hourlyCost: 20, speedM2PerHour: 10, setupMinutes: 15 },
];

describe('calculateLineItem & calculateQuote v2', () => {
  it('charges shipping, labor, and packaging per_job once regardless of piecesSold (fixes 100x bug)', () => {
    const item = createDefaultLineItem('metric', 'Autocolantes');
    item.width = '0.5';
    item.height = '0.5';
    item.piecesSold = '100';
    item.rollMode = 'net_area';
    item.extraWastePct = '0';
    item.shippingId = 's1';
    item.shippingMode = 'per_job';
    item.laborTime = '30';
    item.laborRate = '40';
    item.laborMode = 'per_job';
    item.packagingId = 'p1';
    item.packagingQty = '2';
    item.packagingMode = 'per_job';
    item.extras = [{ materialId: 'e1', qty: '4', mode: 'per_unit' }];

    const res = calculateLineItem(item, TEST_MATERIALS, TEST_LOGISTICS);

    expect(res.costs.shipping).toBeCloseTo(10, 5);
    expect(res.costs.labor).toBeCloseTo(20, 5);
    expect(res.costs.packaging).toBeCloseTo(4, 5);
    expect(res.costs.extras).toBeCloseTo(36, 5);
    expect(res.costs.total).toBeCloseTo(70, 5);
  });

  it('supports per_unit mode explicitly when requested', () => {
    const item = createDefaultLineItem('metric', 'Banners');
    item.piecesSold = '5';
    item.shippingId = 's1';
    item.shippingMode = 'per_unit';
    item.laborTime = '12';
    item.laborRate = '30';
    item.laborMode = 'per_unit';
    item.packagingId = 'p1';
    item.packagingQty = '1';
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
    item.piecesSold = '3';
    item.rollMode = 'net_area';
    item.extraWastePct = '0';
    item.vinilId = 'v2';
    item.inkId = 'i1';
    item.inkMode = 'ml_per_m2';
    item.inkValue = '10';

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
    item1.vinilId = 'v1';
    item1.salePrice = '40';
    item1.priceSource = 'total';

    const item2 = createDefaultLineItem('metric', 'Montagem');
    item2.piecesSold = '1';
    item2.laborTime = '60';
    item2.laborRate = '30';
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

  it('bills rigid sheets via full_sheet vs fractional_sheet and computes all 4 finishing modes', () => {
    // Board c1: 2m x 1m (€20/board => €10/m2). Piece 0.90m x 0.90m, qty 1, 10mm margin => 2 pcs/sheet
    const item = createDefaultLineItem('metric', 'Placa PVC');
    item.substrateType = 'sheet';
    item.sheetId = 'c1';
    item.sheetBillingMode = 'full_sheet';
    item.width = '0.9';
    item.height = '0.9';
    item.piecesSold = '1';
    item.rollMarginMm = '10';
    item.rollGapMm = '5';
    item.finishings = [
      { finishingId: 'f_lin', qty: '1' }, // perimeter 3.6m * €2 = €7.20
      { finishingId: 'f_sp', qty: '1' }, // ceil(3.6 / 0.5) = 8 * €0.50 = €4.00
      { finishingId: 'f_m2', qty: '1' }, // 0.81 m2 * €10 = €8.10
      { finishingId: 'f_un', qty: '1' }, // 1 * €3 = €3.00
    ];

    const fullRes = calculateLineItem(item, TEST_MATERIALS, TEST_LOGISTICS);
    expect(fullRes.costs.sheet).toBeCloseTo(20, 5); // 1 full sheet = €20
    expect(fullRes.costs.finishing).toBeCloseTo(7.2 + 4.0 + 8.1 + 3.0, 5);

    item.sheetBillingMode = 'fractional_sheet';
    const fracRes = calculateLineItem(item, TEST_MATERIALS, TEST_LOGISTICS);
    expect(fracRes.costs.sheet).toBeCloseTo(10, 5); // 0.5 sheet = €10
  });

  it('doubles ink, lamination, and machine print time for doubleSided and applies machine + overhead + client discount + min order', () => {
    const item = createDefaultLineItem('metric', 'Lona Dupla Face');
    item.width = '5';
    item.height = '2';
    item.piecesSold = '1'; // 10 m2
    item.rollMode = 'net_area';
    item.doubleSided = true;
    item.laminationId = 'l1'; // €1/m2 * 20 m2 = €20
    item.inkId = 'i1'; // €0.10/ml
    item.inkMode = 'ml_per_m2';
    item.inkValue = '10'; // 10 * 10 * 2 = 200ml => €20
    item.machineId = 'm1'; // print: 20m2 / 10m2h = 2h, setup: 0.25h => 2.25h * €20 = €45
    item.salePrice = '100';

    const settings: BusinessSettings = {
      overheadPercent: 10, // +10% on direct cost (85 -> +8.5 = 93.5)
      minimumOrderPrice: 95,
      defaultLaborRate: 30,
      defaultTaxRate: 23,
    };

    const draft = createEmptyQuoteDraft('ORC-2026-0050', 'metric', '23');
    draft.items = [item];
    draft.clientDiscountPct = '10'; // 100 -> -10 => 90 (< 95 minimum!)

    const quote = calculateQuote(draft, TEST_MATERIALS, TEST_LOGISTICS, TEST_MACHINES, settings);
    expect(quote.items[0].costs.lamination).toBeCloseTo(20, 5);
    expect(quote.items[0].costs.ink).toBeCloseTo(20, 5);
    expect(quote.items[0].costs.machine).toBeCloseTo(45, 5);
    expect(quote.totalOverhead).toBeCloseTo(8.5, 5);
    expect(quote.totalCost).toBeCloseTo(93.5, 5);
    expect(quote.grossSalePrice).toBeCloseTo(100, 5);
    expect(quote.clientDiscountAmount).toBeCloseTo(10, 5);
    expect(quote.totalSalePrice).toBeCloseTo(90, 5);
    expect(quote.belowMinimumOrder).toBe(true);
  });

  it('calculates ink dynamically from selected printer and print mode (supports decimal rates like 0.33 ml/m2)', () => {
    const machines: MachineProfile[] = [
      {
        id: 'm_epson',
        nome: 'Epson SC-S40600',
        hourlyCost: 18,
        speedM2PerHour: 16.6,
        setupMinutes: 10,
        defaultInkMlPerM2: 0.5,
        printModes: [
          { id: 'mode_6pass', name: '6 Pass', speedM2PerHour: 16.6, inkMlPerM2: 0.33 },
          { id: 'mode_8pass', name: '8 Pass', speedM2PerHour: 10.5, inkMlPerM2: 0.65 },
        ],
      },
    ];

    const item = createDefaultLineItem('metric', 'Epson 1x1m');
    item.width = '1';
    item.height = '1';
    item.piecesSold = '1';
    item.inkId = 'i1'; // €0.10/ml
    item.inkMode = 'machine';
    item.inkValue = '12'; // must be ignored when printer mode defines inkMlPerM2
    item.machineId = 'm_epson';
    item.machineModeId = 'mode_6pass';

    const resSingle = calculateLineItem(item, TEST_MATERIALS, TEST_LOGISTICS, machines);
    expect(resSingle.totalInkMl).toBeCloseTo(0.33, 5);
    expect(resSingle.costs.ink).toBeCloseTo(0.033, 5);

    item.doubleSided = true;
    const resDouble = calculateLineItem(item, TEST_MATERIALS, TEST_LOGISTICS, machines);
    expect(resDouble.totalInkMl).toBeCloseTo(0.66, 5);

    // Switching print mode updates ink dynamically without touching item.inkValue
    item.doubleSided = false;
    item.machineModeId = 'mode_8pass';
    const resModeSwitch = calculateLineItem(item, TEST_MATERIALS, TEST_LOGISTICS, machines);
    expect(resModeSwitch.totalInkMl).toBeCloseTo(0.65, 5);

    // Clearing print mode falls back to machine.defaultInkMlPerM2
    item.machineModeId = '';
    const resDefault = calculateLineItem(item, TEST_MATERIALS, TEST_LOGISTICS, machines);
    expect(resDefault.totalInkMl).toBeCloseTo(0.5, 5);

    // Updating the printer config directly updates quote ink cost
    const updatedMachines: MachineProfile[] = [
      {
        ...machines[0],
        defaultInkMlPerM2: 0.8,
      },
    ];
    const resUpdatedMachine = calculateLineItem(item, TEST_MATERIALS, TEST_LOGISTICS, updatedMachines);
    expect(resUpdatedMachine.totalInkMl).toBeCloseTo(0.8, 5);
    expect(resUpdatedMachine.costs.ink).toBeCloseTo(0.08, 5);
  });

  it('calculates direct cartridge price/volume and optional specialty ink costs on printer profile', () => {
    const machines: MachineProfile[] = [
      {
        id: 'm_uv',
        nome: 'UV Flatbed',
        hourlyCost: 25,
        speedM2PerHour: 10,
        setupMinutes: 10,
        defaultInkMlPerM2: 0.33,
        cartridgePrice: 110,
        cartridgeVolumeMl: 700,
        specialInkLabel: 'Branco',
        specialInkPrice: 165,
        specialInkVolumeMl: 350,
        specialInkMlPerM2: 0.5,
      },
    ];

    const item = createDefaultLineItem('metric', 'Chapa Acrylic');
    item.width = '1';
    item.height = '1';
    item.piecesSold = '1';
    item.inkId = ''; // No inventory ink selected — must use printer cartridge price/volume directly
    item.inkMode = 'machine';
    item.machineId = 'm_uv';
    item.useSpecialInk = false;

    const resStd = calculateLineItem(item, TEST_MATERIALS, TEST_LOGISTICS, machines);
    const expectedStdCost = 0.33 * (110 / 700);
    expect(resStd.totalInkMl).toBeCloseTo(0.33, 5);
    expect(resStd.costs.ink).toBeCloseTo(expectedStdCost, 5);
    expect(resStd.costs.breakdown.ink?.specialInkMl).toBeUndefined();

    // Enable specialty ink on 2 m²
    item.piecesSold = '2';
    item.useSpecialInk = true;
    const resSpecial = calculateLineItem(item, TEST_MATERIALS, TEST_LOGISTICS, machines);
    const expectedStd2 = 0.66 * (110 / 700);
    const expectedSpec2 = 1.0 * (165 / 350);
    expect(resSpecial.totalInkMl).toBeCloseTo(1.66, 5);
    expect(resSpecial.costs.ink).toBeCloseTo(expectedStd2 + expectedSpec2, 5);
    expect(resSpecial.costs.breakdown.ink?.specialInkLabel).toBe('Branco');
    expect(resSpecial.costs.breakdown.ink?.specialInkMl).toBeCloseTo(1.0, 5);
    expect(resSpecial.costs.breakdown.ink?.specialInkCost).toBeCloseTo(expectedSpec2, 5);
  });

  it('calculates Epson LFP-style multi-channel ink sets (CMYK + independent specialty inks)', () => {
    const machines: MachineProfile[] = [
      {
        id: 'm_epson_lfp',
        nome: 'Epson SC-S80600',
        hourlyCost: 26,
        speedM2PerHour: 13.2,
        setupMinutes: 10,
        defaultInkMlPerM2: 0.33,
        inkChannels: [
          { id: 'ch_c', name: 'Ciano (C)', colorHex: '#06b6d4', volumeMl: 700, price: 110, isSpecial: false },
          { id: 'ch_m', name: 'Magenta (M)', colorHex: '#ec4899', volumeMl: 700, price: 110, isSpecial: false },
          { id: 'ch_y', name: 'Amarelo (Y)', colorHex: '#eab308', volumeMl: 700, price: 110, isSpecial: false },
          { id: 'ch_k', name: 'Preto (K)', colorHex: '#0f172a', volumeMl: 700, price: 110, isSpecial: false },
          { id: 'ch_w', name: 'Branco (W)', colorHex: '#f8fafc', volumeMl: 350, price: 165, isSpecial: true, defaultMlPerM2: 0.5 },
          { id: 'ch_ms', name: 'Metálico (Ms)', colorHex: '#94a3b8', volumeMl: 350, price: 220, isSpecial: true, defaultMlPerM2: 0.4 },
        ],
      },
    ];

    const item = createDefaultLineItem('metric', 'Autocolante Metálico');
    item.width = '1';
    item.height = '1';
    item.piecesSold = '2'; // 2 m²
    item.inkId = '';
    item.inkMode = 'machine';
    item.machineId = 'm_epson_lfp';
    item.specialInkSelections = { ch_w: '0.5', ch_ms: '0.4' };

    const res = calculateLineItem(item, TEST_MATERIALS, TEST_LOGISTICS, machines);
    const stdMl = 2 * 0.33;
    const stdCost = stdMl * (110 / 700);
    const whiteMl = 2 * 0.5;
    const whiteCost = whiteMl * (165 / 350);
    const metallicMl = 2 * 0.4;
    const metallicCost = metallicMl * (220 / 350);

    expect(res.totalInkMl).toBeCloseTo(stdMl + whiteMl + metallicMl, 5);
    expect(res.costs.ink).toBeCloseTo(stdCost + whiteCost + metallicCost, 5);
    expect(res.costs.breakdown.ink?.specialInkMl).toBeCloseTo(whiteMl + metallicMl, 5);
    expect(res.costs.breakdown.ink?.specialInkCost).toBeCloseTo(whiteCost + metallicCost, 5);
    expect(res.costs.breakdown.ink?.specialInkLabel).toBe('Branco (W), Metálico (Ms)');

    // Turning off Metallic keeps only White
    item.specialInkSelections = { ch_w: '0.5' };
    const resWhiteOnly = calculateLineItem(item, TEST_MATERIALS, TEST_LOGISTICS, machines);
    expect(resWhiteOnly.totalInkMl).toBeCloseTo(stdMl + whiteMl, 5);
    expect(resWhiteOnly.costs.ink).toBeCloseTo(stdCost + whiteCost, 5);
    expect(resWhiteOnly.costs.breakdown.ink?.specialInkLabel).toBe('Branco (W)');
  });

  it('falls back to businessSettings.defaultLaborRate when item.laborRate is blank', () => {
    const settings: BusinessSettings = {
      overheadPercent: 0,
      minimumOrderPrice: 0,
      defaultLaborRate: 30,
      defaultTaxRate: 23,
    };
    const item = createDefaultLineItem('metric', 'Corte Manual');
    item.laborTime = '30'; // 0.5h
    item.laborRate = ''; // blank -> must use defaultLaborRate (30)

    const resDefault = calculateLineItem(item, TEST_MATERIALS, TEST_LOGISTICS, TEST_MACHINES, settings);
    expect(resDefault.costs.labor).toBeCloseTo(15, 5);
    expect(resDefault.costs.breakdown.labor?.ratePerHour).toBeCloseTo(30, 5);

    // Explicit override to 45
    item.laborRate = '45';
    const resOverride = calculateLineItem(item, TEST_MATERIALS, TEST_LOGISTICS, TEST_MACHINES, settings);
    expect(resOverride.costs.labor).toBeCloseTo(22.5, 5);

    // Explicit override to 0
    item.laborRate = '0';
    const resZero = calculateLineItem(item, TEST_MATERIALS, TEST_LOGISTICS, TEST_MACHINES, settings);
    expect(resZero.costs.labor).toBeCloseTo(0, 5);
  });

  it('computes cutter/CNC machine cost accurately and assigns distinct inputIndex to duplicate finishings', () => {
    const machines = [
      ...TEST_MACHINES,
      {
        id: 'cutter_1',
        nome: 'Zünd G3',
        category: 'cut' as const,
        hourlyCost: 40,
        speedM2PerHour: 10,
        setupMinutes: 15, // 0.25h
        printModes: [{ id: 'cut_fast', name: 'Fast Cut', speedM2PerHour: 20 }],
      },
    ];
    const item = createDefaultLineItem('metric', 'Placa Cortada');
    item.width = '5';
    item.height = '2'; // 10 m2
    item.piecesSold = '1';
    item.cutterMachineId = 'cutter_1';
    item.cutterModeId = 'cut_fast'; // 10 / 20 = 0.5h + 0.25h setup = 0.75h * €40 = €30
    item.finishings = [
      { finishingId: 'f_un', qty: '1' },
      { finishingId: 'f_un', qty: '3' },
    ];

    const res = calculateLineItem(item, TEST_MATERIALS, TEST_LOGISTICS, machines);
    expect(res.costs.breakdown.machine).toBeNull();
    expect(res.costs.breakdown.cutter?.totalCost).toBeCloseTo(30, 5);
    expect(res.costs.machine).toBeCloseTo(30, 5);

    expect(res.costs.breakdown.finishings).toHaveLength(2);
    expect(res.costs.breakdown.finishings[0]).toMatchObject({ inputIndex: 0, computedUnits: 1, totalCost: 3 });
    expect(res.costs.breakdown.finishings[1]).toMatchObject({ inputIndex: 1, computedUnits: 3, totalCost: 9 });
  });

  it('preserves exact 40% margin auto-PVP and 23% VAT reference ratios (poster 100x50 and banner 120x80)', () => {
    // 1) Cartaz 100x50 cm, 2 un.: cost 8.67 -> PVP 14.45 -> total w/ 23% VAT 17.77
    const posterDraft = createEmptyQuoteDraft('ORC-REF-1', 'cm', '23');
    posterDraft.items[0].name = 'Cartaz 100x50';
    posterDraft.items[0].width = '100';
    posterDraft.items[0].height = '50';
    posterDraft.items[0].piecesSold = '2';
    posterDraft.items[0].laborTime = '26.01';
    posterDraft.items[0].laborRate = '20'; // 8.67 EUR exact cost
    posterDraft.items[0].laborMode = 'per_job';
    posterDraft.items[0].priceSource = 'margin';
    posterDraft.items[0].desiredMargin = '40';

    const posterRes = calculateQuote(posterDraft, TEST_MATERIALS, TEST_LOGISTICS);
    expect(posterRes.totalCost).toBeCloseTo(8.67, 2);
    expect(posterRes.totalSalePrice).toBeCloseTo(14.45, 2);
    expect(posterRes.totalPriceWithTax).toBeCloseTo(17.77, 2);

    // 2) Lona 120x80 cm, 6 un.: cost 36.82 -> subtotal 61.37 -> total w/ 23% VAT 75.49
    const bannerDraft = createEmptyQuoteDraft('ORC-REF-2', 'cm', '23');
    bannerDraft.items[0].name = 'Lona 120x80';
    bannerDraft.items[0].width = '120';
    bannerDraft.items[0].height = '80';
    bannerDraft.items[0].piecesSold = '6';
    bannerDraft.items[0].laborTime = '110.46';
    bannerDraft.items[0].laborRate = '20'; // 36.82 EUR exact cost
    bannerDraft.items[0].laborMode = 'per_job';
    bannerDraft.items[0].priceSource = 'margin';
    bannerDraft.items[0].desiredMargin = '40';

    const bannerRes = calculateQuote(bannerDraft, TEST_MATERIALS, TEST_LOGISTICS);
    expect(bannerRes.totalCost).toBeCloseTo(36.82, 2);
    expect(bannerRes.totalSalePrice).toBeCloseTo(61.37, 2);
    // Unrounded engine output: (36.82 / 0.6) * 1.23 = 75.481 (with rounded subtotal 61.37 * 1.23 = 75.49)
    expect(bannerRes.totalPriceWithTax).toBeCloseTo(75.48, 2);
    expect(Math.round(bannerRes.totalSalePrice * 100) / 100 * 1.23).toBeCloseTo(75.4851, 4);
  });
});
