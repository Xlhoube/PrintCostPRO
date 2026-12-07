import type {
  ExtraBreakdownItem,
  LineItemCalculation,
  LineItemInput,
  LogisticsCatalog,
  MaterialsCatalog,
  NestingResult,
  QuoteCalculationResult,
  QuoteDraft,
  RollMaterial,
  UnitKey,
} from '@/types';
import { UNITS } from '@/i18n/constants';
import { calculateRollNesting } from './nesting';
import { createId, getDiscountedPrice, parseNonNegative, parsePositiveInt } from './numbers';

export function createDefaultLineItem(unit: UnitKey = 'cm', name = ''): LineItemInput {
  return {
    id: createId('item'),
    name,
    width: '',
    height: '',
    unit,
    piecesSold: '1',
    vinilId: '',
    laminationId: '',
    rollMode: 'roll_nesting',
    rollGapMm: '5',
    rollMarginMm: '10',
    allowRotation: true,
    extraWastePct: '0',
    inkId: '',
    inkMode: 'ml_per_m2',
    inkValue: '12',
    extras: [{ materialId: '', qty: '1', mode: 'per_unit' }],
    laborTime: '',
    laborRate: '',
    laborMode: 'per_job',
    shippingId: '',
    shippingMode: 'per_job',
    packagingId: '',
    packagingQty: '1',
    packagingMode: 'per_job',
    salePrice: '',
    unitSalePrice: '',
    priceSource: 'total',
    desiredMargin: '40',
  };
}

export function createEmptyQuoteDraft(quoteNumber: string, unit: UnitKey = 'cm'): QuoteDraft {
  const validDate = new Date();
  validDate.setDate(validDate.getDate() + 15);
  return {
    id: null,
    quoteNumber,
    clientName: '',
    clientEmail: '',
    clientPhone: '',
    clientTaxId: '',
    status: 'draft',
    validUntil: validDate.toISOString().slice(0, 10),
    taxRate: '23',
    clientNotes: '',
    internalNotes: '',
    items: [createDefaultLineItem(unit)],
  };
}

function computeRollMaterialCost(
  material: RollMaterial | undefined,
  item: LineItemInput,
  widthM: number,
  heightM: number,
  piecesSold: number,
  printedAreaM2: number,
  extraWasteFactor: number
): {
  cost: number;
  pricePerM2: number;
  billedAreaM2: number;
  nesting: NestingResult | null;
} {
  if (!material) {
    return { cost: 0, pricePerM2: 0, billedAreaM2: 0, nesting: null };
  }

  const discountedPrice = getDiscountedPrice(material.preco, material.discount);
  const rollAreaM2 = material.largura > 0 && material.comprimento > 0 ? material.largura * material.comprimento : 0;
  const pricePerM2 = rollAreaM2 > 0 ? discountedPrice / rollAreaM2 : 0;

  let nesting: NestingResult | null = null;
  let baseAreaM2 = printedAreaM2;

  if (item.rollMode === 'roll_nesting') {
    nesting = calculateRollNesting({
      pieceWidthM: widthM,
      pieceHeightM: heightM,
      quantity: piecesSold,
      rollWidthM: material.largura,
      gapMm: parseNonNegative(item.rollGapMm),
      sideMarginMm: parseNonNegative(item.rollMarginMm),
      allowRotation: item.allowRotation,
    });
    baseAreaM2 = nesting.consumedRollAreaM2;
  }

  const billedAreaM2 = baseAreaM2 * extraWasteFactor;
  const cost = billedAreaM2 * pricePerM2;

  return {
    cost,
    pricePerM2,
    billedAreaM2,
    nesting,
  };
}

export function calculateLineItem(
  item: LineItemInput,
  materials: MaterialsCatalog,
  logistics: LogisticsCatalog
): LineItemCalculation {
  const unitConfig = UNITS[item.unit] ?? UNITS.metric;
  const width = parseNonNegative(item.width);
  const height = parseNonNegative(item.height);
  const piecesSold = parsePositiveInt(item.piecesSold, 1);

  const widthM = width * unitConfig.conversion;
  const heightM = height * unitConfig.conversion;
  const printedAreaM2 = widthM * heightM * piecesSold;

  const extraWastePct = Math.min(500, parseNonNegative(item.extraWastePct));
  const extraWasteFactor = 1 + extraWastePct / 100;

  const vinilMat = materials.vinil.find((m) => m.id === item.vinilId);
  const vinilCalc = computeRollMaterialCost(vinilMat, item, widthM, heightM, piecesSold, printedAreaM2, extraWasteFactor);

  const lamMat = materials.laminacao.find((m) => m.id === item.laminationId);
  const lamCalc = computeRollMaterialCost(lamMat, item, widthM, heightM, piecesSold, printedAreaM2, extraWasteFactor);

  const inkMat = materials.tinta.find((m) => m.id === item.inkId);
  const inkRawValue = parseNonNegative(item.inkValue);
  const totalInkMl = item.inkMode === 'ml_per_m2' ? printedAreaM2 * inkRawValue : inkRawValue;
  const discountedInkPrice = inkMat ? getDiscountedPrice(inkMat.preco, inkMat.discount) : 0;
  const pricePerMl = inkMat && inkMat.ml > 0 ? discountedInkPrice / inkMat.ml : 0;
  const costInk = inkMat ? totalInkMl * pricePerMl : 0;

  const extrasBreakdown: ExtraBreakdownItem[] = [];
  for (const selectedExtra of item.extras) {
    const extraMat = materials.extras.find((m) => m.id === selectedExtra.materialId);
    const inputQty = parseNonNegative(selectedExtra.qty);
    if (!extraMat || inputQty <= 0) continue;

    const discountedExtraPrice = getDiscountedPrice(extraMat.preco, extraMat.discount);
    const pricePerUnit = extraMat.qtd > 0 ? discountedExtraPrice / extraMat.qtd : 0;
    const multiplier = selectedExtra.mode === 'per_unit' ? piecesSold : 1;
    const totalQty = inputQty * multiplier;
    const totalCost = totalQty * pricePerUnit;

    extrasBreakdown.push({
      materialId: extraMat.id,
      name: extraMat.nome,
      mode: selectedExtra.mode,
      unitInputQty: inputQty,
      totalQty,
      pricePerUnit,
      discount: extraMat.discount,
      totalCost,
    });
  }
  const costExtras = extrasBreakdown.reduce((sum, e) => sum + e.totalCost, 0);

  const laborTime = parseNonNegative(item.laborTime);
  const laborRate = parseNonNegative(item.laborRate);
  const laborMultiplier = item.laborMode === 'per_unit' ? piecesSold : 1;
  const totalLaborMinutes = laborTime * laborMultiplier;
  const costLabor = (totalLaborMinutes / 60) * laborRate;

  const shippingMat = logistics.shipping.find((s) => s.id === item.shippingId);
  const shippingMultiplier = item.shippingMode === 'per_unit' ? piecesSold : 1;
  const costShipping = shippingMat ? Math.max(0, shippingMat.preco) * shippingMultiplier : 0;

  const packagingMat = logistics.packaging.find((p) => p.id === item.packagingId);
  const packagingInputQty = parseNonNegative(item.packagingQty);
  const packagingMultiplier = item.packagingMode === 'per_unit' ? piecesSold : 1;
  const packagingTotalQty = packagingInputQty * packagingMultiplier;
  const discountedPackagingPrice = packagingMat ? getDiscountedPrice(packagingMat.preco, packagingMat.discount) : 0;
  const pricePerPackagingUnit =
    packagingMat && packagingMat.qtd > 0 ? discountedPackagingPrice / packagingMat.qtd : 0;
  const costPackaging = packagingMat && packagingTotalQty > 0 ? packagingTotalQty * pricePerPackagingUnit : 0;

  const totalCost =
    vinilCalc.cost + lamCalc.cost + costInk + costExtras + costLabor + costShipping + costPackaging;
  const costPerPiece = totalCost / piecesSold;

  let totalSalePrice = 0;
  let unitSalePrice = 0;
  if (item.priceSource === 'unit') {
    unitSalePrice = parseNonNegative(item.unitSalePrice);
    totalSalePrice = unitSalePrice * piecesSold;
  } else {
    totalSalePrice = parseNonNegative(item.salePrice);
    unitSalePrice = totalSalePrice / piecesSold;
  }

  const totalProfit = totalSalePrice - totalCost;
  const unitProfit = totalProfit / piecesSold;
  const margin = totalSalePrice > 0 ? (totalProfit / totalSalePrice) * 100 : 0;

  const desiredMargin = parseNonNegative(item.desiredMargin);
  let suggestedTotalPrice = 0;
  let suggestedUnitPrice = 0;
  let marginError: 'margin_under_100' | null = null;

  if (desiredMargin >= 100) {
    marginError = 'margin_under_100';
  } else if (desiredMargin > 0 && totalCost > 0) {
    suggestedTotalPrice = totalCost / (1 - desiredMargin / 100);
    suggestedUnitPrice = suggestedTotalPrice / piecesSold;
  }

  const primaryBilledAreaM2 =
    vinilMat ? vinilCalc.billedAreaM2 : lamMat ? lamCalc.billedAreaM2 : printedAreaM2 * extraWasteFactor;

  return {
    itemId: item.id,
    name: item.name,
    width,
    height,
    unit: item.unit,
    widthM,
    heightM,
    piecesSold,
    printedAreaM2,
    billedAreaM2: primaryBilledAreaM2,
    totalInkMl: inkMat ? totalInkMl : 0,
    costs: {
      vinil: vinilCalc.cost,
      lamination: lamCalc.cost,
      ink: costInk,
      extras: costExtras,
      labor: costLabor,
      shipping: costShipping,
      packaging: costPackaging,
      total: totalCost,
      costPerPiece,
      breakdown: {
        vinil: vinilMat
          ? {
              materialId: vinilMat.id,
              name: vinilMat.nome,
              rollWidthM: vinilMat.largura,
              rollLengthM: vinilMat.comprimento,
              pricePerM2: vinilCalc.pricePerM2,
              billedAreaM2: vinilCalc.billedAreaM2,
              discount: vinilMat.discount,
              nesting: vinilCalc.nesting,
            }
          : null,
        lamination: lamMat
          ? {
              materialId: lamMat.id,
              name: lamMat.nome,
              rollWidthM: lamMat.largura,
              rollLengthM: lamMat.comprimento,
              pricePerM2: lamCalc.pricePerM2,
              billedAreaM2: lamCalc.billedAreaM2,
              discount: lamMat.discount,
              nesting: lamCalc.nesting,
            }
          : null,
        ink: inkMat
          ? {
              materialId: inkMat.id,
              name: inkMat.nome,
              pricePerMl,
              totalMl: totalInkMl,
              mode: item.inkMode,
              discount: inkMat.discount,
            }
          : null,
        extras: extrasBreakdown,
        shipping: shippingMat
          ? {
              materialId: shippingMat.id,
              name: shippingMat.nome,
              mode: item.shippingMode,
              unitPrice: Math.max(0, shippingMat.preco),
              multiplier: shippingMultiplier,
              totalCost: costShipping,
            }
          : null,
        packaging: packagingMat && packagingTotalQty > 0
          ? {
              materialId: packagingMat.id,
              name: packagingMat.nome,
              mode: item.packagingMode,
              unitInputQty: packagingInputQty,
              totalQty: packagingTotalQty,
              pricePerUnit: pricePerPackagingUnit,
              discount: packagingMat.discount,
              totalCost: costPackaging,
            }
          : null,
        labor:
          totalLaborMinutes > 0
            ? {
                mode: item.laborMode,
                inputMinutes: laborTime,
                totalMinutes: totalLaborMinutes,
                ratePerHour: laborRate,
                totalCost: costLabor,
              }
            : null,
      },
    },
    pricing: {
      totalSalePrice,
      unitSalePrice,
      totalProfit,
      unitProfit,
      margin,
      desiredMargin,
      suggestedTotalPrice,
      suggestedUnitPrice,
      marginError,
    },
  };
}

export function calculateQuote(
  draft: QuoteDraft,
  materials: MaterialsCatalog,
  logistics: LogisticsCatalog
): QuoteCalculationResult {
  const itemResults = draft.items.map((item) => calculateLineItem(item, materials, logistics));

  const totalPieces = itemResults.reduce((acc, r) => acc + r.piecesSold, 0);
  const totalPrintedAreaM2 = itemResults.reduce((acc, r) => acc + r.printedAreaM2, 0);
  const totalBilledAreaM2 = itemResults.reduce((acc, r) => acc + r.billedAreaM2, 0);
  const totalInkMl = itemResults.reduce((acc, r) => acc + r.totalInkMl, 0);
  const totalCost = itemResults.reduce((acc, r) => acc + r.costs.total, 0);
  const totalSalePrice = itemResults.reduce((acc, r) => acc + r.pricing.totalSalePrice, 0);
  const totalProfit = totalSalePrice - totalCost;
  const margin = totalSalePrice > 0 ? (totalProfit / totalSalePrice) * 100 : 0;

  const taxRate = Math.min(100, parseNonNegative(draft.taxRate));
  const taxAmount = totalSalePrice * (taxRate / 100);
  const totalPriceWithTax = totalSalePrice + taxAmount;

  const hasOversizedRollWarning = itemResults.some(
    (r) =>
      Boolean(r.costs.breakdown.vinil?.nesting?.exceedsRollWidth) ||
      Boolean(r.costs.breakdown.lamination?.nesting?.exceedsRollWidth)
  );

  return {
    items: itemResults,
    totalPieces,
    totalPrintedAreaM2,
    totalBilledAreaM2,
    totalInkMl,
    totalCost,
    totalSalePrice,
    totalProfit,
    margin,
    taxRate,
    taxAmount,
    totalPriceWithTax,
    hasOversizedRollWarning,
  };
}
